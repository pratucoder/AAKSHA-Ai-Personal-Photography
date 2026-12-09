/**
 * Verification specification for AAKSHA Firestore Security Rules.
 * Run against Firebase Emulator Suite when testing locally with @firebase/rules-unit-testing.
 */

export interface DirtyPayloadCase {
  name: string;
  actorUid: string | null;
  operation: 'get' | 'list' | 'create' | 'update' | 'delete';
  path: string;
  payload?: Record<string, unknown>;
  expected: 'PERMISSION_DENIED';
}

export const dirtyDozenCases: DirtyPayloadCase[] = [
  {
    name: '1. Unauthenticated profile read',
    actorUid: null,
    operation: 'get',
    path: 'users/userA',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '2. Cross-user PII read',
    actorUid: 'userB',
    operation: 'get',
    path: 'users/userA/private/account',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '3. Cross-user session list',
    actorUid: 'userB',
    operation: 'list',
    path: 'users/userA/sessions',
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '4. Spoofed uid on profile create',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA',
    payload: { uid: 'userB', displayName: 'Spoofer' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '5. Shadow field injection on profile create',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA',
    payload: { uid: 'userA', displayName: 'User A', isAdmin: true },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '6. Owner UID mutation on update',
    actorUid: 'userA',
    operation: 'update',
    path: 'users/userA',
    payload: { uid: 'userB' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '7. Path ID poisoning with dots',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA/sessions/bad..id',
    payload: { id: 'bad..id', uid: 'userA' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '8. Score outside 0-100 range',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA/sessions/s1',
    payload: { id: 's1', uid: 'userA', overallScore: 999 },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '9. Forged createdAt timestamp',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA/sessions/s1',
    payload: { id: 's1', uid: 'userA', createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '10. Immutable createdAt update attempt',
    actorUid: 'userA',
    operation: 'update',
    path: 'users/userA/sessions/s1',
    payload: { createdAt: '2020-01-01T00:00:00Z' },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '11. Oversized thumbnail payload > 120000 chars',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA/sessions/s1',
    payload: { id: 's1', uid: 'userA', thumbnailDataUrl: 'x'.repeat(200000) },
    expected: 'PERMISSION_DENIED',
  },
  {
    name: '12. Unbounded actionPlan list (> 10 items)',
    actorUid: 'userA',
    operation: 'create',
    path: 'users/userA/sessions/s1',
    payload: {
      id: 's1',
      uid: 'userA',
      actionPlan: Array.from({ length: 15 }, (_, i) => `step ${i}`),
    },
    expected: 'PERMISSION_DENIED',
  },
];
