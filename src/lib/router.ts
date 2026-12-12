export type AppView =
  | 'landing'
  | 'studio'
  | 'batch'
  | 'comparison'
  | 'library'
  | 'favorites'
  | 'history'
  | 'dashboard'
  | 'credits'
  | 'account'
  | 'docs'
  | 'pricing'
  | 'admin';

export interface RouteMeta {
  view: AppView;
  path: string;
  title: string;
  description: string;
}

const ROUTES: RouteMeta[] = [
  {
    view: 'landing',
    path: '/',
    title: 'PromptVision AI - Advanced Image Reverse Engineering & Prompt Intelligence',
    description:
      'Analyze any image across 10 visual dimensions and craft model-optimized prompts for Midjourney, FLUX.1, SDXL, and DALL-E 3.',
  },
  {
    view: 'studio',
    path: '/studio',
    title: 'Reverse-Engineering Studio | PromptVision AI',
    description:
      '10-dimensional image decomposition, deterministic prompt quality rubric, and iterative multi-model prompt refinement.',
  },
  {
    view: 'batch',
    path: '/batch',
    title: 'Batch Processing Studio | PromptVision AI',
    description:
      'Queue multiple reference images for background analysis with live progress tracking and TXT, JSON, or CSV export.',
  },
  {
    view: 'comparison',
    path: '/compare',
    title: 'Recreation Comparison Workspace | PromptVision AI',
    description:
      'Compare reference images against recreated outputs using an interactive split slider and corrective prompt insights.',
  },
  {
    view: 'library',
    path: '/library',
    title: 'Prompt Library | PromptVision AI',
    description: 'Search, organize, rename, and inspect saved reverse-engineered prompt collections.',
  },
  {
    view: 'favorites',
    path: '/favorites',
    title: 'Favorite Prompts | PromptVision AI',
    description: 'Quick access to your starred and highest-performing prompt templates.',
  },
  {
    view: 'history',
    path: '/history',
    title: 'Analysis History | PromptVision AI',
    description: 'Chronological audit trail of analyzed images, latency metrics, and extracted prompt outputs.',
  },
  {
    view: 'dashboard',
    path: '/dashboard',
    title: 'Creator Dashboard | PromptVision AI',
    description: 'Track analyzed image counts, credit usage, and recent workspace activity.',
  },
  {
    view: 'credits',
    path: '/credits',
    title: 'Credits & Billing | PromptVision AI',
    description: 'Inspect your credit balance, transaction ledger, and subscription plans.',
  },
  {
    view: 'account',
    path: '/account',
    title: 'Account & Privacy Settings | PromptVision AI',
    description: 'Manage profile preferences, data retention policies, notifications, and account security.',
  },
  {
    view: 'docs',
    path: '/docs',
    title: 'Documentation & Support | PromptVision AI',
    description: 'User guides, model syntax specs, API documentation, privacy policy, terms, and support.',
  },
  {
    view: 'pricing',
    path: '/pricing',
    title: 'Plans & Pricing | PromptVision AI',
    description: 'Transparent plans for hobbyists, creators, design studios, and enterprise teams.',
  },
  {
    view: 'admin',
    path: '/admin',
    title: 'Administration Console | PromptVision AI',
    description: 'Role-protected platform analytics, user management, model toggles, and audit logs.',
  },
];

export function resolveRouteFromLocation(): { view: AppView; docSection?: string } {
  if (typeof window === 'undefined') return { view: 'landing' };
  const pathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const params = new URLSearchParams(window.location.search);
  const docSection = params.get('section') || undefined;
  const matched = ROUTES.find((r) => r.path === pathname);
  return { view: matched ? matched.view : 'landing', docSection };
}

export function getRouteMeta(view: string): RouteMeta {
  return ROUTES.find((r) => r.view === view) || ROUTES[0];
}

export function syncBrowserUrlAndMeta(view: string, opts?: { replace?: boolean; docSection?: string }): void {
  if (typeof window === 'undefined') return;
  const meta = getRouteMeta(view);
  const nextUrl = opts?.docSection && meta.view === 'docs' ? `${meta.path}?section=${encodeURIComponent(opts.docSection)}` : meta.path;

  if (window.location.pathname + window.location.search !== nextUrl) {
    if (opts?.replace) {
      window.history.replaceState({ view: meta.view }, '', nextUrl);
    } else {
      window.history.pushState({ view: meta.view }, '', nextUrl);
    }
  }

  document.title = meta.title;
  const descTag = document.querySelector('meta[name="description"]');
  if (descTag) {
    descTag.setAttribute('content', meta.description);
  }
}
