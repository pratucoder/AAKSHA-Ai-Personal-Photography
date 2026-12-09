import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { User } from 'firebase/auth';
import type {
  CoachingSessionRecord,
  PoseCollectionRecord,
  PrivateAccountRecord,
  SavedPoseRecord,
  UserProfileRecord,
} from '../../shared/types';
import { db, handleFirestoreError, OperationType } from '../lib/firebase';

export async function ensureUserDocuments(user: User): Promise<{
  profile: UserProfileRecord;
  privateAccount: PrivateAccountRecord;
}> {
  const userDocRef = doc(db, 'users', user.uid);
  const privateDocRef = doc(db, 'users', user.uid, 'private', 'info');

  let profile: UserProfileRecord;
  try {
    const snap = await getDoc(userDocRef);
    if (!snap.exists()) {
      const displayName = (user.displayName || user.email?.split('@')[0] || 'Photographer').slice(0, 100);
      const initialProfile = {
        uid: user.uid,
        displayName,
        preferredStyles: ['Natural Light', 'Editorial'],
        photographyInterests: ['portrait', 'group', 'street'],
        completedChallenges: [],
        sessionsCount: 0,
        saveHistoryOptIn: true,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      await setDoc(userDocRef, initialProfile);
      profile = {
        uid: user.uid,
        displayName,
        preferredStyles: initialProfile.preferredStyles,
        photographyInterests: initialProfile.photographyInterests,
        completedChallenges: [],
        sessionsCount: 0,
        saveHistoryOptIn: true,
      };
    } else {
      const data = snap.data();
      profile = {
        uid: data.uid,
        displayName: data.displayName || 'Photographer',
        preferredStyles: Array.isArray(data.preferredStyles) ? data.preferredStyles : [],
        photographyInterests: Array.isArray(data.photographyInterests) ? data.photographyInterests : [],
        completedChallenges: Array.isArray(data.completedChallenges) ? data.completedChallenges : [],
        sessionsCount: typeof data.sessionsCount === 'number' ? data.sessionsCount : 0,
        saveHistoryOptIn: Boolean(data.saveHistoryOptIn),
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}`);
  }

  let privateAccount: PrivateAccountRecord;
  try {
    const pSnap = await getDoc(privateDocRef);
    if (!pSnap.exists()) {
      const initialPrivate = {
        uid: user.uid,
        email: (user.email || '').slice(0, 200),
        aiConsentGranted: false,
        aiConsentTimestamp: '',
        updatedAt: serverTimestamp(),
      };
      await setDoc(privateDocRef, initialPrivate);
      privateAccount = {
        uid: user.uid,
        email: initialPrivate.email,
        aiConsentGranted: false,
        aiConsentTimestamp: '',
      };
    } else {
      const pData = pSnap.data();
      privateAccount = {
        uid: pData.uid,
        email: pData.email || user.email || '',
        aiConsentGranted: Boolean(pData.aiConsentGranted),
        aiConsentTimestamp: pData.aiConsentTimestamp || '',
      };
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${user.uid}/private/info`);
  }

  return { profile, privateAccount };
}

export async function recordUserAiConsent(uid: string, email: string): Promise<PrivateAccountRecord> {
  const path = `users/${uid}/private/info`;
  const ts = new Date().toISOString();
  try {
    await updateDoc(doc(db, 'users', uid, 'private', 'info'), {
      aiConsentGranted: true,
      aiConsentTimestamp: ts,
      email: email.slice(0, 200),
      updatedAt: serverTimestamp(),
    });
    return { uid, email, aiConsentGranted: true, aiConsentTimestamp: ts };
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

function isMissingIndexError(error: unknown): boolean {
  const code = (error as { code?: string })?.code || '';
  const msg = error instanceof Error ? error.message : String(error);
  return code === 'failed-precondition' || msg.toLowerCase().includes('requires an index');
}

export async function listUserSessions(uid: string): Promise<CoachingSessionRecord[]> {
  const path = `users/${uid}/sessions`;
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>) =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        uid: String(data.uid || uid),
        goal: String(data.goal || ''),
        title: String(data.title || ''),
        summary: String(data.summary || ''),
        overallScore: Number(data.overallScore || 0),
        scores: data.scores as CoachingSessionRecord['scores'],
        actionPlan: Array.isArray(data.actionPlan) ? (data.actionPlan as string[]) : [],
        analysisMode: (data.analysisMode === 'gemini' ? 'gemini' : 'demo') as 'gemini' | 'demo',
        thumbnailDataUrl: String(data.thumbnailDataUrl || ''),
        createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
      };
    });

  try {
    const colRef = collection(db, 'users', uid, 'sessions');
    try {
      const q = query(colRef, where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(25));
      return mapSnap(await getDocs(q));
    } catch (innerError) {
      if (!isMissingIndexError(innerError)) throw innerError;
      const fallbackQ = query(colRef, where('uid', '==', uid), limit(25));
      return mapSnap(await getDocs(fallbackQ)).sort((a, b) =>
        b.createdAtIso.localeCompare(a.createdAtIso),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserSession(
  uid: string,
  session: Omit<CoachingSessionRecord, 'id' | 'uid' | 'createdAtIso'>,
  currentSessionsCount: number,
): Promise<CoachingSessionRecord> {
  const sessionId = `sess_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'sessions', sessionId), {
      uid,
      goal: session.goal.slice(0, 64),
      title: session.title.slice(0, 140),
      summary: session.summary.slice(0, 800),
      overallScore: Math.round(session.overallScore),
      scores: session.scores,
      actionPlan: session.actionPlan.slice(0, 10),
      analysisMode: session.analysisMode,
      thumbnailDataUrl: session.thumbnailDataUrl.slice(0, 180000),
      createdAt: serverTimestamp(),
    });
    await updateDoc(doc(db, 'users', uid), {
      sessionsCount: currentSessionsCount + 1,
      updatedAt: serverTimestamp(),
    });
    return {
      ...session,
      id: sessionId,
      uid,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserSession(uid: string, sessionId: string): Promise<void> {
  const path = `users/${uid}/sessions/${sessionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'sessions', sessionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function updateCompletedChallenges(uid: string, completedChallenges: string[]): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      completedChallenges: completedChallenges.slice(0, 40),
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function updateUserProfilePreferences(
  uid: string,
  updates: {
    displayName: string;
    preferredStyles: string[];
    photographyInterests: string[];
    saveHistoryOptIn: boolean;
  },
): Promise<void> {
  const path = `users/${uid}`;
  try {
    await updateDoc(doc(db, 'users', uid), {
      displayName: updates.displayName.trim().slice(0, 100) || 'Photographer',
      preferredStyles: updates.preferredStyles.slice(0, 12),
      photographyInterests: updates.photographyInterests.slice(0, 12),
      saveHistoryOptIn: updates.saveHistoryOptIn,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listSavedPoses(uid: string): Promise<SavedPoseRecord[]> {
  const path = `users/${uid}/savedPoses`;
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>) =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        uid: String(data.uid || uid),
        title: String(data.title || ''),
        imageUrl: String(data.imageUrl || ''),
        thumbnailUrl: String(data.thumbnailUrl || ''),
        sourcePageUrl: String(data.sourcePageUrl || ''),
        sourceName: String(data.sourceName || ''),
        creator: String(data.creator || ''),
        category: String(data.category || ''),
        style: String(data.style || ''),
        collectionId: String(data.collectionId || 'favorites'),
        groupSize: String(data.groupSize || ''),
        aiSummary: String(data.aiSummary || ''),
        createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
      };
    });

  try {
    const colRef = collection(db, 'users', uid, 'savedPoses');
    try {
      const q = query(colRef, where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(60));
      return mapSnap(await getDocs(q));
    } catch (innerError) {
      if (!isMissingIndexError(innerError)) throw innerError;
      const fallbackQ = query(colRef, where('uid', '==', uid), limit(60));
      return mapSnap(await getDocs(fallbackQ)).sort((a, b) =>
        b.createdAtIso.localeCompare(a.createdAtIso),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function saveUserPose(
  uid: string,
  pose: Omit<SavedPoseRecord, 'id' | 'uid' | 'createdAtIso'>,
): Promise<SavedPoseRecord> {
  const poseId = `pose_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/savedPoses/${poseId}`;
  try {
    await setDoc(doc(db, 'users', uid, 'savedPoses', poseId), {
      uid,
      title: pose.title.slice(0, 160),
      imageUrl: pose.imageUrl.slice(0, 600),
      thumbnailUrl: pose.thumbnailUrl.slice(0, 600),
      sourcePageUrl: pose.sourcePageUrl.slice(0, 600),
      sourceName: pose.sourceName.slice(0, 80) || 'Web Reference',
      creator: (pose.creator || '').slice(0, 80),
      category: pose.category.slice(0, 64) || 'Portrait',
      style: (pose.style || '').slice(0, 48),
      collectionId: pose.collectionId.slice(0, 128) || 'favorites',
      groupSize: (pose.groupSize || '').slice(0, 32),
      aiSummary: (pose.aiSummary || '').slice(0, 600),
      createdAt: serverTimestamp(),
    });
    return {
      ...pose,
      id: poseId,
      uid,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function updateUserSavedPose(
  uid: string,
  poseId: string,
  updates: { collectionId: string; aiSummary: string },
): Promise<void> {
  const path = `users/${uid}/savedPoses/${poseId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'savedPoses', poseId), {
      collectionId: updates.collectionId.slice(0, 128) || 'favorites',
      aiSummary: updates.aiSummary.slice(0, 600),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function deleteUserSavedPose(uid: string, poseId: string): Promise<void> {
  const path = `users/${uid}/savedPoses/${poseId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'savedPoses', poseId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function listPoseCollections(uid: string): Promise<PoseCollectionRecord[]> {
  const path = `users/${uid}/poseCollections`;
  const mapSnap = (snap: Awaited<ReturnType<typeof getDocs>>) =>
    snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      const ts = data.createdAt as { toDate?: () => Date } | undefined;
      return {
        id: d.id,
        uid: String(data.uid || uid),
        name: String(data.name || ''),
        description: String(data.description || ''),
        createdAtIso: ts?.toDate ? ts.toDate().toISOString() : new Date().toISOString(),
      };
    });

  try {
    const colRef = collection(db, 'users', uid, 'poseCollections');
    try {
      const q = query(colRef, where('uid', '==', uid), orderBy('createdAt', 'desc'), limit(30));
      return mapSnap(await getDocs(q));
    } catch (innerError) {
      if (!isMissingIndexError(innerError)) throw innerError;
      const fallbackQ = query(colRef, where('uid', '==', uid), limit(30));
      return mapSnap(await getDocs(fallbackQ)).sort((a, b) =>
        b.createdAtIso.localeCompare(a.createdAtIso),
      );
    }
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
}

export async function createUserPoseCollection(
  uid: string,
  name: string,
  description = '',
): Promise<PoseCollectionRecord> {
  const collectionId = `col_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
  const path = `users/${uid}/poseCollections/${collectionId}`;
  const cleanName = name.trim().slice(0, 80) || 'My Pose Board';
  const cleanDesc = description.trim().slice(0, 240);
  try {
    await setDoc(doc(db, 'users', uid, 'poseCollections', collectionId), {
      uid,
      name: cleanName,
      description: cleanDesc,
      createdAt: serverTimestamp(),
    });
    return {
      id: collectionId,
      uid,
      name: cleanName,
      description: cleanDesc,
      createdAtIso: new Date().toISOString(),
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deleteUserPoseCollection(uid: string, collectionId: string): Promise<void> {
  const path = `users/${uid}/poseCollections/${collectionId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'poseCollections', collectionId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

export async function deleteAllFirestoreUserData(uid: string): Promise<void> {
  const subcollections = ['sessions', 'savedPoses', 'poseCollections'];
  for (const sub of subcollections) {
    const colRef = collection(db, 'users', uid, sub);
    const snap = await getDocs(query(colRef, where('uid', '==', uid), limit(100)));
    for (const item of snap.docs) {
      await deleteDoc(item.ref);
    }
  }
  await deleteDoc(doc(db, 'users', uid, 'private', 'info')).catch(() => {});
  await deleteDoc(doc(db, 'users', uid)).catch(() => {});
}
