import crypto from 'node:crypto';

export type InstagramConnectionState =
  | 'NOT_CONNECTED'
  | 'CONFIGURATION_REQUIRED'
  | 'CONNECTING'
  | 'CONNECTED'
  | 'EXPIRED'
  | 'PERMISSION_REQUIRED'
  | 'ERROR';

export type InstagramPermissionName =
  | 'instagram_business_basic'
  | 'instagram_business_manage_messages'
  | 'instagram_business_manage_comments';

export type InstagramPermissionStatus =
  | 'not_configured'
  | 'pending'
  | 'granted'
  | 'missing';

export const INSTAGRAM_REQUIRED_SCOPES: InstagramPermissionName[] = [
  'instagram_business_basic',
  'instagram_business_manage_messages',
  'instagram_business_manage_comments',
];

export const INSTAGRAM_REQUIRED_ENV_VARS = [
  'INSTAGRAM_APP_ID',
  'INSTAGRAM_APP_SECRET',
  'INSTAGRAM_REDIRECT_URI',
  'INSTAGRAM_WEBHOOK_VERIFY_TOKEN',
  'INSTAGRAM_TOKEN_ENCRYPTION_KEY',
] as const;

export const INSTAGRAM_API_VERSION = 'v27.0';
export const INSTAGRAM_AUTHORIZE_URL = 'https://www.instagram.com/oauth/authorize';
export const INSTAGRAM_TOKEN_URL = 'https://api.instagram.com/oauth/access_token';
export const INSTAGRAM_GRAPH_HOST = 'https://graph.instagram.com';
export const INSTAGRAM_STATE_COOKIE_NAME = 'ig_oauth_state_nonce';
export const INSTAGRAM_STATE_TTL_MS = 10 * 60 * 1000; // 10 minutes
export const MAX_PENDING_STATES = 500;
export const MAX_SYNC_LOGS = 40;

export interface InstagramAccountRecord {
  instagramUserId: string;
  username: string;
  displayName: string | null;
  accountType: string | null;
  profilePictureUrl: string | null;
  verifiedAt: string;
}

export interface InstagramPermissionRecord {
  name: InstagramPermissionName;
  status: InstagramPermissionStatus;
  verifiedAt: string | null;
}

export interface InstagramSyncLogRecord {
  id: string;
  eventType:
    | 'oauth_initiated'
    | 'oauth_callback_success'
    | 'oauth_callback_error'
    | 'oauth_cancelled'
    | 'state_rejected'
    | 'token_exchanged'
    | 'profile_synced'
    | 'permission_check'
    | 'token_expired'
    | 'disconnected';
  outcome: 'success' | 'warning' | 'error' | 'info';
  message: string;
  createdAt: string;
}

interface EncryptedTokenEnvelope {
  ciphertext: string;
  iv: string;
  authTag: string;
}

interface StoredConnection {
  organizationId: string;
  storeId: string;
  status: InstagramConnectionState;
  encryptedToken: EncryptedTokenEnvelope | null;
  tokenExpiresAt: string | null;
  account: InstagramAccountRecord | null;
  permissions: InstagramPermissionRecord[];
  lastSyncedAt: string | null;
  lastErrorCode: string | null;
  lastErrorMessage: string | null;
  connectedAt: string | null;
  disconnectedAt: string | null;
  syncLogs: InstagramSyncLogRecord[];
}

export interface PendingStateEntry {
  nonceHash: string;
  organizationId: string;
  storeId: string;
  redirectUri: string;
  createdAt: number;
  expiresAt: number;
}

export interface InstagramConfig {
  appId: string;
  appSecret: string;
  redirectUri: string;
  webhookVerifyToken: string;
  webhookUrl: string;
  missingEnvVars: string[];
  configured: boolean;
}

export interface PublicInstagramStatus {
  organizationId: string;
  storeId: string;
  state: InstagramConnectionState;
  apiVersion: string;
  configured: boolean;
  missingEnvVars: string[];
  redirectUri: string;
  webhookUrl: string;
  account: InstagramAccountRecord | null;
  permissions: InstagramPermissionRecord[];
  tokenExpiresAt: string | null;
  lastSyncedAt: string | null;
  lastError: { code: string | null; message: string } | null;
  connectedAt: string | null;
  syncLogs: InstagramSyncLogRecord[];
}

