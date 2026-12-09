import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import {
  createUserWithEmailAndPassword,
  deleteUser,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import type {
  CoachingSessionRecord,
  PoseCollectionRecord,
  PrivateAccountRecord,
  SavedPoseRecord,
  UserProfileRecord,
} from '../../shared/types';
import {
  auth,
  clearGoogleAccessToken,
  getGoogleAccessToken,
  googleProvider,
  setGoogleAccessToken,
} from '../lib/firebase';
import { fetchServerStatus } from '../services/analyzeService';
import {
  createUserPoseCollection,
  deleteAllFirestoreUserData,
  deleteUserPoseCollection,
  deleteUserSavedPose,
  deleteUserSession,
  ensureUserDocuments,
  listPoseCollections,
  listSavedPoses,
  listUserSessions,
  recordUserAiConsent,
  saveUserPose,
  saveUserSession,
  updateCompletedChallenges,
  updateUserProfilePreferences,
  updateUserSavedPose,
} from '../services/firestoreService';

const DEMO_PROFILE: UserProfileRecord = {
  uid: 'demo-judge',
  displayName: 'Guest Director (Demo)',
  preferredStyles: ['Editorial', 'Cinematic'],
  photographyInterests: ['portrait', 'group', 'street'],
  completedChallenges: ['rule-of-thirds-window'],
  sessionsCount: 1,
  saveHistoryOptIn: true,
};

const DEMO_PRIVATE: PrivateAccountRecord = {
  uid: 'demo-judge',
  email: 'demo@aaksha.local',
  aiConsentGranted: false,
  aiConsentTimestamp: '',
};

interface AuthContextValue {
  authReady: boolean;
  firebaseUser: User | null;
  isDemoSession: boolean;
  isAuthenticated: boolean;
  aiAvailable: boolean;
  googleDriveConnected: boolean;
  googleDriveToken: string | null;
  profile: UserProfileRecord | null;
  privateAccount: PrivateAccountRecord | null;
  sessions: CoachingSessionRecord[];
  savedPoses: SavedPoseRecord[];
  poseCollections: PoseCollectionRecord[];
  loadingData: boolean;
  authError: string | null;
  clearAuthError: () => void;
  signInWithGoogle: () => Promise<boolean>;
  connectGoogleDrive: () => Promise<string | null>;
  disconnectGoogleDrive: () => void;
  signInWithEmail: (email: string, password: string) => Promise<boolean>;
  signUpWithEmail: (email: string, password: string, displayName: string) => Promise<boolean>;
  enterDemoMode: () => void;
  logout: () => Promise<void>;
  grantAiConsent: () => Promise<void>;
  persistSession: (
    session: Omit<CoachingSessionRecord, 'id' | 'uid' | 'createdAtIso'>,
  ) => Promise<CoachingSessionRecord | null>;
  removeSession: (sessionId: string) => Promise<void>;
  savePoseReference: (
    pose: Omit<SavedPoseRecord, 'id' | 'uid' | 'createdAtIso'>,
  ) => Promise<SavedPoseRecord>;
  moveSavedPose: (poseId: string, collectionId: string, aiSummary: string) => Promise<void>;
  removeSavedPose: (poseId: string) => Promise<void>;
  createPoseCollection: (name: string, description?: string) => Promise<PoseCollectionRecord>;
  removePoseCollection: (collectionId: string) => Promise<void>;
  toggleChallenge: (challengeId: string) => Promise<void>;
  saveProfileSettings: (updates: {
    displayName: string;
    preferredStyles: string[];
    photographyInterests: string[];
    saveHistoryOptIn: boolean;
  }) => Promise<void>;
  deleteAllData: () => Promise<void>;
  deleteAccount: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string })?.code || '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return 'Email/Password sign-in is not yet enabled in Firebase Console. Use Sign in with Google or "Try Demo".';
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return 'Invalid email or password. Please check your credentials and try again.';
    case 'auth/email-already-in-use':
      return 'An account with this email already exists. Try signing in instead.';
    case 'auth/weak-password':
      return 'Please choose a password of at least 6 characters.';
    case 'auth/popup-closed-by-user':
      return 'Google popup was closed before completing sign-in.';
    case 'auth/requires-recent-login':
      return 'For security, please sign out and sign back in before deleting your account.';
    default:
      return err instanceof Error ? err.message : 'Authentication failed. Please try again.';
  }
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [isDemoSession, setIsDemoSession] = useState(false);
  const [aiAvailable, setAiAvailable] = useState(false);
  const [googleDriveToken, setGoogleDriveToken] = useState<string | null>(() =>
    getGoogleAccessToken(),
  );
  const [profile, setProfile] = useState<UserProfileRecord | null>(null);
  const [privateAccount, setPrivateAccount] = useState<PrivateAccountRecord | null>(null);
  const [sessions, setSessions] = useState<CoachingSessionRecord[]>([]);
  const [savedPoses, setSavedPoses] = useState<SavedPoseRecord[]>([]);
  const [poseCollections, setPoseCollections] = useState<PoseCollectionRecord[]>([]);
  const [loadingData, setLoadingData] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);

  useEffect(() => {
    void fetchServerStatus().then((status) => {
      setAiAvailable(status.aiAvailable);
    });
  }, []);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        setIsDemoSession(false);
        setLoadingData(true);
        try {
          const docs = await ensureUserDocuments(user);
          setProfile(docs.profile);
          setPrivateAccount(docs.privateAccount);
          const [loadedSessions, loadedPoses, loadedCollections] = await Promise.all([
            listUserSessions(user.uid),
            listSavedPoses(user.uid),
            listPoseCollections(user.uid),
          ]);
          setSessions(loadedSessions);
          setSavedPoses(loadedPoses);
          setPoseCollections(loadedCollections);
        } catch (err) {
          console.error('Failed loading studio profile:', err);
        } finally {
          setLoadingData(false);
        }
      } else {
        clearGoogleAccessToken();
        setGoogleDriveToken(null);
        setProfile((prev) => (isDemoSession ? prev : null));
        setPrivateAccount((prev) => (isDemoSession ? prev : null));
        setSessions((prev) => (isDemoSession ? prev : []));
        setSavedPoses((prev) => (isDemoSession ? prev : []));
        setPoseCollections((prev) => (isDemoSession ? prev : []));
      }
      setAuthReady(true);
    });

    return unsubscribe;
  }, [isDemoSession]);

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const signInWithGoogle = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      if (credential?.accessToken) {
        setGoogleAccessToken(credential.accessToken);
        setGoogleDriveToken(credential.accessToken);
      }
      setIsDemoSession(false);
      return true;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
      return false;
    }
  }, []);

  const connectGoogleDrive = useCallback(async () => {
    setAuthError(null);
    try {
      const result = await signInWithPopup(auth, googleProvider);
      const credential = GoogleAuthProvider.credentialFromResult(result);
      const token = credential?.accessToken || null;
      if (!token) {
        throw new Error(
          'Google Drive access token was not granted. Please approve Google Drive access in the popup.',
        );
      }
      setGoogleAccessToken(token);
      setGoogleDriveToken(token);
      setIsDemoSession(false);
      return token;
    } catch (err) {
      const message = formatFirebaseAuthError(err);
      setAuthError(message);
      throw new Error(message);
    }
  }, []);

  const disconnectGoogleDrive = useCallback(() => {
    clearGoogleAccessToken();
    setGoogleDriveToken(null);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    setAuthError(null);
    try {
      await signInWithEmailAndPassword(auth, email.trim(), password);
      setIsDemoSession(false);
      return true;
    } catch (err) {
      setAuthError(formatFirebaseAuthError(err));
      return false;
    }
  }, []);

  const signUpWithEmail = useCallback(
    async (email: string, password: string, displayName: string) => {
      setAuthError(null);
      try {
        const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
        if (displayName.trim()) {
          await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 100) });
        }
        setIsDemoSession(false);
        return true;
      } catch (err) {
        setAuthError(formatFirebaseAuthError(err));
        return false;
      }
    },
    [],
  );

  const enterDemoMode = useCallback(() => {
    setAuthError(null);
    clearGoogleAccessToken();
    setGoogleDriveToken(null);
    setIsDemoSession(true);
    setProfile(DEMO_PROFILE);
    setPrivateAccount(DEMO_PRIVATE);
    setSessions([]);
    setSavedPoses([]);
    setPoseCollections([]);
  }, []);

  const logout = useCallback(async () => {
    setAuthError(null);
    clearGoogleAccessToken();
    setGoogleDriveToken(null);
    if (firebaseUser) {
      await signOut(auth);
    }
    setIsDemoSession(false);
    setProfile(null);
    setPrivateAccount(null);
    setSessions([]);
    setSavedPoses([]);
    setPoseCollections([]);
  }, [firebaseUser]);

  const grantAiConsent = useCallback(async () => {
    if (isDemoSession) {
      setPrivateAccount((prev) =>
        prev
          ? { ...prev, aiConsentGranted: true, aiConsentTimestamp: new Date().toISOString() }
          : null,
      );
      return;
    }
    if (!firebaseUser) return;
    const updated = await recordUserAiConsent(firebaseUser.uid, firebaseUser.email || '');
    setPrivateAccount(updated);
  }, [firebaseUser, isDemoSession]);

  const persistSession = useCallback(
    async (sessionData: Omit<CoachingSessionRecord, 'id' | 'uid' | 'createdAtIso'>) => {
      if (isDemoSession) {
        const localRecord: CoachingSessionRecord = {
          ...sessionData,
          id: `demo_${Date.now()}`,
          uid: 'demo-judge',
          createdAtIso: new Date().toISOString(),
        };
        setSessions((prev) => [localRecord, ...prev]);
        setProfile((prev) => (prev ? { ...prev, sessionsCount: prev.sessionsCount + 1 } : prev));
        return localRecord;
      }
      if (!firebaseUser || !profile) return null;
      if (!profile.saveHistoryOptIn) return null;

      const saved = await saveUserSession(firebaseUser.uid, sessionData, profile.sessionsCount);
      setSessions((prev) => [saved, ...prev]);
      setProfile((prev) => (prev ? { ...prev, sessionsCount: prev.sessionsCount + 1 } : prev));
      return saved;
    },
    [firebaseUser, isDemoSession, profile],
  );

  const removeSession = useCallback(
    async (sessionId: string) => {
      if (isDemoSession) {
        setSessions((prev) => prev.filter((s) => s.id !== sessionId));
        return;
      }
      if (!firebaseUser) return;
      await deleteUserSession(firebaseUser.uid, sessionId);
      setSessions((prev) => prev.filter((s) => s.id !== sessionId));
    },
    [firebaseUser, isDemoSession],
  );

  const toggleChallenge = useCallback(
    async (challengeId: string) => {
      if (!profile) return;
      const exists = profile.completedChallenges.includes(challengeId);
      const next = exists
        ? profile.completedChallenges.filter((id) => id !== challengeId)
        : [...profile.completedChallenges, challengeId];

      setProfile({ ...profile, completedChallenges: next });
      if (firebaseUser && !isDemoSession) {
        await updateCompletedChallenges(firebaseUser.uid, next);
      }
    },
    [firebaseUser, isDemoSession, profile],
  );

  const saveProfileSettings = useCallback(
    async (updates: {
      displayName: string;
      preferredStyles: string[];
      photographyInterests: string[];
      saveHistoryOptIn: boolean;
    }) => {
      if (!profile) return;
      setProfile({ ...profile, ...updates });
      if (firebaseUser && !isDemoSession) {
        await updateUserProfilePreferences(firebaseUser.uid, updates);
      }
    },
    [firebaseUser, isDemoSession, profile],
  );

  const savePoseReference = useCallback(
    async (poseInput: Omit<SavedPoseRecord, 'id' | 'uid' | 'createdAtIso'>) => {
      if (isDemoSession || !firebaseUser) {
        const localRecord: SavedPoseRecord = {
          ...poseInput,
          id: `pose_demo_${Date.now()}`,
          uid: 'demo-judge',
          createdAtIso: new Date().toISOString(),
        };
        setSavedPoses((prev) => [localRecord, ...prev]);
        return localRecord;
      }
      const saved = await saveUserPose(firebaseUser.uid, poseInput);
      setSavedPoses((prev) => [saved, ...prev]);
      return saved;
    },
    [firebaseUser, isDemoSession],
  );

  const moveSavedPose = useCallback(
    async (poseId: string, collectionId: string, aiSummary: string) => {
      setSavedPoses((prev) =>
        prev.map((item) => (item.id === poseId ? { ...item, collectionId, aiSummary } : item)),
      );
      if (firebaseUser && !isDemoSession) {
        await updateUserSavedPose(firebaseUser.uid, poseId, { collectionId, aiSummary });
      }
    },
    [firebaseUser, isDemoSession],
  );

  const removeSavedPose = useCallback(
    async (poseId: string) => {
      if (firebaseUser && !isDemoSession) {
        await deleteUserSavedPose(firebaseUser.uid, poseId);
      }
      setSavedPoses((prev) => prev.filter((item) => item.id !== poseId));
    },
    [firebaseUser, isDemoSession],
  );

  const createPoseCollection = useCallback(
    async (name: string, description = '') => {
      if (isDemoSession || !firebaseUser) {
        const localCol: PoseCollectionRecord = {
          id: `col_demo_${Date.now()}`,
          uid: 'demo-judge',
          name: name.trim().slice(0, 80) || 'My Collection',
          description: description.trim().slice(0, 240),
          createdAtIso: new Date().toISOString(),
        };
        setPoseCollections((prev) => [localCol, ...prev]);
        return localCol;
      }
      const created = await createUserPoseCollection(firebaseUser.uid, name, description);
      setPoseCollections((prev) => [created, ...prev]);
      return created;
    },
    [firebaseUser, isDemoSession],
  );

  const removePoseCollection = useCallback(
    async (collectionId: string) => {
      if (firebaseUser && !isDemoSession) {
        await deleteUserPoseCollection(firebaseUser.uid, collectionId);
      }
      setPoseCollections((prev) => prev.filter((c) => c.id !== collectionId));
      setSavedPoses((prev) =>
        prev.map((p) => (p.collectionId === collectionId ? { ...p, collectionId: 'favorites' } : p)),
      );
    },
    [firebaseUser, isDemoSession],
  );

  const deleteAllData = useCallback(async () => {
    if (isDemoSession) {
      setSessions([]);
      setSavedPoses([]);
      setPoseCollections([]);
      setProfile(DEMO_PROFILE);
      setPrivateAccount(DEMO_PRIVATE);
      return;
    }
    if (!firebaseUser) return;
    await deleteAllFirestoreUserData(firebaseUser.uid);
    const docs = await ensureUserDocuments(firebaseUser);
    setProfile(docs.profile);
    setPrivateAccount(docs.privateAccount);
    setSessions([]);
    setSavedPoses([]);
    setPoseCollections([]);
  }, [firebaseUser, isDemoSession]);

  const deleteAccount = useCallback(async () => {
    clearGoogleAccessToken();
    setGoogleDriveToken(null);
    if (isDemoSession) {
      await logout();
      return;
    }
    if (!firebaseUser) return;
    await deleteAllFirestoreUserData(firebaseUser.uid);
    await deleteUser(firebaseUser);
    await logout();
  }, [firebaseUser, isDemoSession, logout]);

  return (
    <AuthContext.Provider
      value={{
        authReady,
        firebaseUser,
        isDemoSession,
        isAuthenticated: Boolean(firebaseUser) || isDemoSession,
        aiAvailable,
        googleDriveConnected: Boolean(googleDriveToken),
        googleDriveToken,
        profile,
        privateAccount,
        sessions,
        savedPoses,
        poseCollections,
        loadingData,
        authError,
        clearAuthError,
        signInWithGoogle,
        connectGoogleDrive,
        disconnectGoogleDrive,
        signInWithEmail,
        signUpWithEmail,
        enterDemoMode,
        logout,
        grantAiConsent,
        persistSession,
        removeSession,
        savePoseReference,
        moveSavedPose,
        removeSavedPose,
        createPoseCollection,
        removePoseCollection,
        toggleChallenge,
        saveProfileSettings,
        deleteAllData,
        deleteAccount,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
