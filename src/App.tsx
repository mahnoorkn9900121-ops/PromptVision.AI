import React, { useState, useEffect, Suspense, lazy } from 'react';
import { Navbar } from './components/Navbar';
import { Sidebar } from './components/Sidebar';
import { Footer } from './components/Footer';
import { LandingPage } from './components/LandingPage';
import { StudioView } from './components/StudioView';
import { AuthModal } from './components/AuthModal';
import { ErrorBoundary } from './components/ErrorBoundary';
import { SAMPLE_IMAGES, SampleImageItem } from './data/sampleImages';
import {
  ImageAnalysisResult,
  AnalysisOptions,
  UserProfile,
  ProvidersStatusResponse,
  LibraryItem,
} from './types';
import { apiFetch, getAuthToken, setAuthToken } from './lib/api';
import {
  loadUiPrefs,
  saveUiPrefs,
  recordRecentActivity,
  saveGuestLibraryItem,
  recordGuestHistory,
} from './lib/storage';
import { resolveRouteFromLocation, syncBrowserUrlAndMeta } from './lib/router';

const BatchStudio = lazy(() => import('./components/BatchStudio').then((m) => ({ default: m.BatchStudio })));
const ComparisonWorkspace = lazy(() =>
  import('./components/ComparisonWorkspace').then((m) => ({ default: m.ComparisonWorkspace }))
);
const LibraryView = lazy(() => import('./components/LibraryView').then((m) => ({ default: m.LibraryView })));
const UserDashboard = lazy(() => import('./components/UserDashboard').then((m) => ({ default: m.UserDashboard })));
const AccountSettingsView = lazy(() =>
  import('./components/AccountSettingsView').then((m) => ({ default: m.AccountSettingsView }))
);
const DocumentationView = lazy(() =>
  import('./components/DocumentationView').then((m) => ({ default: m.DocumentationView }))
);
const AdminPanel = lazy(() => import('./components/AdminPanel').then((m) => ({ default: m.AdminPanel })));

