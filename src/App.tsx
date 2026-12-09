/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import type { AnalysisReport, AppRoute, CoachingSessionRecord } from './shared/types';
import { AppShell } from './client/components/AppShell';
import { AuthModal } from './client/components/AuthModal';
import { ErrorBoundary } from './client/components/ErrorBoundary';
import { AuthProvider, useAuth } from './client/context/AuthContext';
import type { ProcessedImagePayload } from './client/lib/imageUtils';
import { AiCoachPage } from './client/pages/AiCoachPage';
import { DashboardPage } from './client/pages/DashboardPage';
import { LandingPage } from './client/pages/LandingPage';
import { PrivacyPolicyPage, TermsPage } from './client/pages/LegalPages';
import { PoseGalleryPage } from './client/pages/PoseGalleryPage';
import { ProfilePage } from './client/pages/ProfilePage';
import {
  AiDirectorView,
  CameraStudioView,
  LearningHubView,
  PhotoAnalysisView,
} from './client/pages/StudioToolsPages';

function AakshaRouter() {
  const { authReady, isAuthenticated, enterDemoMode } = useAuth();

  const [route, setRoute] = useState<AppRoute>('home');
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalMode, setAuthModalMode] = useState<'login' | 'signup'>('login');
  const [coachGoal, setCoachGoal] = useState<string>('portrait');
  const [coachNotes, setCoachNotes] = useState<string>('');
  const [preloadedFrame, setPreloadedFrame] = useState<ProcessedImagePayload | null>(null);
  const [latestReport, setLatestReport] = useState<AnalysisReport | null>(null);
  const [inspectedSession, setInspectedSession] = useState<CoachingSessionRecord | null>(null);

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#09090B] flex items-center justify-center">
        <div className="w-8 h-8 rounded-full border-2 border-amber-500 border-t-transparent animate-spin" />
      </div>
    );
  }

  const handleOpenAuth = (mode: 'login' | 'signup') => {
    setAuthModalMode(mode);
    setAuthModalOpen(true);
  };

  const handleTryDemo = () => {
    enterDemoMode();
    setRoute('home');
  };

  if (!isAuthenticated) {
    if (route === 'privacy') {
      return <PrivacyPolicyPage onBack={() => setRoute('home')} />;
    }
    if (route === 'terms') {
      return <TermsPage onBack={() => setRoute('home')} />;
    }

    return (
      <>
        <LandingPage
          onOpenAuth={handleOpenAuth}
          onTryDemo={handleTryDemo}
          onNavigateLegal={(legalRoute) => setRoute(legalRoute)}
        />
        <AuthModal
          isOpen={authModalOpen}
          initialMode={authModalMode}
          onClose={() => setAuthModalOpen(false)}
          onSuccess={() => setRoute('home')}
        />
      </>
    );
  }

  const launchGoalInCoach = (goal: string) => {
    setCoachGoal(goal);
    setCoachNotes('');
    setRoute('coach');
  };

  const handleInspectSession = (session: CoachingSessionRecord) => {
    setInspectedSession(session);
    setRoute('analysis');
  };

  const handleCapturedToCoach = (frame: ProcessedImagePayload, goal: string) => {
    setCoachGoal(goal);
    setPreloadedFrame(frame);
    setRoute('coach');
  };

  const handleTryPoseInCoach = (params: {
    goal: string;
    notes: string;
    uploadedFrame?: ProcessedImagePayload | null;
  }) => {
    setCoachGoal(params.goal);
    setCoachNotes(params.notes);
    if (params.uploadedFrame) {
      setPreloadedFrame(params.uploadedFrame);
    }
    setRoute('coach');
  };

  return (
    <AppShell
      currentRoute={route}
      onNavigate={(next) => {
        if (next !== 'analysis') {
          setInspectedSession(null);
        }
        setRoute(next);
      }}
    >
      {route === 'home' && (
        <DashboardPage
          onNavigate={setRoute}
          onStartGoalSession={launchGoalInCoach}
          onInspectSession={handleInspectSession}
        />
      )}
      {route === 'coach' && (
        <AiCoachPage
          initialGoal={coachGoal}
          initialNotes={coachNotes}
          preloadedFrame={preloadedFrame}
          onClearPreloadedFrame={() => setPreloadedFrame(null)}
          onReportGenerated={setLatestReport}
        />
      )}
      {(route === 'pose' || route === 'gallery') && (
        <PoseGalleryPage onTryPoseInCoach={handleTryPoseInCoach} />
      )}
      {route === 'camera' && <CameraStudioView onCapturedToCoach={handleCapturedToCoach} />}
      {route === 'director' && (
        <AiDirectorView latestReport={latestReport} onNavigate={setRoute} />
      )}
      {route === 'analysis' && (
        <PhotoAnalysisView
          selectedSession={inspectedSession}
          onSelectSession={setInspectedSession}
          onNavigate={setRoute}
        />
      )}
      {route === 'learning' && <LearningHubView onLaunchGoal={launchGoalInCoach} />}
      {route === 'profile' && <ProfilePage onNavigate={setRoute} />}
      {route === 'privacy' && <PrivacyPolicyPage onBack={() => setRoute('home')} />}
      {route === 'terms' && <TermsPage onBack={() => setRoute('home')} />}
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <AakshaRouter />
      </AuthProvider>
    </ErrorBoundary>
  );
}
