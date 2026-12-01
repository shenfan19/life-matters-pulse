// The browser script served at /pulse.js. Kept as a string so the Worker can serve it as is.
// It stores no identifier and sends none, only the site name.
export const CLIENT = `(function () {
  var script = document.currentScript;
  if (!script || !script.dataset.site) return;
  var site = script.dataset.site;
  var base = new URL(script.src).origin;
  var OFF = 'lm_pulse_off';

  // Opening a page with ?pulse=off stops this browser from being counted on this site; ?pulse=on counts it again.
  try {
    var flag = new URLSearchParams(location.search).get('pulse');
    if (flag === 'off') localStorage.setItem(OFF, '1');
    if (flag === 'on') localStorage.removeItem(OFF);
  } catch (e) {}
  try { if (localStorage.getItem(OFF) === '1') return; } catch (e) {}

  var opts = { method: 'POST', headers: { 'content-type': 'text/plain' }, body: JSON.stringify({ site: site }), keepalive: true };
  if (window.AbortSignal && AbortSignal.timeout) opts.signal = AbortSignal.timeout(5000);
  fetch(base + '/v1/hit', opts).catch(function () {});
})();
`;
