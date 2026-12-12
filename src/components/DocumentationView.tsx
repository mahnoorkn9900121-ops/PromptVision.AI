import React, { useState, useEffect } from 'react';
import {
  BookOpen,
  UploadCloud,
  Sparkles,
  Cpu,
  Layers,
  HelpCircle,
  Shield,
  Code2,
  FileCheck,
  MessageSquare,
  CheckCircle2,
  AlertTriangle,
  Send,
} from 'lucide-react';
import { ProvidersStatusResponse, UserProfile } from '../types';
import { apiFetch } from '../lib/api';

interface DocumentationViewProps {
  user: UserProfile | null;
  providerStatus: ProvidersStatusResponse | null;
  initialSection?: string;
  onNavigate: (view: string) => void;
}

type DocSection =
  | 'getting-started'
  | 'upload-guide'
  | 'prompt-guide'
  | 'model-guide'
  | 'batch-guide'
  | 'faq'
  | 'admin-docs'
  | 'api-docs'
  | 'privacy-terms'
  | 'support';

const VALID_SECTIONS: DocSection[] = [
  'getting-started',
  'upload-guide',
  'prompt-guide',
  'model-guide',
  'batch-guide',
  'faq',
  'admin-docs',
  'api-docs',
  'privacy-terms',
  'support',
];

