/* -----------------------------------------------------------------------------
 * Made-up boards for walking through the staff access page without Google or a
 * database. Loaded only on a local copy opened with ?mock (config.js gates it on the
 * hostname), never on a deployed one.
 *
 * &as=outsider: an account that may not open a board.
 * The mock board "asks" 20 s after each change, as a real one does within a minute.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  function iso(ms) { return new Date(ms).toISOString(); }
  var now = Date.now();

  var boards = [
    { suite_row_id: 'mock-met-1', board: 'Lane 1', venue: 'Metropolis Epsom', time_zone: 'Europe/London',
      open_until: null, opened_by: null, board_seen_at: iso(now - 25e3), board_seen_until: null },
    { suite_row_id: 'mock-rs-1', board: 'The Rising Sun board 1', venue: 'The Rising Sun', time_zone: 'Europe/London',
      open_until: iso(now + 17 * 60e3), opened_by: 'brian.example@gmail.com', board_seen_at: iso(now - 40e3),
      board_seen_until: iso(now + 17 * 60e3) },
    { suite_row_id: 'mock-off-1', board: 'Office board', venue: 'Hawktivity', time_zone: 'Europe/London',
      open_until: null, opened_by: null, board_seen_at: iso(now - 3 * 3600e3), board_seen_until: null }
  ];

  function boardAsks(b) {
    setTimeout(function () {
      b.board_seen_at = iso(Date.now());
      b.board_seen_until = b.open_until && new Date(b.open_until) > Date.now() ? b.open_until : null;
    }, 20000);
  }

  window.ACCESS_MOCK = {
    email: params.get('as') === 'outsider' ? 'someone@gmail.com' : 'richard@hawktivity.com',
    call: function (name, args) {
      if (params.get('as') === 'outsider') return { error: { code: '42501', message: 'not allowed' } };
      var t = Date.now();
      if (name === 'dashboard_staff_access') {
        return { data: boards.map(function (b) {
          var open = b.open_until && new Date(b.open_until).getTime() > t;
          return Object.assign({}, b, { open_until: open ? b.open_until : null, opened_by: open ? b.opened_by : null, server_now: iso(t) });
        }) };
      }
      if (name === 'dashboard_set_staff_access') {
        var b = boards.filter(function (x) { return x.suite_row_id === args.p_suite_row_id; })[0];
        if (!b) return { error: { message: 'no such board' } };
        var cur = b.open_until ? new Date(b.open_until).getTime() : t;
        var until = args.p_action === 'open' ? t + 30 * 60e3
          : args.p_action === 'extend' ? Math.min(Math.max(cur, t) + 30 * 60e3, t + 120 * 60e3)
          : t;
        b.open_until = iso(until);
        if (args.p_action !== 'close') b.opened_by = 'richard@hawktivity.com';
        boardAsks(b);
        return { data: { ok: true, open_until: until > t ? iso(until) : null, server_now: iso(t) } };
      }
      return { error: { message: 'unknown rpc ' + name } };
    }
  };
})();
