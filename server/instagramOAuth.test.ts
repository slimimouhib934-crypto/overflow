import test from 'node:test';
import assert from 'node:assert/strict';
import {
  InstagramOAuthService,
  decryptToken,
  encryptToken,
} from './instagramOAuth';

const CONFIGURED_ENV = {
  APP_URL: 'https://orderflow.example.com',
  INSTAGRAM_APP_ID: '123456789012345',
  INSTAGRAM_APP_SECRET: 'test_secret_never_exposed',
  INSTAGRAM_REDIRECT_URI: 'https://orderflow.example.com/api/integrations/instagram/callback',
  INSTAGRAM_WEBHOOK_VERIFY_TOKEN: 'verify_tok_test',
  INSTAGRAM_TOKEN_ENCRYPTION_KEY: 'encryption_seed_for_unit_tests',
};

function makeFetchMock(options?: {
  tokenStatus?: number;
  tokenBody?: Record<string, unknown>;
  profileStatus?: number;
  profileBody?: Record<string, unknown>;
}): typeof fetch {
  return (async (input: RequestInfo | URL) => {
    const url = String(input);
    if (url.includes('api.instagram.com/oauth/access_token')) {
      return new Response(
        JSON.stringify(
          options?.tokenBody ?? {
            access_token: 'short_tok_abc',
            user_id: '987654321',
            permissions: [
              'instagram_business_basic',
              'instagram_business_manage_messages',
              'instagram_business_manage_comments',
            ],
          },
        ),
        { status: options?.tokenStatus ?? 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('graph.instagram.com/access_token')) {
      return new Response(
        JSON.stringify({ access_token: 'long_tok_xyz', expires_in: 5184000 }),
        { status: 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    if (url.includes('graph.instagram.com/v27.0/me')) {
      return new Response(
        JSON.stringify(
          options?.profileBody ?? {
            user_id: '987654321',
            username: 'maison_tunis_official',
            name: 'Maison Tunis',
            account_type: 'BUSINESS',
            profile_picture_url: 'https://cdn.example.com/avatar.jpg',
          },
        ),
        { status: options?.profileStatus ?? 200, headers: { 'Content-Type': 'application/json' } },
      );
    }
    return new Response('{}', { status: 404 });
  }) as typeof fetch;
}

test('1. missing credentials report CONFIGURATION_REQUIRED and block initiation', () => {
  const svc = new InstagramOAuthService({ env: () => ({ APP_URL: 'https://orderflow.example.com' }) });
  const status = svc.getStatus('org-1', 'store-1');
  assert.equal(status.state, 'CONFIGURATION_REQUIRED');
  assert.equal(status.configured, false);
  assert.equal(status.missingEnvVars.length, 5);
  assert.ok(status.permissions.every((p) => p.status === 'not_configured'));

  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, false);
  if (!init.ok) {
    assert.equal(init.code, 'CONFIGURATION_REQUIRED');
    assert.equal(init.statusCode, 503);
  }
});

test('2 & 9. valid state exchanges code, encrypts token, verifies profile, and reaches CONNECTED', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock(),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  assert.equal(svc.getStatus('org-1', 'store-1').state, 'CONNECTING');

  const cb = await svc.handleCallback({
    code: 'auth_code_123',
    state: init.state,
    cookieNonce: init.nonce,
  });
  assert.equal(cb.ok, true);
  assert.equal(cb.state, 'CONNECTED');

  const st = svc.getStatus('org-1', 'store-1');
  assert.equal(st.state, 'CONNECTED');
  assert.equal(st.account?.username, 'maison_tunis_official');
  assert.equal(st.account?.instagramUserId, '987654321');
  assert.ok(st.permissions.every((p) => p.status === 'granted'));
  // Ensure raw secrets/tokens never leak in public status payload
  const serialized = JSON.stringify(st);
  assert.ok(!serialized.includes('long_tok_xyz'));
  assert.ok(!serialized.includes('short_tok_abc'));
  assert.ok(!serialized.includes(CONFIGURED_ENV.INSTAGRAM_APP_SECRET));
});

test('3. invalid state or mismatched CSRF cookie nonce is rejected', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock(),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const badState = await svc.handleCallback({
    code: 'auth_code_123',
    state: 'forged_state_value',
    cookieNonce: init.nonce,
  });
  assert.equal(badState.ok, false);
  assert.equal(badState.statusCode, 403);
  assert.equal(badState.errorCode, 'invalid_or_reused_state');

  const badNonce = await svc.handleCallback({
    code: 'auth_code_123',
    state: init.state,
    cookieNonce: 'wrong_browser_nonce',
  });
  assert.equal(badNonce.ok, false);
  assert.equal(badNonce.statusCode, 403);
  assert.equal(badNonce.errorCode, 'nonce_mismatch');
});

test('4. expired state is rejected', async () => {
  let currentTime = 1_700_000_000_000;
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock(),
    now: () => currentTime,
    stateTtlMs: 60_000,
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  currentTime += 61_000; // past TTL
  const cb = await svc.handleCallback({
    code: 'auth_code_123',
    state: init.state,
    cookieNonce: init.nonce,
  });
  assert.equal(cb.ok, false);
  assert.equal(cb.statusCode, 403);
  assert.equal(cb.errorCode, 'expired_state');
});

test('5. reused state is rejected (single-use enforcement)', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock(),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const first = await svc.handleCallback({
    code: 'auth_code_123',
    state: init.state,
    cookieNonce: init.nonce,
  });
  assert.equal(first.ok, true);

  const second = await svc.handleCallback({
    code: 'auth_code_123',
    state: init.state,
    cookieNonce: init.nonce,
  });
  assert.equal(second.ok, false);
  assert.equal(second.statusCode, 403);
  assert.equal(second.errorCode, 'invalid_or_reused_state');
});

test('6. OAuth cancellation returns cleanly to NOT_CONNECTED and records log', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock(),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const cb = await svc.handleCallback({
    state: init.state,
    cookieNonce: init.nonce,
    error: 'access_denied',
    errorReason: 'user_denied',
  });
  assert.equal(cb.ok, false);
  assert.equal(cb.statusCode, 400);
  assert.equal(svc.getStatus('org-1', 'store-1').state, 'NOT_CONNECTED');
  assert.ok(
    svc.getStatus('org-1', 'store-1').syncLogs.some((l) => l.eventType === 'oauth_cancelled'),
  );
});

