// The /admin page: a line chart of distinct visitors by day, week, month or year, and a table of the same numbers.
// The server embeds the daily counts as JSON; the chart is drawn in the browser with plain SVG.

import SITES from './sites.json';

const TABLE_ROWS = 14;

// Runs in the browser. Kept as a normal function so it can be checked like the rest of the code,
// then serialised into the page with toString.
function page() {
  const D = JSON.parse(document.getElementById('pulse-data').textContent);
  const ALL = 'all';
  const series = [ALL, ...D.sites];
  const label = (s) => (s === ALL ? 'All sites' : s);
  // Colour follows the site, in sites.json order, so hiding a line never repaints the others.
  const colorVar = (s) => (s === ALL ? 'var(--ink-all)' : `var(--series-${D.sites.indexOf(s) + 1})`);

  const state = { gran: 'day', shown: new Set([ALL]), page: 0 };

  const DAY = 86400000;
  const parse = (d) => Date.parse(d + 'T00:00:00Z');
  const iso = (t) => new Date(t).toISOString().slice(0, 10);
  // Weeks start on Monday, UTC, and are named by that Monday.
  function periodOf(day, gran) {
    if (gran === 'year') return day.slice(0, 4);
    if (gran === 'month') return day.slice(0, 7);
    if (gran === 'week') {
      const t = parse(day);
      return iso(t - ((new Date(t).getUTCDay() + 6) % 7) * DAY);
    }
    return day;
  }
  const periodName = (p, gran) => (gran === 'week' ? 'Week of ' + p : p);

  // Every period from the first recorded day to today, with zeros where nobody came.
  function aggregate(gran) {
    const first = D.rows.length ? D.rows.reduce((m, r) => (r[1] < m ? r[1] : m), D.today) : D.today;
    const periods = [];
    const values = {};
    for (let t = parse(first); t <= parse(D.today); t += DAY) {
      const p = periodOf(iso(t), gran);
      if (!values[p]) {
        values[p] = Object.fromEntries(series.map((s) => [s, 0]));
        periods.push(p);
      }
    }
    for (const [site, day, n] of D.rows) {
      const v = values[periodOf(day, gran)];
      if (!v || !(site in v)) continue;
      v[site] += n;
      v[ALL] += n;
    }
    return { periods, values };
  }

  function niceMax(v) {
    if (v <= 4) return 4;
    const step = Math.pow(10, Math.floor(Math.log10(v)));
    for (const k of [1, 2, 2.5, 5, 10]) if (k * step >= v) return k * step;
    return 10 * step;
  }

  const NS = 'http://www.w3.org/2000/svg';
  function el(name, attrs, parent) {
    const e = document.createElementNS(NS, name);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    if (parent) parent.appendChild(e);
    return e;
  }

  function drawChart(agg) {
    const box = document.getElementById('chart');
    const tip = document.getElementById('tip');
    box.querySelectorAll('svg, .empty').forEach((n) => n.remove());
    tip.hidden = true;
    const shown = series.filter((s) => state.shown.has(s));
    if (!shown.length) {
      const p = document.createElement('p');
      p.className = 'empty';
      p.textContent = 'Pick at least one line in the legend.';
      box.appendChild(p);
      return;
    }
    const { periods, values } = agg;
    const W = Math.max(box.clientWidth, 280);
    const H = 300;
    const m = { top: 12, right: shown.length <= 4 ? 84 : 16, bottom: 28, left: 40 };
    const iw = W - m.left - m.right;
    const ih = H - m.top - m.bottom;
    const max = niceMax(Math.max(1, ...periods.flatMap((p) => shown.map((s) => values[p][s]))));
    const x = (i) => m.left + (periods.length === 1 ? iw / 2 : (i / (periods.length - 1)) * iw);
    const y = (v) => m.top + ih - (v / max) * ih;

    const svg = el('svg', { width: W, height: H, viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': 'Distinct visitors over time' }, box);

    for (let k = 0; k <= 4; k++) {
      const v = (max / 4) * k;
      el('line', { x1: m.left, x2: m.left + iw, y1: y(v), y2: y(v), class: k ? 'grid' : 'base' }, svg);
      el('text', { x: m.left - 6, y: y(v) + 4, 'text-anchor': 'end', class: 'axis' }, svg).textContent = Number.isInteger(v) ? v : v.toFixed(1);
    }
    // Date labels about 110px apart, always including the last period.
    const ticks = Math.max(1, Math.min(periods.length, Math.floor(iw / 110)));
    const tickIdx = new Set([periods.length - 1]);
    for (let k = 0; k < ticks; k++) tickIdx.add(ticks === 1 ? 0 : Math.round((k / (ticks - 1)) * (periods.length - 1)));
    let lastX = -Infinity;
    for (const i of [...tickIdx].sort((a, b) => a - b)) {
      if (i !== periods.length - 1 && x(periods.length - 1) - x(i) < 100) continue;
      if (x(i) - lastX < 100) continue;
      lastX = x(i);
      const anchor = periods.length === 1 ? 'middle' : i === 0 ? 'start' : i === periods.length - 1 ? 'end' : 'middle';
      el('text', { x: x(i), y: H - 8, 'text-anchor': anchor, class: 'axis' }, svg).textContent = periods[i];
    }

    for (const s of shown) {
      const pts = periods.map((p, i) => `${x(i).toFixed(1)},${y(values[p][s]).toFixed(1)}`);
      if (periods.length === 1) el('circle', { cx: x(0), cy: y(values[periods[0]][s]), r: 4, fill: colorVar(s) }, svg);
      else el('polyline', { points: pts.join(' '), fill: 'none', stroke: colorVar(s), 'stroke-width': 2, 'stroke-linejoin': 'round', 'stroke-linecap': 'round' }, svg);
    }
    // Names at the end of each line when there are few enough to read, nudged apart so they do not overlap.
    if (shown.length <= 4) {
      const last = periods.length - 1;
      const ends = shown.map((s) => ({ s, y: y(values[periods[last]][s]) })).sort((a, b) => a.y - b.y);
      for (let k = 1; k < ends.length; k++) ends[k].y = Math.max(ends[k].y, ends[k - 1].y + 14);
      const floor = m.top + ih - 4;
      if (ends.length && ends[ends.length - 1].y > floor) {
        ends[ends.length - 1].y = floor;
        for (let k = ends.length - 2; k >= 0; k--) ends[k].y = Math.min(ends[k].y, ends[k + 1].y - 14);
      }
      for (const e of ends) el('text', { x: x(last) + 8, y: e.y + 4, class: 'endlabel' }, svg).textContent = label(e.s);
    }

    const cross = el('line', { y1: m.top, y2: m.top + ih, class: 'cross', visibility: 'hidden' }, svg);
    const dots = shown.map((s) => el('circle', { r: 4, fill: colorVar(s), class: 'dot', visibility: 'hidden' }, svg));
    const hit = el('rect', { x: m.left - 8, y: m.top, width: iw + 16, height: ih, fill: 'transparent' }, svg);
    function show(evt) {
      const r = svg.getBoundingClientRect();
      const px = evt.clientX - r.left;
      const i = periods.length === 1 ? 0 : Math.max(0, Math.min(periods.length - 1, Math.round(((px - m.left) / iw) * (periods.length - 1))));
      const p = periods[i];
      cross.setAttribute('x1', x(i));
      cross.setAttribute('x2', x(i));
      cross.setAttribute('visibility', 'visible');
      shown.forEach((s, k) => {
        dots[k].setAttribute('cx', x(i));
        dots[k].setAttribute('cy', y(values[p][s]));
        dots[k].setAttribute('visibility', 'visible');
      });
      tip.innerHTML = '';
      const head = document.createElement('div');
      head.className = 'tiphead';
      head.textContent = periodName(p, state.gran);
      tip.appendChild(head);
      for (const s of shown) {
        const row = document.createElement('div');
        row.className = 'tiprow';
        row.innerHTML = '<span class="sw"></span><span></span><b></b>';
        row.children[0].style.background = colorVar(s);
        row.children[1].textContent = label(s);
        row.children[2].textContent = values[p][s];
        tip.appendChild(row);
      }
      tip.hidden = false;
      const left = x(i) + 12 + tip.offsetWidth > W ? x(i) - 12 - tip.offsetWidth : x(i) + 12;
      tip.style.left = left + 'px';
      tip.style.top = m.top + 'px';
    }
    function hide() {
      cross.setAttribute('visibility', 'hidden');
      dots.forEach((d) => d.setAttribute('visibility', 'hidden'));
      tip.hidden = true;
    }
    hit.addEventListener('pointermove', show);
    hit.addEventListener('pointerdown', show);
    hit.addEventListener('pointerleave', hide);
  }

  // Same periods as the chart, newest first and split into pages; the all-sites column comes last
  // and the all-time row stays at the bottom of every page.
  function drawTable(agg) {
    const { periods, values } = agg;
    const cols = [...D.sites, ALL];
    const total = (s) => (s === ALL ? D.sites.reduce((a, k) => a + (D.totals[k] || 0), 0) : D.totals[s] || 0);
    const pages = Math.max(1, Math.ceil(periods.length / D.tableRows));
    state.page = Math.min(Math.max(state.page, 0), pages - 1);
    const newest = periods.length - state.page * D.tableRows;
    const rows = periods.slice(Math.max(0, newest - D.tableRows), newest).reverse();
    let html = '<thead><tr><th>' + (state.gran === 'week' ? 'Week of' : state.gran === 'month' ? 'Month' : state.gran === 'year' ? 'Year' : 'Day') + '</th>'
      + cols.map((s) => '<th>' + label(s) + '</th>').join('') + '</tr></thead><tbody>';
    for (const p of rows) {
      html += '<tr><td>' + p + '</td>' + cols.map((s) => '<td>' + values[p][s] + '</td>').join('') + '</tr>';
    }
    html += '</tbody><tfoot><tr><td><b>All time</b></td>' + cols.map((s) => '<td><b>' + total(s) + '</b></td>').join('') + '</tr></tfoot>';
    document.getElementById('table').innerHTML = html;

    const pager = document.getElementById('pager');
    pager.hidden = pages === 1;
    pager.querySelector('.where').textContent = 'Page ' + (state.page + 1) + ' of ' + pages;
    pager.querySelectorAll('button').forEach((btn) => {
      const target = { newest: 0, newer: state.page - 1, older: state.page + 1, oldest: pages - 1 }[btn.dataset.go];
      btn.disabled = target < 0 || target > pages - 1 || target === state.page;
      btn.onclick = () => {
        state.page = target;
        drawTable(agg);
      };
    });
  }

  function render() {
    const agg = aggregate(state.gran);
    drawChart(agg);
    drawTable(agg);
  }

  const legend = document.getElementById('legend');
  for (const s of series) {
    const lab = document.createElement('label');
    lab.innerHTML = '<input type="checkbox"><span class="sw"></span><span></span>';
    const box = lab.children[0];
    box.checked = state.shown.has(s);
    lab.children[1].style.background = colorVar(s);
    lab.children[2].textContent = label(s);
    box.addEventListener('change', () => {
      if (box.checked) state.shown.add(s);
      else state.shown.delete(s);
      render();
    });
    legend.appendChild(lab);
  }
  // Select all or none of the lines in one click.
  const picks = document.createElement('span');
  picks.className = 'picks';
  for (const [text, on] of [['Select all', true], ['Select none', false]]) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = text;
    b.addEventListener('click', () => {
      state.shown = new Set(on ? series : []);
      legend.querySelectorAll('input').forEach((box) => { box.checked = on; });
      render();
    });
    picks.appendChild(b);
  }
  legend.appendChild(picks);
  document.querySelectorAll('#gran button').forEach((b) => {
    b.addEventListener('click', () => {
      state.gran = b.dataset.gran;
      state.page = 0;
      document.querySelectorAll('#gran button').forEach((o) => o.setAttribute('aria-pressed', o === b ? 'true' : 'false'));
      render();
    });
  });
  let timer;
  window.addEventListener('resize', () => {
    clearTimeout(timer);
    timer = setTimeout(render, 100);
  });
  render();
}

const STYLE = `
:root{color-scheme:light;--bg:#ffffff;--text:#191919;--text-2:#666666;--rule:#e4e4e4;--grid:#efefef;--ink-all:#191919;
--series-1:#257de0;--series-2:#f47230;--series-3:#00b894;--series-4:#f2a600;--series-5:#ee7fac;--series-6:#008a17;--series-7:#6a4ce2;--series-8:#ec4647}
@media (prefers-color-scheme:dark){:root:not([data-theme="light"]){color-scheme:dark;--bg:#191919;--text:#efefef;--text-2:#9c9c9c;--rule:#383838;--grid:#2a2a2a;--ink-all:#efefef;
--series-1:#338ced;--series-2:#e76624;--series-3:#00a888;--series-4:#d28e05;--series-5:#e24d8b;--series-6:#0aac23;--series-7:#9887ef;--series-8:#eb6263}}
:root[data-theme="dark"]{color-scheme:dark;--bg:#191919;--text:#efefef;--text-2:#9c9c9c;--rule:#383838;--grid:#2a2a2a;--ink-all:#efefef;
--series-1:#338ced;--series-2:#e76624;--series-3:#00a888;--series-4:#d28e05;--series-5:#e24d8b;--series-6:#0aac23;--series-7:#9887ef;--series-8:#eb6263}
body{font:14px system-ui,sans-serif;margin:24px 16px;color:var(--text);background:var(--bg);max-width:1100px}
h2{font-size:18px;margin:0 0 6px}p{color:var(--text-2);margin:0 0 14px}
.controls{display:flex;flex-wrap:wrap;gap:8px 20px;align-items:center;margin:0 0 10px}
#gran{display:flex}#gran button{font:inherit;padding:4px 12px;border:1px solid var(--rule);background:var(--bg);color:var(--text);cursor:pointer}
#gran button+button{border-left:none}#gran button[aria-pressed="true"]{background:var(--text);color:var(--bg)}
#legend{display:flex;flex-wrap:wrap;gap:4px 14px}.picks{display:flex;gap:6px}.picks button{font:inherit;font-size:12px;padding:1px 8px;border:1px solid var(--rule);border-radius:3px;background:var(--bg);color:var(--text-2);cursor:pointer}.picks button:hover{color:var(--text)}#legend label{display:flex;align-items:center;gap:5px;cursor:pointer}
.sw{display:inline-block;width:10px;height:10px;border-radius:2px}
#chart{position:relative;margin:0 0 24px}
.grid{stroke:var(--grid)}.base{stroke:var(--rule)}.axis{fill:var(--text-2);font-size:11px}.endlabel{fill:var(--text);font-size:12px}
.cross{stroke:var(--text-2);stroke-dasharray:2 3}.dot{stroke:var(--bg);stroke-width:2}
#tip{position:absolute;background:var(--bg);border:1px solid var(--rule);border-radius:4px;padding:6px 8px;font-size:12px;pointer-events:none;box-shadow:0 2px 8px rgba(0,0,0,.12)}
.tiphead{color:var(--text-2);margin:0 0 4px}.tiprow{display:flex;align-items:center;gap:6px}.tiprow b{margin-left:auto;padding-left:12px}
.empty{padding:40px 0;text-align:center}
.tablewrap{overflow-x:auto}table{border-collapse:collapse}tfoot td{border-top:2px solid var(--text-2)}#pager{display:flex;flex-wrap:wrap;align-items:center;gap:6px;margin:10px 0 0}#pager[hidden]{display:none}#pager button{font:inherit;font-size:12px;padding:2px 10px;border:1px solid var(--rule);border-radius:3px;background:var(--bg);color:var(--text);cursor:pointer}#pager button:disabled{color:var(--text-2);opacity:.5;cursor:default}.where{color:var(--text-2);font-size:12px;padding:0 6px}
td,th{border:1px solid var(--rule);padding:4px 10px;white-space:nowrap;text-align:right}th:first-child,td:first-child{text-align:left}
th:last-child,td:last-child{border-left:2px solid var(--text-2)}
`;

export async function handleAdmin(url, env) {
  if (!env.ADMIN_TOKEN || url.searchParams.get('token') !== env.ADMIN_TOKEN) {
    return new Response('Not found', { status: 404 });
  }
  const daily = (await env.DB.prepare('SELECT site, day, COUNT(*) AS n FROM daily GROUP BY site, day').all()).results;
  const totals = (await env.DB.prepare("SELECT site, total FROM totals WHERE key = 'visit'").all()).results;
  const data = {
    sites: Object.keys(SITES),
    rows: daily.map((r) => [r.site, r.day, r.n]),
    totals: Object.fromEntries(totals.map((r) => [r.site, r.total])),
    today: new Date().toISOString().slice(0, 10),
    tableRows: TABLE_ROWS,
  };
  const json = JSON.stringify(data).replace(/</g, '\\u003c');

  const html = '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">'
    + `<title>Pulse</title><style>${STYLE}</style>`
    + '<h2>Distinct visitors, UTC</h2>'
    + '<p>A week, month or year is the sum of its daily visitors, and so is all time, so a person who comes back on another day counts again. Weeks start on Monday, and the latest week, month or year is still running.</p>'
    + '<div class="controls"><div id="gran" role="group" aria-label="Period">'
    + '<button data-gran="day" aria-pressed="true">Day</button><button data-gran="week" aria-pressed="false">Week</button><button data-gran="month" aria-pressed="false">Month</button><button data-gran="year" aria-pressed="false">Year</button>'
    + '</div><div id="legend"></div></div>'
    + '<div id="chart"><div id="tip" hidden></div></div>'
    + `<div class="tablewrap"><table id="table"></table></div>`
    + `<div id="pager" hidden><button data-go="newest">« Newest</button><button data-go="newer">‹ Newer</button>`
    + `<span class="where"></span><button data-go="older">Older ›</button><button data-go="oldest">Oldest »</button></div>`
    + `<script type="application/json" id="pulse-data">${json}</script>`
    // The bundler wraps functions in __name(fn, "name") to keep their names; give the browser a stand-in.
    + `<script>var __name = function (f) { return f; };(${page.toString()})();</script>`;
  return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' } });
}
