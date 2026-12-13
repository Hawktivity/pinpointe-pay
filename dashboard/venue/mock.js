/* -----------------------------------------------------------------------------
 * Made-up sessions and bookings for walking through the venue's own darts page
 * without a database. Loaded only on a local copy opened with ?mock (config.js
 * gates it on the hostname), never on a deployed one.
 *
 *   ?mock                 signed out: ask for a link, then open the dev link it shows
 *   ?mock&as=venue        signed in as a venue person (Metropolis only)
 *   ?mock&as=admin        signed in as Hawktivity (every venue, who sees this page)
 *
 * venue_report() is copied closely enough to walk through: the period, the
 * statuses, takings = card + booking darts fees, the venue's share.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var who = params.get('as');
  var venues = [
    { locationId: 'mock-metropolis', name: 'Metropolis Epsom', timeZone: 'Europe/London', currency: 'GBP', shareBp: 3000, takesBookings: true },
    { locationId: 'mock-rising-sun', name: 'The Rising Sun', timeZone: 'Europe/London', currency: 'GBP', shareBp: null, takesBookings: true }
  ];
  var people = {
    'mock-metropolis': [
      { email: 'ruth@metropolis.example', note: 'Ruth, manager', seesReport: true },
      { email: 'bar@metropolis.example', note: 'Bar staff', seesReport: false }
    ],
    'mock-rising-sun': [{ email: 'max@risingsun.example', note: 'Max', seesReport: false }]
  };

  // London wall-clock time on day n from today (winter: UTC = London).
  function at(days, hh, mm) {
    var d = new Date(); d.setUTCDate(d.getUTCDate() + days); d.setUTCHours(hh, mm, 0, 0); return d.toISOString();
  }
  function plus(iso, mins) { return new Date(Date.parse(iso) + mins * 60000).toISOString(); }

  var bookings = [
    { id: 'bk-1', locationId: 'mock-metropolis', darts: true, clientName: 'Smith 40th', startsAt: at(-5, 19, 30), endsAt: at(-5, 22, 30), boardFrom: at(-5, 19, 20), priceMinor: 30000, currency: 'GBP', collectedBy: 'venue' },
    { id: 'bk-2', locationId: 'mock-metropolis', darts: true, clientName: 'Acme Christmas do', startsAt: at(3, 19, 0), endsAt: at(3, 22, 0), boardFrom: at(3, 18, 50), priceMinor: 30000, currency: 'GBP', collectedBy: 'venue' },
    { id: 'bk-3', locationId: 'mock-metropolis', darts: false, clientName: 'Jones lunch', startsAt: at(6, 12, 0), endsAt: at(6, 14, 0), boardFrom: null, priceMinor: null, currency: null, collectedBy: null },
    { id: 'bk-4', locationId: 'mock-rising-sun', darts: true, clientName: 'Quiz team', startsAt: at(2, 19, 0), endsAt: at(2, 21, 0), boardFrom: at(2, 18, 50), priceMinor: 4000, currency: 'GBP', collectedBy: 'venue' }
  ];

  function pay(atIso, kind, how, minutes, players, paidMinor) {
    return { at: atIso, kind: kind, how: how, minutes: minutes, players: players, paidMinor: paidMinor || 0, refundedMinor: 0 };
  }
  function sess(loc, startIso, mins, players, payments, games, eventId) {
    var paid = payments.reduce(function (a, p) { return a + p.paidMinor; }, 0);
    return {
      locationId: loc, startedAt: startIso, endedAt: plus(startIso, mins), board: loc === 'mock-metropolis' ? 'Metropolis Epsom board 1' : 'The Rising Sun board 1',
      players: players, minutes: payments.reduce(function (a, p) { return a + p.minutes; }, 0),
      games: games.map(function (g) { return { typeId: g, completed: true }; }),
      payments: payments, paidMinor: paid, eventId: eventId || null,
      status: paid > 0 ? 'paid' : eventId ? 'function' : payments.length ? 'free' : 'unpaid'
    };
  }
  var M = 'mock-metropolis', R = 'mock-rising-sun';
  var sessions = [
    sess(M, at(0, 18, 4), 62, 4, [pay(at(0, 18, 4), 'new', 'card', 60, 4, 2000)], [1, 2, 12]),
    sess(M, at(0, 16, 40), 31, 2, [pay(at(0, 16, 40), 'new', 'free_minutes', 20, 2), pay(at(0, 17, 0), 'ext', 'card', 30, 2, 1200)], [11]),
    sess(M, at(0, 13, 15), 18, 3, [pay(at(0, 13, 15), 'new', 'free_minutes', 20, 3)], [1]),
    sess(M, at(-1, 20, 30), 90, 6, [pay(at(-1, 20, 30), 'new', 'card', 90, 6, 3000)], [12, 12, 4, 10]),
    sess(M, at(-1, 19, 2), 45, 3, [pay(at(-1, 19, 2), 'new', 'code', 60, 3)], [2, 3]),
    sess(M, at(-2, 20, 15), 58, 4, [pay(at(-2, 20, 15), 'new', 'gift', 60, 4, 2000)], [12, 2]),
    sess(M, at(-1, 22, 5), 15, 2, [], [1]),
    sess(M, at(-2, 18, 10), 30, 2, [pay(at(-2, 18, 10), 'new', 'card_part_free', 30, 2, 600)], [9]),
    sess(M, at(-3, 17, 45), 15, 1, [pay(at(-3, 17, 45), 'new', 'free_signup', 15, 1)], [1]),
    sess(M, at(-5, 19, 25), 185, 8, [pay(at(-5, 19, 25), 'new', 'function', 185, 8)], [12, 1, 13, 4, 2, 12], 'bk-1'),
    sess(M, at(-6, 20, 0), 60, 5, [pay(at(-6, 20, 0), 'new', 'card', 60, 5, 2000)], [12, 4]),
    sess(M, at(-12, 19, 30), 60, 4, [pay(at(-12, 19, 30), 'new', 'card', 60, 4, 2000)], [2, 12]),
    sess(M, at(-20, 18, 0), 30, 2, [pay(at(-20, 18, 0), 'new', 'card', 30, 2, 1200)], [1]),
    sess(M, at(-35, 18, 0), 60, 3, [pay(at(-35, 18, 0), 'new', 'card', 60, 3, 2000)], [2]),
    sess(R, at(-1, 20, 0), 60, 2, [pay(at(-1, 20, 0), 'new', 'card', 60, 2, 2000)], [2])
  ];

  var KEY = 'venue-report-mock:signed-in';
  function signedInAs() {
    if (who === 'venue' || who === 'admin') return who;
    try { return sessionStorage.getItem(KEY); } catch (e) { return null; }
  }
  function setSignedIn(v) { try { if (v) sessionStorage.setItem(KEY, v); else sessionStorage.removeItem(KEY); } catch (e) { /* ignore */ } }

  function report(args) {
    var as = signedInAs();
    var mine = as === 'admin' ? venues : venues.filter(function (v) { return v.locationId === 'mock-metropolis'; });
    var v = args.p_location_id ? mine.filter(function (x) { return x.locationId === args.p_location_id; })[0] : mine[0];
    if (!v) return { data: null, error: { code: '42501', message: 'This account can’t see that venue’s sessions.' } };
    var from = args.p_from ? Date.parse(args.p_from) : Date.now() - 30 * 86400000;
    var to = args.p_to ? Date.parse(args.p_to) : Date.now() + 86400000;
    var list = sessions.filter(function (s) {
      var t = Date.parse(s.startedAt); return s.locationId === v.locationId && t >= from && t < to;
    }).sort(function (a, b) { return Date.parse(b.startedAt) - Date.parse(a.startedAt); });
    var bks = bookings.filter(function (b) { return b.locationId === v.locationId && Date.parse(b.endsAt) > from; })
      .map(function (b) { var c = Object.assign({}, b); c.sessions = sessions.filter(function (s) { return s.eventId === b.id; }).length; return c; });
    var card = list.reduce(function (a, s) { return a + s.paidMinor; }, 0);
    var gift = list.reduce(function (a, s) {
      return a + s.payments.filter(function (p) { return p.how === 'gift'; }).reduce(function (x, p) { return x + p.paidMinor; }, 0);
    }, 0);
    var fees = bookings.filter(function (b) {
      var t = Date.parse(b.startsAt); return b.locationId === v.locationId && b.darts && t >= from && t < Math.min(to, Date.now());
    }).reduce(function (a, b) { return a + (b.priceMinor || 0); }, 0);
    function count(st) { return list.filter(function (s) { return st.indexOf(s.status) >= 0; }).length; }
    return { data: {
      email: as === 'admin' ? 'richard@hawktivity.com' : 'ruth@metropolis.example', admin: as === 'admin', now: new Date().toISOString(),
      from: new Date(from).toISOString(), to: new Date(to).toISOString(),
      venues: mine.map(function (x) { return { locationId: x.locationId, name: x.name, timeZone: x.timeZone }; }),
      venue: v, sessions: list, bookings: bks,
      totals: {
        sessions: list.length, paidSessions: count(['paid']), freeSessions: count(['free', 'unpaid']), functionSessions: count(['function']),
        players: list.reduce(function (a, s) { return a + s.players; }, 0),
        cardMinor: card - gift, giftMinor: gift, functionFeesMinor: fees, takingsMinor: card + fees, shareBp: v.shareBp,
        shareMinor: v.shareBp == null ? null : Math.round((card + fees) * v.shareBp / 10000)
      }
    }, error: null };
  }

  window.VENUE_REPORT_MOCK = {
    signedIn: function () { return !!signedInAs(); },
    email: function () { return signedInAs() === 'admin' ? 'richard@hawktivity.com' : 'ruth@metropolis.example'; },
    google: function () { setSignedIn('admin'); },
    signOut: function () { who = null; setSignedIn(null); },
    link: function (email) {
      setSignedIn('venue');
      return { ok: true, message: 'If that address is set up, a sign-in link is on its way. Check your inbox (and junk).', devLink: location.pathname + '?mock&as=venue' };
    },
    call: function (name, args) {
      if (name === 'venue_report') return report(args);
      if (signedInAs() !== 'admin') return { data: null, error: { code: '42501', message: 'Only a Hawktivity account can change who sees this' } };
      if (name === 'venue_report_people') return { data: people[args.p_location_id] || [], error: null };
      if (name === 'venue_report_access_set') {
        (people[args.p_location_id] || []).forEach(function (p) { if (p.email === args.p_email) p.seesReport = !!args.p_on; });
        return { data: people[args.p_location_id] || [], error: null };
      }
      return { data: null, error: { message: 'mock: no ' + name } };
    }
  };
})();
