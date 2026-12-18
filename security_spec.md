# Security Specification — AlmoxPlus ERP Firestore Rules

## 1. Data Invariants

1. **Zero-Trust Global Default**: Any collection or subcollection not explicitly matched under `/databases/{database}/documents` (`/erp_access/{accessId}`, `/erp_state/{docId}`, `/test/connection`) MUST deny all reads and writes (`allow read, write: if false`).
2. **Verified Identity Gate**: Every authenticated read/write requires `request.auth != null` AND `request.auth.token.email_verified == true` AND `request.auth.token.email is string`.
3. **RBAC Directory Isolation (`/erp_access/{accessId}`)**:
   - `accessId` must match `^[a-zA-Z0-9_\-]+$` (<= 128 chars) and equal the normalized lowercase sanitized form of `email`.
   - `get` is strictly restricted to the entry owner (`accessId == emailAccessId()`) or an active ERP admin (`Master` or `Gestor`). `list` is denied (`false`) to prevent user enumeration.
   - `create` and `update` require strict schema keys (`email`, `name`, `role`, `branch`, `active`, `updatedAt`, optional `updatedBy`), valid enum roles (`Master`, `Gestor`, `Almoxarife`, `Comprador`, `Regular`, `Visitante`), `updatedAt == request.time`, and immutable `email` on update.
   - Privilege escalation lock: Only an active `Master` (or a bootstrapped Master on initial bootstrap) may create/modify/delete a `Master` access record; `Gestor` may never grant or edit `Master`. Protected bootstrapped Master access records cannot be deleted.
4. **Operational State Shards (`/erp_state/{docId}`)**:
   - `docId` must match `^[a-zA-Z0-9_\-]+$` and belong to the strict allowlist of sharded modules (`almoxplus_meta`, `almoxplus_notifications`, `almoxplus_catalog`, `almoxplus_movements`, `almoxplus_inventories`, `almoxplus_purchases`, `almoxplus_assets`, `almoxplus_logs`) or their indexed chunk shards (`_c_0`..`_c_99`).
   - `get` requires an active ERP user in `/erp_access`; `list` and `delete` are strictly denied (`false`).
   - `almoxplus_meta` writes require an active `Master` or `Gestor` AND strict inner payload keys (`branches`, `users`, `settings`, `backupConfig`), preventing non-admins from escalating privileges or injecting notifications/passwords.
   - Operational writes (`catalog`, `movements`, `inventories`, `purchases`, `assets`, `notifications`, `logs`) require an active ERP user whose role is NOT `Visitante`.
   - No client payload may inject shadow fields (`hasOnly`), oversized strings, or missing version/timestamp metadata.

## 2. The "Dirty Dozen" Adversarial Payloads

| # | Attack Vector | Target Path | Payload / Context | Expected Result |
|---|---------------|-------------|-------------------|-----------------|
| 1 | Unauthenticated Read | `/erp_state/almoxplus_meta` | `auth: null`, operation `get` | `PERMISSION_DENIED` |
| 2 | Unverified Email Spoofing | `/erp_access/zynecta_gmail_com` | `auth: { email: 'zynecta@gmail.com', email_verified: false }` | `PERMISSION_DENIED` |
| 3 | External Google User Enumeration / Read | `/erp_state/almoxplus_catalog` | `auth: { email: 'outsider@gmail.com', email_verified: true }` (no `/erp_access` doc) | `PERMISSION_DENIED` |
| 4 | PII Cross-User Read | `/erp_access/outro_usuario_empresa_com` | `Regular` user reads another user's `/erp_access` doc | `PERMISSION_DENIED` |
| 5 | Self-Promotion to Master (`create`) | `/erp_access/atacante_empresa_com` | Non-admin creates `{ email: 'atacante@empresa.com', role: 'Master', active: true, ... }` | `PERMISSION_DENIED` |
| 6 | Gestor Escalating to Master (`update`) | `/erp_access/gestor_empresa_com` | `Gestor` updates `role` from `'Gestor'` to `'Master'` | `PERMISSION_DENIED` |
| 7 | Shadow / Ghost Field Injection | `/erp_access/colab_empresa_com` | `Master` writes `{ ..., isSuperAdmin: true }` | `PERMISSION_DENIED` |
| 8 | Client Timestamp Forgery | `/erp_access/colab_empresa_com` | `Master` writes `updatedAt: '2099-01-01T00:00:00Z'` (`!= request.time`) | `PERMISSION_DENIED` |
| 9 | Visitante Read-Only Bypass | `/erp_state/almoxplus_movements` | Active `Visitante` attempts `update` on stock movements | `PERMISSION_DENIED` |
| 10 | Regular User Writing Admin Meta Shard | `/erp_state/almoxplus_meta` | Active `Regular` user attempts to overwrite `almoxplus_meta` | `PERMISSION_DENIED` |
| 11 | Arbitrary Collection / ID Poisoning | `/erp_state/evil_collection_1500chars_...` | Active `Master` attempts to write arbitrary docId or unknown collection `/secrets/keys` | `PERMISSION_DENIED` |
| 12 | Collection List Scraping | `/erp_state` & `/erp_access` | Active `Master` attempts `list` query on `/erp_state` or `/erp_access` | `PERMISSION_DENIED` |
