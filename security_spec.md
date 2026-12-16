# Security Specification — Sovereign Ledger Firestore Rules

## 1. Data Invariants
1. **Strict Tenant Isolation**: Every document across `businessProfiles`, `transactions`, `itrFilings`, `vaultDocuments`, `researchReports`, and `strategicMemos` belongs to a single verified user (`ownerId == request.auth.uid`, with `request.auth.token.email_verified == true`).
2. **No Blanket Queries**: Every `allow list` rule evaluates `resource.data.ownerId == request.auth.uid`. `businessProfiles` disables `list` completely (`allow list: if false`).
3. **Immutable Provenance**: `ownerId` and `createdAt` can never change after creation; `createdAt == request.time` on create and `updatedAt == request.time` on update.
4. **Terminal State Locking**: Once an `itrFilings` record reaches `status == 'filed'`, no subsequent client mutations to its tax computation or status are permitted.
5. **Bounded Payloads & Path Hardening**: Every single-document ID matches `^[a-zA-Z0-9_\-]+$` (`<= 128` chars), every string enforces explicit `.size()` bounds matching `firebase-blueprint.json`, every array (`keyMetrics`, `riskFlags`) enforces `<= 15` items and first-element type checks, and every write enforces `hasAll` + `hasOnly` / `affectedKeys().hasOnly`.

## 2. The "Dirty Dozen" Adversarial Payloads (Must All Return PERMISSION_DENIED)
1. **Identity Spoofing on Create**: Creating `/transactions/tx1` with `ownerId: "victim_uid"` while signed in as `attacker_uid`.
2. **Shadow Field Injection**: Creating `/transactions/tx2` with all valid fields plus an undocumented `"isAdmin": true` ghost field.
3. **Unverified Email Write**: Creating `/transactions/tx3` with `request.auth.token.email_verified == false`.
4. **Cross-Tenant Read (PII / Financial Leak)**: Reading `/businessProfiles/victim_uid` or `/transactions/victim_tx` as `attacker_uid`.
5. **Blanket List Query**: Listing `/transactions` without `where("ownerId", "==", request.auth.uid)` or listing `/businessProfiles`.
6. **Path ID Poisoning**: Creating `/transactions/../../evil$id!` with special characters or a 200-char ID.
7. **Timestamp Forgery**: Creating `/transactions/tx4` with client-supplied `createdAt` in the past instead of `serverTimestamp()`.
8. **Immutable Field Tampering**: Updating `/transactions/tx1` to alter `ownerId` or `createdAt`.
9. **Terminal State Violation**: Updating an `/itrFilings/f1` document whose `existing().status == 'filed'` back to `'draft'` or changing `estimatedTax`.
10. **Denial of Wallet String Flood**: Creating `/vaultDocuments/d1` with `summary` of 50,000 characters (exceeds 2,000 cap).
11. **Unbounded / Malformed Array Injection**: Creating `/vaultDocuments/d2` with `keyMetrics` containing 25 elements or `[12345]` (non-string).
12. **Value Poisoning on Allowed Update Key**: Updating `/itrFilings/f2` changing `status` to `"hacked_status"` or `estimatedTax` to `"not_a_number"`.