export const DocumentationView: React.FC<DocumentationViewProps> = ({
  user,
  providerStatus,
  initialSection,
  onNavigate,
}) => {
  const [section, setSection] = useState<DocSection>(
    initialSection && VALID_SECTIONS.includes(initialSection as DocSection)
      ? (initialSection as DocSection)
      : 'getting-started'
  );
  const [supportEmail, setSupportEmail] = useState(user?.email || '');
  const [supportCategory, setSupportCategory] = useState('support');
  const [supportSubject, setSupportSubject] = useState('');
  const [supportMessage, setSupportMessage] = useState('');
  const [supportSubmitting, setSupportSubmitting] = useState(false);
  const [supportResult, setSupportResult] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    if (initialSection && VALID_SECTIONS.includes(initialSection as DocSection)) {
      setSection(initialSection as DocSection);
    }
  }, [initialSection]);

  useEffect(() => {
    if (user?.email && !supportEmail) {
      setSupportEmail(user.email);
    }
  }, [user]);

  const navItems: Array<{ id: DocSection; label: string; icon: any }> = [
    { id: 'getting-started', label: 'Getting Started', icon: BookOpen },
    { id: 'upload-guide', label: 'Image Upload Guide', icon: UploadCloud },
    { id: 'prompt-guide', label: 'Prompt Generation', icon: Sparkles },
    { id: 'model-guide', label: 'AI Model Adapters', icon: Cpu },
    { id: 'batch-guide', label: 'Batch Processing', icon: Layers },
    { id: 'faq', label: 'FAQ & Troubleshooting', icon: HelpCircle },
    { id: 'admin-docs', label: 'Admin Documentation', icon: Shield },
    { id: 'api-docs', label: 'API Reference', icon: Code2 },
    { id: 'privacy-terms', label: 'Privacy & Terms', icon: FileCheck },
    { id: 'support', label: 'Contact Support', icon: MessageSquare },
  ];

  const handleSupportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSupportSubmitting(true);
    setSupportResult(null);
    try {
      const res = await apiFetch<{ id: string }>('/api/feedback', {
        method: 'POST',
        body: JSON.stringify({
          email: supportEmail,
          category: supportCategory,
          subject: supportSubject,
          message: supportMessage,
        }),
      });
      setSupportResult({
        type: 'ok',
        text: `Support ticket ${res.id} submitted successfully and saved in the platform inbox.`,
      });
      setSupportSubject('');
      setSupportMessage('');
    } catch (err: any) {
      setSupportResult({ type: 'err', text: err.message || 'Failed to submit support message.' });
    } finally {
      setSupportSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070b14] text-slate-100 pb-20 overflow-x-hidden">
      <div className="border-b border-slate-800 bg-[#090e1a]/90 px-4 sm:px-6 lg:px-8 py-6">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold text-white tracking-tight">Documentation, Guides & Support</h1>
            <p className="text-xs text-slate-400 mt-0.5">
              Complete operational guide, API specification, policies, and support desk
            </p>
          </div>
          <button
            onClick={() => onNavigate('studio')}
            className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold min-h-[40px] self-start sm:self-auto"
          >
            Open Studio
          </button>
        </div>
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Sidebar / Mobile Dropdown */}
        <div className="lg:col-span-3">
          <div className="lg:hidden mb-4">
            <select
              value={section}
              onChange={(e) => setSection(e.target.value as DocSection)}
              className="w-full rounded-xl border border-slate-800 bg-[#090e1a] px-3 py-2.5 text-xs text-white min-h-[44px]"
            >
              {navItems.map((item) => (
                <option key={item.id} value={item.id}>
                  {item.label}
                </option>
              ))}
            </select>
          </div>

          <nav className="hidden lg:flex flex-col space-y-1 rounded-2xl border border-slate-800 bg-[#090e1a] p-2.5 sticky top-20">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  onClick={() => setSection(item.id)}
                  className={`flex items-center gap-2.5 px-3 py-2.5 rounded-xl text-xs font-medium text-left transition-colors ${
                    section === item.id
                      ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                      : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Content Pane */}
        <div className="lg:col-span-9 rounded-2xl border border-slate-800 bg-[#090e1a] p-6 sm:p-8 space-y-6 text-xs leading-relaxed text-slate-300">
          {section === 'getting-started' && (
            <div className="space-y-5">
              <h2 className="text-lg font-bold text-white">Getting Started with PromptVision AI</h2>
              <p>
                PromptVision AI analyzes reference photography, artwork, CGI renders, and commercial product shots across 10 structured visual dimensions, synthesizing tailored prompts for Midjourney, FLUX.1, Stable Diffusion 3.5/SDXL, DALL-E 3, and Gemini Imagen.
              </p>

              <div className="rounded-xl border border-slate-800 bg-slate-950 p-4 space-y-3">
                <h3 className="text-sm font-semibold text-white">Live Environment & Provider Status</h3>
                {providerStatus ? (
                  <div className="space-y-2">
                    {Object.entries(providerStatus.providers).map(([key, info]) => (
                      <div key={key} className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 p-2.5 rounded-lg bg-slate-900/70 border border-slate-800">
                        <div>
                          <span className="font-semibold uppercase text-white">{key}</span>
                          <p className="text-[11px] text-slate-400">{info.message}</p>
                        </div>
                        <span
                          className={`font-mono text-[11px] font-semibold shrink-0 ${
                            info.configured ? 'text-emerald-400' : 'text-amber-400'
                          }`}
                        >
                          {info.configured ? 'Connected' : `Set ${info.envVar}`}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-slate-400">Checking provider connection status...</p>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="text-sm font-semibold text-white">Required & Optional Environment Variables</h3>
                <ul className="list-disc pl-5 space-y-1.5 text-slate-300">
                  <li>
                    <code className="text-blue-300 font-mono">GEMINI_API_KEY</code> (Required for live AI): Enables real image reverse engineering, prompt refinement, and image-to-image comparison. Configure in AI Studio Secrets or <code className="font-mono">.env</code>.
                  </li>
                  <li>
                    <code className="text-blue-300 font-mono">ADMIN_BOOTSTRAP_PASSCODE</code> (Optional): Controls claiming administrator access once a primary admin exists. On a fresh database with zero admins, the first administrator can be claimed atomically from Sign In &rarr; Claim Admin.
                  </li>
                  <li>
                    <code className="text-blue-300 font-mono">STRIPE_SECRET_KEY</code> (Optional): Enables real Stripe Checkout billing. Without it, paid upgrades honestly report unconfigured status instead of faking charges.
                  </li>
                  <li>
                    <code className="text-blue-300 font-mono">SMTP_HOST</code> (Optional): Enables outbound verification and password-reset emails instead of local preview tokens.
                  </li>
                </ul>
              </div>
            </div>
          )}

          {section === 'upload-guide' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Image Upload & Validation Guide</h2>
              <p>
                Every image uploaded to PromptVision AI undergoes server-side magic-byte inspection before storage or AI inference. File extensions alone are never trusted.
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>Supported Formats:</strong> JPEG (<code className="font-mono">FF D8 FF</code>), PNG (<code className="font-mono">89 50 4E 47</code>), and WEBP (<code className="font-mono">RIFF....WEBP</code>).</li>
                <li><strong>Maximum Size:</strong> 25 MB default limit (configurable by administrators in Platform Settings).</li>
                <li><strong>Input Methods:</strong> Drag-and-drop, file browser, mobile device camera capture, clipboard paste (<code className="font-mono">Ctrl+V</code>), or SSRF-protected direct image URL import.</li>
                <li><strong>Original File Integrity:</strong> Uploaded images are stored untouched under private user-scoped storage and streamed via authenticated endpoints. View-level zoom, rotation, and crop previews in Studio do not destructively alter your stored source file.</li>
              </ul>
            </div>
          )}

          {section === 'prompt-guide' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Prompt Generation & Quality Evaluation Guide</h2>
              <p>
                After analyzing an image, the Vision engine outputs structured JSON covering 10 dimensions: Subject, Background, Composition, Color Swatches (HEX), Lighting Vectors, Camera Optics, Textures, Style, OCR Typography, and Micro-Details.
              </p>
              <h3 className="text-sm font-semibold text-white pt-2">Deterministic Quality Rubric</h3>
              <p>
                Quality scores are calculated deterministically on the server from extracted field completeness, verified HEX color codes, optical parameters, and prompt length/structure—never random numbers. The rubric clearly highlights missing or uncertain observations so you can refine them manually or via AI Prompt Refinement.
              </p>
              <h3 className="text-sm font-semibold text-white pt-2">Probabilistic Similarity Policy</h3>
              <p>
                Diffusion models interpret prompts probabilistically. No prompt can mathematically guarantee a 100% pixel-identical clone across third-party generators. Use the <strong>Visual Comparison Workspace</strong> to upload your generated image next to the original reference and get targeted corrective modifiers.
              </p>
            </div>
          )}

          {section === 'model-guide' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">AI Model Syntax Adapters</h2>
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">Midjourney (v6.1 & v7)</h4>
                  <p className="text-slate-400 mt-1">Appends detected aspect ratio (<code className="font-mono">--ar</code>), stylization (<code className="font-mono">--s</code>), and version flags alongside concise camera/lighting clauses.</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">FLUX.1 [dev / schnell]</h4>
                  <p className="text-slate-400 mt-1">Formats richly connected natural prose without weighted parenthetical tokens or negative keyword clutter.</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">Stable Diffusion 3.5 & SDXL</h4>
                  <p className="text-slate-400 mt-1">Produces comma-separated positive tag weights, calibrated negative prompts, plus recommended CFG scale, sampling steps, and sampler names.</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">DALL-E 3 & Gemini Imagen</h4>
                  <p className="text-slate-400 mt-1">Emphasizes compositional hierarchy, foreground/midground/background layering, and accurate OCR typography placement.</p>
                </div>
              </div>
            </div>
          )}

          {section === 'batch-guide' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Batch Processing Studio Guide</h2>
              <p>
                The Batch Studio enqueues multi-image jobs into a non-blocking server worker queue so large batches never freeze the UI or time out an HTTP request.
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li>Select multiple files, choose your target synthesizer, and click <strong>Start Server Batch</strong>.</li>
                <li>Progress updates live every 2 seconds while items are queued or processing.</li>
                <li>Cancel an in-flight job anytime, or click <strong>Retry</strong> on any individual failed item without re-uploading the whole batch.</li>
                <li>Export completed batches cleanly as <strong>TXT</strong>, <strong>JSON</strong>, or <strong>CSV</strong> manifests.</li>
              </ul>
            </div>
          )}

          {section === 'faq' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Frequently Asked Questions & Troubleshooting</h2>
              <div className="space-y-3">
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">Why do I see "GEMINI_API_KEY is not configured" (HTTP 503)?</h4>
                  <p className="text-slate-400 mt-1">PromptVision AI never substitutes fake or mock AI outputs. Set a valid <code className="font-mono">GEMINI_API_KEY</code> in the environment Secrets panel and restart or refresh to run live analysis. Meanwhile, demonstration samples remain viewable in read-only demo mode.</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">Why did I receive an Insufficient Credits (HTTP 402) error?</h4>
                  <p className="text-slate-400 mt-1">New accounts receive 15 credits. Check your ledger in Usage & Credits. Administrators can adjust user balances in the Admin Console.</p>
                </div>
                <div className="p-4 rounded-xl bg-slate-950 border border-slate-800">
                  <h4 className="font-semibold text-white">Why was my URL import rejected?</h4>
                  <p className="text-slate-400 mt-1">For SSRF protection, the server blocks private/loopback IP ranges (<code className="font-mono">localhost</code>, <code className="font-mono">127.0.0.1</code>, <code className="font-mono">10.x</code>, <code className="font-mono">192.168.x</code>) and verifies the fetched binary starts with valid JPEG, PNG, or WEBP magic bytes.</p>
                </div>
              </div>
            </div>
          )}

          {section === 'admin-docs' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Administrator Documentation</h2>
              <p>
                Administrator privileges are isolated behind strict server-side role verification (<code className="font-mono">requireAdmin</code>). Standard user accounts receive HTTP 403 on all <code className="font-mono">/api/admin/*</code> routes.
              </p>
              <ul className="list-disc pl-5 space-y-2">
                <li><strong>First-Run Bootstrap:</strong> Open Sign In &rarr; Claim Admin to promote or create the initial administrator account when no admin exists yet (or provide <code className="font-mono">ADMIN_BOOTSTRAP_PASSCODE</code>).</li>
                <li><strong>User Controls:</strong> Search accounts, suspend/reactivate abusive users, toggle roles, or grant/deduct credit adjustments with logged audit reasons.</li>
                <li><strong>Model Management:</strong> Enable/disable database-backed vision adapters or switch which Gemini vision model runs as primary.</li>
                <li><strong>Audit Trail:</strong> Every admin mutation writes an immutable entry to <code className="font-mono">admin_audit_logs</code>.</li>
              </ul>
            </div>
          )}

          {section === 'api-docs' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Developer REST API Reference</h2>
              <p>
                Authenticated requests pass <code className="font-mono text-blue-300">Authorization: Bearer &lt;token&gt;</code>. All payloads return JSON with structured error codes (<code className="font-mono">400, 401, 402, 403, 404, 429, 503</code>).
              </p>
              <div className="space-y-2 font-mono text-[11px]">
                {[
                  ['GET', '/api/health', 'Database & provider health diagnostics'],
                  ['GET', '/api/providers/status', 'Gemini, Stripe, SMTP configuration & model catalog'],
                  ['POST', '/api/auth/signup | /api/auth/login', 'Create account or authenticate session'],
                  ['POST', '/api/images/upload', 'Validate magic bytes & store private user image'],
                  ['GET', '/api/images/:id', 'Stream owner-isolated private image binary'],
                  ['POST', '/api/analyze-image', 'Execute 10-dimension Gemini vision reverse engineering'],
                  ['POST', '/api/refine-prompt', 'Iteratively modify prompt & append version history'],
                  ['POST', '/api/compare-images', 'Analyze visual delta between reference & recreation'],
                  ['POST / GET', '/api/batch/jobs', 'Enqueue background batch or poll job/item progress'],
                  ['GET / POST', '/api/library', 'Paginated saved prompts & collections'],
                  ['GET', '/api/history', 'Paginated analysis history'],
                  ['POST', '/api/feedback', 'Submit support or bug ticket'],
                ].map(([method, path, desc], i) => (
                  <div key={i} className="p-3 rounded-xl bg-slate-950 border border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div>
                      <span className="text-blue-400 font-bold mr-2">{method}</span>
                      <span className="text-white">{path}</span>
                    </div>
                    <span className="text-slate-400 font-sans">{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {section === 'privacy-terms' && (
            <div className="space-y-4">
              <h2 className="text-lg font-bold text-white">Privacy Policy & Terms of Service</h2>
              <h3 className="text-sm font-semibold text-white">Data Isolation & Retention</h3>
              <p>
                All uploaded images are scoped strictly to the owning account ID. Other authenticated users and unauthenticated clients receive HTTP 401/403 when attempting to read another user's assets. You can update your retention policy or permanently delete your account—including all database records and image files on disk—at any time from Account Settings.
              </p>
              <h3 className="text-sm font-semibold text-white pt-2">Terms of Acceptable Use</h3>
              <p>
                Users retain responsibility for ensuring they hold rights to analyze reference images uploaded to the platform. PromptVision AI provides reverse-engineered stylistic and structural descriptors without guaranteeing exact replication across external generative systems.
              </p>
            </div>
          )}

          {section === 'support' && (
            <div className="space-y-5 max-w-xl">
              <div>
                <h2 className="text-lg font-bold text-white">Contact Support</h2>
                <p className="text-slate-400 mt-1">
                  Submit a support request, bug report, or enterprise inquiry directly into the platform support queue.
                </p>
              </div>

              {supportResult && (
                <div
                  className={`rounded-xl border p-3.5 flex items-center gap-2 text-xs ${
                    supportResult.type === 'ok'
                      ? 'border-emerald-800 bg-emerald-950/40 text-emerald-300'
                      : 'border-rose-800 bg-rose-950/40 text-rose-300'
                  }`}
                >
                  {supportResult.type === 'ok' ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                  ) : (
                    <AlertTriangle className="h-4 w-4 shrink-0" />
                  )}
                  <span>{supportResult.text}</span>
                </div>
              )}

              <form onSubmit={handleSupportSubmit} className="space-y-4">
                <div>
                  <label className="text-slate-300 font-medium block mb-1">Contact Email</label>
                  <input
                    type="email"
                    required
                    value={supportEmail}
                    onChange={(e) => setSupportEmail(e.target.value)}
                    placeholder="you@company.com"
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-slate-200 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-medium block mb-1">Category</label>
                  <select
                    value={supportCategory}
                    onChange={(e) => setSupportCategory(e.target.value)}
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-slate-200 min-h-[42px]"
                  >
                    <option value="support">Technical Support</option>
                    <option value="billing">Billing & Credits</option>
                    <option value="bug">Bug Report</option>
                    <option value="enterprise">Enterprise Plan Inquiry</option>
                  </select>
                </div>
                <div>
                  <label className="text-slate-300 font-medium block mb-1">Subject</label>
                  <input
                    type="text"
                    required
                    value={supportSubject}
                    onChange={(e) => setSupportSubject(e.target.value)}
                    placeholder="Brief summary of your question..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 px-3 py-2.5 text-slate-200 min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="text-slate-300 font-medium block mb-1">Message</label>
                  <textarea
                    required
                    rows={5}
                    value={supportMessage}
                    onChange={(e) => setSupportMessage(e.target.value)}
                    placeholder="Include any error codes, model targets, or steps to reproduce..."
                    className="w-full rounded-xl border border-slate-800 bg-slate-950 p-3 text-slate-200"
                  />
                </div>
                <button
                  type="submit"
                  disabled={supportSubmitting}
                  className="px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-500 text-white font-semibold text-xs inline-flex items-center gap-2 min-h-[44px] disabled:opacity-50"
                >
                  <Send className="h-4 w-4" />
                  <span>{supportSubmitting ? 'Submitting...' : 'Submit Support Request'}</span>
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