test('7. callback token exchange error transitions to ERROR without claiming connected', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock({
      tokenStatus: 400,
      tokenBody: { error_message: 'Invalid authorization code' },
    }),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const cb = await svc.handleCallback({
    code: 'expired_code',
    state: init.state,
    cookieNonce: init.nonce,
  });
  assert.equal(cb.ok, false);
  assert.equal(cb.state, 'ERROR');
  assert.equal(svc.getStatus('org-1', 'store-1').account, null);
});

test('8. missing permissions transition cleanly to PERMISSION_REQUIRED', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock({
      tokenBody: {
        access_token: 'short_tok_partial',
        user_id: '987654321',
        permissions: ['instagram_business_basic'],
      },
    }),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  const cb = await svc.handleCallback({
    code: 'partial_code',
    state: init.state,
    cookieNonce: init.nonce,
  });
  assert.equal(cb.ok, true);
  assert.equal(cb.state, 'PERMISSION_REQUIRED');

  const st = svc.getStatus('org-1', 'store-1');
  const msgPerm = st.permissions.find((p) => p.name === 'instagram_business_manage_messages');
  const basicPerm = st.permissions.find((p) => p.name === 'instagram_business_basic');
  assert.equal(basicPerm?.status, 'granted');
  assert.equal(msgPerm?.status, 'missing');
});

test('10. disconnect wipes encrypted token, account, and returns to NOT_CONNECTED', async () => {
  const svc = new InstagramOAuthService({
    env: () => CONFIGURED_ENV,
    fetchImpl: makeFetchMock(),
  });
  const init = svc.initiateOAuth('org-1', 'store-1');
  assert.equal(init.ok, true);
  if (!init.ok) return;

  await svc.handleCallback({ code: 'ok', state: init.state, cookieNonce: init.nonce });
  assert.equal(svc.getStatus('org-1', 'store-1').state, 'CONNECTED');

  const after = svc.disconnect('org-1', 'store-1');
  assert.equal(after.state, 'NOT_CONNECTED');
  assert.equal(after.account, null);
  assert.equal(after.lastSyncedAt, null);
  assert.ok(after.permissions.every((p) => p.status === 'pending'));
  assert.ok(after.syncLogs.some((l) => l.eventType === 'disconnected'));
});

test('token vault encrypts and decrypts with AES-256-GCM integrity', () => {
  const secret = 'IGQVJ_super_secret_token_example';
  const env = encryptToken(secret, 'seed-key');
  assert.notEqual(env.ciphertext, secret);
  assert.equal(decryptToken(env, 'seed-key'), secret);
  assert.throws(() => decryptToken(env, 'wrong-key'));
});
