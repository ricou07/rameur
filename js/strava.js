// Connexion à Strava (OAuth 2) et envoi d'une séance au format TCX.
// Les codes de l'appli Strava et les jetons ne vivent que dans le stockage du navigateur.

const AUTH = 'https://www.strava.com/oauth/authorize';
const TOKEN = 'https://www.strava.com/oauth/token';
const API = 'https://www.strava.com/api/v3';

const nowSecDefault = () => Math.floor(Date.now() / 1000);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

export function isConfigured(storage) {
  return !!(storage.getItem('strava_client_id') && storage.getItem('strava_client_secret'));
}

export function isConnected(storage) {
  return !!storage.getItem('strava_tokens');
}

export function authorizeUrl(clientId, redirectUri) {
  const p = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    approval_prompt: 'auto',
    scope: 'activity:write',
  });
  return `${AUTH}?${p}`;
}

async function check(res, what) {
  if (!res.ok) {
    let detail = '';
    try { detail = (await res.json()).message || ''; } catch { /* corps vide */ }
    throw new Error(`${what} : erreur ${res.status}${detail ? ` (${detail})` : ''}`);
  }
  return res.json();
}

async function requestTokens(params, storage, fetchFn) {
  const body = new URLSearchParams({
    client_id: storage.getItem('strava_client_id'),
    client_secret: storage.getItem('strava_client_secret'),
    ...params,
  });
  const res = await fetchFn(TOKEN, { method: 'POST', body: body.toString(),
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' } });
  const t = await check(res, 'Connexion Strava');
  const tokens = { access_token: t.access_token, refresh_token: t.refresh_token, expires_at: t.expires_at };
  storage.setItem('strava_tokens', JSON.stringify(tokens));
  return tokens;
}

export async function exchangeCode(code, storage, fetchFn = fetch) {
  await requestTokens({ code, grant_type: 'authorization_code' }, storage, fetchFn);
}

export async function getAccessToken(storage, fetchFn = fetch, nowSec = nowSecDefault()) {
  const raw = storage.getItem('strava_tokens');
  if (!raw) throw new Error('Strava non connecté');
  const t = JSON.parse(raw);
  if (t.expires_at - 60 >= nowSec) return t.access_token;
  const fresh = await requestTokens({ grant_type: 'refresh_token', refresh_token: t.refresh_token }, storage, fetchFn);
  return fresh.access_token;
}

export async function uploadTcx(tcx, name, storage, fetchFn = fetch, nowSec = nowSecDefault(), delayMs = 2000) {
  const token = await getAccessToken(storage, fetchFn, nowSec);
  const headers = { Authorization: `Bearer ${token}` };
  const form = new FormData();
  form.append('file', new Blob([tcx], { type: 'application/xml' }), 'seance.tcx');
  form.append('data_type', 'tcx');
  form.append('activity_type', 'rowing');
  form.append('name', name);
  const up = await check(await fetchFn(`${API}/uploads`, { method: 'POST', headers, body: form }), 'Envoi Strava');

  for (let i = 0; i < 15; i++) {
    const st = await check(await fetchFn(`${API}/uploads/${up.id}`, { headers }), 'Suivi Strava');
    if (st.error) throw new Error(st.error);
    if (st.activity_id) return { activityId: st.activity_id };
    await wait(delayMs);
  }
  throw new Error("Strava traite encore la séance : elle apparaîtra d'ici quelques minutes.");
}