// ---------------------------------------------------------------------------
// Authenticated Server-Side Token Vault (AES-256-GCM)
// ---------------------------------------------------------------------------
function deriveEncryptionKey(secretSeed?: string): Buffer {
  if (!secretSeed || secretSeed.trim().length === 0) {
    throw new Error('INSTAGRAM_TOKEN_ENCRYPTION_KEY is required; refusing to use an ephemeral encryption key.');
  }
  return crypto.createHash('sha256').update(secretSeed.trim(), 'utf8').digest();
}

export function encryptToken(plaintext: string, keySeed?: string): EncryptedTokenEnvelope {
  const key = deriveEncryptionKey(keySeed);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  return {
    ciphertext: encrypted.toString('base64'),
    iv: iv.toString('base64'),
    authTag: cipher.getAuthTag().toString('base64'),
  };
}

export function decryptToken(envelope: EncryptedTokenEnvelope, keySeed?: string): string {
  const key = deriveEncryptionKey(keySeed);
  const decipher = crypto.createDecipheriv(
    'aes-256-gcm',
    key,
    Buffer.from(envelope.iv, 'base64'),
  );
  decipher.setAuthTag(Buffer.from(envelope.authTag, 'base64'));
  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(envelope.ciphertext, 'base64')),
    decipher.final(),
  ]);
  return decrypted.toString('utf8');
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function safeEqualString(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// ---------------------------------------------------------------------------
// Config resolver (never invents credential values)
// ---------------------------------------------------------------------------
export function readInstagramConfig(
  env: Record<string, string | undefined> = process.env,
): InstagramConfig {
  const appUrl = (env['APP_URL'] || 'http://localhost:3000').replace(/\/+$/, '');
  const appId = (env['INSTAGRAM_APP_ID'] || '').trim();
  const appSecret = (env['INSTAGRAM_APP_SECRET'] || '').trim();
  const explicitRedirect = (env['INSTAGRAM_REDIRECT_URI'] || '').trim();
  const webhookVerifyToken = (env['INSTAGRAM_WEBHOOK_VERIFY_TOKEN'] || '').trim();
  const tokenEncryptionKey = (env['INSTAGRAM_TOKEN_ENCRYPTION_KEY'] || '').trim();

  const missingEnvVars: string[] = [];
  if (!appId) missingEnvVars.push('INSTAGRAM_APP_ID');
  if (!appSecret) missingEnvVars.push('INSTAGRAM_APP_SECRET');
  if (!explicitRedirect) missingEnvVars.push('INSTAGRAM_REDIRECT_URI');
  if (!webhookVerifyToken) missingEnvVars.push('INSTAGRAM_WEBHOOK_VERIFY_TOKEN');
  if (!tokenEncryptionKey) missingEnvVars.push('INSTAGRAM_TOKEN_ENCRYPTION_KEY');

  return {
    appId,
    appSecret,
    redirectUri: explicitRedirect || `${appUrl}/api/integrations/instagram/callback`,
    webhookVerifyToken,
    webhookUrl: `${appUrl}/api/integrations/instagram/webhook`,
    missingEnvVars,
    configured: Boolean(appId && appSecret && explicitRedirect && webhookVerifyToken && tokenEncryptionKey),
  };
}

// ---------------------------------------------------------------------------
// Dependency-injectable Instagram OAuth Service
// ---------------------------------------------------------------------------
export interface InstagramOAuthServiceDeps {
  env?: () => Record<string, string | undefined>;
  fetchImpl?: typeof fetch;
  now?: () => number;
  stateTtlMs?: number;
}

export class InstagramOAuthService {
  private readonly getEnv: () => Record<string, string | undefined>;
  private readonly fetchImpl: typeof fetch;
  private readonly now: () => number;
  private readonly stateTtlMs: number;
  private readonly pendingStates: Map<string, PendingStateEntry>;
  private readonly connections: Map<string, StoredConnection>;

  constructor(deps: InstagramOAuthServiceDeps = {}, useGlobalStores = false) {
    this.getEnv = deps.env ?? (() => process.env);
    this.fetchImpl = deps.fetchImpl ?? fetch;
    this.now = deps.now ?? (() => Date.now());
    this.stateTtlMs = deps.stateTtlMs ?? INSTAGRAM_STATE_TTL_MS;

    if (useGlobalStores) {
      const g = globalThis as typeof globalThis & {
        __orderflowIgStates?: Map<string, PendingStateEntry>;
        __orderflowIgConnections?: Map<string, StoredConnection>;
      };
      this.pendingStates = (g.__orderflowIgStates ??= new Map());
      this.connections = (g.__orderflowIgConnections ??= new Map());
    } else {
      this.pendingStates = new Map();
      this.connections = new Map();
    }
  }

  private keyFor(orgId: string, storeId: string): string {
    return `${orgId}::${storeId}`;
  }

  private getOrInitConnection(orgId: string, storeId: string): StoredConnection {
    const key = this.keyFor(orgId, storeId);
    const config = readInstagramConfig(this.getEnv());
    let conn = this.connections.get(key);
    if (!conn) {
      conn = {
        organizationId: orgId,
        storeId,
        status: config.configured ? 'NOT_CONNECTED' : 'CONFIGURATION_REQUIRED',
        encryptedToken: null,
        tokenExpiresAt: null,
        account: null,
        permissions: INSTAGRAM_REQUIRED_SCOPES.map((name) => ({
          name,
          status: config.configured ? 'pending' : 'not_configured',
          verifiedAt: null,
        })),
        lastSyncedAt: null,
        lastErrorCode: null,
        lastErrorMessage: null,
        connectedAt: null,
        disconnectedAt: null,
        syncLogs: [],
      };
      this.connections.set(key, conn);
    }
    return conn;
  }

  private appendLog(
    conn: StoredConnection,
    eventType: InstagramSyncLogRecord['eventType'],
    outcome: InstagramSyncLogRecord['outcome'],
    message: string,
  ): void {
    conn.syncLogs.unshift({
      id: `iglog-${this.now()}-${crypto.randomBytes(3).toString('hex')}`,
      eventType,
      outcome,
      message,
      createdAt: new Date(this.now()).toISOString(),
    });
    if (conn.syncLogs.length > MAX_SYNC_LOGS) {
      conn.syncLogs.length = MAX_SYNC_LOGS;
    }
  }

  private cleanupStates(): void {
    const ts = this.now();
    for (const [k, v] of this.pendingStates.entries()) {
      if (v.expiresAt <= ts) {
        this.pendingStates.delete(k);
      }
    }
    while (this.pendingStates.size >= MAX_PENDING_STATES) {
      const oldest = this.pendingStates.keys().next().value;
      if (!oldest) break;
      this.pendingStates.delete(oldest);
    }
  }

  public getStatus(orgId = 'default-org', storeId = 'store-tunis'): PublicInstagramStatus {
    const config = readInstagramConfig(this.getEnv());
    const conn = this.getOrInitConnection(orgId, storeId);

    // Reflect current credential presence if never connected
    if (!conn.encryptedToken) {
      if (!config.configured) {
        conn.status = 'CONFIGURATION_REQUIRED';
        conn.permissions = INSTAGRAM_REQUIRED_SCOPES.map((name) => ({
          name,
          status: 'not_configured',
          verifiedAt: null,
        }));
      } else if (conn.status === 'CONFIGURATION_REQUIRED') {
        conn.status = 'NOT_CONNECTED';
        conn.permissions = INSTAGRAM_REQUIRED_SCOPES.map((name) => ({
          name,
          status: 'pending',
          verifiedAt: null,
        }));
      }
    } else if (conn.tokenExpiresAt && Date.parse(conn.tokenExpiresAt) <= this.now()) {
      if (conn.status !== 'EXPIRED') {
        conn.status = 'EXPIRED';
        conn.lastErrorCode = 'token_expired';
        conn.lastErrorMessage = 'Le jeton Instagram a expiré. Reconnectez le compte.';
        this.appendLog(conn, 'token_expired', 'warning', 'Expiration du jeton d’accès détectée.');
      }
    }

    return {
      organizationId: conn.organizationId,
      storeId: conn.storeId,
      state: conn.status,
      apiVersion: INSTAGRAM_API_VERSION,
      configured: config.configured,
      missingEnvVars: config.missingEnvVars,
      redirectUri: config.redirectUri,
      webhookUrl: config.webhookUrl,
      account: conn.account,
      permissions: conn.permissions,
      tokenExpiresAt: conn.tokenExpiresAt,
      lastSyncedAt: conn.lastSyncedAt,
      lastError: conn.lastErrorMessage
        ? { code: conn.lastErrorCode, message: conn.lastErrorMessage }
        : null,
      connectedAt: conn.connectedAt,
      syncLogs: [...conn.syncLogs],
    };
  }

  public initiateOAuth(orgId = 'default-org', storeId = 'store-tunis'):
    | { ok: true; authorizationUrl: string; state: string; nonce: string; redirectUri: string }
    | { ok: false; statusCode: number; code: string; message: string; missingEnvVars: string[] } {
    const config = readInstagramConfig(this.getEnv());
    const conn = this.getOrInitConnection(orgId, storeId);

    if (!config.configured) {
      conn.status = 'CONFIGURATION_REQUIRED';
      return {
        ok: false,
        statusCode: 503,
        code: 'CONFIGURATION_REQUIRED',
        message: 'Les variables d’environnement Instagram requises ne sont pas configurées sur le serveur.',
        missingEnvVars: config.missingEnvVars,
      };
    }

    this.cleanupStates();
    const state = crypto.randomBytes(32).toString('hex');
    const nonce = crypto.randomBytes(32).toString('hex');
    const ts = this.now();

    this.pendingStates.set(state, {
      nonceHash: sha256Hex(nonce),
      organizationId: orgId,
      storeId,
      redirectUri: config.redirectUri,
      createdAt: ts,
      expiresAt: ts + this.stateTtlMs,
    });

    conn.status = 'CONNECTING';
    conn.lastErrorCode = null;
    conn.lastErrorMessage = null;
    this.appendLog(conn, 'oauth_initiated', 'info', 'Initialisation de la session OAuth Instagram.');

    const params = new URLSearchParams({
      client_id: config.appId,
      redirect_uri: config.redirectUri,
      response_type: 'code',
      scope: INSTAGRAM_REQUIRED_SCOPES.join(','),
      state,
    });

    return {
      ok: true,
      authorizationUrl: `${INSTAGRAM_AUTHORIZE_URL}?${params.toString()}`,
      state,
      nonce,
      redirectUri: config.redirectUri,
    };
  }

  public consumeState(
    incomingState: string | undefined,
    cookieNonce: string | undefined,
  ):
    | { ok: true; entry: PendingStateEntry }
    | { ok: false; code: 'missing_state' | 'invalid_or_reused_state' | 'expired_state' | 'nonce_mismatch'; message: string } {
    if (!incomingState || !cookieNonce) {
      return {
        ok: false,
        code: 'missing_state',
        message: 'Paramètre de sécurité OAuth manquant.',
      };
    }

    const entry = this.pendingStates.get(incomingState);
    if (!entry) {
      return {
        ok: false,
        code: 'invalid_or_reused_state',
        message: 'Le jeton state OAuth est invalide ou a déjà été utilisé.',
      };
    }

    // Single-use: always delete immediately upon lookup
    this.pendingStates.delete(incomingState);

    if (entry.expiresAt <= this.now()) {
      return {
        ok: false,
        code: 'expired_state',
        message: 'La session d’autorisation OAuth a expiré. Veuillez recommencer.',
      };
    }

    const actualHash = sha256Hex(cookieNonce);
    if (!safeEqualString(entry.nonceHash, actualHash)) {
      return {
        ok: false,
        code: 'nonce_mismatch',
        message: 'Vérification CSRF du navigateur échouée.',
      };
    }

    return { ok: true, entry };
  }

  public async handleCallback(params: {
    code?: string;
    state?: string;
    cookieNonce?: string;
    error?: string;
    errorReason?: string;
    errorDescription?: string;
    fallbackOrgId?: string;
    fallbackStoreId?: string;
  }): Promise<{ ok: boolean; statusCode: number; errorCode?: string; message: string; state?: InstagramConnectionState }> {
    const config = readInstagramConfig(this.getEnv());
    const fallbackOrg = params.fallbackOrgId || 'default-org';
    const fallbackStore = params.fallbackStoreId || 'store-tunis';

    if (!config.configured) {
      const conn = this.getOrInitConnection(fallbackOrg, fallbackStore);
      conn.status = 'CONFIGURATION_REQUIRED';
      conn.lastErrorCode = 'CONFIGURATION_REQUIRED';
      conn.lastErrorMessage = 'Variables serveur Instagram manquantes lors du callback.';
      this.appendLog(conn, 'oauth_callback_error', 'error', 'Callback reçu sans identifiants Instagram configurés.');
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'CONFIGURATION_REQUIRED',
        message: 'Configuration serveur Instagram incomplète.',
        state: 'CONFIGURATION_REQUIRED',
      };
    }

    const stateCheck = this.consumeState(params.state, params.cookieNonce);
    if (!stateCheck.ok) {
      const conn = this.getOrInitConnection(fallbackOrg, fallbackStore);
      conn.status = 'ERROR';
      conn.lastErrorCode = stateCheck.code;
      conn.lastErrorMessage = stateCheck.message;
      this.appendLog(conn, 'state_rejected', 'error', stateCheck.message);
      return {
        ok: false,
        statusCode: 403,
        errorCode: stateCheck.code,
        message: stateCheck.message,
        state: 'ERROR',
      };
    }

    const { organizationId, storeId, redirectUri } = stateCheck.entry;
    const conn = this.getOrInitConnection(organizationId, storeId);

    // User denied / cancelled OAuth
    if (params.error) {
      const isCancelled = params.error === 'access_denied' || params.errorReason === 'user_denied';
      conn.status = conn.encryptedToken ? conn.status : 'NOT_CONNECTED';
      conn.lastErrorCode = params.error;
      conn.lastErrorMessage =
        params.errorDescription ||
        (isCancelled
          ? 'Autorisation Instagram annulée par l’utilisateur.'
          : `Erreur Meta OAuth : ${params.error}`);
      this.appendLog(
        conn,
        isCancelled ? 'oauth_cancelled' : 'oauth_callback_error',
        isCancelled ? 'warning' : 'error',
        conn.lastErrorMessage,
      );
      return {
        ok: false,
        statusCode: 400,
        errorCode: params.error,
        message: conn.lastErrorMessage,
        state: conn.status,
      };
    }

    if (!params.code) {
      conn.status = 'ERROR';
      conn.lastErrorCode = 'missing_code';
      conn.lastErrorMessage = 'Code d’autorisation Instagram absent de la réponse.';
      this.appendLog(conn, 'oauth_callback_error', 'error', conn.lastErrorMessage);
      return {
        ok: false,
        statusCode: 400,
        errorCode: 'missing_code',
        message: conn.lastErrorMessage,
        state: 'ERROR',
      };
    }

    try {
      // Step 1: Exchange authorization code for short-lived token (server-side)
      const shortResp = await this.fetchImpl(INSTAGRAM_TOKEN_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: new URLSearchParams({
          client_id: config.appId,
          client_secret: config.appSecret,
          grant_type: 'authorization_code',
          redirect_uri: redirectUri,
          code: params.code,
        }).toString(),
      });

      const shortData = (await shortResp.json().catch(() => ({}))) as {
        access_token?: string;
        user_id?: string | number;
        permissions?: string[] | string;
        error_message?: string;
        error?: { message?: string };
      };

      if (!shortResp.ok || !shortData.access_token) {
        const msg =
          shortData.error_message ||
          shortData.error?.message ||
          'Échec de l’échange du code d’autorisation auprès de Meta.';
        conn.status = 'ERROR';
        conn.lastErrorCode = 'token_exchange_failed';
        conn.lastErrorMessage = msg;
        this.appendLog(conn, 'oauth_callback_error', 'error', msg);
        return {
          ok: false,
          statusCode: 400,
          errorCode: 'token_exchange_failed',
          message: msg,
          state: 'ERROR',
        };
      }

      // Step 2: Attempt upgrade to long-lived token (60 days)
      let activeToken = shortData.access_token;
      let expiresInSec = 3600;
      try {
        const exchangeUrl = new URL(`${INSTAGRAM_GRAPH_HOST}/access_token`);
        exchangeUrl.searchParams.set('grant_type', 'ig_exchange_token');
        exchangeUrl.searchParams.set('client_secret', config.appSecret);
        exchangeUrl.searchParams.set('access_token', shortData.access_token);
        const longResp = await this.fetchImpl(exchangeUrl.toString(), { method: 'GET' });
        if (longResp.ok) {
          const longData = (await longResp.json().catch(() => ({}))) as {
            access_token?: string;
            expires_in?: number;
          };
          if (longData.access_token) {
            activeToken = longData.access_token;
            expiresInSec = longData.expires_in || 60 * 24 * 3600;
          }
        }
      } catch {
        // Keep verified short-lived token if long-lived exchange fails transiently
      }

      this.appendLog(conn, 'token_exchanged', 'success', 'Jeton d’accès Instagram échangé et chiffré côté serveur.');

      // Step 3: Verify account identity via Graph API
      const profileUrl = new URL(`${INSTAGRAM_GRAPH_HOST}/${INSTAGRAM_API_VERSION}/me`);
      profileUrl.searchParams.set(
        'fields',
        'user_id,username,name,profile_picture_url,account_type',
      );
      profileUrl.searchParams.set('access_token', activeToken);

      const profileResp = await this.fetchImpl(profileUrl.toString(), { method: 'GET' });
      const profileJson = (await profileResp.json().catch(() => ({}))) as {
        id?: string;
        user_id?: string;
        username?: string;
        name?: string;
        profile_picture_url?: string;
        account_type?: string;
        data?: Array<{
          id?: string;
          user_id?: string;
          username?: string;
          name?: string;
          profile_picture_url?: string;
          account_type?: string;
        }>;
        error?: { message?: string };
      };

      const profileNode = profileJson.data?.[0] ?? profileJson;
      if (!profileResp.ok || !profileNode?.username) {
        const msg =
          profileJson.error?.message ||
          'Impossible de vérifier le profil Instagram depuis graph.instagram.com.';
        conn.status = 'ERROR';
        conn.lastErrorCode = 'profile_verification_failed';
        conn.lastErrorMessage = msg;
        this.appendLog(conn, 'oauth_callback_error', 'error', msg);
        return {
          ok: false,
          statusCode: 500,
          errorCode: 'profile_verification_failed',
          message: msg,
          state: 'ERROR',
        };
      }

      // Step 4: Evaluate granted vs missing permissions
      const rawPerms = Array.isArray(shortData.permissions)
        ? shortData.permissions
        : typeof shortData.permissions === 'string'
        ? shortData.permissions.split(',').map((s) => s.trim()).filter(Boolean)
        : [];
      const grantedSet = new Set(rawPerms);
      const verifiedAtIso = new Date(this.now()).toISOString();

      const permissions: InstagramPermissionRecord[] = INSTAGRAM_REQUIRED_SCOPES.map((scope) => ({
        name: scope,
        status:
          rawPerms.length === 0
            ? scope === 'instagram_business_basic'
              ? 'granted'
              : 'missing'
            : grantedSet.has(scope)
            ? 'granted'
            : 'missing',
        verifiedAt: verifiedAtIso,
      }));

      const hasMissingPermissions = permissions.some((p) => p.status !== 'granted');
      const keySeed = this.getEnv()['INSTAGRAM_TOKEN_ENCRYPTION_KEY'];

      conn.encryptedToken = encryptToken(activeToken, keySeed);
      conn.tokenExpiresAt = new Date(this.now() + expiresInSec * 1000).toISOString();
      conn.account = {
        instagramUserId: String(profileNode.user_id || profileNode.id || shortData.user_id || ''),
        username: profileNode.username,
        displayName: profileNode.name || profileNode.username,
        accountType: profileNode.account_type || null,
        profilePictureUrl: profileNode.profile_picture_url || null,
        verifiedAt: verifiedAtIso,
      };
      conn.permissions = permissions;
      conn.lastSyncedAt = verifiedAtIso;
      conn.connectedAt = verifiedAtIso;
      conn.disconnectedAt = null;
      conn.status = hasMissingPermissions ? 'PERMISSION_REQUIRED' : 'CONNECTED';
      conn.lastErrorCode = hasMissingPermissions ? 'missing_permissions' : null;
      conn.lastErrorMessage = hasMissingPermissions
        ? 'Certaines permissions Instagram requises n’ont pas été accordées.'
        : null;

      this.appendLog(
        conn,
        'oauth_callback_success',
        hasMissingPermissions ? 'warning' : 'success',
        `Compte @${conn.account.username} vérifié (${conn.status}).`,
      );
      this.appendLog(
        conn,
        'permission_check',
        hasMissingPermissions ? 'warning' : 'success',
        hasMissingPermissions
          ? `Permissions manquantes : ${permissions.filter((p) => p.status !== 'granted').map((p) => p.name).join(', ')}`
          : 'Toutes les permissions Instagram demandées sont accordées.',
      );

      return {
        ok: true,
        statusCode: 200,
        message: 'Compte Instagram vérifié.',
        state: conn.status,
      };
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Erreur interne lors du callback Instagram.';
      conn.status = 'ERROR';
      conn.lastErrorCode = 'internal_callback_error';
      conn.lastErrorMessage = msg;
      this.appendLog(conn, 'oauth_callback_error', 'error', msg);
      return {
        ok: false,
        statusCode: 500,
        errorCode: 'internal_callback_error',
        message: msg,
        state: 'ERROR',
      };
    }
  }

  public async syncProfile(orgId = 'default-org', storeId = 'store-tunis'): Promise<PublicInstagramStatus> {
    const conn = this.getOrInitConnection(orgId, storeId);
    if (!conn.encryptedToken) {
      return this.getStatus(orgId, storeId);
    }

    try {
      const keySeed = this.getEnv()['INSTAGRAM_TOKEN_ENCRYPTION_KEY'];
      const token = decryptToken(conn.encryptedToken, keySeed);
      const profileUrl = new URL(`${INSTAGRAM_GRAPH_HOST}/${INSTAGRAM_API_VERSION}/me`);
      profileUrl.searchParams.set('fields', 'user_id,username,name,profile_picture_url,account_type');
      profileUrl.searchParams.set('access_token', token);

      const resp = await this.fetchImpl(profileUrl.toString(), { method: 'GET' });
      const json = (await resp.json().catch(() => ({}))) as {
        id?: string;
        user_id?: string;
        username?: string;
        name?: string;
        profile_picture_url?: string;
        account_type?: string;
        data?: Array<{
          id?: string;
          user_id?: string;
          username?: string;
          name?: string;
          profile_picture_url?: string;
          account_type?: string;
        }>;
        error?: { code?: number; message?: string };
      };

      if (!resp.ok) {
        const isExpired = resp.status === 401 || json.error?.code === 190;
        conn.status = isExpired ? 'EXPIRED' : 'ERROR';
        conn.lastErrorCode = isExpired ? 'token_expired' : 'sync_failed';
        conn.lastErrorMessage = json.error?.message || 'Échec de synchronisation du profil Instagram.';
        this.appendLog(
          conn,
          isExpired ? 'token_expired' : 'oauth_callback_error',
          isExpired ? 'warning' : 'error',
          conn.lastErrorMessage,
        );
        return this.getStatus(orgId, storeId);
      }

      const node = json.data?.[0] ?? json;
      const nowIso = new Date(this.now()).toISOString();
      if (node.username) {
        conn.account = {
          instagramUserId: String(node.user_id || node.id || conn.account?.instagramUserId || ''),
          username: node.username,
          displayName: node.name || node.username,
          accountType: node.account_type || null,
          profilePictureUrl: node.profile_picture_url || null,
          verifiedAt: nowIso,
        };
      }
      conn.lastSyncedAt = nowIso;
      const missing = conn.permissions.some((p) => p.status !== 'granted');
      conn.status = missing ? 'PERMISSION_REQUIRED' : 'CONNECTED';
      if (!missing) {
        conn.lastErrorCode = null;
        conn.lastErrorMessage = null;
      }
      this.appendLog(conn, 'profile_synced', 'success', 'Profil Instagram resynchronisé avec succès.');
    } catch (err) {
      conn.status = 'ERROR';
      conn.lastErrorCode = 'sync_exception';
      conn.lastErrorMessage = err instanceof Error ? err.message : 'Erreur réseau lors de la synchronisation.';
      this.appendLog(conn, 'oauth_callback_error', 'error', conn.lastErrorMessage);
    }

    return this.getStatus(orgId, storeId);
  }

  public disconnect(orgId = 'default-org', storeId = 'store-tunis'): PublicInstagramStatus {
    const config = readInstagramConfig(this.getEnv());
    const conn = this.getOrInitConnection(orgId, storeId);
    conn.encryptedToken = null;
    conn.tokenExpiresAt = null;
    conn.account = null;
    conn.connectedAt = null;
    conn.lastSyncedAt = null;
    conn.disconnectedAt = new Date(this.now()).toISOString();
    conn.lastErrorCode = null;
    conn.lastErrorMessage = null;
    conn.status = config.configured ? 'NOT_CONNECTED' : 'CONFIGURATION_REQUIRED';
    conn.permissions = INSTAGRAM_REQUIRED_SCOPES.map((name) => ({
      name,
      status: config.configured ? 'pending' : 'not_configured',
      verifiedAt: null,
    }));
    this.appendLog(conn, 'disconnected', 'info', 'Compte Instagram déconnecté et jeton chiffré supprimé.');
    return this.getStatus(orgId, storeId);
  }
}

