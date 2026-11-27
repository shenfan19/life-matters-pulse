// The browser script served at /pulse.js. Kept as a string so the Worker can serve it as is.
// It stores no identifier and sends none. The only thing it keeps in the browser is the rank
// a visitor was given for an event, so the page can show it again without asking the server.
export const CLIENT = `(function () {
  var script = document.currentScript;
  if (!script || !script.dataset.site) return;
  var site = script.dataset.site;
  var base = new URL(script.src).origin;
  var RANKS = 'lm_pulse_ranks';
  var OFF = 'lm_pulse_off';

  // Opening a page with ?pulse=off stops this browser from being counted on this site; ?pulse=on counts it again.
  try {
    var flag = new URLSearchParams(location.search).get('pulse');
    if (flag === 'off') localStorage.setItem(OFF, '1');
    if (flag === 'on') localStorage.removeItem(OFF);
  } catch (e) {}
  function counted() {
    try { return localStorage.getItem(OFF) !== '1'; } catch (e) { return true; }
  }

  function readRanks() {
    try { return JSON.parse(localStorage.getItem(RANKS) || '{}'); } catch (e) { return {}; }
  }
  function saveRank(key, value) {
    try { var r = readRanks(); r[site + ':' + key] = value; localStorage.setItem(RANKS, JSON.stringify(r)); } catch (e) {}
  }

  function call(method, path, body) {
    if (body && !counted()) return Promise.resolve(null);
    var opts = { method: method };
    if (body) { body.site = site; opts.headers = { 'content-type': 'text/plain' }; opts.body = JSON.stringify(body); opts.keepalive = true; }
    if (window.AbortSignal && AbortSignal.timeout) opts.signal = AbortSignal.timeout(5000);
    return fetch(base + path, opts)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  var api = {
    site: site,
    hit: function (page) { return call('POST', '/v1/hit', { page: page || location.pathname }); },
    // Resolves to { rank, total, first }. The rank is kept in the browser after the first time.
    event: function (key) {
      var kept = readRanks()[site + ':' + key];
      if (kept) return Promise.resolve({ ok: true, key: key, rank: kept, first: false, kept: true });
      return call('POST', '/v1/event', { key: key }).then(function (res) {
        if (res && res.ok && res.rank) saveRank(key, res.rank);
        return res;
      });
    },
    count: function (key) {
      return call('GET', '/v1/count?site=' + encodeURIComponent(site) + '&key=' + encodeURIComponent(key));
    }
  };
  api.ready = script.dataset.auto === 'false' ? Promise.resolve(null) : api.hit();
  window.LMPulse = api;
})();
`;
