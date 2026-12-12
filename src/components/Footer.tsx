import React from 'react';
import { Sparkles, Cpu } from 'lucide-react';

interface FooterProps {
  onNavigate: (view: string, docSection?: string) => void;
}

export const Footer: React.FC<FooterProps> = ({ onNavigate }) => {
  return (
    <footer className="border-t border-slate-800/80 bg-[#060911] text-slate-400 text-xs">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-8 mb-8">
          {/* Col 1: Brand & Tagline */}
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <div className="flex h-7 w-7 items-center justify-center rounded-md bg-gradient-to-tr from-blue-600 to-violet-500 text-white shadow-sm">
                <Sparkles className="h-4 w-4" />
              </div>
              <span className="text-base font-bold text-white tracking-tight">
                Prompt<span className="text-blue-400">Vision</span> AI
              </span>
            </div>
            <p className="text-slate-400 text-xs leading-relaxed">
              Advanced AI image reverse engineering and prompt intelligence platform. See any image. Understand every detail. Recreate its visual style.
            </p>
            <div className="flex items-center gap-2 text-[11px] text-slate-500">
              <Cpu className="h-3.5 w-3.5 text-blue-400 shrink-0" />
              <span>Multi-AI Vision & Prompt Intelligence Engine</span>
            </div>
          </div>

          {/* Col 2: Core Platform */}
          <div>
            <h4 className="text-slate-200 font-semibold mb-3">Platform</h4>
            <ul className="space-y-2">
              <li>
                <button onClick={() => onNavigate('studio')} className="hover:text-white transition-colors py-0.5">
                  Image to Prompt Studio
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('batch')} className="hover:text-white transition-colors py-0.5">
                  Batch Processing Studio
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('comparison')} className="hover:text-white transition-colors py-0.5">
                  Visual Comparison & Feedback
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('library')} className="hover:text-white transition-colors py-0.5">
                  Prompt Library & History
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('pricing')} className="hover:text-white transition-colors py-0.5">
                  Plans & Credit Allocation
                </button>
              </li>
            </ul>
          </div>

          {/* Col 3: Supported AI Models */}
          <div>
            <h4 className="text-slate-200 font-semibold mb-3">Supported Synthesizers</h4>
            <ul className="space-y-2">
              <li>
                <button onClick={() => onNavigate('docs', 'model-guide')} className="hover:text-white transition-colors py-0.5">
                  Midjourney v6.1 & v7
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('docs', 'model-guide')} className="hover:text-white transition-colors py-0.5">
                  FLUX.1 [dev / schnell]
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('docs', 'model-guide')} className="hover:text-white transition-colors py-0.5">
                  Stable Diffusion 3.5 & SDXL
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('docs', 'model-guide')} className="hover:text-white transition-colors py-0.5">
                  DALL-E 3 & Gemini Imagen
                </button>
              </li>
              <li>
                <button onClick={() => onNavigate('docs', 'model-guide')} className="hover:text-white transition-colors py-0.5">
                  Universal Cross-Model Prompts
                </button>
              </li>
            </ul>
          </div>

          {/* Col 4: Trust & Transparency */}
          <div>
            <h4 className="text-slate-200 font-semibold mb-3">Security & Compliance</h4>
            <div className="space-y-2 text-[11px] text-slate-400 leading-relaxed">
              <p>
                Private image storage with zero unauthorized model training on user inputs.
              </p>
              <div className="p-2.5 rounded-lg bg-slate-900/60 border border-slate-800 text-slate-400 text-[11px]">
                <span className="font-semibold text-slate-300">Similarity Policy:</span> AI generative diffusion models interpret prompts probabilistically. Prompts are engineered to maximize visual resemblance, not 100% mathematical pixel cloning.
              </div>
            </div>
          </div>
        </div>

        {/* Bottom Bar */}
        <div className="pt-8 border-t border-slate-800/60 flex flex-col sm:flex-row items-center justify-between gap-4 text-[11px] text-slate-500">
          <p>© {new Date().getFullYear()} PromptVision AI. All rights reserved.</p>
          <div className="flex flex-wrap items-center justify-center gap-4">
            <button onClick={() => onNavigate('docs', 'privacy-terms')} className="hover:text-slate-300 transition-colors py-1">
              Privacy Policy
            </button>
            <span aria-hidden="true">·</span>
            <button onClick={() => onNavigate('docs', 'privacy-terms')} className="hover:text-slate-300 transition-colors py-1">
              Terms of Service
            </button>
            <span aria-hidden="true">·</span>
            <button onClick={() => onNavigate('docs', 'api-docs')} className="hover:text-slate-300 transition-colors py-1">
              API Documentation
            </button>
            <span aria-hidden="true">·</span>
            <button onClick={() => onNavigate('docs', 'support')} className="hover:text-slate-300 transition-colors py-1">
              Contact Support
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
};