export function renderOAuthCallbackHtml(success: boolean, message?: string): string {
  const payload = success
    ? { type: 'ORDERFLOW_IG_OAUTH_SUCCESS' }
    : {
        type: 'ORDERFLOW_IG_OAUTH_ERROR',
        error: message || 'Échec de l’authentification Instagram.',
      };
  const safeJson = JSON.stringify(payload).replace(/</g, '\\u003c');
  const heading = success
    ? 'Connexion Instagram vérifiée'
    : 'Connexion Instagram interrompue';
  const detail = success
    ? 'Cette fenêtre va se fermer automatiquement.'
    : (message || 'Vous pouvez fermer cette fenêtre et réessayer depuis OrderFlow.')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');

  return `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <title>${heading}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, sans-serif; display: flex; align-items: center; justify-content: center; min-height: 100vh; margin: 0; background: #F8F9FB; color: #101828; }
      main { max-width: 360px; padding: 24px; text-align: center; background: #FFFFFF; border: 1px solid #E4E7EC; border-radius: 12px; }
      h1 { font-size: 16px; margin: 0 0 8px; }
      p { font-size: 13px; color: #475467; margin: 0; line-height: 1.5; }
    </style>
  </head>
  <body>
    <main>
      <h1>${heading}</h1>
      <p>${detail}</p>
    </main>
    <script>
      (function () {
        var msg = ${safeJson};
        if (window.opener) {
          window.opener.postMessage(msg, window.location.origin);
          setTimeout(function () { window.close(); }, 350);
        } else {
          window.location.href = '/';
        }
      })();
    </script>
  </body>
</html>`;
}
