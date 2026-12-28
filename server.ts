import 'dotenv/config';
import express, { type Request, type Response } from 'express';
import cookieParser from 'cookie-parser';
import crypto from 'node:crypto';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { GoogleGenAI } from '@google/genai';
import {
  INSTAGRAM_REQUIRED_SCOPES,
  INSTAGRAM_STATE_COOKIE_NAME,
  INSTAGRAM_STATE_TTL_MS,
  InstagramOAuthService,
  readInstagramConfig,
  renderOAuthCallbackHtml,
} from './server/instagramOAuth.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env['PORT'] || 3000);

// CRITICAL: Trust reverse proxy (X-Forwarded-Proto: https) so Secure; SameSite=None cookies work inside the iframe.
app.set('trust proxy', 1);
app.use(cookieParser());

// Preserve raw body for Meta webhook X-Hub-Signature-256 verification
app.use(
  express.json({
    limit: '1mb',
    verify: (req: Request & { rawBody?: Buffer }, _res, buf) => {
      req.rawBody = buf;
    },
  }),
);

const instagramService = new InstagramOAuthService({}, true);

function getAppOrigin(req: Request): string {
  const configuredAppUrl = process.env['APP_URL'];
  if (configuredAppUrl && /^https?:\/\//.test(configuredAppUrl)) {
    return configuredAppUrl.replace(/\/+$/, '');
  }
  const proto = req.get('x-forwarded-proto') || req.protocol || 'http';
  const host = req.get('x-forwarded-host') || req.get('host') || `localhost:${PORT}`;
  return `${proto}://${host}`;
}

function isAllowedOrigin(req: Request): boolean {
  const origin = req.headers.origin;
  if (!origin) return false;
  const expected = new URL(getAppOrigin(req)).origin;
  return origin === expected;
}

