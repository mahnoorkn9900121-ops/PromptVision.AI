export type DetailLevel = 'low' | 'medium' | 'high' | 'extreme';
export type PromptLength = 'short' | 'medium' | 'long';
export type AnalysisPriority = 'composition' | 'subject' | 'lighting' | 'colors' | 'textures' | 'overall';
export type SupportedLanguage = 'English' | 'Urdu' | 'Roman Urdu' | 'French' | 'Spanish' | 'German' | 'Japanese';
export type TargetModel = 'universal' | 'midjourney' | 'flux' | 'stablediffusion' | 'dalle' | 'gemini';
export type PromptFormat = 'paragraph' | 'structured' | 'json';
export type CreativityLevel = 'low' | 'medium' | 'high';

export interface AnalysisToggles {
  includeCamera: boolean;
  includeLighting: boolean;
  includeNegative: boolean;
  includeOcr: boolean;
  preserveComposition: boolean;
  preserveColorPalette: boolean;
  includeBackground: boolean;
  includeSmallObjects: boolean;
  includeAspectRatio: boolean;
  includeConfidence: boolean;
}

export interface AnalysisOptions {
  detailLevel: DetailLevel;
  promptLength: PromptLength;
  analysisPriority: AnalysisPriority;
  language: SupportedLanguage;
  targetModel: TargetModel;
  promptFormat: PromptFormat;
  creativity: CreativityLevel;
  toggles: AnalysisToggles;
}

export interface SubjectAnalysis {
  mainSubject: string;
  subjectCount: string;
  category: string;
  position: string;
  pose: string;
  visibleExpression: string;
  clothing: string;
  accessories: string;
  hairstyle: string;
  orientation: string;
  relativeSize: string;
}

export interface BackgroundAnalysis {
  environment: string;
  settingType: 'indoor' | 'outdoor' | 'studio' | 'abstract' | 'virtual';
  foregroundObjects: string;
  midgroundObjects: string;
  backgroundObjects: string;
  depthDescription: string;
  naturalElements: string;
  architecturalDetails: string;
  atmosphere: string;
}

export interface CompositionAnalysis {
  framing: string;
  ruleOfThirds: string;
  symmetry: string;
  negativeSpace: string;
  visualBalance: string;
  perspective: string;
  spatialRelationships: string;
}

export interface ColorSwatch {
  hex: string;
  name: string;
  role: 'dominant' | 'secondary' | 'accent' | 'background';
}

export interface ColorAnalysis {
  dominantColors: string[];
  secondaryColors: string[];
  accentColors: string[];
  colorHarmony: string;
  toneBalance: 'warm' | 'cool' | 'neutral' | 'high-contrast';
  saturationLevel: string;
  contrastGrade: string;
  colorGrading: string;
  swatches: ColorSwatch[];
}

export interface LightingAnalysis {
  direction: string;
  sourceType: string;
  lightingQuality: 'soft' | 'hard' | 'diffused' | 'dramatic' | 'ambient';
  keyLight: string;
  fillLight: string;
  rimLighting: string;
  shadowCharacteristics: string;
  highlightIntensity: string;
  reflections: string;
  exposureQuality: string;
}

export interface CameraAnalysis {
  cameraAngle: string;
  shotType: 'macro' | 'close-up' | 'medium-shot' | 'wide-shot' | 'panoramic' | 'aerial';
  depthOfField: string;
  bokehQuality: string;
  focalPerspective: string;
  focusPoint: string;
  aspectRatioDetected: string;
}

export interface TextureAnalysis {
  primarySurfaces: string[];
  fabricTextures: string;
  materialFinishes: string;
  fineDetails: string;
}

export interface StyleAnalysis {
  artisticStyle: string;
  visualGenre: string;
  moodAndTone: string;
  visualInfluences: string[];
}

export interface OcrAnalysis {
  hasText: boolean;
  detectedText: string;
  placement: string;
  typographyStyle: string;
  textColor: string;
  confidenceScore: number;
}

export interface QualityDimensionScore {
  score: number;
  explanation: string;
}

export interface QualityEvaluation {
  overallScore: number;
  subjectAccuracy: QualityDimensionScore;
  compositionAccuracy: QualityDimensionScore;
  backgroundAccuracy: QualityDimensionScore;
  lightingAccuracy: QualityDimensionScore;
  colorAccuracy: QualityDimensionScore;
  textureAccuracy: QualityDimensionScore;
  styleAccuracy: QualityDimensionScore;
  strengths: string[];
  missingDetails: string[];
  potentialInaccuracies: string[];
  suggestedImprovements: string[];
  uncertainObservations: string[];
}

