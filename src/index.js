import SITES from './sites.json';
import { CLIENT } from './client.js';

const BOT_UA = /bot|crawl|spider|slurp|headless|preview|facebookexternalhit|curl|wget|python-requests|httpclient/i;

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

function eventAllowed(site, key) {
  return SITES[site].events.some((p) => new RegExp(p).test(key));
}

function cleanPage(page) {
  if (typeof page !== 'string') return '/';
  let p = page.split('?')[0].split('#')[0].slice(0, 200);
  if (!p.startsWith('/')) p = '/' + p;
  if (p.length > 1 && p.endsWith('/')) p = p.slice(0, -1);
  return p;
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

async function bump(env, site, key) {
  const row = await env.DB.prepare(
    'INSERT INTO totals (site, key, total) VALUES (?, ?, 1) ON CONFLICT (site, key) DO UPDATE SET total = total + 1 RETURNING total'
  ).bind(site, key).first();
  return row.total;
}

async function total(env, site, key) {
  const t = await env.DB.prepare('SELECT total FROM totals WHERE site = ? AND key = ?').bind(site, key).first();
  return t ? t.total : 0;
}

async function readBody(request) {
  try {
    return JSON.parse(await request.text());
  } catch {
    return null;
  }
}

async function handlePost(request, env, kind) {
  const origin = request.headers.get('origin') || '';
  const body = await readBody(request);
  if (!body || !originAllowed(body.site, origin)) return json({ ok: false }, origin, 403);
  if (BOT_UA.test(request.headers.get('user-agent') || '')) return json({ ok: false, bot: true }, origin);

  const site = body.site;
  const day = today();
  const vhash = await dayHash(env, request, site, day);

  if (kind === 'hit') {
    const page = cleanPage(body.page);
    const [siteNew, pageNew] = await env.DB.batch([
      env.DB.prepare('INSERT OR IGNORE INTO daily (site, day, vhash) VALUES (?, ?, ?)').bind(site, day, vhash),
      env.DB.prepare('INSERT OR IGNORE INTO daily_page (site, page, day, vhash) VALUES (?, ?, ?, ?)').bind(site, page, day, vhash),
    ]);
    const visits = siteNew.meta.changes ? await bump(env, site, 'visit') : await total(env, site, 'visit');
    if (pageNew.meta.changes) await bump(env, site, `page:${page}`);
    const today_ = await env.DB.prepare('SELECT COUNT(*) AS n FROM daily WHERE site = ? AND day = ?').bind(site, day).first();
    return json({ ok: true, today: today_.n, visits }, origin);
  }

  const key = String(body.key || '');
  if (!eventAllowed(site, key)) return json({ ok: false }, origin, 400);
  const res = await env.DB.prepare('INSERT OR IGNORE INTO daily_event (site, key, day, vhash) VALUES (?, ?, ?, ?)')
    .bind(site, key, day, vhash).run();
  if (res.meta.changes) {
    const n = await bump(env, site, key);
    return json({ ok: true, key, rank: n, total: n, first: true }, origin);
  }
  return json({ ok: true, key, total: await total(env, site, key), first: false }, origin);
}

async function handleCount(url, env, origin) {
  const site = url.searchParams.get('site') || '';
  const key = url.searchParams.get('key') || '';
  if (!SITES[site]) return json({ ok: false }, origin, 400);
  return json({ ok: true, site, key, total: await total(env, site, key) }, origin);
}

function esc(s) {
  return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
}

async function handleAdmin(url, env) {
  if (!env.ADMIN_TOKEN || url.searchParams.get('token') !== env.ADMIN_TOKEN) {
    return new Response('Not found', { status: 404 });
  }
  const since = new Date(Date.now() - 13 * 86400000).toISOString().slice(0, 10);
  const daily = (await env.DB.prepare(
    'SELECT site, day, COUNT(*) AS n FROM daily WHERE day >= ? GROUP BY site, day ORDER BY day DESC, site'
  ).bind(since).all()).results;
  const totals = (await env.DB.prepare('SELECT site, key, total FROM totals ORDER BY site, total DESC').all()).results;

  const sites = Object.keys(SITES);
  const days = [...new Set(daily.map((r) => r.day))];
  const cell = (site, day) => (daily.find((r) => r.site === site && r.day === day) || { n: 0 }).n;
  const allTime = (site) => (totals.find((r) => r.site === site && r.key === 'visit') || { total: 0 }).total;

  let html = '<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + '<title>Pulse</title><style>body{font:14px system-ui,sans-serif;margin:24px;color:#222}table{border-collapse:collapse;margin:0 0 28px}'
    + 'td,th{border:1px solid #ddd;padding:4px 10px;text-align:right}th:first-child,td:first-child{text-align:left}</style>';
  html += '<h2>Distinct visitors per day, UTC</h2><p>All time is the sum of daily visitors, so a person who comes back on another day counts again.</p><table><tr><th>Day</th>' + sites.map((s) => `<th>${esc(s)}</th>`).join('') + '</tr>';
  html += '<tr><td><b>All time</b></td>' + sites.map((s) => `<td><b>${allTime(s)}</b></td>`).join('') + '</tr>';
  for (const d of days) html += `<tr><td>${esc(d)}</td>` + sites.map((s) => `<td>${cell(s, d)}</td>`).join('') + '</tr>';
  html += '</table><h2>Pages and events, summed daily visitors</h2><p>Each row is a page other than the front page, or an event a game sends: act:arrive from Care when someone arrives, era: and an era id from Past when someone opens that era. A visitor counts once a day for each row.</p><table><tr><th>Site</th><th>Key</th><th>Count</th></tr>';
  // the site visit and its front page repeat the all-time row above, so only other pages and events are listed
  for (const r of totals) if (r.key !== 'visit' && r.key !== 'page:/') html += `<tr><td>${esc(r.site)}</td><td>${esc(r.key)}</td><td>${r.total}</td></tr>`;
  html += '</table>';
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}

export default {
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
    if (request.method === 'POST' && url.pathname === '/v1/hit') return handlePost(request, env, 'hit');
    if (request.method === 'POST' && url.pathname === '/v1/event') return handlePost(request, env, 'event');
    if (request.method === 'GET' && url.pathname === '/v1/count') return handleCount(url, env, anyOriginAllowed(origin) ? origin : '*');
    if (request.method === 'GET' && url.pathname === '/admin') return handleAdmin(url, env);
    if (url.pathname === '/') {
      return new Response('Life Matters Pulse: anonymous counts for a few browser games and sites.\n', { headers: { 'content-type': 'text/plain' } });
    }
    return new Response('Not found', { status: 404 });
  },
};
