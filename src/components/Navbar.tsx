import React, { useState, useEffect, useRef } from 'react';
import {
  LayoutDashboard,
  Bookmark,
  CreditCard,
  ShieldCheck,
  LogOut,
  Menu,
  X,
  ChevronDown,
  PanelLeft,
  Settings,
} from 'lucide-react';
import { UserProfile } from '../types';

interface NavbarProps {
  currentView: string;
  onNavigate: (view: string) => void;
  user: UserProfile | null;
  onOpenAuth: (mode: 'signin' | 'signup') => void;
  onLogout: () => void;
  onOpenMobileSidebar?: () => void;
  showSidebarToggle?: boolean;
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  onNavigate,
  user,
  onOpenAuth,
  onLogout,
  onOpenMobileSidebar,
  showSidebarToggle,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [userDropdownOpen, setUserDropdownOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setUserDropdownOpen(false);
      }
    };
    const handleEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setUserDropdownOpen(false);
        setMobileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    document.addEventListener('keydown', handleEscape);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      document.removeEventListener('keydown', handleEscape);
    };
  }, []);

  // Strict 4-5 concise single-line nav links
  const navLinks = [
    { id: 'landing', label: 'Home' },
    { id: 'studio', label: 'Studio' },
    { id: 'batch', label: 'Batch' },
    { id: 'comparison', label: 'Compare' },
    { id: 'docs', label: 'Docs' },
  ];

  return (
    <header className="sticky top-0 z-40 w-full border-b border-slate-800/80 bg-[#070b14]/95 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 lg:px-8">
        {/* Zone 1: Brand Wordmark + Optional Mobile Sidebar Drawer Button */}
        <div className="flex items-center gap-2.5 shrink-0">
          {showSidebarToggle && onOpenMobileSidebar && (
            <button
              onClick={onOpenMobileSidebar}
              className="lg:hidden p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 min-h-[44px] min-w-[44px] flex items-center justify-center"
              aria-label="Open workspace sidebar"
            >
              <PanelLeft className="h-5 w-5" />
            </button>
          )}
          <button
            onClick={() => onNavigate('landing')}
            className="text-lg font-bold tracking-tight text-white whitespace-nowrap shrink-0 hover:opacity-90 transition-opacity py-1"
          >
            PromptVision AI
          </button>
        </div>

        {/* Zone 2: Clean Single-Line Nav Links */}
        <nav className="hidden md:flex items-center gap-6 text-sm font-medium" aria-label="Main navigation">
          {navLinks.map((link) => {
            const isActive = currentView === link.id;
            return (
              <button
                key={link.id}
                onClick={() => onNavigate(link.id)}
                className={`whitespace-nowrap shrink-0 transition-colors py-1 ${
                  isActive
                    ? 'text-blue-400 font-semibold border-b-2 border-blue-500'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                {link.label}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 Primary Action / Account Menu */}
        <div className="flex items-center gap-2 sm:gap-3 shrink-0">
          {user ? (
            <div className="relative" ref={dropdownRef}>
              <button
                onClick={() => setUserDropdownOpen((o) => !o)}
                aria-expanded={userDropdownOpen}
                aria-haspopup="menu"
                className="flex items-center gap-2 rounded-lg border border-slate-800 bg-slate-900/90 px-3 py-1.5 text-xs text-slate-200 transition-colors hover:border-slate-700 min-h-[40px]"
              >
                <div className="h-6 w-6 rounded-full bg-blue-600/30 border border-blue-500/40 flex items-center justify-center text-[11px] font-bold text-blue-300 uppercase shrink-0">
                  {user.name.slice(0, 2)}
                </div>
                <span className="hidden sm:inline font-medium max-w-[110px] truncate">{user.name}</span>
                <span className="font-mono tabular-nums text-amber-400">{user.creditsRemaining}c</span>
                <ChevronDown className={`h-3.5 w-3.5 text-slate-400 shrink-0 transition-transform ${userDropdownOpen ? 'rotate-180' : ''}`} />
              </button>

              {userDropdownOpen && (
                <div
                  role="menu"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-800 bg-[#0d1424] p-1.5 shadow-2xl z-50"
                  onClick={() => setUserDropdownOpen(false)}
                >
                  <div className="px-3 py-2 border-b border-slate-800/80">
                    <p className="text-xs font-semibold text-white truncate">{user.name}</p>
                    <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
                    <div className="mt-1 flex items-center justify-between text-[11px]">
                      <span className="text-blue-400 font-medium capitalize">{user.plan} Plan</span>
                      <span className="font-mono tabular-nums text-slate-300">{user.creditsRemaining} credits</span>
                    </div>
                  </div>

                  <div className="py-1">
                    <button
                      onClick={() => onNavigate('dashboard')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white min-h-[38px]"
                    >
                      <LayoutDashboard className="h-4 w-4 text-blue-400" />
                      <span>Dashboard</span>
                    </button>
                    <button
                      onClick={() => onNavigate('library')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white min-h-[38px]"
                    >
                      <Bookmark className="h-4 w-4 text-amber-400" />
                      <span>My Library</span>
                    </button>
                    <button
                      onClick={() => onNavigate('credits')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white min-h-[38px]"
                    >
                      <CreditCard className="h-4 w-4 text-emerald-400" />
                      <span>Credits & Billing</span>
                    </button>
                    <button
                      onClick={() => onNavigate('account')}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-slate-300 hover:bg-slate-800 hover:text-white min-h-[38px]"
                    >
                      <Settings className="h-4 w-4 text-slate-400" />
                      <span>Account Settings</span>
                    </button>
                    {user.role === 'admin' && (
                      <button
                        onClick={() => onNavigate('admin')}
                        className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-purple-300 hover:bg-purple-950/40 min-h-[38px]"
                      >
                        <ShieldCheck className="h-4 w-4 text-purple-400" />
                        <span>Admin Console</span>
                      </button>
                    )}
                  </div>

                  <div className="border-t border-slate-800/80 pt-1">
                    <button
                      onClick={onLogout}
                      className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-xs text-rose-400 hover:bg-rose-950/20 min-h-[38px]"
                    >
                      <LogOut className="h-4 w-4" />
                      <span>Sign Out</span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <button
              onClick={() => onOpenAuth('signin')}
              className="px-4 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-500 rounded-lg transition-colors whitespace-nowrap shrink-0 min-h-[40px]"
            >
              Sign In
            </button>
          )}

          {/* Mobile Menu Toggle */}
          <button
            onClick={() => setMobileMenuOpen((o) => !o)}
            className="md:hidden p-2 text-slate-300 hover:text-white min-h-[44px] min-w-[44px] flex items-center justify-center"
            aria-label="Toggle Menu"
            aria-expanded={mobileMenuOpen}
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Nav Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-b border-slate-800 bg-[#090e1a] px-4 py-3 space-y-1">
          {navLinks.map((link) => (
            <button
              key={link.id}
              onClick={() => {
                onNavigate(link.id);
                setMobileMenuOpen(false);
              }}
              className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
                currentView === link.id
                  ? 'bg-blue-600/20 text-blue-400 font-semibold'
                  : 'text-slate-300 hover:bg-slate-800 hover:text-white'
              }`}
            >
              {link.label}
            </button>
          ))}
          <button
            onClick={() => {
              onNavigate('library');
              setMobileMenuOpen(false);
            }}
            className={`block w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors min-h-[44px] ${
              currentView === 'library'
                ? 'bg-blue-600/20 text-blue-400 font-semibold'
                : 'text-slate-300 hover:bg-slate-800 hover:text-white'
            }`}
          >
            Library
          </button>
          {user ? (
            <div className="border-t border-slate-800/80 pt-2 mt-2 space-y-1">
              <button
                onClick={() => {
                  onNavigate('account');
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm text-slate-300 hover:bg-slate-800 min-h-[44px]"
              >
                Account & Credits
              </button>
              <button
                onClick={() => {
                  onLogout();
                  setMobileMenuOpen(false);
                }}
                className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-rose-400 hover:bg-rose-950/20 min-h-[44px]"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <button
              onClick={() => {
                onOpenAuth('signup');
                setMobileMenuOpen(false);
              }}
              className="block w-full text-left px-3 py-2.5 rounded-lg text-sm font-semibold text-blue-400 hover:bg-slate-800 min-h-[44px]"
            >
              Create Account
            </button>
          )}
        </div>
      )}
    </header>
  );
};
