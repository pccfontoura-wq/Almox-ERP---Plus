/**
 * Verification Suite for the "Dirty Dozen" Adversarial Payloads
 * Mirrors the exact Boolean security gates enforced in firestore.rules
 * so every attack vector can be verified offline with zero ambiguity.
 */

export interface MockAuth {
  uid: string;
  email: string;
  email_verified: boolean;
}

export interface AccessDoc {
  email: string;
  name: string;
  role: 'Master' | 'Gestor' | 'Almoxarife' | 'Comprador' | 'Regular' | 'Visitante';
  branch: string;
  active: boolean;
  updatedAt: unknown;
  updatedBy?: string;
}

export interface RulesContext {
  auth: MockAuth | null;
  accessDocs: Record<string, AccessDoc>;
  requestTimeToken: symbol;
}

const REQUEST_TIME = Symbol('request.time');
const BOOTSTRAPPED_MASTERS = new Set(['zynecta@gmail.com', 'pccfontoura@gmail.com']);
const ALLOWED_ROLES = new Set(['Master', 'Gestor', 'Almoxarife', 'Comprador', 'Regular', 'Visitante']);
const ALLOWED_STATE_DOCS = new Set([
  'almoxplus_meta',
  'almoxplus_notifications',
  'almoxplus_catalog',
  'almoxplus_movements',
  'almoxplus_inventories',
  'almoxplus_purchases',
  'almoxplus_assets',
  'almoxplus_logs',
]);

function isValidId(id: string): boolean {
  return typeof id === 'string' && id.length <= 128 && /^[a-zA-Z0-9_-]+$/.test(id);
}

function emailToAccessId(email: string): string {
  return email.toLowerCase().replace(/[^a-z0-9_-]/g, '_');
}

function isVerifiedUser(ctx: RulesContext): boolean {
  return Boolean(ctx.auth && ctx.auth.email && ctx.auth.email_verified === true);
}

function getCallerAccess(ctx: RulesContext): AccessDoc | undefined {
  if (!isVerifiedUser(ctx) || !ctx.auth) return undefined;
  return ctx.accessDocs[emailToAccessId(ctx.auth.email)];
}

function isActiveErpUser(ctx: RulesContext): boolean {
  const doc = getCallerAccess(ctx);
  return Boolean(doc && doc.active === true);
}

function isMaster(ctx: RulesContext): boolean {
  const doc = getCallerAccess(ctx);
  return Boolean(doc && doc.active === true && doc.role === 'Master');
}

function isGestor(ctx: RulesContext): boolean {
  const doc = getCallerAccess(ctx);
  return Boolean(doc && doc.active === true && doc.role === 'Gestor');
}

function isErpAdmin(ctx: RulesContext): boolean {
  return isMaster(ctx) || isGestor(ctx);
}

function isActiveContributor(ctx: RulesContext): boolean {
  const doc = getCallerAccess(ctx);
  return Boolean(doc && doc.active === true && doc.role !== 'Visitante');
}

function isValidErpAccessPayload(data: Record<string, any>, timeToken: symbol): boolean {
  const keys = Object.keys(data);
  const reqKeys = ['email', 'name', 'role', 'branch', 'active', 'updatedAt'];
  const allowedKeys = new Set([...reqKeys, 'updatedBy']);
  if (!reqKeys.every(k => keys.includes(k))) return false;
  if (!keys.every(k => allowedKeys.has(k))) return false;
  if (typeof data.email !== 'string' || data.email.length < 5 || data.email.length > 128) return false;
  if (typeof data.name !== 'string' || data.name.length < 2 || data.name.length > 120) return false;
  if (typeof data.role !== 'string' || !ALLOWED_ROLES.has(data.role)) return false;
  if (typeof data.branch !== 'string' || data.branch.length < 2 || data.branch.length > 20) return false;
  if (typeof data.active !== 'boolean') return false;
  if (data.updatedAt !== timeToken) return false;
  if (data.updatedBy !== undefined && (typeof data.updatedBy !== 'string' || data.updatedBy.length > 128)) return false;
  return true;
}

