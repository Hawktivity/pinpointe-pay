/* -----------------------------------------------------------------------------
 * Fake gift-voucher answers for gift.html?mock (and offers.html?mock) on localhost.
 * Loaded by config.js only from a local copy opened with ?mock. Nothing here is real.
 *   gift.html?mock                 choose, "pay", and come back to the card
 *   gift.html?mock&s=cs_test_...   the card; &state=pending|refunded, &used for a played one
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';
  var q = new URLSearchParams(window.location.search);
  var LENGTHS = [{ minutes: 30, priceMinor: 1000 }, { minutes: 60, priceMinor: 2000 }];
  var venues = [
    { locationId: 'mock-rs', venue: 'The Rising Sun', currency: 'GBP', lengths: LENGTHS },
    { locationId: 'mock-met', venue: 'Metropolis', currency: 'GBP', lengths: LENGTHS }
  ];
  var asked = 0;
  window.GIFT_MOCK = {
    call: function (body) {
      return new Promise(function (resolve) {
        setTimeout(function () {
          if (body.action === 'options') return resolve({ ok: true, venues: venues });
          if (body.action === 'checkout') {
            var name = encodeURIComponent(body.toName || '');
            return resolve({ ok: true, url: 'gift.html?mock&s=cs_test_mockGiftCard0001&to=' + name + '&from=' + encodeURIComponent(body.fromName || '') + '&m=' + body.minutes + '&pub=' + body.locationId });
          }
          if (body.action === 'show') {
            var state = q.get('state') || 'ready';
            if (state === 'pending' && ++asked < 3) return resolve({ ok: true, state: 'pending' });
            var v = venues.filter(function (x) { return x.locationId === q.get('pub'); })[0] || venues[0];
            var m = Number(q.get('m')) === 30 ? 30 : 60;
            return resolve({ ok: true, state: state === 'pending' ? 'ready' : state, code: 'GIFT-KJVX-UN7V', minutes: m,
              priceMinor: m === 30 ? 1000 : 2000, currency: 'GBP', venue: v.venue,
              toName: q.has('to') ? q.get('to') : 'Alex', fromName: q.has('from') ? q.get('from') : 'Jo',
              emailed: true, emailHint: 'j***@example.com', used: q.has('used') });
          }
          resolve({ ok: false, reason: 'unknown_action' });
        }, 250);
      });
    }
  };
})();
