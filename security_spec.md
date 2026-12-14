# HealthQueue Firestore Security Specification

## Data Invariants
1. A donor document in `/donors/{token}` can only be created with initial status `'waiting'`, matching doc ID `token`, valid 10-digit mobile (`^[6-9][0-9]{9}$`), and synchronized `/public_tokens/{token}` + `/mobile_locks/{campId_mobile}` + `/camps/{campId}` writes.
2. Public clients cannot read, list, update, or delete `/donors/{token}` (protecting `fullName`, `mobile`, `email`).
3. Public clients can only `get` a single `/public_tokens/{token}` document by exact token ID (never `list`), which contains zero PII.
4. Only authenticated organizers can `get`/`list`/`update`/`delete` `/donors/{token}`, `update`/`delete` `/public_tokens/{token}`, or transition donor statuses.
5. Terminal state `'completed'` blocks further transitions in `status`.
6. Public users cannot create or delete demo records (`isDemo == true`) or call/skip/complete donors.

## Dirty Dozen Adversarial Payloads (Expected: PERMISSION_DENIED)
1. **Shadow Field Injection on Donor Create**: Adding `isAdmin: true` or `extra: "x"` to `/donors/{token}`.
2. **Pre-Completed Status Spoofing**: Creating `/donors/{token}` with `status: "completed"` or `status: "called"`.
3. **Public Donor Listing**: Calling `getDocs(collection(db, "donors"))` without organizer auth.
4. **Public Donor Single Get**: Calling `getDoc(doc(db, "donors", "HQ-A7K2"))` without organizer auth.
5. **Public Token Listing**: Calling `getDocs(collection(db, "public_tokens"))` without organizer auth.
6. **Public Donor Status Update**: Attempting `updateDoc(doc(db, "donors", "HQ-A7K2"), { status: "called" })` unauthenticated.
7. **ID Poisoning**: Creating `/donors/invalid_huge_id_or_mismatch` where doc ID `!= token`.
8. **Invalid Mobile Format**: Creating `/donors/{token}` with `mobile: "12345"` or `"0000000000"`.
9. **Public Camp Lock Hijack**: Public update to `/camps/hq-camp-2026` modifying `currentlyCalledToken` or `counts.completed`.
10. **Public Demo Flag Spoofing**: Unauthenticated user creating a donor with `isDemo: true`.
11. **Terminal State Modification**: Updating a `'completed'` donor back to `'waiting'` even when authenticated (unless state-machine allows—blocked in rules).
12. **Deleting Non-Demo Activities**: Organizer deleting an activity where `isDemo == false`.