export default function App() {
  const initialRoute = resolveRouteFromLocation();

  const [currentView, setCurrentView] = useState<string>(initialRoute.view);
  const [docSection, setDocSection] = useState<string | undefined>(initialRoute.docSection);
  const [currentAnalysis, setCurrentAnalysis] = useState<ImageAnalysisResult | null>(SAMPLE_IMAGES[0].analysis);
  const [isDemoSample, setIsDemoSample] = useState<boolean>(true);
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [analysisError, setAnalysisError] = useState<string | null>(null);

  const [user, setUser] = useState<UserProfile | null>(null);
  const [providerStatus, setProviderStatus] = useState<ProvidersStatusResponse | null>(null);

  const [authModalOpen, setAuthModalOpen] = useState<boolean>(false);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const [sidebarCollapsed, setSidebarCollapsed] = useState<boolean>(() => loadUiPrefs().sidebarCollapsed);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState<boolean>(false);

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 3500);
  };

  const loadProviderStatus = async () => {
    try {
      const res = await apiFetch<ProvidersStatusResponse>('/api/providers/status');
      setProviderStatus(res);
    } catch {
      // ignore initial status fetch errors
    }
  };

  const refreshUser = async () => {
    if (!getAuthToken()) return;
    try {
      const res = await apiFetch<{ user: any }>('/api/auth/me');
      if (res.user) {
        const u = res.user;
        setUser((prev) => ({
          id: u.id,
          name: u.displayName || u.email.split('@')[0],
          email: u.email,
          avatarUrl: u.avatarUrl || '',
          role: u.role === 'admin' ? 'admin' : 'user',
          plan: u.plan || 'free',
          creditsRemaining: u.creditsRemaining ?? 0,
          totalCredits: u.totalCredits ?? 15,
          imagesAnalyzed: u.imagesAnalyzed ?? 0,
          promptsGenerated: u.promptsGenerated ?? 0,
          emailVerified: Boolean(u.emailVerified),
          unreadNotifications: u.unreadNotifications ?? 0,
          bio: u.bio || '',
          preferredLanguage: u.preferredLanguage || 'English',
          preferredModel: u.preferredModel || 'midjourney',
          retentionPolicy: u.retentionPolicy || 'user_controlled',
          joinedDate: prev?.joinedDate || new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
        }));
      }
    } catch {
      // keep current state if refresh temporarily fails
    }
  };

  useEffect(() => {
    loadProviderStatus();
    syncBrowserUrlAndMeta(initialRoute.view, { replace: true, docSection: initialRoute.docSection });

    const onPopState = () => {
      const resolved = resolveRouteFromLocation();
      setCurrentView(resolved.view);
      setDocSection(resolved.docSection);
      syncBrowserUrlAndMeta(resolved.view, { replace: true, docSection: resolved.docSection });
    };

    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const handleNavigate = (view: string, nextDocSection?: string) => {
    if (view === 'admin' && user?.role !== 'admin') {
      showToast('Administrator permissions are required to open Admin Console.');
      if (!user) {
        setAuthMode('signin');
        setAuthModalOpen(true);
      }
      return;
    }

    setCurrentView(view);
    if (view === 'docs') {
      setDocSection(nextDocSection);
    } else if (nextDocSection !== undefined) {
      setDocSection(undefined);
    }
    setMobileSidebarOpen(false);
    syncBrowserUrlAndMeta(view, { docSection: view === 'docs' ? nextDocSection : undefined });

    if (view !== 'pricing') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  const handleToggleSidebarCollapse = () => {
    setSidebarCollapsed((prev) => {
      const next = !prev;
      saveUiPrefs({ sidebarCollapsed: next });
      return next;
    });
  };

  const handleAnalyze = async (payload: {
    imageData?: string;
    imageUrl?: string;
    imageName: string;
    options: AnalysisOptions;
  }) => {
    setAnalysisError(null);
    if (!user) {
      setAnalysisError('Sign in or create a free account to execute live AI image reverse engineering.');
      setAuthMode('signin');
      setAuthModalOpen(true);
      return;
    }

    setIsLoading(true);
    try {
      const result = await apiFetch<ImageAnalysisResult & { creditsRemaining?: number }>('/api/analyze-image', {
        method: 'POST',
        body: JSON.stringify({
          image: payload.imageData,
          imageUrl: payload.imageUrl,
          imageName: payload.imageName,
          options: payload.options,
        }),
      });

      setCurrentAnalysis(result);
      setIsDemoSample(false);
      recordRecentActivity({
        action: `Analyzed (${result.quality.overallScore}%)`,
        title: result.imageName || payload.imageName,
        view: 'studio',
      });
      await refreshUser();
      showToast(`Analysis complete (${result.quality.overallScore}% deterministic score).`);
    } catch (err: any) {
      const msg = err.message || 'Image reverse-engineering failed.';
      setAnalysisError(msg);
      showToast(msg);
    } finally {
      setIsLoading(false);
    }
  };

  const handleRefinePrompt = async (currentPrompt: string, instruction: string): Promise<string | undefined> => {
    if (!user) {
      setAuthMode('signin');
      setAuthModalOpen(true);
      return undefined;
    }
    try {
      const res = await apiFetch<{ refinedPrompt: string }>('/api/refine-prompt', {
        method: 'POST',
        body: JSON.stringify({
          currentPrompt,
          instruction,
          promptId: (currentAnalysis as any)?.promptId,
          context: currentAnalysis ? { subject: currentAnalysis.subject.mainSubject } : undefined,
        }),
      });
      if (res.refinedPrompt) {
        recordRecentActivity({
          action: 'Refined prompt',
          title: currentAnalysis?.imageName || 'Studio prompt',
          view: 'studio',
        });
        showToast('Prompt successfully refined.');
        return res.refinedPrompt;
      }
    } catch (err: any) {
      showToast(err.message || 'Prompt refinement failed.');
    }
    return undefined;
  };

  const handleSaveToLibrary = async (item: ImageAnalysisResult) => {
    const selectedModel = loadUiPrefs().studioOptions.targetModel || 'midjourney';
    const title = item.imageName || item.subject.mainSubject.slice(0, 48);

    if (!user) {
      const guestEntry: LibraryItem = {
        id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title,
        imageUrl: item.imageUrl,
        category: item.subject.category || 'General',
        tags: [item.subject.category, item.style.artisticStyle].filter(Boolean),
        prompts: item.prompts,
        selectedModel,
        favorite: false,
        createdAt: Date.now(),
        qualityScore: item.quality.overallScore,
        versionCount: item.promptVersions?.length || 1,
      };
      saveGuestLibraryItem(guestEntry);
      recordRecentActivity({
        action: 'Saved locally',
        title,
        view: 'library',
      });
      showToast(`Saved "${title}" locally in browser. Sign in to sync across devices.`);
      return;
    }

    try {
      await apiFetch('/api/library', {
        method: 'POST',
        body: JSON.stringify({
          title,
          category: item.subject.category || 'General',
          imageId: (item as any).imageId || undefined,
          resultId: item.id,
          prompts: item.prompts,
          tags: [item.subject.category, item.style.artisticStyle].filter(Boolean),
          qualityScore: item.quality.overallScore,
          selectedModel,
        }),
      });
      recordRecentActivity({
        action: 'Bookmarked to library',
        title,
        view: 'library',
      });
      showToast(`Saved "${title}" to your Prompt Library.`);
    } catch (err: any) {
      showToast(err.message || 'Could not save to library.');
    }
  };

  const handleSelectSample = (sample: SampleImageItem) => {
    setAnalysisError(null);
    setCurrentAnalysis(sample.analysis);
    setIsDemoSample(true);
    recordGuestHistory(sample.analysis);
    recordRecentActivity({
      action: 'Loaded demo sample',
      title: sample.title,
      view: 'studio',
    });
    handleNavigate('studio');
    showToast(`Loaded demonstration sample: ${sample.title}`);
  };

  const handleSelectSampleByIndex = (idx: number) => {
    const sample = SAMPLE_IMAGES[idx] || SAMPLE_IMAGES[0];
    handleSelectSample(sample);
  };

  const handleStartAnalysisFromLanding = (payload: {
    imageData?: string;
    imageUrl?: string;
    imageName: string;
  }) => {
    handleNavigate('studio');
    handleAnalyze({
      ...payload,
      options: loadUiPrefs().studioOptions,
    });
  };

  const handleApplyPromptCorrection = (correction: string) => {
    if (currentAnalysis) {
      const updatedPrompt = `${currentAnalysis.prompts.midjourney}, ${correction}`;
      setCurrentAnalysis({
        ...currentAnalysis,
        prompts: {
          ...currentAnalysis.prompts,
          midjourney: updatedPrompt,
          detailedPrompt: `${currentAnalysis.prompts.detailedPrompt}. ${correction}.`,
        },
      });
      recordRecentActivity({
        action: 'Applied diff correction',
        title: currentAnalysis.imageName,
        view: 'studio',
      });
      showToast('Correction applied to Studio prompt editor.');
    }
  };

  const handleLogout = async () => {
    try {
      if (getAuthToken()) {
        await apiFetch('/api/auth/logout', { method: 'POST' });
      }
    } catch {
      // ignore logout error
    }
    setAuthToken(null);
    setUser(null);
    if (currentView === 'admin') {
      handleNavigate('landing');
    }
    showToast('Signed out of PromptVision AI.');
  };

  const showWorkspaceSidebar = currentView !== 'landing' && currentView !== 'pricing' && currentView !== 'admin';

  return (
    <div className="min-h-screen flex flex-col bg-[#070b14] text-slate-100 font-sans selection:bg-blue-600 selection:text-white">
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-4 right-4 sm:bottom-6 sm:right-6 z-50 flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-900/95 border border-slate-700 text-white text-xs shadow-2xl backdrop-blur-md max-w-[calc(100vw-2rem)]"
        >
          <div className="h-2 w-2 rounded-full bg-blue-400 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      <Navbar
        currentView={currentView}
        onNavigate={(v) => handleNavigate(v)}
        user={user}
        onOpenAuth={(mode) => {
          setAuthMode(mode);
          setAuthModalOpen(true);
        }}
        onLogout={handleLogout}
        showSidebarToggle={showWorkspaceSidebar}
        onOpenMobileSidebar={() => setMobileSidebarOpen(true)}
      />

      <div className="flex flex-1 min-w-0">
        {showWorkspaceSidebar && (
          <Sidebar
            currentView={currentView}
            onNavigate={(v) => handleNavigate(v)}
            user={user}
            collapsed={sidebarCollapsed}
            onToggleCollapse={handleToggleSidebarCollapse}
            mobileOpen={mobileSidebarOpen}
            onCloseMobile={() => setMobileSidebarOpen(false)}
          />
        )}

        <main className="flex-1 min-w-0">
          {(currentView === 'landing' || currentView === 'pricing') && (
            <LandingPage
              onStartAnalysis={handleStartAnalysisFromLanding}
              onSelectSample={handleSelectSample}
              onNavigate={handleNavigate}
              focusSection={currentView === 'pricing' ? 'pricing' : null}
            />
          )}

          {currentView === 'studio' && (
            <StudioView
              currentAnalysis={currentAnalysis}
              isDemoSample={isDemoSample}
              user={user}
              providerStatus={providerStatus}
              analysisError={analysisError}
              onAnalyze={handleAnalyze}
              onRefinePrompt={handleRefinePrompt}
              onSaveToLibrary={handleSaveToLibrary}
              onSelectSample={handleSelectSampleByIndex}
              onNavigateToComparison={(analysis) => {
                setCurrentAnalysis(analysis);
                handleNavigate('comparison');
              }}
              onOpenAuth={() => {
                setAuthMode('signin');
                setAuthModalOpen(true);
              }}
              isLoading={isLoading}
            />
          )}

          <ErrorBoundary onReset={() => handleNavigate('studio')}>
            <Suspense
              fallback={
                <div className="min-h-[60vh] flex items-center justify-center text-xs text-slate-400">
                  Loading workspace module...
                </div>
              }
            >
              {currentView === 'batch' && (
                <BatchStudio
                  user={user}
                  onOpenAuth={() => {
                    setAuthMode('signin');
                    setAuthModalOpen(true);
                  }}
                  onInspectResultInStudio={(result) => {
                    setCurrentAnalysis(result);
                    setIsDemoSample(false);
                    handleNavigate('studio');
                  }}
                />
              )}

              {currentView === 'comparison' && (
                <ComparisonWorkspace
                  currentAnalysis={currentAnalysis}
                  user={user}
                  onOpenAuth={() => {
                    setAuthMode('signin');
                    setAuthModalOpen(true);
                  }}
                  onNavigateToStudio={() => handleNavigate('studio')}
                  onApplyPromptCorrection={handleApplyPromptCorrection}
                />
              )}

              {(currentView === 'library' || currentView === 'favorites' || currentView === 'history') && (
                <LibraryView
                  user={user}
                  initialTab={
                    currentView === 'favorites' ? 'favorites' : currentView === 'history' ? 'history' : 'library'
                  }
                  onOpenAuth={() => {
                    setAuthMode('signin');
                    setAuthModalOpen(true);
                  }}
                  onInspectInStudio={(analysis) => {
                    setCurrentAnalysis(analysis);
                    setIsDemoSample(false);
                    handleNavigate('studio');
                  }}
                />
              )}

              {currentView === 'dashboard' && (
                <UserDashboard
                  user={user}
                  onOpenAuth={() => {
                    setAuthMode('signin');
                    setAuthModalOpen(true);
                  }}
                  onNavigate={(v) => handleNavigate(v)}
                  onOpenAnalysis={(analysis) => {
                    setCurrentAnalysis(analysis);
                    setIsDemoSample(false);
                    handleNavigate('studio');
                  }}
                />
              )}

              {(currentView === 'account' || currentView === 'credits') && (
                <AccountSettingsView
                  user={user}
                  initialSection={currentView === 'credits' ? 'credits' : 'account'}
                  providerStatus={providerStatus}
                  onOpenAuth={() => {
                    setAuthMode('signin');
                    setAuthModalOpen(true);
                  }}
                  onRefreshUser={refreshUser}
                  onAccountDeleted={() => {
                    setAuthToken(null);
                    setUser(null);
                    handleNavigate('landing');
                    showToast('Account and stored image files deleted permanently.');
                  }}
                />
              )}

              {currentView === 'docs' && (
                <DocumentationView
                  user={user}
                  providerStatus={providerStatus}
                  initialSection={docSection}
                  onNavigate={(v) => handleNavigate(v)}
                />
              )}

              {currentView === 'admin' && (
                <AdminPanel user={user} onBackToApp={() => handleNavigate('studio')} />
              )}
            </Suspense>
          </ErrorBoundary>
        </main>
      </div>

      <Footer onNavigate={handleNavigate} />

      <AuthModal
        isOpen={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onLoginSuccess={(loggedInUser) => {
          setUser(loggedInUser);
          setAnalysisError(null);
          refreshUser();
          showToast(`Welcome, ${loggedInUser.name}!`);
        }}
      />
    </div>
  );
}
