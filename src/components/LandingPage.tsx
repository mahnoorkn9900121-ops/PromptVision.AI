import React, { useState, useEffect } from 'react';
import { 
  Sparkles, 
  UploadCloud, 
  ArrowRight, 
  Check, 
  Sliders, 
  Layers, 
  FileSearch, 
  Palette, 
  Camera, 
  Copy, 
  CheckCircle2, 
  SplitSquareVertical,
  ChevronDown,
  AlertTriangle,
} from 'lucide-react';
import { SAMPLE_IMAGES, SampleImageItem } from '../data/sampleImages';
import { readFileAsDataUrl } from '../lib/api';
import { loadUiPrefs, saveUiPrefs } from '../lib/storage';

interface LandingPageProps {
  onStartAnalysis: (payload: { imageData?: string; imageUrl?: string; imageName: string }) => void;
  onSelectSample: (sample: SampleImageItem) => void;
  onNavigate: (view: string, docSection?: string) => void;
  focusSection?: 'pricing' | null;
}

export const LandingPage: React.FC<LandingPageProps> = ({
  onStartAnalysis,
  onSelectSample,
  onNavigate,
  focusSection,
}) => {
  const [urlInput, setUrlInput] = useState('');
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [activeFaq, setActiveFaq] = useState<number | null>(0);
  const [billingCycle, setBillingCycle] = useState<'monthly' | 'yearly'>(() => loadUiPrefs().billingCycle);
  const [copiedIndex, setCopiedIndex] = useState<number | null>(null);

  useEffect(() => {
    if (focusSection === 'pricing') {
      const el = document.getElementById('pricing');
      if (el) {
        el.scrollIntoView({ behavior: 'smooth' });
      }
    }
  }, [focusSection]);

  const handleToggleBilling = (cycle: 'monthly' | 'yearly') => {
    setBillingCycle(cycle);
    saveUiPrefs({ billingCycle: cycle });
  };

  const handleCopyPrompt = (text: string, index: number) => {
    navigator.clipboard.writeText(text);
    setCopiedIndex(index);
    setTimeout(() => setCopiedIndex(null), 2000);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type)) {
      setUploadError('Unsupported image format. Please choose a JPG, PNG, or WEBP file.');
      return;
    }
    if (file.size > 25 * 1024 * 1024) {
      setUploadError('Selected image exceeds the 25 MB upload limit.');
      return;
    }
    setUploadError(null);
    const dataUrl = await readFileAsDataUrl(file);
    onStartAnalysis({ imageData: dataUrl, imageName: file.name });
  };

  const handleUrlSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = urlInput.trim();
    if (!trimmed) return;
    try {
      const parsed = new URL(trimmed);
      if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        setUploadError('Only http:// and https:// URLs are supported.');
        return;
      }
      setUploadError(null);
      onStartAnalysis({ imageUrl: trimmed, imageName: parsed.pathname.split('/').pop() || 'Imported URL Image' });
    } catch {
      setUploadError('Please enter a valid direct image URL.');
    }
  };

  const categories = [
    { name: 'Portrait Photography', icon: '👤', count: 'Studio & Natural' },
    { name: 'Product Photography', icon: '📦', count: 'Commercial Spec' },
    { name: 'Landscape Photography', icon: '🏔️', count: 'Scenic Optics' },
    { name: 'Architecture', icon: '🏛️', count: 'Geometry & Lines' },
    { name: 'Interior Design', icon: '🛋️', count: 'Materials & Light' },
    { name: 'Anime & Manga', icon: '⚡', count: 'Cel & Lineart' },
    { name: 'Digital Art', icon: '🎨', count: 'Concept Painting' },
    { name: 'Illustrations', icon: '✒️', count: 'Editorial Style' },
    { name: 'Graphic Design', icon: '📐', count: 'Layout & Type' },
    { name: 'Movie Posters', icon: '🎬', count: 'Key Art Grids' },
    { name: 'Fashion & Couture', icon: '👗', count: 'Fabric & Drape' },
    { name: 'Cinematic Scenes', icon: '📽️', count: 'Anamorphic Stills' },
    { name: 'Food Photography', icon: '🍲', count: 'Macro Textures' },
    { name: 'Logos & Badges', icon: '💎', count: 'Vector Geometry' },
    { name: 'Social Media Graphics', icon: '📱', count: 'Campaign Assets' },
    { name: '3D & CGI Renders', icon: '🧊', count: 'PBR Shaders' },
  ];

  const faqs = [
    {
      q: 'How does PromptVision AI reverse-engineer an image?',
      a: 'PromptVision AI combines computer vision and Google Gemini 4 multimodal models to dissect uploaded images into ten distinct visual dimensions: primary subjects, background layers, lighting vectors, exact HEX color palettes, camera lenses, textures, OCR text, and stylistic mood. It then synthesizes structured prompt parameters optimized for specific generation models.'
    },
    {
      q: 'Will the recreated image look 100% identical to the reference?',
      a: 'No AI diffusion engine produces a 100% mathematical pixel copy because models interpret tokens probabilistically. PromptVision AI is engineered to maximize visual and stylistic fidelity (often achieving 90-98% perceived similarity) and provides our Recreation Feedback Loop so you can compare the outcome and refine prompts to close the visual delta.'
    },
    {
      q: 'Which image generation models are supported?',
      a: 'We generate syntax-tailored prompts for Midjourney (including --ar, --v 6.1, --stylize flags), FLUX.1 [dev/schnell], Stable Diffusion (SDXL/SD 3.5 with negative tokens and CFG recommendations), DALL-E 3, Gemini Imagen, and Universal prompts.'
    },
    {
      q: 'Are my uploaded images kept private?',
      a: 'Yes. All uploads are processed in private, isolated server sessions. We do not use your private images for public galleries or model training without explicit consent, and you can delete them at any time.'
    },
    {
      q: 'Can I upload and reverse-engineer images in bulk?',
      a: 'Yes! Our Batch Studio allows you to drop multiple images simultaneously, monitor queue progress, and download all generated prompts as TXT, JSON, or CSV exports.'
    }
  ];

  return (
    <div className="relative overflow-hidden bg-[#070b14] text-slate-100">
      
      {/* Background Neon Gradients */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div className="absolute -top-40 left-1/2 h-[550px] w-[900px] -translate-x-1/2 rounded-full bg-blue-600/10 blur-[130px]" />
        <div className="absolute top-[600px] -left-40 h-[450px] w-[600px] rounded-full bg-violet-600/10 blur-[140px]" />
        <div className="absolute top-[1400px] -right-40 h-[500px] w-[700px] rounded-full bg-cyan-600/10 blur-[140px]" />
      </div>

      {/* SECTION A: HERO */}
      <section className="relative pt-16 pb-20 lg:pt-24 lg:pb-32 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-3xl mx-auto mb-12">
          
          <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-blue-950/60 border border-blue-800/60 text-blue-300 text-xs font-medium mb-6 backdrop-blur-md">
            <Sparkles className="h-3.5 w-3.5 text-blue-400" />
            <span>Next-Gen Image Reverse Engineering Engine</span>
          </div>

          <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight text-white mb-6 leading-tight">
            Turn Any Image Into an{' '}
            <span className="bg-gradient-to-r from-blue-400 via-indigo-300 to-violet-400 bg-clip-text text-transparent">
              Extraordinary AI Prompt
            </span>
          </h1>

          <p className="text-base sm:text-lg text-slate-300 max-w-2xl mx-auto leading-relaxed">
            Upload any image. Let advanced multi-modal AI analyze every subject, lighting vector, camera lens, and color nuance to craft high-fidelity prompts optimized for Midjourney, FLUX, and SDXL.
          </p>

          {/* Benefit Indicators */}
          <div className="mt-8 flex flex-wrap items-center justify-center gap-3 sm:gap-6 text-xs text-slate-400 font-medium">
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-blue-400" />
              <span>Deep Visual Analysis</span>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-slate-700">·</span>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-indigo-400" />
              <span>Multi-Model Synthesis</span>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-slate-700">·</span>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-violet-400" />
              <span>Negative Prompt Generator</span>
            </div>
            <span aria-hidden="true" className="hidden sm:inline text-slate-700">·</span>
            <div className="flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-cyan-400" />
              <span>Recreation Comparison Loop</span>
            </div>
          </div>
        </div>

        {/* HERO INTERACTIVE UPLOAD / LAUNCH BOX */}
        <div className="max-w-4xl mx-auto rounded-2xl border border-slate-800/80 bg-slate-900/50 p-4 sm:p-8 backdrop-blur-xl shadow-2xl ring-1 ring-white/5">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
            
            {/* Left: Drag-and-Drop Area */}
            <div className="lg:col-span-7">
              <label 
                htmlFor="hero-file-upload"
                className="group relative flex flex-col items-center justify-center rounded-xl border-2 border-dashed border-slate-700 bg-slate-950/40 p-8 sm:p-12 text-center transition-all hover:border-blue-500 hover:bg-blue-950/10 cursor-pointer"
              >
                <input
                  id="hero-file-upload"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={handleFileUpload}
                />
                <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-tr from-blue-600/20 to-indigo-600/20 text-blue-400 group-hover:scale-105 transition-transform">
                  <UploadCloud className="h-7 w-7" />
                </div>
                <h3 className="text-base font-semibold text-white mb-1">
                  Drag and drop your image here
                </h3>
                <p className="text-xs text-slate-400 mb-4 max-w-xs">
                  Supports JPG, PNG, WEBP up to 25MB. Server-verified dimensions & aspect ratio extraction.
                </p>
                <div className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-blue-600 text-xs font-semibold text-white shadow-md shadow-blue-500/20 group-hover:bg-blue-500 transition-colors min-h-[40px]">
                  <span>Browse Device</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </div>
              </label>

              {/* URL Import */}
              <form onSubmit={handleUrlSubmit} className="mt-4 flex flex-col sm:flex-row gap-2">
                <input
                  type="url"
                  placeholder="Or import from direct https:// image URL..."
                  value={urlInput}
                  onChange={(e) => setUrlInput(e.target.value)}
                  className="flex-1 min-w-0 rounded-lg border border-slate-800 bg-slate-950/70 px-3.5 py-2.5 text-xs text-slate-200 placeholder-slate-500 focus:border-blue-500 focus:outline-none focus:ring-1 focus:ring-blue-500 min-h-[42px]"
                />
                <button
                  type="submit"
                  className="rounded-lg bg-slate-800 px-4 py-2.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition-colors min-h-[42px] shrink-0"
                >
                  Import
                </button>
              </form>

              {uploadError && (
                <div className="mt-3 rounded-lg border border-rose-800/60 bg-rose-950/40 px-3 py-2 text-xs text-rose-200 flex items-center gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-400 shrink-0" />
                  <span>{uploadError}</span>
                </div>
              )}
            </div>

            {/* Right: Quick Try Sample Showcase */}
            <div className="lg:col-span-5 space-y-3">
              <div className="flex items-center justify-between text-xs text-slate-400 mb-2">
                <span className="font-semibold text-slate-200 uppercase tracking-wider text-[11px]">Instant Demonstration</span>
                <span>Click to analyze</span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {SAMPLE_IMAGES.map((sample) => (
                  <button
                    key={sample.id}
                    onClick={() => onSelectSample(sample)}
                    className="group relative text-left rounded-xl overflow-hidden border border-slate-800 bg-slate-950/60 p-1.5 transition-all hover:border-blue-500/60 hover:shadow-lg hover:shadow-blue-500/10"
                  >
                    <div className="relative aspect-square w-full rounded-lg overflow-hidden bg-slate-900 mb-2">
                      <img
                        src={sample.thumbnailUrl}
                        alt={sample.title}
                        className="h-full w-full object-cover group-hover:scale-105 transition-transform duration-300"
                        referrerPolicy="no-referrer"
                      />
                      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-transparent to-transparent opacity-80" />
                      <div className="absolute bottom-1.5 left-1.5 right-1.5 text-[10px] font-medium text-white truncate">
                        {sample.title}
                      </div>
                    </div>
                    <div className="px-1 pb-1 flex items-center justify-between text-[10px] text-slate-400">
                      <span>{sample.category.split(' ')[0]}</span>
                      <span className="font-mono text-blue-400">{sample.aspectRatio}</span>
                    </div>
                  </button>
                ))}
              </div>

              <div className="pt-2 text-center">
                <button
                  onClick={() => onNavigate('studio')}
                  className="text-xs text-blue-400 hover:text-blue-300 font-medium inline-flex items-center gap-1"
                >
                  <span>Open Full Studio Workspace</span>
                  <ArrowRight className="h-3 w-3" />
                </button>
              </div>
            </div>

          </div>
        </div>
      </section>

      {/* SECTION B: HOW IT WORKS */}
      <section className="py-20 border-t border-slate-800/60 bg-[#090e1a]/60 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">Process</h2>
          <h3 className="text-3xl font-extrabold text-white">How PromptVision AI Works</h3>
          <p className="mt-3 text-sm text-slate-400">
            A 4-step precision pipeline taking you from any reference photo to a recreation-ready prompt and feedback loop.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 relative">
          
          {/* Step 1 */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 relative">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-blue-600/20 text-blue-400 font-mono font-bold text-sm mb-4">
              01
            </div>
            <h4 className="text-base font-semibold text-white mb-2">Upload Reference</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Upload any JPG, PNG, or WEBP image via drag-and-drop, device picker, clipboard paste, or direct URL.
            </p>
          </div>

          {/* Step 2 */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 relative">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-indigo-600/20 text-indigo-400 font-mono font-bold text-sm mb-4">
              02
            </div>
            <h4 className="text-base font-semibold text-white mb-2">Deep Multi-AI Analysis</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Gemini Vision scans 10 dimensions: subject posture, lighting angles, color hex codes, lens optics, and textures.
            </p>
          </div>

          {/* Step 3 */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 relative">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-violet-600/20 text-violet-400 font-mono font-bold text-sm mb-4">
              03
            </div>
            <h4 className="text-base font-semibold text-white mb-2">Multi-Model Prompts</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Generates tailored prompts formatted for Midjourney flags, FLUX natural language, SDXL positive/negative tokens, and DALL-E.
            </p>
          </div>

          {/* Step 4 */}
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-6 relative">
            <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-cyan-600/20 text-cyan-400 font-mono font-bold text-sm mb-4">
              04
            </div>
            <h4 className="text-base font-semibold text-white mb-2">Compare & Feedback</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Inspect your recreation with our split-slider. Our Difference Engine highlights discrepancies and suggests prompt fixes.
            </p>
          </div>

        </div>
      </section>

      {/* SECTION C: FEATURE SHOWCASE (BENTO GRID) */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">Capabilities</h2>
          <h3 className="text-3xl font-extrabold text-white">Engineered for Creative Professionals</h3>
          <p className="mt-3 text-sm text-slate-400">
            From single-image character portraits to enterprise bulk image normalization.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          
          {/* Feature 1 */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 hover:border-slate-700 transition-colors">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-500/10 text-blue-400 mb-4">
              <FileSearch className="h-5 w-5" />
            </div>
            <h4 className="text-lg font-semibold text-white mb-2">10-Dimensional Deconstruction</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Extracts subjects, backgrounds, rule-of-thirds composition, lighting vectors, camera lens models, and fine micro-textures.
            </p>
          </div>

          {/* Feature 2 */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 hover:border-slate-700 transition-colors">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-indigo-500/10 text-indigo-400 mb-4">
              <Palette className="h-5 w-5" />
            </div>
            <h4 className="text-lg font-semibold text-white mb-2">Color Palette & Harmony Extractor</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Pinpoints dominant, secondary, and accent colors with precise HEX coordinates, grading curves, and warm/cool balance.
            </p>
          </div>

          {/* Feature 3 */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 hover:border-slate-700 transition-colors">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet-500/10 text-violet-400 mb-4">
              <Camera className="h-5 w-5" />
            </div>
            <h4 className="text-lg font-semibold text-white mb-2">Photographic Lens & Optics Simulation</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Detects focal lengths (24mm, 50mm, 85mm macro), f-stops, shutter dynamics, and optical bokeh qualities.
            </p>
          </div>

          {/* Feature 4 */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 hover:border-slate-700 transition-colors">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-cyan-500/10 text-cyan-400 mb-4">
              <SplitSquareVertical className="h-5 w-5" />
            </div>
            <h4 className="text-lg font-semibold text-white mb-2">Visual Split-Slider Comparison</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Side-by-side and interactive before-and-after slider to evaluate prompt recreation accuracy and spot visual divergence.
            </p>
          </div>

          {/* Feature 5 */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 hover:border-slate-700 transition-colors">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 text-emerald-400 mb-4">
              <Layers className="h-5 w-5" />
            </div>
            <h4 className="text-lg font-semibold text-white mb-2">Batch Studio Workflow</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Upload tens of reference images concurrently. Monitor real-time queue processing and bulk-export prompts as CSV or JSON.
            </p>
          </div>

          {/* Feature 6 */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 hover:border-slate-700 transition-colors">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-500/10 text-amber-400 mb-4">
              <Sliders className="h-5 w-5" />
            </div>
            <h4 className="text-lg font-semibold text-white mb-2">Iterative Prompt Refinement Engine</h4>
            <p className="text-xs text-slate-400 leading-relaxed">
              Instruct the AI to deepen rim lighting, lock the original color tone, or adjust style without losing existing fidelity.
            </p>
          </div>

        </div>
      </section>

      {/* SECTION D: SUPPORTED IMAGE CATEGORIES */}
      <section className="py-20 border-t border-slate-800/60 bg-[#090e1a]/40 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">Versatility</h2>
          <h3 className="text-3xl font-extrabold text-white">Supported Image Categories</h3>
          <p className="mt-3 text-sm text-slate-400">
            Tailored visual descriptors engineered across every artistic and commercial genre.
          </p>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-3">
          {categories.map((cat, idx) => (
            <div 
              key={idx}
              className="rounded-xl border border-slate-800/80 bg-slate-900/40 p-3 text-center hover:border-blue-500/40 hover:bg-slate-900/80 transition-colors"
            >
              <div className="text-2xl mb-1.5">{cat.icon}</div>
              <div className="text-xs font-semibold text-slate-200 line-clamp-1">{cat.name}</div>
              <div className="text-[10px] text-slate-500 mt-1">{cat.count}</div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION E: EXAMPLE GALLERY WITH REVERSE-ENGINEERED PROMPTS */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-16">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">Demonstration Showcase</h2>
          <h3 className="text-3xl font-extrabold text-white">Pre-Analyzed Reference Samples</h3>
          <p className="mt-3 text-sm text-slate-400">
            Bundled demonstration samples showcasing structured 10-dimension analysis and Midjourney/FLUX syntax.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
          {SAMPLE_IMAGES.slice(0, 2).map((item, idx) => (
            <div 
              key={item.id}
              className="rounded-2xl border border-slate-800 bg-slate-900/40 overflow-hidden shadow-xl"
            >
              <div className="relative aspect-video w-full overflow-hidden bg-slate-950">
                <img
                  src={item.thumbnailUrl}
                  alt={item.title}
                  className="h-full w-full object-cover"
                  referrerPolicy="no-referrer"
                />
              </div>

              <div className="p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-amber-300">Demonstration Sample · {item.category}</span>
                  <span className="font-mono tabular-nums text-emerald-400">
                    {item.analysis.quality.overallScore}% Rubric Score
                  </span>
                </div>
                <div>
                  <h4 className="text-base font-semibold text-white">{item.title}</h4>
                  <p className="text-xs text-slate-400 mt-1">{item.description}</p>
                </div>

                <div className="rounded-xl border border-slate-800 bg-slate-950/80 p-3.5 space-y-2">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span className="font-semibold text-blue-400">Midjourney v6.1 Optimized Prompt:</span>
                    <button
                      onClick={() => handleCopyPrompt(item.analysis.prompts.midjourney, idx)}
                      className="inline-flex items-center gap-1 text-slate-400 hover:text-white transition-colors"
                    >
                      {copiedIndex === idx ? (
                        <>
                          <Check className="h-3.5 w-3.5 text-emerald-400" />
                          <span className="text-emerald-400">Copied</span>
                        </>
                      ) : (
                        <>
                          <Copy className="h-3.5 w-3.5" />
                          <span>Copy</span>
                        </>
                      )}
                    </button>
                  </div>
                  <p className="text-xs font-mono text-slate-300 leading-relaxed line-clamp-3">
                    {item.analysis.prompts.midjourney}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-2 text-xs">
                  <div className="flex items-center gap-2">
                    <span className="text-slate-400">Palette:</span>
                    <div className="flex items-center gap-1">
                      {item.analysis.color.swatches.map((swatch, sIdx) => (
                        <div
                          key={sIdx}
                          className="h-4 w-4 rounded-full border border-black/40"
                          style={{ backgroundColor: swatch.hex }}
                          title={`${swatch.name} (${swatch.hex})`}
                        />
                      ))}
                    </div>
                  </div>
                  <button
                    onClick={() => onSelectSample(item)}
                    className="inline-flex items-center gap-1 text-blue-400 hover:text-blue-300 font-medium"
                  >
                    <span>Inspect in Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* SECTION F: SUPPORTED AI MODELS */}
      <section className="py-20 border-t border-slate-800/60 bg-[#090e1a]/60 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-14">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">Integrations</h2>
          <h3 className="text-3xl font-extrabold text-white">Supported AI Image Synthesizers</h3>
          <p className="mt-3 text-sm text-slate-400">
            Dedicated syntax engines tailoring parameters, negative tokens, and aspect ratios.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <h4 className="text-base font-semibold text-white mb-1">Midjourney (v6.1 & v7)</h4>
            <p className="text-xs text-slate-400 mb-3">
              Appends accurate aspect ratio flags (`--ar`), stylize weightings (`--s`), and quality arguments.
            </p>
            <div className="text-[11px] font-mono text-blue-400 bg-blue-950/40 border border-blue-900/40 p-2 rounded">
              --ar 16:9 --v 6.1 --stylize 250 --q 2
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <h4 className="text-base font-semibold text-white mb-1">Black Forest Labs FLUX.1</h4>
            <p className="text-xs text-slate-400 mb-3">
              Optimized for FLUX's natural semantic understanding with rich atmospheric sentences.
            </p>
            <div className="text-[11px] font-mono text-indigo-400 bg-indigo-950/40 border border-indigo-900/40 p-2 rounded">
              Descriptive prose flow, 8k commercial grade
            </div>
          </div>

          <div className="rounded-xl border border-slate-800 bg-slate-900/40 p-5">
            <h4 className="text-base font-semibold text-white mb-1">Stable Diffusion 3.5 & SDXL</h4>
            <p className="text-xs text-slate-400 mb-3">
              Generates positive token sequences + tuned negative prompts + CFG/sampler guides.
            </p>
            <div className="text-[11px] font-mono text-violet-400 bg-violet-950/40 border border-violet-900/40 p-2 rounded">
              CFG: 7.0 · Steps: 35 · DPM++ 2M Karras
            </div>
          </div>
        </div>
      </section>

      {/* SECTION G: PRICING PLANS */}
      <section className="py-24 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto" id="pricing">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">Pricing</h2>
          <h3 className="text-3xl font-extrabold text-white">Simple, Transparent Plans</h3>
          <p className="mt-3 text-sm text-slate-400">
            Choose the plan that fits your creative workflow. Upgrade or cancel anytime.
          </p>

          {/* Monthly / Yearly Toggle */}
          <div className="mt-6 inline-flex items-center gap-2 p-1 rounded-xl bg-slate-900 border border-slate-800 text-xs">
            <button
              onClick={() => handleToggleBilling('monthly')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors min-h-[38px] ${
                billingCycle === 'monthly' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              Monthly Billing
            </button>
            <button
              onClick={() => handleToggleBilling('yearly')}
              className={`px-4 py-2 rounded-lg font-medium transition-colors flex items-center gap-1.5 min-h-[38px] ${
                billingCycle === 'yearly' ? 'bg-blue-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              <span>Annual Billing</span>
              <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-950/80 px-1.5 py-0.5 rounded">Save 20%</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          
          {/* Free Tier */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 flex flex-col justify-between">
            <div>
              <h4 className="text-base font-semibold text-white">Free Explorer</h4>
              <p className="text-xs text-slate-400 mt-1">For occasional hobbyists</p>
              <div className="mt-4 mb-6">
                <span className="text-3xl font-extrabold text-white">$0</span>
                <span className="text-xs text-slate-500"> / forever</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>15 Image Analyses / mo</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Quick & Detailed Prompts</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Universal Model Syntax</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => onNavigate('studio')}
              className="mt-8 w-full rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors"
            >
              Try For Free
            </button>
          </div>

          {/* Starter Tier */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 flex flex-col justify-between">
            <div>
              <h4 className="text-base font-semibold text-white">Starter Creator</h4>
              <p className="text-xs text-slate-400 mt-1">For independent artists</p>
              <div className="mt-4 mb-6">
                <span className="text-3xl font-extrabold text-white">
                  {billingCycle === 'yearly' ? '$12' : '$15'}
                </span>
                <span className="text-xs text-slate-500"> / month</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>100 Image Analyses / mo</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>All Prompt Formats & JSON</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Midjourney & FLUX Adapters</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Negative Prompt Generator</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => onNavigate('credits')}
              className="mt-8 w-full rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors min-h-[42px]"
            >
              Select Starter
            </button>
          </div>

          {/* Pro Tier (Popular) */}
          <div className="rounded-2xl border-2 border-blue-500 bg-slate-900/90 p-6 flex flex-col justify-between relative shadow-xl shadow-blue-500/10">
            <div className="absolute -top-3 left-1/2 -translate-x-1/2 px-3 py-0.5 rounded-full bg-gradient-to-r from-blue-600 to-indigo-600 text-[10px] font-bold text-white uppercase tracking-wider">
              Most Popular
            </div>
            <div>
              <h4 className="text-base font-semibold text-white">Professional</h4>
              <p className="text-xs text-slate-400 mt-1">For design agencies & studios</p>
              <div className="mt-4 mb-6">
                <span className="text-3xl font-extrabold text-white">
                  {billingCycle === 'yearly' ? '$28' : '$35'}
                </span>
                <span className="text-xs text-slate-500"> / month</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>500 Image Analyses / mo</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Batch Studio (25 images at once)</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Recreation Split Comparison</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Iterative Refinement Engine</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Prompt Version History</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => onNavigate('credits')}
              className="mt-8 w-full rounded-xl bg-gradient-to-r from-blue-600 to-indigo-600 py-2.5 text-xs font-semibold text-white hover:from-blue-500 hover:to-indigo-500 shadow-md shadow-blue-500/20 transition-all min-h-[42px]"
            >
              Get Started with Pro
            </button>
          </div>

          {/* Business Tier */}
          <div className="rounded-2xl border border-slate-800 bg-slate-900/40 p-6 flex flex-col justify-between">
            <div>
              <h4 className="text-base font-semibold text-white">Enterprise</h4>
              <p className="text-xs text-slate-400 mt-1">For high-throughput teams</p>
              <div className="mt-4 mb-6">
                <span className="text-3xl font-extrabold text-white">
                  {billingCycle === 'yearly' ? '$79' : '$99'}
                </span>
                <span className="text-xs text-slate-500"> / month</span>
              </div>
              <ul className="space-y-2.5 text-xs text-slate-300">
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Priority Credits & Quotas</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>High-Volume Batch Studio</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Dedicated API Access</span>
                </li>
                <li className="flex items-center gap-2">
                  <Check className="h-4 w-4 text-blue-400 shrink-0" />
                  <span>Priority Processing Queues</span>
                </li>
              </ul>
            </div>
            <button
              onClick={() => onNavigate('docs', 'support')}
              className="mt-8 w-full rounded-xl border border-slate-700 bg-slate-800 py-2.5 text-xs font-semibold text-white hover:bg-slate-700 transition-colors min-h-[42px]"
            >
              Contact Sales
            </button>
          </div>

        </div>
      </section>

      {/* SECTION H: FAQ */}
      <section className="py-20 border-t border-slate-800/60 bg-[#090e1a]/40 px-4 sm:px-6 lg:px-8 max-w-4xl mx-auto">
        <div className="text-center max-w-2xl mx-auto mb-12">
          <h2 className="text-xs font-bold uppercase tracking-widest text-blue-400 mb-2">FAQ</h2>
          <h3 className="text-3xl font-extrabold text-white">Frequently Asked Questions</h3>
        </div>

        <div className="space-y-3">
          {faqs.map((faq, idx) => (
            <div
              key={idx}
              className="rounded-xl border border-slate-800/80 bg-slate-900/40 overflow-hidden"
            >
              <button
                onClick={() => setActiveFaq(activeFaq === idx ? null : idx)}
                className="w-full flex items-center justify-between p-4 text-left text-sm font-semibold text-slate-200 hover:text-white transition-colors"
              >
                <span>{faq.q}</span>
                <ChevronDown className={`h-4 w-4 text-slate-400 transition-transform ${activeFaq === idx ? 'rotate-180 text-blue-400' : ''}`} />
              </button>
              {activeFaq === idx && (
                <div className="px-4 pb-4 text-xs text-slate-400 leading-relaxed border-t border-slate-800/40 pt-3">
                  {faq.a}
                </div>
              )}
            </div>
          ))}
        </div>
      </section>

      {/* BOTTOM CTA */}
      <section className="py-20 px-4 sm:px-6 lg:px-8 max-w-5xl mx-auto text-center">
        <div className="rounded-3xl border border-blue-500/30 bg-gradient-to-b from-blue-950/40 to-slate-950 p-8 sm:p-14 relative overflow-hidden shadow-2xl">
          <div className="relative z-10 max-w-2xl mx-auto space-y-4">
            <h3 className="text-3xl sm:text-4xl font-extrabold text-white">
              Ready to Reverse-Engineer Your First Image?
            </h3>
            <p className="text-sm text-slate-300">
              Join thousands of creators using PromptVision AI to decode lighting, camera setups, and styles.
            </p>
            <div className="pt-4 flex flex-wrap items-center justify-center gap-4">
              <button
                onClick={() => onNavigate('studio')}
                className="px-6 py-3 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs shadow-lg shadow-blue-500/30 transition-all inline-flex items-center gap-2"
              >
                <Sparkles className="h-4 w-4" />
                <span>Launch Studio Now</span>
              </button>
              <button
                onClick={() => onNavigate('batch')}
                className="px-6 py-3 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-200 font-semibold text-xs transition-colors"
              >
                Open Batch Studio
              </button>
            </div>
          </div>
        </div>
      </section>

    </div>
  );
};
