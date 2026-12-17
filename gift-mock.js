/* -----------------------------------------------------------------------------
 * Fake gift-voucher answers for gift.html?mock, g.html?mock (and offers.html?mock) on localhost.
 * Loaded by config.js only from a local copy opened with ?mock. Nothing here is real.
 *
 *   gift.html?mock                 choose, "pay", and come back to the card
 *     &now=2026-12-24T19:00        pretend it is then (UK time): the Christmas send times
 *                                  show only while ahead, the default card follows the date
 *     &design=birthday             start on that card (also works without ?mock)
 *     The fake checkout checks the new fields as the server does (their email -> bad_recipient,
 *     send time outside now-5min..now+60 days -> bad_time) and keeps what it was sent in
 *     sessionStorage 'gift-mock-checkout' so it can be inspected after the redirect.
 *     A 'visit' (gift campaigns) is answered { ok: true } and appended to sessionStorage
 *     'gift-mock-visits' (a JSON list of the bodies sent), so the page's one-per-session count
 *     can be checked: gift.html?mock&src=FB_test!! sends campaign 'fb_test'.
 *   gift.html?mock&s=cs_test_...   the card; &state=pending|refunded, &used for a played one
 *     &design=christmas|birthday|plain  &msg=...  &to=  &from=  &m=30|60  &pub=mock-rs|mock-met
 *     &delivery=email|self         (default self)  &hint=a***@example.com
 *     &sendAt=<ISO>                the send time; none = straight away
 *     &status=scheduled|sent|error the line under the heading; default: scheduled when sendAt
 *                                  is ahead, else sent
 *     &notoken                     an order without a gift page (no "Copy the gift link")
 *   g.html?mock&t=mockGiftToken0000000000   the recipient's gift page
 *     &state=ready|used|refunded|not_found  (default ready)
 *     &design=christmas|birthday|plain  &msg=...  &to=  &from=  &m=30|60  &pub=
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';
  var q = new URLSearchParams(window.location.search);
  var LENGTHS = [{ minutes: 30, priceMinor: 1000 }, { minutes: 60, priceMinor: 2000 }];
  var venues = [
    { locationId: 'mock-rs', venue: 'The Rising Sun', currency: 'GBP', lengths: LENGTHS },
    { locationId: 'mock-met', venue: 'Metropolis', currency: 'GBP', lengths: LENGTHS }
  ];
  var DESIGNS = ['christmas', 'birthday', 'plain'];
  var SAMPLE = 'Happy Christmas! Thanks for a brilliant year. First round’s on you, mind.';
  var asked = 0;

  function hint(email) {
    var m = /^([^@])[^@]*@(.+)$/.exec(email || '');
    return m ? m[1] + '***@' + m[2] : '';
  }
  function venueOf(id) { return venues.filter(function (x) { return x.locationId === id; })[0] || venues[0]; }
  function param(name, fallback) { return q.has(name) ? q.get(name) : fallback; }

  window.GIFT_MOCK = {
    call: function (body) {
      return new Promise(function (resolve) {
        setTimeout(function () {
          if (body.action === 'options') return resolve({ ok: true, venues: venues });

          if (body.action === 'visit') {
            try {
              var seen = JSON.parse(sessionStorage.getItem('gift-mock-visits') || '[]');
              seen.push(body);
              sessionStorage.setItem('gift-mock-visits', JSON.stringify(seen));
            } catch (e) { /* private window */ }
            return resolve({ ok: true });
          }

          if (body.action === 'checkout') {
            try { sessionStorage.setItem('gift-mock-checkout', JSON.stringify(body)); } catch (e) { /* private window */ }
            if (body.delivery === 'email') {
              if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(body.recipientEmail || '')) {
                return resolve({ ok: false, reason: 'bad_recipient', message: 'Check their email address.' });
              }
              if (body.sendAt != null && !q.has('now')) {
                var t = Date.parse(body.sendAt);
                if (isNaN(t) || t < Date.now() - 5 * 60000 || t > Date.now() + 60 * 86400000) {
                  return resolve({ ok: false, reason: 'bad_time', message: 'Pick a time in the next two months.' });
                }
              }
            }
            var back = new URLSearchParams();
            back.set('mock', '');
            back.set('s', 'cs_test_mockGiftCard0001');
            back.set('to', body.toName || '');
            back.set('from', body.fromName || '');
            back.set('m', String(body.minutes));
            back.set('pub', body.locationId);
            back.set('design', DESIGNS.indexOf(body.design) >= 0 ? body.design : 'plain');
            back.set('msg', body.message || '');
            back.set('delivery', body.delivery === 'email' ? 'email' : 'self');
            if (body.delivery === 'email') {
              back.set('hint', hint(body.recipientEmail));
              if (body.sendAt) back.set('sendAt', body.sendAt);
            }
            return resolve({ ok: true, url: 'gift.html?' + back.toString().replace(/^mock=&/, 'mock&') });
          }

          if (body.action === 'show') {
            var state = q.get('state') || 'ready';
            if (state === 'pending' && ++asked < 3) return resolve({ ok: true, state: 'pending' });
            var v = venueOf(q.get('pub'));
            var m = Number(q.get('m')) === 30 ? 30 : 60;
            var delivery = q.get('delivery') === 'email' ? 'email' : 'self';
            var sendAt = q.get('sendAt') || null;
            var status = q.get('status') || (sendAt && Date.parse(sendAt) > Date.now() ? 'scheduled' : 'sent');
            return resolve({ ok: true, state: state === 'pending' ? 'ready' : state, code: 'GIFT-KJVX-UN7V', minutes: m,
              priceMinor: m === 30 ? 1000 : 2000, currency: 'GBP', venue: v.venue,
              toName: param('to', 'Alex'), fromName: param('from', 'Jo'),
              emailed: true, emailHint: 'j***@example.com', used: q.has('used'),
              delivery: delivery,
              recipientHint: delivery === 'email' ? param('hint', 'a***@example.com') : null,
              sendAt: delivery === 'email' ? sendAt : null,
              recipientSent: delivery === 'email' && status === 'sent',
              recipientError: delivery === 'email' && status === 'error',
              message: param('msg', SAMPLE) || null,
              design: DESIGNS.indexOf(q.get('design')) >= 0 ? q.get('design') : 'christmas',
              giftToken: q.has('notoken') ? null : 'mockGiftToken0000000000' });
          }

          if (body.action === 'gift') {
            var st = q.get('state') || 'ready';
            if (st === 'not_found' || !/^[A-Za-z0-9_-]{22,128}$/.test(body.token || '')) return resolve({ ok: false, reason: 'not_found' });
            var gv = venueOf(q.get('pub'));
            return resolve({ ok: true, state: st === 'refunded' ? 'refunded' : 'ready',
              code: st === 'refunded' ? null : 'GIFT-KJVX-UN7V',
              minutes: Number(q.get('m')) === 30 ? 30 : 60, venue: gv.venue, locationId: gv.locationId,
              toName: param('to', 'Alex'), fromName: param('from', 'Jo'),
              message: param('msg', SAMPLE) || null,
              design: DESIGNS.indexOf(q.get('design')) >= 0 ? q.get('design') : 'christmas',
              used: st === 'used' });
          }
          resolve({ ok: false, reason: 'unknown_action' });
        }, 250);
      });
    }
  };
})();
