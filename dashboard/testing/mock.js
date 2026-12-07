/* -----------------------------------------------------------------------------
 * A made-up office board for walking through the office tests page without Google or a
 * database. Loaded only on a local copy opened with ?mock (config.js gates it on the
 * hostname), never on a deployed one.
 *
 * &as=outsider: an account that may not use the test controls.
 * The rules follow test_control_save/start/stop (20261207120000_office_test_controls.sql)
 * closely enough to see each state; the database is the real check.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var MIN = 60000;
  function minute(ms) { return Math.floor(ms / MIN) * MIN; }
  function iso(ms) { return new Date(ms).toISOString(); }

  var venue = {
    locationId: 'mock-office', name: 'Hawktivity office', note: 'Office board (darts-pc), dev',
    timeZone: 'Europe/London', gapMinutes: 10, challengePriceMinor: 200
  };
  var now0 = minute(Date.now());
  // A Winner Stays On that finished this morning, and nothing for the Bible booking.
  var rows = {
    challenge: { id: 'c1', name: 'Winner Stays On', boardFrom: now0 - 200 * MIN, startsAt: now0 - 190 * MIN, endsAt: now0 - 130 * MIN, paidEntries: 2 },
    bible: null
  };

  function stateOf(r, kind) {
    var t = Date.now();
    if (t >= r.endsAt) return 'over';
    return t >= (kind === 'challenge' ? r.boardFrom : r.startsAt) ? 'live' : 'upcoming';
  }
  function view(kind) {
    var r = rows[kind];
    if (!r) return null;
    var o = { id: r.id, name: r.name, startsAt: iso(r.startsAt), endsAt: iso(r.endsAt), state: stateOf(r, kind) };
    if (kind === 'challenge') {
      o.boardFrom = iso(r.boardFrom);
      o.lastCallAt = iso(r.endsAt - 20 * MIN);
      o.paidEntries = r.paidEntries || 0;
    }
    return o;
  }
  function snapshot() {
    var v = Object.assign({}, venue, { challenge: view('challenge'), bible: view('bible') });
    return { email: window.TESTING_MOCK.email, now: iso(Date.now()), venues: [v] };
  }
  function err(code, message) { return { error: { code: code, message: message } }; }
  function other(kind) { return kind === 'challenge' ? 'bible' : 'challenge'; }

  function save(kind, s, e) {
    var now = minute(Date.now());
    s = Math.max(minute(s), now);
    e = minute(e);
    if (e - s < 10 * MIN) return err('22023', 'A test runs for at least 10 minutes, and the end must be in the future');
    if (e - s > 8 * 60 * MIN) return err('22023', 'A test runs for at most 8 hours');
    var from = kind === 'challenge' ? Math.max(now, s - venue.gapMinutes * MIN) : s;
    var o = rows[other(kind)];
    if (o && o.endsAt > Date.now()) {
      var oFrom = o.boardFrom || o.startsAt;
      if (oFrom < e && from < o.endsAt) return err('23P01', 'That overlaps "' + o.name + '". Move or stop that one first.');
    }
    var r = rows[kind];
    if (!r || r.endsAt <= Date.now()) {
      r = rows[kind] = { id: kind + Date.now(), name: kind === 'challenge' ? 'Winner Stays On' : 'Bible quiz test', paidEntries: 0 };
    }
    r.startsAt = s; r.endsAt = e;
    if (kind === 'challenge') r.boardFrom = from;
    return { data: Object.assign(snapshot(), { savedId: r.id }) };
  }

  window.TESTING_MOCK = {
    email: params.get('as') === 'outsider' ? 'someone@gmail.com' : 'johann@hawktivity.com',
    call: function (name, args) {
      if (params.get('as') === 'outsider') return err('42501', 'Sign in with a Hawktivity Google account to use the test controls');
      var kind = args.p_kind;
      var r = rows[kind];
      if (name === 'test_controls') return { data: snapshot() };
      if (name === 'test_control_save') return save(kind, new Date(args.p_starts_at).getTime(), new Date(args.p_ends_at).getTime());
      if (name === 'test_control_start') {
        if (r && stateOf(r, kind) === 'live') return err('22023', 'Already running');
        var now = minute(Date.now());
        var end = r && r.endsAt > Date.now() + 10 * MIN ? r.endsAt : now + 60 * MIN;
        return save(kind, now, end);
      }
      if (name === 'test_control_stop') {
        if (!r || r.endsAt <= Date.now()) return err('22023', 'It isn’t set or running');
        if (stateOf(r, kind) === 'upcoming') rows[kind] = null; else r.endsAt = Date.now();
        return { data: snapshot() };
      }
      return err('42883', 'unknown function ' + name);
    }
  };
})();
