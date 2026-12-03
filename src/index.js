import SITES from './sites.json';
import { CLIENT } from './client.js';
import { handleAdmin } from './admin.js';

// Days of daily hashes to keep, counting today: 2 keeps today and yesterday.
const HASH_KEEP_DAYS = 2;

const BOT_UA =/bot|crawl|spider|slurp|headless|preview|facebookexternalhit|curl|wget|python-requests|httpclient/i;

function today() {
  return new Date().toISOString().slice(0, 10);
}

function corsHeaders(origin) {
  return {
    'access-control-allow-origin': origin || '*',
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
    'vary': 'origin',
  };
}

function json(data, origin, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...corsHeaders(origin) },
  });
}

function originAllowed(site, origin) {
  const conf = SITES[site];
  return !!conf && conf.origins.includes(origin);
}

function anyOriginAllowed(origin) {
  return Object.values(SITES).some((c) => c.origins.includes(origin));
}

// A visitor is recognised only within one day: a hash of the address and browser with a salt that
// changes every day. The address is never stored, and the same person gets a new hash the next day.
async function dayHash(env, request, site, day) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  const ua = request.headers.get('user-agent') || '';
  const data = new TextEncoder().encode(`${env.HASH_SALT || ''}|${day}|${site}|${ip}|${ua}`);
  const digest = await crypto.subtle.digest('SHA-256', data);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

async function readBody(request) {
  try {
    return JSON.parse(await request.text());
  } catch {
    return null;
  }
}

async function handleHit(request, env) {
  const origin = request.headers.get('origin') || '';
  const body = await readBody(request);
  if (!body || !originAllowed(body.site, origin)) return json({ ok: false }, origin, 403);
  if (BOT_UA.test(request.headers.get('user-agent') || '')) return json({ ok: false, bot: true }, origin);

  const site = body.site;
  const day = today();
  const vhash = await dayHash(env, request, site, day);
  const res = await env.DB.prepare('INSERT OR IGNORE INTO daily (site, day, vhash) VALUES (?, ?, ?)').bind(site, day, vhash).run();
  if (res.meta.changes) {
    await env.DB.batch([
      env.DB.prepare('INSERT INTO daycount (site, day, n) VALUES (?, ?, 1) ON CONFLICT (site, day) DO UPDATE SET n = n + 1').bind(site, day),
      env.DB.prepare("INSERT INTO totals (site, key, total) VALUES (?, 'visit', 1) ON CONFLICT (site, key) DO UPDATE SET total = total + 1").bind(site),
    ]);
  }
  return json({ ok: true }, origin);
}

// Daily hashes are needed only to tell visitors apart within the current day. Once a day is over its
// count is already in daycount, so hashes are kept for today and yesterday and deleted after that.
async function purgeHashes(env) {
  const keepFrom = new Date(Date.now() - (HASH_KEEP_DAYS - 1) * 86400000).toISOString().slice(0, 10);
  await env.DB.prepare('DELETE FROM daily WHERE day < ?').bind(keepFrom).run();
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(purgeHashes(env));
  },

  async fetch(request, env) {
    const url = new URL(request.url);
    const origin = request.headers.get('origin') || '';

    if (request.method === 'OPTIONS') {
      return new Response(null, { status: 204, headers: corsHeaders(anyOriginAllowed(origin) ? origin : '') });
    }
    if (request.method === 'GET' && url.pathname === '/pulse.js') {
      return new Response(CLIENT, {
        headers: { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'public, max-age=3600', 'access-control-allow-origin': '*' },
      });
    }
    if (request.method === 'POST' && url.pathname === '/v1/hit') return handleHit(request, env);
    if (request.method === 'GET' && url.pathname === '/admin') return handleAdmin(url, env);
    if (url.pathname === '/') {
      return new Response('Life Matters Pulse: anonymous daily visitor counts for a few browser games and sites.\n', { headers: { 'content-type': 'text/plain' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
