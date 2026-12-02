// Cloudflare Worker (gratis). Menyimpan Client Secret merek, menukar kode login jadi token, dan meneruskan panggilan API
// (karena API merek umumnya tidak boleh dipanggil langsung dari browser). Token pengguna tidak disimpan di sini.
// Secrets (wrangler secret put): FITBIT_ID/FITBIT_SECRET, OURA_ID/OURA_SECRET, WHOOP_ID/WHOOP_SECRET, WITHINGS_ID/WITHINGS_SECRET, POLAR_ID/POLAR_SECRET, STRAVA_ID/STRAVA_SECRET
// Variabel: ALLOWED_ORIGIN = https://namaanda.github.io
const P = {
  fitbit: { token: 'https://api.fitbit.com/oauth2/token', basic: true, hosts: ['api.fitbit.com'] },
  oura: { token: 'https://api.ouraring.com/oauth/token', hosts: ['api.ouraring.com'] },
  whoop: { token: 'https://api.prod.whoop.com/oauth/oauth2/token', hosts: ['api.prod.whoop.com'] },
  withings: { token: 'https://wbsapi.withings.net/v2/oauth2', withings: true, hosts: ['wbsapi.withings.net'] },
  polar: { token: 'https://polarremote.com/v2/oauth2/token', basic: true, hosts: ['www.polaraccesslink.com'] },
  strava: { token: 'https://www.strava.com/oauth/token', hosts: ['www.strava.com'] },
};
export default {
  async fetch(req, env) {
    const origin = req.headers.get('Origin') || '';
    const cors = { 'Access-Control-Allow-Origin': env.ALLOWED_ORIGIN, 'Access-Control-Allow-Headers': 'Content-Type', 'Access-Control-Allow-Methods': 'POST,OPTIONS', Vary: 'Origin' };
    const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { ...cors, 'Content-Type': 'application/json' } });
    if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
    if (origin !== env.ALLOWED_ORIGIN) return json({ error: 'Origin tidak diizinkan' }, 403);
    if (req.method !== 'POST') return json({ error: 'POST saja' }, 405);
    const path = new URL(req.url).pathname;
    const b = await req.json().catch(() => ({}));
    const p = P[b.provider]; if (!p) return json({ error: 'Merek tidak dikenal' }, 400);
    const id = env[b.provider.toUpperCase() + '_ID'], secret = env[b.provider.toUpperCase() + '_SECRET'];
    if (path === '/token' || path === '/refresh') {
      const f = new URLSearchParams();
      if (p.withings) { f.set('action', 'requesttoken'); f.set('client_id', id); f.set('client_secret', secret); }
      if (path === '/token') { f.set('grant_type', 'authorization_code'); f.set('code', b.code); f.set('redirect_uri', b.redirect_uri); if (b.code_verifier) f.set('code_verifier', b.code_verifier); }
      else { f.set('grant_type', 'refresh_token'); f.set('refresh_token', b.refresh_token); }
      if (p.withings && path === '/refresh') f.set('action', 'requesttoken');
      const h = { 'Content-Type': 'application/x-www-form-urlencoded' };
      if (p.basic) h.Authorization = 'Basic ' + btoa(id + ':' + secret); else if (!p.withings) { f.set('client_id', id); f.set('client_secret', secret); }
      const r = await fetch(p.token, { method: 'POST', headers: h, body: f });
      let j = await r.json().catch(() => ({}));
      if (p.withings && j.body) j = j.body;
      return json(j, r.ok ? 200 : 400);
    }
    if (path === '/proxy') {
      const u = new URL(b.url);
      if (u.protocol !== 'https:' || !p.hosts.includes(u.hostname)) return json({ error: 'Alamat tidak diizinkan' }, 400);
      const h = { Authorization: 'Bearer ' + b.access_token };
      let body;
      if (b.form) { h['Content-Type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams(b.form); }
      const r = await fetch(u, { method: b.method || 'GET', headers: h, body });
      return json(await r.json().catch(() => ({})), r.status < 500 ? 200 : 502);
    }
    return json({ error: 'Tidak ada' }, 404);
  },
};
