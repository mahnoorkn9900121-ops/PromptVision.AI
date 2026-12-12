import React from 'react';
import {
  LayoutDashboard,
  Sparkles,
  Layers,
  Bookmark,
  Star,
  History,
  SplitSquareVertical,
  Coins,
  Settings,
  BookOpen,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  X,
} from 'lucide-react';
import { UserProfile } from '../types';

interface SidebarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  user: UserProfile | null;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  currentView,
  onNavigate,
  user,
  collapsed,
  onToggleCollapse,
  mobileOpen,
  onCloseMobile,
}) => {
  const workspaceLinks = [
    { id: 'dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { id: 'studio', label: 'Image to Prompt', icon: Sparkles },
    { id: 'batch', label: 'Batch Studio', icon: Layers },
    { id: 'comparison', label: 'Image Comparisons', icon: SplitSquareVertical },
    { id: 'library', label: 'My Library', icon: Bookmark },
    { id: 'favorites', label: 'Favorites', icon: Star },
    { id: 'history', label: 'Prompt History', icon: History },
  ];

  const accountLinks = [
    { id: 'credits', label: 'Usage & Credits', icon: Coins },
    { id: 'account', label: 'Account Settings', icon: Settings },
    { id: 'docs', label: 'Docs & Support', icon: BookOpen },
  ];

  const handleSelect = (id: string) => {
    onNavigate(id);
    onCloseMobile();
  };

  const renderContent = (isMobileDrawer: boolean) => (
    <div className="flex h-full flex-col justify-between py-4 px-3">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          {(!collapsed || isMobileDrawer) && (
            <span className="text-xs font-semibold text-slate-400">Workspace</span>
          )}
          {isMobileDrawer ? (
            <button
              onClick={onCloseMobile}
              className="p-2 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label="Close navigation menu"
            >
              <X className="h-4 w-4" />
            </button>
          ) : (
            <button
              onClick={onToggleCollapse}
              className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
              aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            >
              {collapsed ? <ChevronRight className="h-4 w-4" /> : <ChevronLeft className="h-4 w-4" />}
            </button>
          )}
        </div>

        <nav className="space-y-1">
          {workspaceLinks.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={collapsed && !isMobileDrawer ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`} />
                {(!collapsed || isMobileDrawer) && <span>{item.label}</span>}
              </button>
            );
          })}
        </nav>

        <div className="border-t border-slate-800/80 pt-4 space-y-1">
          {(!collapsed || isMobileDrawer) && (
            <span className="px-3 text-xs font-semibold text-slate-500 block mb-2">Account & Help</span>
          )}
          {accountLinks.map((item) => {
            const Icon = item.icon;
            const active = currentView === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleSelect(item.id)}
                title={collapsed && !isMobileDrawer ? item.label : undefined}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-blue-600/20 text-blue-300 border border-blue-500/30'
                    : 'text-slate-300 hover:bg-slate-800/70 hover:text-white'
                }`}
              >
                <Icon className={`h-4 w-4 shrink-0 ${active ? 'text-blue-400' : 'text-slate-400'}`} />
                {(!collapsed || isMobileDrawer) && <span>{item.label}</span>}
              </button>
            );
          })}
        </div>

        {user?.role === 'admin' && (
          <div className="border-t border-slate-800/80 pt-4">
            <button
              onClick={() => handleSelect('admin')}
              title={collapsed && !isMobileDrawer ? 'Admin Console' : undefined}
              className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap ${
                currentView === 'admin'
                  ? 'bg-purple-600/20 text-purple-200 border border-purple-500/40'
                  : 'text-purple-300 hover:bg-purple-950/40 hover:text-purple-100'
              }`}
            >
              <ShieldCheck className="h-4 w-4 shrink-0 text-purple-400" />
              {(!collapsed || isMobileDrawer) && <span>Admin Console</span>}
            </button>
          </div>
        )}
      </div>

      {(!collapsed || isMobileDrawer) && user && (
        <div className="rounded-xl border border-slate-800 bg-slate-900/60 p-3 text-xs space-y-1.5">
          <div className="flex items-center justify-between text-slate-400">
            <span className="capitalize">{user.plan} Plan</span>
            <span className="font-mono tabular-nums text-amber-400">{user.creditsRemaining} cr</span>
          </div>
          <div className="h-1.5 w-full rounded-full bg-slate-950 overflow-hidden">
            <div
              className="h-full bg-blue-500 rounded-full"
              style={{ width: `${Math.min(100, Math.round((user.creditsRemaining / Math.max(1, user.totalCredits)) * 100))}%` }}
            />
          </div>
        </div>
      )}
    </div>
  );

  return (
    <>
      {/* Desktop / Laptop Collapsible Sidebar */}
      <aside
        className={`hidden lg:block shrink-0 border-r border-slate-800/80 bg-[#080d18] transition-all duration-200 ${
          collapsed ? 'w-[72px]' : 'w-60'
        }`}
      >
        <div className="sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto">
          {renderContent(false)}
        </div>
      </aside>

      {/* Mobile / Tablet Slide-Over Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70 backdrop-blur-sm" onClick={onCloseMobile} />
          <aside className="relative z-10 w-68 max-w-[80vw] h-full bg-[#080d18] border-r border-slate-800 overflow-y-auto">
            {renderContent(true)}
          </aside>
        </div>
      )}
    </>
  );
};
