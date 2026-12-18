/* -----------------------------------------------------------------------------
 * Made-up sessions for walking through the dashboard without Google or a
 * database. Loaded only on a local copy opened with ?mock (config.js gates it on
 * the hostname), never on a deployed one. Nothing here is real.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var seed = 20261116;
  function rnd() { seed = (seed * 1103515245 + 12345) % 2147483648; return seed / 2147483648; }
  function pick(a) { return a[Math.floor(rnd() * a.length)]; }

  var BOARDS = [
    { suiteRowId: 'mock-rs-1', board: 'The Rising Sun board 1 (PC1)', venue: 'The Rising Sun', locationId: 'mock-rs' },
    { suiteRowId: 'mock-oa-1', board: 'Oxford Arms board 1 (PC2)', venue: 'Oxford Arms board 1 (PC2)', locationId: 'mock-oa' }
  ];
  var GAMES = [10, 10, 10, 7, 7, 3, 3, 5, 5, 1, 8, 2, 6, 4, 9];
  var HINTS = ['SJXV', 'HC48', 'ZX2J', 'KNVW', 'MUGE', '6SY5', 'Q7PD', 'T3LM'];
  var FIRST = ['Sam', 'Alex', 'Jo', 'Chris', 'Pat', 'Robin', 'Charlie', 'Jamie', 'Morgan', 'Taylor', 'Casey', 'Drew'];
  var LAST = ['Smith', 'Jones', 'Taylor', 'Brown', 'Wilson', 'Evans', 'Walker', 'Wright'];
  var stripeCounter = 0;
  function stripeRef(amount, heads) {
    stripeCounter++;
    return { checkoutSession: 'cs_test_mock' + String(100000 + stripeCounter), paymentIntent: 'pi_mock' + stripeCounter,
             amountMinor: amount, refundedMinor: 0, live: false };
  }

  var rows = [];
  var now = Date.now();
  for (var i = 0; i < 70; i++) {
    var b = rnd() < 0.8 ? BOARDS[0] : BOARDS[1];
    var daysAgo = Math.floor(Math.pow(rnd(), 1.6) * 34);
    var start = new Date(now - daysAgo * 864e5);
    start.setUTCHours(12 + Math.floor(rnd() * 10), Math.floor(rnd() * 60), 0, 0);
    if (start.getTime() > now) start = new Date(now - 3600e3 * (1 + rnd() * 3));
    var heads = 1 + Math.floor(rnd() * 4);
    var minutes = pick([15, 15, 30, 60]);
    var how = rnd();
    var acts = [];
    var at = start.toISOString();
    if (how < 0.55) {
      acts.push({ kind: 'new', paidVia: 'card', at: at, players: heads, minutes: minutes, priceMinor: heads * minutes / 60 * 1000,
        currency: 'GBP', isTest: false, acked: true, voucher: null, sharesPaid: heads > 1 && rnd() < 0.3 ? 2 : 1,
        refundedMinor: rnd() < 0.05 ? 500 : 0 });
      var newAct = acts[acts.length - 1];
      // Now and then an ambassador's covered share (25 Nov 2026): part of the price nobody paid.
      if (heads > 1 && rnd() < 0.2) {
        newAct.compMinor = Math.min(Math.floor(newAct.priceMinor / heads), 500);
        newAct.ambassador = { name: 'Jess Example' };
      }
      newAct.stripe = newAct.sharesPaid === 2
        ? [stripeRef(newAct.priceMinor / 2), stripeRef(newAct.priceMinor / 2)]
        : [stripeRef(newAct.priceMinor)];
    } else if (how < 0.65) {
      // Free minutes earned by the players' emails (26 Nov 2026): GBP 0, 5 a head up to 20.
      minutes = Math.min(20, 5 * heads);
      acts.push({ kind: 'new', paidVia: 'free', at: at, players: heads, minutes: minutes, priceMinor: 0,
        currency: 'GBP', isTest: false, acked: true, voucher: null, sharesPaid: 0, refundedMinor: 0 });
    } else if (how < 0.92) {
      minutes = 15;
      acts.push({ kind: 'new', paidVia: 'voucher', at: at, players: heads, minutes: 15, priceMinor: heads * 250,
        currency: 'GBP', isTest: false, acked: true, voucher: { hint: pick(HINTS), batch: 'The Rising Sun 15-minute tasters, 14 Nov 2026', maxMinutes: 15 },
        sharesPaid: 0, refundedMinor: 0 });
    }
    if (acts.length && rnd() < 0.15) {
      acts.push({ kind: 'ext', paidVia: 'card', at: new Date(start.getTime() + minutes * 60e3).toISOString(), players: heads, minutes: 30,
        priceMinor: heads * 500, currency: 'GBP', isTest: false, acked: rnd() < 0.8, voucher: null, sharesPaid: 1, refundedMinor: 0,
        stripe: [stripeRef(heads * 500)] });
      minutes += 30;
    }
    if (acts.length && rnd() < 0.1) {
      acts.push({ kind: 'join', paidVia: 'card', at: new Date(start.getTime() + 6 * 60e3).toISOString(), players: 1, minutes: minutes - 6,
        priceMinor: 250, currency: 'GBP', isTest: false, acked: false, voucher: null, sharesPaid: 1, refundedMinor: 0,
        stripe: [stripeRef(250)] });
      heads++;
    }
    var isTest = rnd() < 0.12;
    acts.forEach(function (a) { a.isTest = isTest; });
    var uploaded = daysAgo > 0 || rnd() < 0.7;
    var len = minutes - Math.floor(rnd() * 3);
    var games = [];
    if (uploaded) {
      var t = start.getTime() + 60e3;
      while (t < start.getTime() + len * 60e3) {
        var secs = 120 + Math.floor(rnd() * 600);
        games.push({ typeId: pick(GAMES), startedAt: new Date(t).toISOString(), completed: rnd() < 0.85, seconds: secs,
          rounds: 3 + Math.floor(rnd() * 10), players: heads });
        t += secs * 1000 + 30e3;
      }
    }
    rows.push({
      sessionId: 'SMOCK' + (100000 + i), suiteRowId: b.suiteRowId, board: b.board, venue: b.venue, locationId: b.locationId,
      startedAt: start.toISOString(), boardStartedAt: uploaded ? start.toISOString() : null,
      boardEndedAt: uploaded ? new Date(start.getTime() + len * 60e3).toISOString() : null,
      uploaded: uploaded, isTest: isTest, activations: acts,
      guests: (function () {
        var u18 = rnd() < 0.1 ? 1 : 0, extra = rnd() < 0.1 ? 1 : 0;
        return uploaded
          ? { registered: heads + extra, registeredUnder18: u18, played: games.length ? heads : 0, playedUnder18: games.length ? u18 : 0, remembered: rnd() < 0.3 ? 1 : 0 }
          : { registered: 0, registeredUnder18: 0, played: 0, playedUnder18: 0, remembered: 0 };
      })(),
      games: games,
      people: uploaded ? Array.from({ length: heads }, function (_, k) {
        var first = pick(FIRST), last = pick(LAST), kid = k === heads - 1 && rnd() < 0.1;
        var left = !kid && rnd() < 0.5, kept = !kid && rnd() < 0.2;
        return { name: kid ? first : (kept ? first + ' ' + last : first), under18: kid, played: games.length > 0,
                 remembered: kept, email: left || kept ? first.toLowerCase() + '.' + last.toLowerCase() + '@example.com' : null,
                 mobile: left || kept ? '07700 900' + String(100 + Math.floor(rnd() * 899)) : null,
                 marketing: !kid && rnd() < 0.3,
                 clipsEmail: (left || kept) && rnd() < 0.7 ? {
                   claimId: 'xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx'.replace(/x/g, function () { return Math.floor(rnd() * 16).toString(16); }),
                   sentAt: new Date(start.getTime() + (len + 5) * 60e3).toISOString(),
                   openedAt: rnd() < 0.4 ? new Date(start.getTime() + (len + 95) * 60e3).toISOString() : null,
                   gone: daysAgo > 30 } : null };
      }) : []
    });
  }
  // A private evening (2 Dec 2026): one session for the night, a voucher-shaped GBP 0 activation
  // with no code, and the fee on the event, collected by the venue.
  var evStart = new Date(now - 5 * 864e5); evStart.setUTCHours(19, 30, 0, 0);
  var evEnd = new Date(evStart.getTime() + 3 * 3600e3);
  var evGames = [];
  for (var g = 0; g < 9; g++) {
    evGames.push({ typeId: pick(GAMES), startedAt: new Date(evStart.getTime() + (45 + g * 15) * 60e3).toISOString(),
      completed: true, seconds: 600, rounds: 6, players: 4 });
  }
  rows.push({
    sessionId: 'SMOCKEVENT', suiteRowId: 'mock-met-1', board: 'Metropolis board 1 (PC2)', venue: 'Metropolis Epsom',
    locationId: 'mock-met', startedAt: new Date(evStart.getTime() + 45 * 60e3).toISOString(),
    boardStartedAt: new Date(evStart.getTime() + 45 * 60e3).toISOString(), boardEndedAt: evEnd.toISOString(),
    uploaded: true, isTest: false,
    activations: [{ kind: 'new', paidVia: 'voucher', at: new Date(evStart.getTime() + 45 * 60e3).toISOString(), players: 1,
      minutes: 135, priceMinor: 0, currency: 'GBP', isTest: false, acked: true, voucher: null, sharesPaid: 0, refundedMinor: 0 }],
    guests: { registered: 14, registeredUnder18: 0, played: 12, playedUnder18: 0, remembered: 0 },
    games: evGames, people: []
  });
  var events = [{ id: 'mock-event-1', locationId: 'mock-met', venue: 'Metropolis Epsom', client: 'everyone',
    startsAt: evStart.toISOString(), endsAt: evEnd.toISOString(), priceMinor: 30000, currency: 'GBP',
    collectedBy: 'venue', sessions: ['SMOCKEVENT'] }];

  rows.forEach(function (r) { r.clipsEmailsSent = r.people.filter(function (p) { return p.clipsEmail; }).length; });
  // "How did you hear about us?" (3 Dec 2026): most uploaded groups answer; under-18s never do.
  var HEARD = ['friend', 'friend', 'staff', 'leaflet', 'social', 'google', 'saw_board', 'saw_board', 'played_before'];
  rows.forEach(function (r) {
    if (r.sessionId === 'SMOCKEVENT') { r.heardFrom = null; return; }
    // The pay page's answer (18 Dec 2026): about half the paying phones answer after paying.
    var paid = (r.activations || []).some(function (a) { return a.paidVia === 'card'; });
    r.payHeard = paid && rnd() < 0.5 ? pick(HEARD) : null;
    if (!r.uploaded || rnd() < 0.25) { r.heardFrom = r.payHeard; r.paySaid = !!r.payHeard; return; }
    r.heardFrom = pick(HEARD);
    var first = r.people.filter(function (p) { return !p.under18; })[0];
    if (first) first.heardFrom = r.heardFrom;
  });
  // Where each group came from (11 Dec 2026), by the database's priority: codes, vouchers, the
  // free first go, the queue, what they said, unknown. Made up from what each row already holds.
  var STAFF = [['Georgia', 'GEORGIA2'], ['Katy', 'KATY2'], ['Ruth', 'RUTH2'], ['Sam', 'SAM7']];
  rows.forEach(function (r, k) {
    var first = (r.activations || [])[0];
    var x = rnd();
    if (first && first.voucher) r.source = { kind: 'voucher', label: first.voucher.batch };
    else if (first && first.paidVia === 'free') r.source = { kind: 'free' };
    else if (first && first.paidVia === 'card' && x < 0.18) {
      var st = pick(STAFF);
      r.source = { kind: 'staff', person: st[0], code: st[1], reversed: false, rewardMinor: 200, offMinor: Math.round(first.priceMinor * 0.25) };
    } else if (first && first.paidVia === 'card' && x < 0.26) r.source = { kind: 'leaflet', code: 'EPSOM', reversed: false, rewardMinor: 0, offMinor: Math.round(first.priceMinor * 0.25) };
    else if (first && first.paidVia === 'card' && x < 0.36) r.source = { kind: 'queue', src: rnd() < 0.6 ? 'qr' : (Date.now() - new Date(r.startedAt).getTime() < 6 * 864e5 && rnd() < 0.7 ? 'meta-120210000000001' : null) };
    else if (r.heardFrom) r.source = { kind: 'heard', heardFrom: r.heardFrom };
    else r.source = { kind: 'unknown' };
    r.heardVia = r.paySaid ? 'pay' : r.heardFrom ? (rnd() < 0.4 ? 'phone' : 'board') : null;
    delete r.paySaid;
    r.returning = r.uploaded ? rnd() < 0.15 : null;
  });
  // Gift vouchers (18 Dec 2026): bought on the gift page days before, played on the board as a
  // voucher whose batch is a gift. Some voucher sessions become gift plays; more gifts are sold
  // and not played yet; the odd one is a test.
  var gifts = [], giftN = 0;
  function giftOrder(loc, minutes, soldAt, playedAt, isTest) {
    giftN++;
    gifts.push({ id: 'mock-gift-' + giftN, locationId: loc, venue: loc === 'mock-rs' ? 'The Rising Sun' : 'Oxford Arms board 1 (PC2)',
      minutes: minutes, priceMinor: minutes === 60 ? 2000 : 1200, currency: 'GBP', isTest: !!isTest,
      soldAt: soldAt.toISOString(), playedAt: playedAt ? playedAt.toISOString() : null, expiresAt: null });
  }
  rows.forEach(function (r) {
    var a = (r.activations || [])[0];
    if (!a || a.paidVia !== 'voucher' || !a.voucher || rnd() < 0.6) return;
    var m = rnd() < 0.5 ? 30 : 60;
    a.minutes = m; a.priceMinor = a.players * m / 60 * 1000;
    a.voucher = { hint: pick(HINTS), batch: 'Gift voucher, ' + m + ' min (' + (10000000 + giftN).toString(16) + ')', maxMinutes: m, purpose: 'gift', gift: true };
    var played = new Date(a.at);
    giftOrder(r.locationId, m, new Date(played.getTime() - (1 + Math.floor(rnd() * 9)) * 864e5 - Math.floor(rnd() * 8) * 3600e3), played, r.isTest);
    if (r.source && r.source.kind === 'voucher') r.source.label = a.voucher.batch;
  });
  for (var gk = 0; gk < 12; gk++) {
    var soldAt = new Date(now - Math.floor(rnd() * 26) * 864e5 - Math.floor(rnd() * 10) * 3600e3);
    giftOrder(rnd() < 0.75 ? 'mock-rs' : 'mock-oa', rnd() < 0.5 ? 30 : 60, soldAt, null, gk === 11);
  }
  gifts.sort(function (a, b) { return a.soldAt < b.soldAt ? -1 : 1; });

  rows.sort(function (a, b) { return b.startedAt < a.startedAt ? -1 : 1; });

  window.DASHBOARD_MOCK = {
    email: 'someone@hawktivity.com',
    payers: function (ids) {
      var out = {};
      ids.forEach(function (id, k) {
        var first = FIRST[k % FIRST.length], last = LAST[k % LAST.length];
        out[id] = k % 7 === 6 ? { unavailable: 'other_mode' }
          : { name: first + ' ' + last, email: first.toLowerCase() + '@example.com', phone: null };
      });
      return out;
    },
    rows: function (from) {
      return JSON.parse(JSON.stringify(rows.filter(function (r) { return !from || new Date(r.startedAt) >= from; })));
    },
    // Insiders' payments: every 9th card payment Brian's, every 11th another Howe's; 3 unchecked.
    insiders: function (from) {
      var out = [], k = 0;
      rows.forEach(function (r) {
        if (from && new Date(r.startedAt) < from) return;
        (r.activations || []).forEach(function (a) {
          (a.stripe || []).forEach(function (p) {
            k++;
            if (k % 9 === 0) out.push({ checkoutSession: p.checkoutSession, circle: 'brian', person: 'Brian Howe' });
            else if (k % 11 === 0) out.push({ checkoutSession: p.checkoutSession, circle: 'howe', person: 'James Howe' });
          });
        });
      });
      return { payments: out, unchecked: 3 };
    },
    // dashboard_gift_sales: every gift sold or played since `from`.
    gifts: function (from) {
      return JSON.parse(JSON.stringify(gifts.filter(function (g) {
        return !from || new Date(g.soldAt) >= from || (g.playedAt && new Date(g.playedAt) >= from);
      })));
    },
    events: function (from) {
      return JSON.parse(JSON.stringify(events.filter(function (e) { return !from || new Date(e.startsAt) >= from; })));
    }
  };
})();
