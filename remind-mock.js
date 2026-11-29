/* -----------------------------------------------------------------------------
 * A fake reminder backend for walking remind.html's screens on a local copy:
 *   http://localhost:8000/remind.html?mock#AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA         confirm
 *   http://localhost:8000/remind.html?mock&stop=1#AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA  unsubscribe
 *   ...&case=unsub   confirm after unsubscribing      ...&case=gone   a dead link
 *   ...&case=down    the server is down
 * Loaded by config.js only on localhost and only with ?mock.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var which = new URLSearchParams(window.location.search).get('case') || '';
  var later = function () { return new Promise(function (r) { setTimeout(r, 350); }); };

  window.PAY_CONFIG.remindTransport = function (request) {
    return later().then(function () {
      if (which === 'down') throw new Error('offline');
      if (which === 'gone') return { ok: false, error: 'not_found' };
      if (request.action === 'remind_confirm') {
        return which === 'unsub' ? { ok: false, error: 'unsubscribed' } : { ok: true, venue: 'The Rising Sun', minutes: 10 };
      }
      if (request.action === 'remind_unsubscribe') return { ok: true };
      return { ok: false, error: 'unknown_action' };
    });
  };
})();
