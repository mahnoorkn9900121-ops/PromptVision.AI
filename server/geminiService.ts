import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import { db, logSystemEvent } from './db.ts';
import type { AnalysisOptions, ImageAnalysisResult, QualityEvaluation, ComparisonDiff } from '../src/types/index.ts';

export class ProviderNotConfiguredError extends Error {
  code = 'AI_PROVIDER_NOT_CONFIGURED';
  statusCode = 503;
  constructor(message: string) {
    super(message);
    this.name = 'ProviderNotConfiguredError';
  }
}

export class UpstreamProviderError extends Error {
  code: string;
  statusCode: number;
  constructor(message: string, statusCode = 502, code = 'UPSTREAM_AI_ERROR') {
    super(message);
    this.name = 'UpstreamProviderError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new ProviderNotConfiguredError(
      'GEMINI_API_KEY is not configured. Add your Gemini API key in Settings > Secrets to enable live image reverse engineering.'
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getConfiguredVisionModels(): { primary: string; fallback: string | null } {
  try {
    const primaryRow = db
      .prepare(`SELECT model_code FROM ai_models WHERE capability = 'vision_analysis' AND is_enabled = 1 AND is_primary = 1 LIMIT 1`)
      .get() as any;
    const fallbackRow = db
      .prepare(`SELECT model_code FROM ai_models WHERE capability = 'vision_analysis' AND is_enabled = 1 AND is_fallback = 1 LIMIT 1`)
      .get() as any;

    return {
      primary: primaryRow?.model_code || 'gemini-4-hydrogen',
      fallback: fallbackRow?.model_code || null,
    };
  } catch {
    return { primary: 'gemini-4-hydrogen', fallback: 'gemini-3.5-flash-lite' };
  }
}

async function withTimeoutAndRetry<T>(
  fn: () => Promise<T>,
  timeoutMs = 45000,
  maxRetries = 2
): Promise<T> {
  let lastError: any;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    try {
      const result = await Promise.race([
        fn(),
        new Promise<never>((_, reject) =>
          setTimeout(() => reject(new UpstreamProviderError('Vision analysis timed out after 45 seconds', 504, 'AI_TIMEOUT')), timeoutMs)
        ),
      ]);
      return result;
    } catch (err: any) {
      lastError = err;
      const status = err?.status || err?.statusCode || 500;
      const isTransient = status === 429 || status === 503 || err?.code === 'AI_TIMEOUT';
      if (!isTransient || attempt === maxRetries) {
        break;
      }
      const delayMs = 700 * Math.pow(2, attempt);
      await new Promise((r) => setTimeout(r, delayMs));
    }
  }
  throw lastError;
}

// Deterministic, auditable quality evaluation logic (never random percentages)
export function evaluatePromptQualityDeterministically(
  parsed: any,
  options: AnalysisOptions
): QualityEvaluation {
  const scoreField = (obj: Record<string, any> | undefined, requiredKeys: string[], label: string) => {
    if (!obj) return { score: 0, explanation: `${label} data unavailable.` };
    let filled = 0;
    let rich = 0;
    for (const k of requiredKeys) {
      const val = obj[k];
      if (typeof val === 'string' && val.trim().length > 2 && val.trim().toLowerCase() !== 'unknown') {
        filled += 1;
        if (val.trim().length > 18) rich += 1;
      } else if (Array.isArray(val) && val.length > 0) {
        filled += 1;
        if (val.length >= 3) rich += 1;
      }
    }
    const baseRatio = filled / requiredKeys.length;
    const richnessBonus = (rich / requiredKeys.length) * 15;
    const score = Math.min(99, Math.round(baseRatio * 84 + richnessBonus));
    return {
      score,
      explanation: `${filled}/${requiredKeys.length} ${label.toLowerCase()} attributes extracted (${rich} with high specificity).`,
    };
  };

  const subjectAccuracy = scoreField(parsed.subject, ['mainSubject', 'subjectCount', 'category', 'position', 'pose', 'orientation', 'relativeSize'], 'Subject');
  const compositionAccuracy = scoreField(parsed.composition, ['framing', 'ruleOfThirds', 'symmetry', 'negativeSpace', 'perspective', 'spatialRelationships'], 'Composition');
  const backgroundAccuracy = scoreField(parsed.background, ['environment', 'settingType', 'foregroundObjects', 'midgroundObjects', 'backgroundObjects', 'atmosphere'], 'Background');
  const lightingAccuracy = scoreField(parsed.lighting, ['direction', 'sourceType', 'lightingQuality', 'keyLight', 'shadowCharacteristics', 'highlightIntensity'], 'Lighting');

  const validHexSwatches = Array.isArray(parsed.color?.swatches)
    ? parsed.color.swatches.filter((s: any) => typeof s?.hex === 'string' && /^#[0-9A-Fa-f]{6}$/.test(s.hex)).length
    : 0;
  const colorBase = scoreField(parsed.color, ['dominantColors', 'colorHarmony', 'toneBalance', 'saturationLevel', 'colorGrading'], 'Color');
  const colorAccuracy = {
    score: Math.min(99, Math.round(colorBase.score * 0.75 + Math.min(5, validHexSwatches) * 5)),
    explanation: `${colorBase.explanation} ${validHexSwatches} verified 6-digit HEX swatches extracted.`,
  };

  const textureAccuracy = scoreField(parsed.textures, ['primarySurfaces', 'materialFinishes', 'fineDetails'], 'Texture');
  const styleAccuracy = scoreField(parsed.style, ['artisticStyle', 'visualGenre', 'moodAndTone', 'visualInfluences'], 'Style');

  // Check prompt length & coverage alignment
  const detailedLen = (parsed.prompts?.detailedPrompt || '').length;
  const hasNegative = !options.toggles.includeNegative || (parsed.prompts?.negativePrompt || '').length > 15;

  const overallScore = Math.round(
    subjectAccuracy.score * 0.22 +
      compositionAccuracy.score * 0.16 +
      backgroundAccuracy.score * 0.14 +
      lightingAccuracy.score * 0.16 +
      colorAccuracy.score * 0.12 +
      textureAccuracy.score * 0.1 +
      styleAccuracy.score * 0.1
  );

  const strengths: string[] = [];
  if (subjectAccuracy.score >= 85) strengths.push(`High subject structural fidelity (${subjectAccuracy.score}% completeness)`);
  if (lightingAccuracy.score >= 85) strengths.push(`Explicit directional key, rim, and shadow lighting breakdown`);
  if (validHexSwatches >= 4) strengths.push(`${validHexSwatches} calibrated HEX color coordinates extracted`);
  if (detailedLen >= 180) strengths.push(`Rich prompt token density (${detailedLen} chars) tailored for ${options.targetModel}`);
  if (strengths.length === 0) strengths.push('Structured visual taxonomy extracted cleanly');

  const missingDetails: string[] = Array.isArray(parsed.quality?.missingDetails) && parsed.quality.missingDetails.length > 0
    ? parsed.quality.missingDetails
    : ['Exact lens glass manufacturer cannot be guaranteed from pixel inspection alone'];

  const potentialInaccuracies: string[] = Array.isArray(parsed.quality?.potentialInaccuracies) && parsed.quality.potentialInaccuracies.length > 0
    ? parsed.quality.potentialInaccuracies
    : ['Diffusion models interpret spatial counts and micro-text probabilistically across seeds'];

  if (!hasNegative) {
    potentialInaccuracies.push('Negative prompt coverage is short; consider expanding exclusion terms.');
  }

  const suggestedImprovements: string[] = Array.isArray(parsed.quality?.suggestedImprovements) && parsed.quality.suggestedImprovements.length > 0
    ? parsed.quality.suggestedImprovements
    : ['Use the Recreation Comparison workspace after generating an image to iteratively close visual differences'];

  const uncertainObservations: string[] = Array.isArray(parsed.quality?.uncertainObservations) && parsed.quality.uncertainObservations.length > 0
    ? parsed.quality.uncertainObservations
    : ['Note: This completeness score measures prompt attribute coverage, not a guaranteed 100% pixel-identical regeneration probability.'];

  return {
    overallScore,
    subjectAccuracy,
    compositionAccuracy,
    backgroundAccuracy,
    lightingAccuracy,
    colorAccuracy,
    textureAccuracy,
    styleAccuracy,
    strengths,
    missingDetails,
    potentialInaccuracies,
    suggestedImprovements,
    uncertainObservations,
  };
}

export async function analyzeImageWithGemini(params: {
  base64Data: string;
  mimeType: string;
  imageName: string;
  dimensions: { width: number; height: number; aspectRatio: string };
  options: AnalysisOptions;
}): Promise<{ analysis: Omit<ImageAnalysisResult, 'id' | 'timestamp' | 'imageUrl'>; modelUsed: string; durationMs: number }> {
  const ai = getGeminiClient();
  const { primary, fallback } = getConfiguredVisionModels();
  const start = Date.now();
  const { options, dimensions } = params;

  const systemInstruction = `You are PromptVision AI's Computer Vision & Prompt Reverse-Engineering Engine.
Inspect ONLY what is visually present in the image. Never invent real people's identities, never fabricate camera brands/models if not directly observable, and label uncertain observations honestly.
Output strictly valid JSON matching the schema requested.`;

  const promptInstructions = `Perform an exhaustive reverse engineering analysis of this image.
USER CONFIGURATION:
- Detail Level: ${options.detailLevel}
- Prompt Length: ${options.promptLength}
- Analysis Priority: ${options.analysisPriority} (give extra precision to this dimension)
- Output Language for Prompts: ${options.language}
- Primary Target Model: ${options.targetModel}
- Preferred Prompt Format: ${options.promptFormat}
- Creativity Mode: ${options.creativity} (${options.creativity === 'low' ? 'strict literal visual fidelity' : options.creativity === 'medium' ? 'balanced fidelity and descriptive clarity' : 'expressive stylistic phrasing'})
- Include Camera Details: ${options.toggles.includeCamera}
- Include Lighting Details: ${options.toggles.includeLighting}
- Include Negative Prompt: ${options.toggles.includeNegative}
- Include OCR Text: ${options.toggles.includeOcr}
- Preserve Original Composition: ${options.toggles.preserveComposition}
- Preserve Color Palette: ${options.toggles.preserveColorPalette}
- Include Background Details: ${options.toggles.includeBackground}
- Include Small Objects: ${options.toggles.includeSmallObjects}
- Include Aspect Ratio (--ar ${dimensions.aspectRatio}): ${options.toggles.includeAspectRatio}
- Include Confidence Notes: ${options.toggles.includeConfidence}

Return a JSON object with these exact top-level keys:
{
  "subject": {
    "mainSubject": string, "subjectCount": string, "category": string, "position": string,
    "pose": string, "visibleExpression": string, "clothing": string, "accessories": string,
    "hairstyle": string, "orientation": string, "relativeSize": string
  },
  "background": {
    "environment": string, "settingType": "indoor"|"outdoor"|"studio"|"abstract"|"virtual",
    "foregroundObjects": string, "midgroundObjects": string, "backgroundObjects": string,
    "depthDescription": string, "naturalElements": string, "architecturalDetails": string, "atmosphere": string
  },
  "composition": {
    "framing": string, "ruleOfThirds": string, "symmetry": string, "negativeSpace": string,
    "visualBalance": string, "perspective": string, "spatialRelationships": string
  },
  "color": {
    "dominantColors": string[], "secondaryColors": string[], "accentColors": string[],
    "colorHarmony": string, "toneBalance": "warm"|"cool"|"neutral"|"high-contrast",
    "saturationLevel": string, "contrastGrade": string, "colorGrading": string,
    "swatches": [{ "hex": "#RRGGBB", "name": string, "role": "dominant"|"secondary"|"accent"|"background" }]
  },
  "lighting": {
    "direction": string, "sourceType": string, "lightingQuality": "soft"|"hard"|"diffused"|"dramatic"|"ambient",
    "keyLight": string, "fillLight": string, "rimLighting": string, "shadowCharacteristics": string,
    "highlightIntensity": string, "reflections": string, "exposureQuality": string
  },
  "camera": {
    "cameraAngle": string, "shotType": "macro"|"close-up"|"medium-shot"|"wide-shot"|"panoramic"|"aerial",
    "depthOfField": string, "bokehQuality": string, "focalPerspective": string, "focusPoint": string,
    "aspectRatioDetected": string
  },
  "textures": {
    "primarySurfaces": string[], "fabricTextures": string, "materialFinishes": string, "fineDetails": string
  },
  "style": {
    "artisticStyle": string, "visualGenre": string, "moodAndTone": string, "visualInfluences": string[]
  },
  "ocr": {
    "hasText": boolean, "detectedText": string, "placement": string, "typographyStyle": string,
    "textColor": string, "confidenceScore": number
  },
  "smallDetails": string[],
  "prompts": {
    "quickPrompt": string,
    "detailedPrompt": string,
    "ultraPrompt": string,
    "photorealisticPrompt": string,
    "cinematicPrompt": string,
    "artisticPrompt": string,
    "jsonPrompt": string,
    "negativePrompt": string,
    "midjourney": string,
    "flux": string,
    "stableDiffusion": { "positive": string, "negative": string, "params": { "cfg": number, "steps": number, "sampler": string } },
    "dalle": string,
    "gemini": string,
    "universal": string
  },
  "quality": {
    "missingDetails": string[],
    "potentialInaccuracies": string[],
    "suggestedImprovements": string[],
    "uncertainObservations": string[]
  }
}`;

  let modelUsed = primary;
  let rawText = '';

  try {
    const response = await withTimeoutAndRetry(async () => {
      return ai.models.generateContent({
        model: primary,
        contents: {
          parts: [
            { inlineData: { mimeType: params.mimeType, data: params.base64Data } },
            { text: promptInstructions },
          ],
        },
        config: {
          systemInstruction,
          responseMimeType: 'application/json',
          thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
        },
      });
    });
    rawText = response.text || '';
  } catch (primaryErr: any) {
    if (fallback && !(primaryErr instanceof ProviderNotConfiguredError)) {
      logSystemEvent('warn', 'geminiService', `Primary model ${primary} failed (${primaryErr.message}); attempting fallback ${fallback}`);
      modelUsed = fallback;
      try {
        const fbRes = await withTimeoutAndRetry(async () => {
          return ai.models.generateContent({
            model: fallback,
            contents: {
              parts: [
                { inlineData: { mimeType: params.mimeType, data: params.base64Data } },
                { text: promptInstructions },
              ],
            },
            config: {
              systemInstruction,
              responseMimeType: 'application/json',
            },
          });
        }, 45000, 1);
        rawText = fbRes.text || '';
      } catch (fbErr: any) {
        throw new UpstreamProviderError(`Gemini Vision analysis failed: ${fbErr.message}`, fbErr?.status || 502);
      }
    } else {
      throw new UpstreamProviderError(`Gemini Vision analysis failed: ${primaryErr.message}`, primaryErr?.status || 502);
    }
  }

  let parsed: any;
  try {
    parsed = JSON.parse(rawText.trim());
  } catch {
    throw new UpstreamProviderError('Vision provider returned non-JSON structured output. Please retry.', 502, 'INVALID_MODEL_JSON');
  }

  // Enforce Midjourney --ar flag if toggle active
  if (options.toggles.includeAspectRatio && parsed.prompts?.midjourney && !parsed.prompts.midjourney.includes('--ar')) {
    parsed.prompts.midjourney = `${parsed.prompts.midjourney.trim()} --ar ${dimensions.aspectRatio}`;
  }
  if (!options.toggles.includeNegative && parsed.prompts) {
    parsed.prompts.negativePrompt = 'Negative prompt generation disabled in Analysis Parameters.';
  }

  const quality = evaluatePromptQualityDeterministically(parsed, options);
  const durationMs = Date.now() - start;

  // Update model latency telemetry
  try {
    db.prepare(`UPDATE ai_models SET avg_latency_ms = ?, updated_at = ? WHERE model_code = ?`).run(durationMs, Date.now(), modelUsed);
  } catch {
    // ignore telemetry update issue
  }

  return {
    modelUsed,
    durationMs,
    analysis: {
      imageName: params.imageName,
      imageDimensions: dimensions,
      subject: parsed.subject,
      background: parsed.background,
      composition: parsed.composition,
      color: parsed.color,
      lighting: parsed.lighting,
      camera: parsed.camera,
      textures: parsed.textures,
      style: parsed.style,
      ocr: parsed.ocr,
      smallDetails: Array.isArray(parsed.smallDetails) ? parsed.smallDetails : [],
      prompts: parsed.prompts,
      quality,
      promptVersions: [
        {
          version: 1,
          timestamp: Date.now(),
          label: `Initial ${options.targetModel.toUpperCase()} Reverse-Engineered Prompt`,
          prompt: parsed.prompts?.[options.targetModel === 'stablediffusion' ? 'universal' : options.targetModel] || parsed.prompts?.detailedPrompt || '',
        },
      ],
    },
  };
}

export async function refinePromptWithGemini(params: {
  currentPrompt: string;
  instruction: string;
  context?: Record<string, unknown>;
}): Promise<string> {
  const ai = getGeminiClient();
  const { primary } = getConfiguredVisionModels();

  const response = await withTimeoutAndRetry(async () => {
    return ai.models.generateContent({
      model: primary,
      contents: `Edit the existing image-generation prompt carefully according to the user's instruction without rewriting unrelated accurate parts from scratch.

CURRENT PROMPT:
"${params.currentPrompt}"

USER INSTRUCTION:
"${params.instruction}"

SCENE CONTEXT:
${params.context ? JSON.stringify(params.context) : 'None'}

Return ONLY the refined prompt string with no quotes, markdown fences, or preamble.`,
      config: {
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
  });

  const text = (response.text || '').trim().replace(/^["']|["']$/g, '');
  if (!text) {
    throw new UpstreamProviderError('Refinement model returned an empty prompt.', 502);
  }
  return text;
}

export async function compareImagesWithGemini(params: {
  refBase64: string;
  refMime: string;
  recBase64: string;
  recMime: string;
  currentPrompt?: string;
}): Promise<ComparisonDiff> {
  const ai = getGeminiClient();
  const { primary } = getConfiguredVisionModels();

  const response = await withTimeoutAndRetry(async () => {
    return ai.models.generateContent({
      model: primary,
      contents: {
        parts: [
          { inlineData: { mimeType: params.refMime, data: params.refBase64 } },
          { inlineData: { mimeType: params.recMime, data: params.recBase64 } },
          {
            text: `Compare Image 1 (Original Reference) against Image 2 (AI-Generated Recreation).
Current prompt used: ${params.currentPrompt || 'Not provided'}

Evaluate honestly without inflating scores. Return ONLY valid JSON with these exact keys:
{
  "subjectSimilarity": number (0-100),
  "compositionMatch": number (0-100),
  "lightingConsistency": number (0-100),
  "colorFidelity": number (0-100),
  "styleConformity": number (0-100),
  "overallSimilarity": number (weighted average 0-100),
  "keyDifferences": string[] (3-4 specific observed differences),
  "detectedOmissions": string[] (2-3 elements in Image 1 missing from Image 2),
  "recreationStrengths": string[] (2-3 elements matched well),
  "promptCorrections": string[] (3 concrete prompt adjustments to close the visual delta)
}`,
          },
        ],
      },
      config: {
        responseMimeType: 'application/json',
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    });
  });

  const parsed = JSON.parse((response.text || '{}').trim());
  const overall =
    typeof parsed.overallSimilarity === 'number'
      ? parsed.overallSimilarity
      : Math.round(
          ((parsed.subjectSimilarity || 0) +
            (parsed.compositionMatch || 0) +
            (parsed.lightingConsistency || 0) +
            (parsed.colorFidelity || 0) +
            (parsed.styleConformity || 0)) /
            5
        );

  return {
    subjectSimilarity: Number(parsed.subjectSimilarity ?? 0),
    compositionMatch: Number(parsed.compositionMatch ?? 0),
    lightingConsistency: Number(parsed.lightingConsistency ?? 0),
    colorFidelity: Number(parsed.colorFidelity ?? 0),
    styleConformity: Number(parsed.styleConformity ?? 0),
    overallSimilarity: Number(overall.toFixed(1)),
    keyDifferences: Array.isArray(parsed.keyDifferences) ? parsed.keyDifferences : [],
    detectedOmissions: Array.isArray(parsed.detectedOmissions) ? parsed.detectedOmissions : [],
    recreationStrengths: Array.isArray(parsed.recreationStrengths) ? parsed.recreationStrengths : [],
    promptCorrections: Array.isArray(parsed.promptCorrections) ? parsed.promptCorrections : [],
  };
}
