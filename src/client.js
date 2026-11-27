// The browser script served at /pulse.js. Kept as a string so the Worker can serve it as is.
export const CLIENT = `(function () {
  var script = document.currentScript;
  if (!script || !script.dataset.site) return;
  var site = script.dataset.site;
  var base = new URL(script.src).origin;

  function visitorId() {
    try {
      var id = localStorage.getItem('lm_pulse_vid');
      if (!id) {
        id = (crypto.randomUUID ? crypto.randomUUID() : String(Math.random()).slice(2) + Date.now());
        localStorage.setItem('lm_pulse_vid', id);
      }
      return id;
    } catch (e) {
      if (!window.__lmPulseVid) window.__lmPulseVid = String(Math.random()).slice(2) + Date.now();
      return window.__lmPulseVid;
    }
  }

  function post(path, body) {
    body.site = site;
    body.vid = visitorId();
    var opts = { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify(body), keepalive: true };
    if (window.AbortSignal && AbortSignal.timeout) opts.signal = AbortSignal.timeout(5000);
    return fetch(base + path, opts)
      .then(function (r) { return r.ok ? r.json() : null; })
      .catch(function () { return null; });
  }

  var api = {
    site: site,
    hit: function (page) { return post('/v1/hit', { page: page || location.pathname }); },
    event: function (key) { return post('/v1/event', { key: key }); },
    count: function (key) {
      return fetch(base + '/v1/count?site=' + encodeURIComponent(site) + '&key=' + encodeURIComponent(key))
        .then(function (r) { return r.ok ? r.json() : null; })
        .catch(function () { return null; });
    }
  };
  api.ready = script.dataset.auto === 'false' ? Promise.resolve(null) : api.hit();
  window.LMPulse = api;
})();
`;
