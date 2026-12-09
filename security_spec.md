# AAKSHA Firestore Security Invariants

1. Global default deny catch-all at top of ruleset.
2. Owner-only strict PII isolation under `/users/{userId}/private/info`.
3. Every `create` and `update` passes standalone `isValid*` blueprints enforcing strict key allowlists (`hasAll`/`hasOnly`), owner UID match (`request.auth.uid`), bounded string/list sizes, valid `https://` URLs on saved poses, immutable `createdAt`, and server `request.time`.
4. Every `list` rule enforces `isOwner(userId) && resource.data.uid == request.auth.uid`.
5. No blanket `isSignedIn()` reads or unbounded arrays anywhere.