function isValidStateShardPayload(docId: string, data: Record<string, any>): boolean {
  const keys = Object.keys(data);
  const reqKeys = ['chunked', 'updatedAt', 'updatedAtMs', 'version'];
  const allowedKeys = new Set(['data', 'chunked', 'chunkCount', 'updatedAt', 'updatedAtMs', 'version']);
  if (!reqKeys.every(k => keys.includes(k))) return false;
  if (!keys.every(k => allowedKeys.has(k))) return false;
  if (typeof data.chunked !== 'boolean') return false;
  if (typeof data.updatedAt !== 'string' || data.updatedAt.length < 10 || data.updatedAt.length > 64) return false;
  if (typeof data.updatedAtMs !== 'number' || data.updatedAtMs <= 0) return false;
  if (data.version !== 'v2_sharded') return false;
  if (!data.chunked) {
    if (!data.data || typeof data.data !== 'object' || Array.isArray(data.data)) return false;
    if (docId === 'almoxplus_meta') {
      const metaKeys = Object.keys(data.data);
      const allowedMeta = new Set(['branches', 'users', 'settings', 'backupConfig']);
      if (!metaKeys.every(k => allowedMeta.has(k))) return false;
    }
  }
  return true;
}

export function evaluateRequest(
  ctx: RulesContext,
  collection: 'erp_access' | 'erp_state' | 'secrets',
  op: 'get' | 'list' | 'create' | 'update' | 'delete',
  docId?: string,
  incoming?: Record<string, any>
): 'ALLOW' | 'PERMISSION_DENIED' {
  if (collection === 'secrets') return 'PERMISSION_DENIED';
  if (op === 'list') return 'PERMISSION_DENIED';
  if (!isVerifiedUser(ctx) || !docId || !isValidId(docId)) return 'PERMISSION_DENIED';

  if (collection === 'erp_access') {
    if (op === 'get') {
      return emailToAccessId(ctx.auth!.email) === docId || isErpAdmin(ctx) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if (op === 'create' && incoming) {
      if (!isValidErpAccessPayload(incoming, ctx.requestTimeToken)) return 'PERMISSION_DENIED';
      if (emailToAccessId(incoming.email) !== docId) return 'PERMISSION_DENIED';
      if (isMaster(ctx)) return 'ALLOW';
      if (BOOTSTRAPPED_MASTERS.has(ctx.auth!.email.toLowerCase()) && docId === emailToAccessId(ctx.auth!.email) && incoming.role === 'Master') {
        return 'ALLOW';
      }
      if (isGestor(ctx) && incoming.role !== 'Master') return 'ALLOW';
      return 'PERMISSION_DENIED';
    }
    if (op === 'update' && incoming) {
      const existing = ctx.accessDocs[docId];
      if (!existing || !isValidErpAccessPayload(incoming, ctx.requestTimeToken)) return 'PERMISSION_DENIED';
      if (incoming.email !== existing.email) return 'PERMISSION_DENIED';
      if (isMaster(ctx)) return 'ALLOW';
      if (isGestor(ctx) && existing.role !== 'Master' && incoming.role !== 'Master') return 'ALLOW';
      return 'PERMISSION_DENIED';
    }
    return 'PERMISSION_DENIED';
  }

  if (collection === 'erp_state') {
    if (!ALLOWED_STATE_DOCS.has(docId)) return 'PERMISSION_DENIED';
    if (op === 'get') {
      return isActiveErpUser(ctx) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    if ((op === 'create' || op === 'update') && incoming) {
      if (!isValidStateShardPayload(docId, incoming)) return 'PERMISSION_DENIED';
      if (docId === 'almoxplus_meta') {
        return isErpAdmin(ctx) ? 'ALLOW' : 'PERMISSION_DENIED';
      }
      return isActiveContributor(ctx) ? 'ALLOW' : 'PERMISSION_DENIED';
    }
    return 'PERMISSION_DENIED';
  }

  return 'PERMISSION_DENIED';
}

export function runDirtyDozenChecks(): { passed: number; failed: string[] } {
  const baseAccess: Record<string, AccessDoc> = {
    zynecta_gmail_com: {
      email: 'zynecta@gmail.com',
      name: 'Master',
      role: 'Master',
      branch: 'SP',
      active: true,
      updatedAt: REQUEST_TIME,
    },
    gestor_empresa_com: {
      email: 'gestor@empresa.com',
      name: 'Gestor',
      role: 'Gestor',
      branch: 'SP',
      active: true,
      updatedAt: REQUEST_TIME,
    },
    regular_empresa_com: {
      email: 'regular@empresa.com',
      name: 'Regular',
      role: 'Regular',
      branch: 'RJ',
      active: true,
      updatedAt: REQUEST_TIME,
    },
    visitante_empresa_com: {
      email: 'visitante@empresa.com',
      name: 'Visitante',
      role: 'Visitante',
      branch: 'SP',
      active: true,
      updatedAt: REQUEST_TIME,
    },
  };

  const validMetaShard = {
    data: { branches: [], users: [], settings: {}, backupConfig: {} },
    chunked: false,
    updatedAt: '2026-12-17T10:00:00.000Z',
    updatedAtMs: 1797501600000,
    version: 'v2_sharded',
  };

  const validStateShard = {
    data: { movements: [] },
    chunked: false,
    updatedAt: '2026-12-17T10:00:00.000Z',
    updatedAtMs: 1797501600000,
    version: 'v2_sharded',
  };

  const tests: Array<{ name: string; result: 'ALLOW' | 'PERMISSION_DENIED'; expected: 'ALLOW' | 'PERMISSION_DENIED' }> = [
    {
      name: '1. Unauthenticated read on /erp_state/almoxplus_meta',
      result: evaluateRequest({ auth: null, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME }, 'erp_state', 'get', 'almoxplus_meta'),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '2. Email spoofing with email_verified = false',
      result: evaluateRequest(
        { auth: { uid: 'u1', email: 'zynecta@gmail.com', email_verified: false }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_access',
        'get',
        'zynecta_gmail_com'
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '3. External verified Google account without /erp_access entry',
      result: evaluateRequest(
        { auth: { uid: 'u2', email: 'outsider@gmail.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_state',
        'get',
        'almoxplus_catalog'
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '4. Regular user reading another user /erp_access PII document',
      result: evaluateRequest(
        { auth: { uid: 'u3', email: 'regular@empresa.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_access',
        'get',
        'gestor_empresa_com'
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '5. Non-admin self-promotion to Master on create',
      result: evaluateRequest(
        { auth: { uid: 'u4', email: 'atacante@empresa.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_access',
        'create',
        'atacante_empresa_com',
        { email: 'atacante@empresa.com', name: 'Atacante', role: 'Master', branch: 'SP', active: true, updatedAt: REQUEST_TIME }
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '6. Gestor attempting to escalate own role to Master on update',
      result: evaluateRequest(
        { auth: { uid: 'u5', email: 'gestor@empresa.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_access',
        'update',
        'gestor_empresa_com',
        { email: 'gestor@empresa.com', name: 'Gestor', role: 'Master', branch: 'SP', active: true, updatedAt: REQUEST_TIME }
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '7. Shadow/ghost field injection on /erp_access write',
      result: evaluateRequest(
        { auth: { uid: 'u6', email: 'zynecta@gmail.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_access',
        'create',
        'colab_empresa_com',
        { email: 'colab@empresa.com', name: 'Colab', role: 'Regular', branch: 'SP', active: true, updatedAt: REQUEST_TIME, isSuperAdmin: true }
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '8. Client timestamp forgery (!= request.time)',
      result: evaluateRequest(
        { auth: { uid: 'u6', email: 'zynecta@gmail.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_access',
        'create',
        'colab_empresa_com',
        { email: 'colab@empresa.com', name: 'Colab', role: 'Regular', branch: 'SP', active: true, updatedAt: '2099-01-01T00:00:00Z' }
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '9. Visitante attempting write on operational shard',
      result: evaluateRequest(
        { auth: { uid: 'u7', email: 'visitante@empresa.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_state',
        'update',
        'almoxplus_movements',
        validStateShard
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '10. Regular user attempting write on admin-only almoxplus_meta',
      result: evaluateRequest(
        { auth: { uid: 'u3', email: 'regular@empresa.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_state',
        'update',
        'almoxplus_meta',
        validMetaShard
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '11. Arbitrary collection / invalid docId poisoning',
      result: evaluateRequest(
        { auth: { uid: 'u6', email: 'zynecta@gmail.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'secrets',
        'create',
        'x'.repeat(200),
        validStateShard
      ),
      expected: 'PERMISSION_DENIED',
    },
    {
      name: '12. Collection list scraping on /erp_state even as Master',
      result: evaluateRequest(
        { auth: { uid: 'u6', email: 'zynecta@gmail.com', email_verified: true }, accessDocs: baseAccess, requestTimeToken: REQUEST_TIME },
        'erp_state',
        'list'
      ),
      expected: 'PERMISSION_DENIED',
    },
  ];

  const failed: string[] = [];
  for (const t of tests) {
    if (t.result !== t.expected) {
      failed.push(`${t.name}: expected ${t.expected}, got ${t.result}`);
    }
  }
  return { passed: tests.length - failed.length, failed };
}
