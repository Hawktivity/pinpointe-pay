/* -----------------------------------------------------------------------------
 * Made-up codes for walking the codes page without Google or a database. Loaded only on a
 * local copy opened with ?mock (config.js gates it on the hostname), never on a deployed one.
 * Nobody here is real, and no board would take these codes.
 *
 * It answers like the five database functions in the Got a Code? contract (Dec 2026):
 * dashboard_codes(p_month), codes_add_staff, codes_retire, codes_add_leaflet and
 * codes_add_package_batch, including their { ok:false, error } refusals:
 *   - a staff member's name with no letters, or a venue that isn't one
 *   - a leaflet code that is already a code (live or retired: codes are never reused)
 *   - a package batch of more than 500 codes
 * A staff code is the first name's letters (up to 10) and the next number from 2-9, 22-29,
 * 32-39 ... 92-99 (no 0 or 1) that no code has ever had, as the server picks them.
 *
 *   /dashboard/codes/?mock                two venues, five staff, two leaflet codes, a package
 *   /dashboard/codes/?mock&as=outsider    an account that isn't a dashboard viewer: refused
 *   /dashboard/codes/?mock&fail=1         the database can't be reached
 *   /dashboard/codes/?mock&empty=1        a venue with nothing set up yet
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var outsider = params.get('as') === 'outsider';

  var VENUES = [
    { locationId: 'mock-metropolis', name: 'Metropolis Epsom' },
    { locationId: 'mock-rising-sun', name: 'The Rising Sun' }
  ];
  function nameOf(id) {
    var v = VENUES.filter(function (x) { return x.locationId === id; })[0];
    return v ? v.name : id;
  }

  var nextId = 1;
  function uuid() {
    var n = String(nextId++);
    return '00000000-0000-4000-8000-' + ('000000000000' + n).slice(-12);
  }

  var codes = [];
  var packages = [];
  function code(o) {
    var row = Object.assign({ id: uuid(), percent: 20, rewardMinor: o.kind === 'staff' ? 200 : 0,
      label: null, personName: null, createdAt: '2026-12-01T10:00:00Z', retiredAt: null, replacedBy: null,
      busy: 1 }, o);
    row.venueNames = row.locationIds.map(nameOf);
    codes.push(row);
    return row;
  }

  if (!params.has('empty')) {
    code({ kind: 'staff', code: 'SAM7', personName: 'Sam', label: 'Sam’s code', locationIds: ['mock-rising-sun'], busy: 5,
           createdAt: '2026-11-03T12:00:00Z' });
    code({ kind: 'staff', code: 'JESS3', personName: 'Jess', label: 'Jess’s code', locationIds: ['mock-rising-sun'], busy: 2,
           createdAt: '2026-11-03T12:00:00Z' });
    code({ kind: 'staff', code: 'TOM2', personName: 'Tom', label: 'Tom’s code', locationIds: ['mock-rising-sun'], busy: 3,
           createdAt: '2026-11-03T12:00:00Z', retiredAt: '2026-11-28T18:30:00Z', replacedBy: 'TOM8' });
    code({ kind: 'staff', code: 'TOM8', personName: 'Tom', label: 'Tom’s code', locationIds: ['mock-rising-sun'], busy: 1,
           createdAt: '2026-11-28T18:30:00Z' });
    code({ kind: 'staff', code: 'RUTH4', personName: 'Ruth', label: 'Ruth’s code', locationIds: ['mock-metropolis'], busy: 6,
           createdAt: '2026-11-10T12:00:00Z' });
    code({ kind: 'staff', code: 'DANIELLA5', personName: 'Daniella', label: 'Daniella’s code', locationIds: ['mock-metropolis'], busy: 0,
           createdAt: '2026-12-01T12:00:00Z' });
    code({ kind: 'staff', code: 'KIT6', personName: 'Kit', label: 'Kit’s code', locationIds: ['mock-metropolis'], busy: 2,
           createdAt: '2026-11-04T12:00:00Z', retiredAt: '2026-11-20T09:00:00Z' });
    code({ kind: 'leaflet', code: 'EPSOM', label: 'Epsom leaflet', locationIds: ['mock-metropolis', 'mock-rising-sun'], busy: 9,
           createdAt: '2026-11-01T09:00:00Z' });
    code({ kind: 'leaflet', code: 'SUNDAY', label: 'Sunday flyer', locationIds: ['mock-rising-sun'], percent: 25, busy: 2,
           createdAt: '2026-11-15T09:00:00Z' });
    packages.push({ batchId: uuid(), label: 'MET Darts & Dinner', packageName: 'Darts & Dinner', locationId: 'mock-metropolis',
                    venueName: 'Metropolis Epsom', minutes: 60, shareMinor: 500, codes: 40, busy: 7,
                    createdAt: '2026-11-05T09:00:00Z' });
    packages.push({ batchId: uuid(), label: 'MET Party add-on', packageName: 'Party add-on', locationId: 'mock-metropolis',
                    venueName: 'Metropolis Epsom', minutes: 120, shareMinor: 1500, codes: 10, busy: 1,
                    createdAt: '2026-11-20T09:00:00Z' });
  }

  // ---- made-up figures, the same every time for the same code and month ---------------------
  function hash(s) {
    var x = 2166136261;
    for (var i = 0; i < s.length; i++) { x ^= s.charCodeAt(i); x = Math.imul(x, 16777619); }
    return x >>> 0;
  }
  function monthKey(createdAt) { return String(createdAt).slice(0, 7); }
  function groupsIn(row, ym) {
    if (ym < monthKey(row.createdAt)) return 0;
    if (row.retiredAt && ym > monthKey(row.retiredAt)) return 0;
    return row.busy ? (hash(row.code + ym) % (row.busy + 1)) + Math.floor(row.busy / 2) : 0;
  }
  function figures(row, ym) {
    var groups = groupsIn(row, ym);
    var paid = 0, off = 0;
    for (var i = 0; i < groups; i++) {
      var full = [2000, 3000, 1200, 2000][(hash(row.code + ym + i) % 4)];
      var o = Math.floor((full * row.percent + 50) / 100);
      paid += full - o; off += o;
    }
    return { groups: groups, paidMinor: paid, offMinor: off, owedMinor: row.kind === 'staff' ? groups * row.rewardMinor : 0 };
  }
  function monthsUpTo(ym) {
    var out = [];
    for (var m = '2026-11'; m <= ym; m = next(m)) out.push(m);
    return out;
  }
  function next(ym) {
    var y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
    return m === 12 ? (y + 1) + '-01' : y + '-' + String(m + 1).padStart(2, '0');
  }

  function shape(row, ym, now) {
    var total = { groups: 0, paidMinor: 0, offMinor: 0, owedMinor: 0 };
    monthsUpTo(now).forEach(function (m) {
      var f = figures(row, m);
      total.groups += f.groups; total.paidMinor += f.paidMinor; total.offMinor += f.offMinor; total.owedMinor += f.owedMinor;
    });
    return {
      id: row.id, code: row.code, kind: row.kind, personName: row.personName, label: row.label,
      locationIds: row.locationIds.slice(), venueNames: row.venueNames.slice(), percent: row.percent,
      rewardMinor: row.rewardMinor, createdAt: row.createdAt, retiredAt: row.retiredAt, replacedBy: row.replacedBy,
      month: figures(row, ym), total: total
    };
  }

  function currentMonth() { return new Date().toISOString().slice(0, 7); }

  function dashboard(args) {
    var ym = args.p_month ? String(args.p_month).slice(0, 7) : currentMonth();
    var now = currentMonth();
    var shaped = codes.map(function (row) { return shape(row, ym, now); });
    return {
      ok: true,
      month: ym,
      venues: VENUES.slice(),
      codes: shaped,
      packages: packages.map(function (p) {
        var used = ym < monthKey(p.createdAt) ? 0 : Math.min(p.codes, (hash(p.batchId + ym) % (p.busy + 1)) + Math.floor(p.busy / 2));
        return { batchId: p.batchId, label: p.label, packageName: p.packageName, locationId: p.locationId,
                 venueName: p.venueName, minutes: p.minutes, shareMinor: p.shareMinor, codes: p.codes,
                 usedThisMonth: used, owedMinor: used * p.shareMinor };
      }),
      owedByVenue: VENUES.map(function (v) {
        var owed = shaped.filter(function (c) { return c.kind === 'staff' && c.locationIds.indexOf(v.locationId) >= 0; })
          .reduce(function (n, c) { return n + c.month.owedMinor; }, 0);
        return { locationId: v.locationId, name: v.name, staffOwedMinor: owed };
      })
    };
  }

  // ---- codes the server would pick ----------------------------------------------------------
  var NUMBERS = [];
  for (var t = 0; t <= 9; t++) {
    for (var u = 2; u <= 9; u++) {
      if (t === 0) NUMBERS.push(String(u));
      else if (t >= 2) NUMBERS.push(String(t) + String(u));
    }
  }
  function taken(c) { return codes.some(function (row) { return row.code === c; }); }
  function pickStaffCode(first) {
    var letters = String(first).toUpperCase().replace(/[^A-Z]/g, '').slice(0, 10);
    for (var i = 0; i < NUMBERS.length; i++) {
      if (!taken(letters + NUMBERS[i])) return letters + NUMBERS[i];
    }
    return null;
  }
  function firstName(text) {
    var s = String(text || '').trim().split(/\s+/)[0] || '';
    return s.charAt(0).toUpperCase() + s.slice(1).toLowerCase();
  }

  window.CODES_MOCK = {
    email: outsider ? 'someone@gmail.com' : 'richard@hawktivity.com',
    call: function (name, args) {
      if (outsider) return { data: null, error: { code: '42501', message: 'not a dashboard viewer' } };
      if (params.get('fail') === '1') return { data: null, error: { message: 'Failed to fetch' } };

      if (name === 'dashboard_codes') return { data: dashboard(args), error: null };

      // Per person (11 Dec 2026), made from the same made-up codes.
      if (name === 'dashboard_staff_earnings') {
        var d = dashboard(args), byPerson = {};
        d.codes.filter(function (c) { return c.kind === 'staff'; }).forEach(function (c) {
          var k = c.personName + '|' + c.locationIds[0];
          var p = byPerson[k] || (byPerson[k] = { name: c.personName, locationId: c.locationIds[0], venueName: nameOf(c.locationIds[0]),
            codes: [], unusedLiveCodes: [], groupsMonth: 0, groupsAll: 0, earnedMonthMinor: 0, earnedAllMinor: 0,
            reversedMonthMinor: 0, reversedAllMinor: 0, lastUsedAt: null });
          p.codes.push({ code: c.code, retired: !!c.retiredAt, used: c.total.groups });
          if (!c.retiredAt && !c.total.groups) p.unusedLiveCodes.push(c.code);
          p.groupsMonth += c.month.groups; p.groupsAll += c.total.groups;
          p.earnedMonthMinor += c.month.owedMinor; p.earnedAllMinor += c.total.owedMinor;
          if (c.total.groups) p.lastUsedAt = new Date(Date.now() - 2 * 864e5).toISOString();
        });
        var people = Object.keys(byPerson).map(function (k) { return byPerson[k]; });
        if (people[0]) { people[0].reversedAllMinor = 200; }
        return { data: { ok: true, month: d.month, people: people }, error: null };
      }

      if (name === 'codes_add_staff') {
        var first = firstName(args.p_first_name);
        if (!/[A-Za-z]/.test(first)) return { data: { ok: false, error: 'A first name needs at least one letter.' } };
        if (!VENUES.some(function (v) { return v.locationId === args.p_location_id; })) {
          return { data: { ok: false, error: 'That venue isn’t one of ours.' } };
        }
        var picked = pickStaffCode(first);
        if (!picked) return { data: { ok: false, error: 'Every number for ' + first + ' has been used. Add them with a second initial, e.g. ' + first + 'B.' } };
        var row = code({ kind: 'staff', code: picked, personName: first, label: first + '’s code',
                         locationIds: [args.p_location_id], busy: 0, createdAt: new Date().toISOString() });
        return { data: { ok: true, code: shape(row, currentMonth(), currentMonth()) } };
      }

      if (name === 'codes_retire') {
        var target = codes.filter(function (c) { return c.id === args.p_id; })[0];
        if (!target) return { data: { ok: false, error: 'No such code.' } };
        if (target.retiredAt) return { data: { ok: false, error: target.code + ' is already retired.' } };
        target.retiredAt = new Date().toISOString();
        var replacement = null;
        if (args.p_replace) {
          if (target.kind !== 'staff') return { data: { ok: false, error: 'Only a staff code gets a new number.' } };
          replacement = pickStaffCode(target.personName);
          target.replacedBy = replacement;
          code({ kind: 'staff', code: replacement, personName: target.personName, label: target.label,
                 locationIds: target.locationIds.slice(), busy: 0, createdAt: target.retiredAt });
        }
        return { data: { ok: true, retired: target.code, replacement: replacement } };
      }

      if (name === 'codes_add_leaflet') {
        var c = String(args.p_code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        if (c.length < 3 || c.length > 12) return { data: { ok: false, error: 'A leaflet code is 3 to 12 letters or numbers.' } };
        if (taken(c)) return { data: { ok: false, error: c + ' is already a code (codes are never reused). Pick another.' } };
        if (!args.p_location_ids || !args.p_location_ids.length) return { data: { ok: false, error: 'Pick at least one venue.' } };
        var pct = args.p_percent == null ? 20 : Number(args.p_percent);
        var added = code({ kind: 'leaflet', code: c, label: args.p_label || 'Leaflet code', locationIds: args.p_location_ids.slice(),
                           percent: pct, busy: 0, createdAt: new Date().toISOString() });
        return { data: { ok: true, code: shape(added, currentMonth(), currentMonth()) } };
      }

      if (name === 'codes_add_package_batch') {
        if (!(args.p_count >= 1 && args.p_count <= 500)) return { data: { ok: false, error: 'A batch is 1 to 500 codes.' } };
        var batch = { batchId: uuid(), label: args.p_package_name, packageName: args.p_package_name,
                      locationId: args.p_location_id, venueName: nameOf(args.p_location_id), minutes: args.p_minutes,
                      shareMinor: args.p_share_minor, codes: args.p_count, busy: 0, createdAt: new Date().toISOString() };
        packages.push(batch);
        return { data: { ok: true, batchId: batch.batchId, count: batch.codes } };
      }

      return { data: null, error: { code: '42883', message: 'mock has no ' + name } };
    }
  };
})();