export interface GeneratedPrompts {
  quickPrompt: string;
  detailedPrompt: string;
  ultraPrompt: string;
  photorealisticPrompt: string;
  cinematicPrompt: string;
  artisticPrompt: string;
  jsonPrompt: string;
  negativePrompt: string;
  midjourney: string;
  flux: string;
  stableDiffusion: {
    positive: string;
    negative: string;
    params: {
      cfg: number;
      steps: number;
      sampler: string;
    };
  };
  dalle: string;
  gemini: string;
  universal: string;
}

export interface ImageAnalysisResult {
  id: string;
  timestamp: number;
  imageUrl: string;
  imageName: string;
  imageDimensions?: { width: number; height: number; aspectRatio: string };
  subject: SubjectAnalysis;
  background: BackgroundAnalysis;
  composition: CompositionAnalysis;
  color: ColorAnalysis;
  lighting: LightingAnalysis;
  camera: CameraAnalysis;
  textures: TextureAnalysis;
  style: StyleAnalysis;
  ocr: OcrAnalysis;
  smallDetails: string[];
  prompts: GeneratedPrompts;
  quality: QualityEvaluation;
  promptVersions: Array<{
    version: number;
    timestamp: number;
    label: string;
    prompt: string;
    notes?: string;
  }>;
}

export interface ComparisonDiff {
  subjectSimilarity: number;
  compositionMatch: number;
  lightingConsistency: number;
  colorFidelity: number;
  styleConformity: number;
  overallSimilarity: number;
  keyDifferences: string[];
  detectedOmissions: string[];
  recreationStrengths: string[];
  promptCorrections: string[];
}

export interface ComparisonSession {
  id: string;
  createdAt: number;
  title: string;
  originalImage: string;
  recreatedImage: string;
  referenceAnalysisId?: string;
  diff: ComparisonDiff;
}

export interface BatchItem {
  id: string;
  file?: File;
  previewUrl: string;
  name: string;
  size: number;
  dimensions?: { width: number; height: number };
  status: 'pending' | 'processing' | 'completed' | 'failed';
  progress: number;
  result?: ImageAnalysisResult;
  error?: string;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  avatarUrl: string;
  role: 'user' | 'admin';
  plan: 'free' | 'starter' | 'pro' | 'business';
  creditsRemaining: number;
  totalCredits: number;
  imagesAnalyzed: number;
  promptsGenerated: number;
  emailVerified?: boolean;
  unreadNotifications?: number;
  bio?: string;
  preferredLanguage?: string;
  preferredModel?: string;
  retentionPolicy?: string;
  joinedDate: string;
}

export interface LibraryItem {
  id: string;
  createdAt: number;
  title: string;
  category: string;
  imageId?: string;
  imageUrl: string;
  prompts: GeneratedPrompts;
  favorite: boolean;
  tags: string[];
  qualityScore: number;
  selectedModel: TargetModel;
  versionCount: number;
}

export interface ProviderConnectionInfo {
  configured: boolean;
  status: 'connected' | 'unconfigured';
  envVar: string;
  message: string;
}

export interface ProvidersStatusResponse {
  providers: {
    gemini: ProviderConnectionInfo;
    payments: ProviderConnectionInfo;
    email: ProviderConnectionInfo;
  };
  models: Array<{
    id: string;
    model_code: string;
    display_name: string;
    capability: string;
    is_enabled: number;
    is_primary: number;
    is_fallback: number;
    avg_latency_ms: number;
  }>;
}

export interface CreditTransaction {
  id: string;
  delta: number;
  balance_after: number;
  reason: string;
  created_at: number;
}

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  type: string;
  is_read: number;
  created_at: number;
}

export interface ServerBatchJob {
  id: string;
  target_model: TargetModel;
  status: 'queued' | 'processing' | 'completed' | 'partial' | 'failed' | 'cancelled';
  total_items: number;
  completed_items: number;
  failed_items: number;
  created_at: number;
  completed_at?: number;
  items: Array<{
    id: string;
    imageId: string;
    name: string;
    size: number;
    dimensions?: { width: number; height: number };
    previewUrl: string;
    status: 'pending' | 'processing' | 'completed' | 'failed' | 'cancelled';
    progress: number;
    error?: string;
    result?: ImageAnalysisResult;
  }>;
}