function safeEqualHex(a: string, b: string): boolean {
  const bufA = Buffer.from(a, 'utf8');
  const bufB = Buffer.from(b, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

const STATE_COOKIE_OPTIONS = {
  httpOnly: true,
  secure: true,
  sameSite: 'none' as const,
  path: '/api/integrations/instagram/callback',
};

function readScopeIds(req: Request): { orgId: string; storeId: string } {
  const rawOrg =
    typeof req.query['orgId'] === 'string'
      ? req.query['orgId']
      : typeof req.body?.orgId === 'string'
      ? req.body.orgId
      : '';
  const rawStore =
    typeof req.query['storeId'] === 'string'
      ? req.query['storeId']
      : typeof req.body?.storeId === 'string'
      ? req.body.storeId
      : '';
  return {
    orgId: rawOrg.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
    storeId: rawStore.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64),
  };
}

const SUPABASE_API_URL = (
  process.env['SUPABASE_URL'] ||
  process.env['VITE_SUPABASE_URL'] ||
  'https://slldytfrvggutflvrsbh.supabase.co'
).replace(/\/+$/, '');
const SUPABASE_PUBLIC_KEY = (
  process.env['SUPABASE_ANON_KEY'] ||
  process.env['VITE_SUPABASE_ANON_KEY'] ||
  'sb_publishable_zKEoXeOWeNDjRuqSnP8IUw_PwoLLo_A'
).trim();

async function requireWorkspaceAuth(req: Request, res: Response, next: () => void) {
  const authorization = req.get('authorization') || '';
  if (!/^Bearer\s+\S+$/i.test(authorization)) {
    return res.status(401).json({ error: 'authentication_required', message: 'Connectez-vous pour continuer.' });
  }

  const { orgId, storeId } = readScopeIds(req);
  const uuidPattern = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
  if (!uuidPattern.test(orgId) || !uuidPattern.test(storeId)) {
    return res.status(400).json({ error: 'invalid_workspace_scope', message: 'Espace de travail invalide.' });
  }

  try {
    const headers = { apikey: SUPABASE_PUBLIC_KEY, Authorization: authorization };
    const userResponse = await fetch(`${SUPABASE_API_URL}/auth/v1/user`, { headers });
    if (!userResponse.ok) {
      return res.status(401).json({ error: 'invalid_session', message: 'Session invalide ou expirée.' });
    }
    const user = (await userResponse.json()) as { id?: string };
    if (!user.id) {
      return res.status(401).json({ error: 'invalid_session', message: 'Session invalide ou expirée.' });
    }

    const membershipUrl = new URL(`${SUPABASE_API_URL}/rest/v1/organization_members`);
    membershipUrl.searchParams.set('select', 'organization_id');
    membershipUrl.searchParams.set('organization_id', `eq.${orgId}`);
    membershipUrl.searchParams.set('user_id', `eq.${user.id}`);
    const membershipResponse = await fetch(membershipUrl, { headers });
    if (!membershipResponse.ok) {
      return res.status(503).json({ error: 'workspace_verification_unavailable' });
    }
    const memberships = (await membershipResponse.json()) as Array<{ organization_id: string }>;
    if (!memberships.some((membership) => membership.organization_id === orgId)) {
      return res.status(403).json({ error: 'workspace_access_denied', message: 'Accès refusé à cet espace de travail.' });
    }

    const storeUrl = new URL(`${SUPABASE_API_URL}/rest/v1/stores`);
    storeUrl.searchParams.set('select', 'id');
    storeUrl.searchParams.set('id', `eq.${storeId}`);
    storeUrl.searchParams.set('organization_id', `eq.${orgId}`);
    const storeResponse = await fetch(storeUrl, { headers });
    if (!storeResponse.ok) {
      return res.status(503).json({ error: 'store_verification_unavailable' });
    }
    const stores = (await storeResponse.json()) as Array<{ id: string }>;
    if (!stores.some((store) => store.id === storeId)) {
      return res.status(403).json({ error: 'store_access_denied', message: 'المتجر لا ينتمي إلى مساحة العمل الحالية.' });
    }

    next();
  } catch {
    return res.status(503).json({ error: 'authentication_service_unavailable', message: 'تعذر التحقق من الجلسة حاليًا.' });
  }
}

// ---------------------------------------------------------------------------
// 1. Unified Integrations Status (strictly honest; never simulates auth)
// ---------------------------------------------------------------------------
app.get('/api/integrations/status', requireWorkspaceAuth, (req: Request, res: Response) => {
  const origin = getAppOrigin(req);
  const { orgId, storeId } = readScopeIds(req);
  const ig = instagramService.getStatus(orgId, storeId);

  const whatsappConfigured = Boolean(
    process.env['WHATSAPP_ACCESS_TOKEN']?.trim() &&
      process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim(),
  );
  const supabaseConfigured = Boolean(
    process.env['VITE_SUPABASE_URL']?.trim() && process.env['VITE_SUPABASE_ANON_KEY']?.trim(),
  );
  const geminiConfigured = Boolean(process.env['GEMINI_API_KEY']?.trim());

  res.json({
    instagram: {
      configured: ig.configured,
      connected: ig.state === 'CONNECTED',
      state: ig.state,
      webhookVerifyConfigured: Boolean(process.env['INSTAGRAM_WEBHOOK_VERIFY_TOKEN']?.trim()),
      missingEnvVars: ig.missingEnvVars,
      redirectUri: ig.redirectUri,
      webhookUrl: ig.webhookUrl,
      requestedPermissions: INSTAGRAM_REQUIRED_SCOPES,
      username: ig.account?.username ?? null,
      lastSyncedAt: ig.lastSyncedAt,
    },
    whatsapp: {
      configured: whatsappConfigured,
      connected: false,
      missingEnvVars: [
        ...(!process.env['WHATSAPP_ACCESS_TOKEN']?.trim() ? ['WHATSAPP_ACCESS_TOKEN'] : []),
        ...(!process.env['WHATSAPP_PHONE_NUMBER_ID']?.trim()
          ? ['WHATSAPP_PHONE_NUMBER_ID']
          : []),
      ],
      webhookUrl: `${origin}/api/integrations/whatsapp/webhook`,
    },
    websiteApi: {
      configured: true,
      connected: false,
      endpoint: `${origin}/api/v1/orders`,
    },
    supabase: {
      configured: supabaseConfigured,
      missingEnvVars: [
        ...(!process.env['VITE_SUPABASE_URL']?.trim() ? ['VITE_SUPABASE_URL'] : []),
        ...(!process.env['VITE_SUPABASE_ANON_KEY']?.trim() ? ['VITE_SUPABASE_ANON_KEY'] : []),
      ],
    },
    aiExtraction: {
      configured: geminiConfigured,
    },
  });
});

// ---------------------------------------------------------------------------
// 2. Instagram API with Instagram Login — Dedicated Endpoints
// ---------------------------------------------------------------------------
app.get('/api/integrations/instagram/status', requireWorkspaceAuth, (req: Request, res: Response) => {
  const { orgId, storeId } = readScopeIds(req);
  res.json(instagramService.getStatus(orgId, storeId));
});

app.post('/api/integrations/instagram/initiate', requireWorkspaceAuth, (req: Request, res: Response) => {
  if (req.headers.origin && !isAllowedOrigin(req)) {
    return res.status(403).json({ error: 'forbidden_origin', message: 'Origine non autorisée.' });
  }
  const { orgId, storeId } = readScopeIds(req);
  const result = instagramService.initiateOAuth(orgId, storeId);

  if (!result.ok) {
    return res.status(result.statusCode).json({
      error: result.code,
      message: result.message,
      missingEnvVars: result.missingEnvVars,
    });
  }

  res.cookie(INSTAGRAM_STATE_COOKIE_NAME, result.nonce, {
    ...STATE_COOKIE_OPTIONS,
    maxAge: INSTAGRAM_STATE_TTL_MS,
  });

  res.json({
    authorizationUrl: result.authorizationUrl,
    redirectUri: result.redirectUri,
    state: 'CONNECTING',
  });
});

// Register BOTH with and without trailing slash so proxy/provider slash variations never 404
app.get(
  ['/api/integrations/instagram/callback', '/api/integrations/instagram/callback/'],
  async (req: Request, res: Response) => {
    const code = typeof req.query['code'] === 'string' ? req.query['code'] : undefined;
    const state = typeof req.query['state'] === 'string' ? req.query['state'] : undefined;
    const error = typeof req.query['error'] === 'string' ? req.query['error'] : undefined;
    const errorReason =
      typeof req.query['error_reason'] === 'string' ? req.query['error_reason'] : undefined;
    const errorDescription =
      typeof req.query['error_description'] === 'string'
        ? req.query['error_description']
        : undefined;
    const cookieNonce = req.cookies?.[INSTAGRAM_STATE_COOKIE_NAME] as string | undefined;

    res.clearCookie(INSTAGRAM_STATE_COOKIE_NAME, STATE_COOKIE_OPTIONS);

    const outcome = await instagramService.handleCallback({
      code,
      state,
      cookieNonce,
      error,
      errorReason,
      errorDescription,
      fallbackOrgId: 'maison-tunis',
      fallbackStoreId: 'store-tunis',
    });

    // Never return 502/503/504 from OAuth callbacks (proxy warmup page intercepts them)
    const safeStatus = [502, 503, 504].includes(outcome.statusCode) ? 500 : outcome.statusCode;
    res
      .status(safeStatus)
      .type('html')
      .send(renderOAuthCallbackHtml(outcome.ok, outcome.message));
  },
);

app.post('/api/integrations/instagram/sync', requireWorkspaceAuth, async (req: Request, res: Response) => {
  if (!isAllowedOrigin(req)) {
    return res.status(403).json({ error: 'forbidden_origin', message: 'Origine non autorisée.' });
  }
  const { orgId, storeId } = readScopeIds(req);
  const updated = await instagramService.syncProfile(orgId, storeId);
  res.json(updated);
});

app.post('/api/integrations/instagram/disconnect', requireWorkspaceAuth, (req: Request, res: Response) => {
  if (!isAllowedOrigin(req)) {
    return res.status(403).json({ error: 'forbidden_origin', message: 'Origine non autorisée.' });
  }
  const { orgId, storeId } = readScopeIds(req);
  const updated = instagramService.disconnect(orgId, storeId);
  res.json(updated);
});

// ---------------------------------------------------------------------------
// 3. Instagram Webhook verification & HMAC-SHA256 receiver
// ---------------------------------------------------------------------------
app.get('/api/integrations/instagram/webhook', (req: Request, res: Response) => {
  const mode = typeof req.query['hub.mode'] === 'string' ? req.query['hub.mode'] : '';
  const token =
    typeof req.query['hub.verify_token'] === 'string' ? req.query['hub.verify_token'] : '';
  const challenge =
    typeof req.query['hub.challenge'] === 'string' ? req.query['hub.challenge'] : '';
  const { webhookVerifyToken } = readInstagramConfig();

  if (!webhookVerifyToken) {
    return res.status(503).send('INSTAGRAM_WEBHOOK_VERIFY_TOKEN is not configured');
  }

  if (mode === 'subscribe' && safeEqualHex(token, webhookVerifyToken)) {
    return res.status(200).type('text/plain').send(challenge);
  }
  return res.sendStatus(403);
});

app.post(
  '/api/integrations/instagram/webhook',
  (req: Request & { rawBody?: Buffer }, res: Response) => {
    const { appSecret } = readInstagramConfig();
    const signature = req.get('x-hub-signature-256') || '';

    if (!appSecret || !req.rawBody) {
      return res.status(503).json({ error: 'Instagram webhook secret not configured on server.' });
    }

    const expected =
      'sha256=' + crypto.createHmac('sha256', appSecret).update(req.rawBody).digest('hex');

    if (!safeEqualHex(signature, expected)) {
      return res.status(401).json({ error: 'Invalid webhook signature.' });
    }

    res.status(200).json({ received: true });
  },
);

// ---------------------------------------------------------------------------
// 4. Server-side AI Order Extraction via @google/genai Interactions API
// ---------------------------------------------------------------------------
const aiClient = process.env['GEMINI_API_KEY']
  ? new GoogleGenAI({
      apiKey: process.env['GEMINI_API_KEY'],
      httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
    })
  : null;

app.post('/api/ai/extract-order', requireWorkspaceAuth, async (req: Request, res: Response) => {
  const transcript = typeof req.body?.transcript === 'string' ? req.body.transcript.trim() : '';
  const catalogNames = Array.isArray(req.body?.catalogNames)
    ? req.body.catalogNames.filter((x: unknown): x is string => typeof x === 'string').slice(0, 30)
    : [];

  if (!transcript || transcript.length < 4) {
    return res.status(400).json({
      error: 'Veuillez fournir le texte de la conversation à analyser.',
    });
  }

  if (transcript.length > 6000) {
    return res.status(400).json({
      error: 'La conversation dépasse la taille maximale autorisée (6000 caractères).',
    });
  }

  if (!process.env['GEMINI_API_KEY'] || !aiClient) {
    return res.status(503).json({
      error: 'ai_unavailable',
      message:
        'Le service d’extraction intelligente n’est pas encore activé. Configurez la clé dans les secrets du serveur.',
    });
  }

  try {
    const interaction = await aiClient.interactions.create({
      model: 'gemini-helium',
      store: false,
      system_instruction:
        'Tu es un assistant opérationnel e-commerce spécialisé dans les marchés tunisien et francophone. Extrais de manière structurée et factuelle les informations de commande à partir de la conversation (français, anglais ou arabe/derja). Ne devine aucune donnée absente : laisse la chaîne vide si non mentionnée. Réponds uniquement en JSON valide.',
      input: `Catalogue disponible : ${catalogNames.join(', ') || 'Non spécifié'}\n\nConversation client :\n${transcript}`,
      generation_config: {
        thinking_level: 'low',
      },
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            customerName: { type: 'string' },
            phone: { type: 'string' },
            city: { type: 'string' },
            address: { type: 'string' },
            paymentPreference: { type: 'string' },
            notes: { type: 'string' },
            confidence: { type: 'string', enum: ['haute', 'moyenne', 'faible'] },
            items: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  productName: { type: 'string' },
                  variant: { type: 'string' },
                  quantity: { type: 'integer' },
                },
                required: ['productName', 'quantity'],
              },
            },
          },
          required: ['customerName', 'phone', 'city', 'address', 'items', 'confidence'],
        },
      },
    });

    const rawText = interaction.output_text?.trim();
    if (!rawText) {
      return res.status(502).json({
        error: 'empty_response',
        message: 'Le modèle n’a retourné aucune donnée exploitable.',
      });
    }

    const parsed = JSON.parse(rawText);
    res.json({ extracted: parsed });
  } catch (err: unknown) {
    console.error('AI order extraction error:', err);
    const msg =
      err instanceof Error
        ? err.message
        : 'Impossible de contacter le service d’extraction pour le moment.';
    res.status(502).json({
      error: 'extraction_failed',
      message: msg,
    });
  }
});

// ---------------------------------------------------------------------------
// 5. Vite Dev Middleware / Production Static Hosting
// ---------------------------------------------------------------------------
async function start() {
  if (process.env['NODE_ENV'] !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get(/.*/, (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ORDERFLOW server listening on http://localhost:${PORT}`);
  });
}

start().catch((err) => {
  console.error('Failed to start ORDERFLOW server:', err);
  process.exit(1);
});
