import { test } from 'node:test';
import assert from 'node:assert/strict';
import { authorizeUrl, exchangeCode, getAccessToken, uploadTcx, isConfigured, isConnected } from '../js/strava.js';

function store(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
}
const json = (body, status = 200) => ({ ok: status < 400, status, json: async () => body });
const base = () => store({ strava_client_id: '123', strava_client_secret: 'sec' });

test("URL d'autorisation", () => {
  const u = new URL(authorizeUrl('123', 'https://x.github.io/rameur/'));
  assert.equal(u.origin + u.pathname, 'https://www.strava.com/oauth/authorize');
  assert.equal(u.searchParams.get('client_id'), '123');
  assert.equal(u.searchParams.get('scope'), 'activity:write');
  assert.equal(u.searchParams.get('response_type'), 'code');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://x.github.io/rameur/');
});

test('échange du code contre les jetons', async () => {
  const s = base();
  const calls = [];
  await exchangeCode('abc', s, async (url, opt) => {
    calls.push([url, opt]);
    return json({ access_token: 'A', refresh_token: 'R', expires_at: 1000 });
  });
  assert.equal(calls[0][0], 'https://www.strava.com/oauth/token');
  const body = new URLSearchParams(calls[0][1].body);
  assert.equal(body.get('grant_type'), 'authorization_code');
  assert.equal(body.get('code'), 'abc');
  assert.equal(body.get('client_secret'), 'sec');
  assert.deepEqual(JSON.parse(s.getItem('strava_tokens')), { access_token: 'A', refresh_token: 'R', expires_at: 1000 });
  assert.ok(isConfigured(s) && isConnected(s));
});

test('jeton valide : aucun appel réseau', async () => {
  const s = base();
  s.setItem('strava_tokens', JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: 5000 }));
  const tok = await getAccessToken(s, async () => { throw new Error('ne doit pas appeler'); }, 1000);
  assert.equal(tok, 'A');
});

test('jeton expiré : rafraîchi', async () => {
  const s = base();
  s.setItem('strava_tokens', JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: 1030 }));
  let body;
  const tok = await getAccessToken(s, async (url, opt) => {
    body = new URLSearchParams(opt.body);
    return json({ access_token: 'B', refresh_token: 'R2', expires_at: 9000 });
  }, 1000);
  assert.equal(body.get('grant_type'), 'refresh_token');
  assert.equal(body.get('refresh_token'), 'R');
  assert.equal(tok, 'B');
  assert.equal(JSON.parse(s.getItem('strava_tokens')).refresh_token, 'R2');
});

test("envoi puis attente de l'activité", async () => {
  const s = base();
  s.setItem('strava_tokens', JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: 5000 }));
  const replies = [json({ id: 9 }), json({ id: 9, activity_id: null }), json({ id: 9, activity_id: 42 })];
  const calls = [];
  const res = await uploadTcx('<xml/>', 'Aviron', s, async (url, opt = {}) => {
    calls.push([url, opt]);
    return replies.shift();
  }, 1000, 0);
  assert.deepEqual(res, { activityId: 42 });
  assert.equal(calls[0][0], 'https://www.strava.com/api/v3/uploads');
  assert.equal(calls[0][1].headers.Authorization, 'Bearer A');
  const f = calls[0][1].body;
  assert.equal(f.get('data_type'), 'tcx');
  assert.equal(f.get('activity_type'), 'rowing');
  assert.equal(f.get('name'), 'Aviron');
  assert.equal(calls[1][0], 'https://www.strava.com/api/v3/uploads/9');
});

test('erreur Strava remontée', async () => {
  const s = base();
  s.setItem('strava_tokens', JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: 5000 }));
  const replies = [json({ id: 9 }), json({ id: 9, error: 'duplicate of activity 7' })];
  await assert.rejects(uploadTcx('<xml/>', 'Aviron', s, async () => replies.shift(), 1000, 0), /duplicate of activity 7/);
});

test('refus HTTP remonté', async () => {
  const s = base();
  s.setItem('strava_tokens', JSON.stringify({ access_token: 'A', refresh_token: 'R', expires_at: 5000 }));
  await assert.rejects(uploadTcx('<xml/>', 'Aviron', s, async () => json({ message: 'Authorization Error' }, 401), 1000, 0), /401/);
});
