import React from 'react';
import {
  Aperture,
  BookOpen,
  Camera,
  Clapperboard,
  Home,
  Image as ImageIcon,
  LogOut,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import type { AppRoute } from '../../shared/types';
import { useAuth } from '../context/AuthContext';

interface AppShellProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

const NAV_ITEMS: { id: AppRoute; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'home', label: 'Home', icon: Home },
  { id: 'coach', label: 'AI Coach', icon: Sparkles },
  { id: 'pose', label: 'Pose Studio', icon: Users },
  { id: 'camera', label: 'Camera Studio', icon: Camera },
  { id: 'director', label: 'AI Director', icon: Clapperboard },
  { id: 'analysis', label: 'Photo Analysis', icon: ImageIcon },
  { id: 'learning', label: 'Learning Hub', icon: BookOpen },
  { id: 'profile', label: 'My Profile', icon: User },
];

export function AppShell({ currentRoute, onNavigate, children }: AppShellProps) {
  const { isDemoSession, aiAvailable, profile, logout } = useAuth();
  const showDemoBanner = isDemoSession || !aiAvailable;

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col lg:flex-row">
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:flex-col lg:border-r lg:border-zinc-800/80 bg-[#0D0D10] min-h-screen sticky top-0 max-h-screen">
        <div className="px-6 py-5 border-b border-zinc-800/80">
          <button
            type="button"
            onClick={() => onNavigate('home')}
            className="flex items-center gap-2.5 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-amber-500 rounded-md"
          >
            <Aperture className="w-5 h-5 text-amber-400 shrink-0" />
            <span className="text-lg font-bold tracking-tight text-zinc-100 whitespace-nowrap">
              AAKSHA
            </span>
          </button>
        </div>

        <nav aria-label="Studio navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active =
              currentRoute === item.id || (item.id === 'pose' && currentRoute === 'gallery');
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-amber-500/15 text-amber-300 border border-amber-500/30'
                    : 'text-zinc-400 hover:text-zinc-100 hover:bg-zinc-900/80 border border-transparent'
                }`}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <div className="p-4 border-t border-zinc-800/80 space-y-3">
          <div className="text-xs text-zinc-400 truncate">
            {profile?.displayName || 'Studio Member'}
          </div>
          <div className="flex items-center justify-between gap-2 text-xs">
            <button
              type="button"
              onClick={() => onNavigate('privacy')}
              className="text-zinc-500 hover:text-zinc-200 transition-colors"
            >
              Privacy
            </button>
            <button
              type="button"
              onClick={() => onNavigate('terms')}
              className="text-zinc-500 hover:text-zinc-200 transition-colors"
            >
              Terms
            </button>
            <button
              type="button"
              onClick={() => void logout()}
              className="inline-flex items-center gap-1 text-zinc-400 hover:text-zinc-100 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0 pb-20 lg:pb-0">
        {showDemoBanner && (
          <div className="bg-amber-500/10 border-b border-amber-500/25 px-4 sm:px-8 py-2.5 text-xs text-amber-200 flex flex-wrap items-center justify-between gap-2">
            <span>
              <strong>DEMO MODE:</strong> Demo data – not a real AI analysis.
              {!aiAvailable
                ? ' Configure GEMINI_API_KEY in server secrets for live Gemini vision coaching.'
                : ' Sign in with Google or Email to unlock live Gemini AI coaching and Google Drive photo import.'}
            </span>
          </div>
        )}

        <main className="flex-1 px-4 sm:px-8 py-6 sm:py-8 max-w-6xl w-full mx-auto">
          {children}
        </main>
      </div>

      <nav
        aria-label="Mobile navigation"
        className="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-[#0D0D10]/95 backdrop-blur border-t border-zinc-800 flex items-center overflow-x-auto px-2 py-1.5 gap-1"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active =
            currentRoute === item.id || (item.id === 'pose' && currentRoute === 'gallery');
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`flex flex-col items-center justify-center min-w-[68px] px-2 py-1.5 rounded-lg text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                active ? 'text-amber-400 bg-amber-500/10' : 'text-zinc-400 hover:text-zinc-200'
              }`}
            >
              <Icon className="w-4 h-4 mb-0.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
