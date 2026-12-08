/* -----------------------------------------------------------------------------
 * Made-up venues and bookings for walking through the venue bookings page
 * without a database. Loaded only on a local copy opened with ?mock (config.js
 * gates it on the hostname), never on a deployed one.
 *
 *   ?mock                 signed out: ask for a link, then open the dev link it shows
 *   ?mock&as=venue        signed in as a venue person (Metropolis only)
 *   ?mock&as=admin        signed in as Hawktivity (every venue, price box, who can book)
 *
 * The rules copy venue_booking_save() closely enough to walk through: price per
 * hour, the 10-minute switch, overlaps, a group playing, the lock once it starts,
 * and bookings without darts (no price, no switch, the board isn't told).
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(location.search);
  var who = params.get('as');
  var GAP = 10;
  var venues = [
    { locationId: 'mock-metropolis', name: 'Metropolis Epsom', timeZone: 'Europe/London', hourMinor: 10000, gapMinutes: GAP, currency: 'GBP', challengePriceMinor: 200 },
    { locationId: 'mock-rising-sun', name: 'The Rising Sun', timeZone: 'Europe/London', hourMinor: 2000, gapMinutes: GAP, currency: 'GBP' }
  ];
  var access = [
    { email: 'ruth@metropolis.example', locationId: 'mock-metropolis', venue: 'Metropolis Epsom', note: 'Ruth', addedBy: 'richard@hawktivity.com', addedAt: '2026-12-02T10:00:00Z' }
  ];

  // London 19:30 on day n from today, as an ISO instant (winter: UTC = London).
  function at(days, h, m) {
    var d = new Date(); d.setUTCDate(d.getUTCDate() + days); d.setUTCHours(h, m, 0, 0); return d.toISOString();
  }
  var seq = 0;
  function mk(loc, name, days, h1, m1, h2, m2, extra) {
    var s = at(days, h1, m1), e = at(days, h2, m2), cut = new Date(Date.parse(s) - GAP * 60000).toISOString();
    var v = venues.filter(function (x) { return x.locationId === loc; })[0];
    var b = { id: 'mock-' + (++seq), locationId: loc, clientName: name, startsAt: s, endsAt: e, boardFrom: cut, publicLastEndAt: cut,
      priceMinor: Math.round(v.hourMinor * (Date.parse(e) - Date.parse(s)) / 3600000), currency: 'GBP', collectedBy: 'venue',
      notes: null, createdBy: 'ruth@metropolis.example', createdAt: new Date().toISOString(), updatedBy: null, updatedAt: null,
      cancelledAt: null, cancelledBy: null, onPage: true, started: false, darts: true };
    for (var k in extra || {}) b[k] = extra[k];
    b.kind = b.darts ? (b.kind || 'private') : 'room';
    if (b.kind === 'challenge') { b.priceMinor = 0; b.collectedBy = 'hawktivity'; b.challengePriceMinor = v.challengePriceMinor; b.lastCallAt = new Date(Date.parse(e) - 20 * 60000).toISOString(); }
    if (!b.darts) { b.boardFrom = null; b.publicLastEndAt = null; b.priceMinor = null; b.currency = null; b.collectedBy = null; }
    b.version = b.updatedAt || b.createdAt;
    return b;
  }
  var bookings = [
    mk('mock-metropolis', 'Brightwell Christmas', 9, 19, 30, 22, 30, { notes: 'Jo 07700 900123, about 40 people' }),
    mk('mock-metropolis', 'Epsom Rugby Club', 2, 13, 0, 15, 0, {}),
    mk('mock-metropolis', 'Rotary lunch', 5, 12, 0, 15, 0, { darts: false, notes: 'Function room, no darts' }),
    mk('mock-metropolis', 'Winner Stays On', 3, 18, 0, 22, 0, { kind: 'challenge' }),
    mk('mock-rising-sun', 'Upstairs party', 4, 20, 0, 23, 0, { createdBy: 'max@risingsun.example' }),
    mk('mock-metropolis', 'Old booking', -6, 19, 30, 21, 30, { cancelledAt: at(-8, 10, 0), cancelledBy: 'ruth@metropolis.example' })
  ];
  // Smart Arrows' Bible quiz, per booking id (20261204120000).
  var quiz = { 'mock-2': { bookingId: 'mock-2', round: 'bible', setBy: 'brian@gmail.example', setAt: new Date().toISOString() } };
  function quizView() {
    var ids = view().bookings.map(function (b) { return b.id; });
    return { canSet: admin(), rounds: Object.keys(quiz).filter(function (k) { return ids.indexOf(k) >= 0; }).map(function (k) { return quiz[k]; }) };
  }
  // A group playing at Metropolis until 50 minutes from now.
  var paidUntil = { 'mock-metropolis': Date.now() + 50 * 60000 };

  function admin() { return who === 'admin'; }
  function myEmail() { return admin() ? 'richard@hawktivity.com' : 'ruth@metropolis.example'; }
  function myVenues() { return admin() ? venues : venues.filter(function (v) { return v.locationId === 'mock-metropolis'; }); }
  function flags(b) {
    var now = Date.now(), from = Date.parse(b.darts ? b.boardFrom : b.startsAt), end = Date.parse(b.endsAt);
    b.canEdit = !b.cancelledAt && now < from;
    b.canCancel = !b.cancelledAt && now < end && (now < from || (admin() && !b.started));
    return b;
  }
  function view() {
    var ids = myVenues().map(function (v) { return v.locationId; });
    return { email: myEmail(), admin: admin(), now: new Date().toISOString(), venues: myVenues().slice(),
      bookings: bookings.filter(function (b) { return ids.indexOf(b.locationId) >= 0; }).map(flags)
        .sort(function (a, b) { return Date.parse(a.startsAt) - Date.parse(b.startsAt); }) };
  }
  function err(code, message) { return { data: null, error: { code: code, message: message } }; }
  function hm(t) { var d = new Date(t); return String(d.getUTCHours()).padStart(2, '0') + ':' + String(d.getUTCMinutes()).padStart(2, '0'); }

  function saveBooking(a) {
    var old = a.p_id ? bookings.filter(function (b) { return b.id === a.p_id; })[0] : null;
    var loc = old ? old.locationId : a.p_location_id;
    var v = myVenues().filter(function (x) { return x.locationId === loc; })[0];
    if (!v) return err('42501', 'You can’t book that venue’s board');
    var darts = a.p_darts !== false;
    var challenge = darts && (a.p_kind || (old && old.kind)) === 'challenge';
    if (a.p_kind && ['private', 'challenge'].indexOf(a.p_kind) < 0) return err('22023', 'Unknown kind of booking');
    if (challenge && v.challengePriceMinor == null) return err('22023', 'Winner Stays On nights aren’t switched on for this board yet. Ask Hawktivity.');
    if (old && Date.now() >= Date.parse(old.darts ? old.boardFrom : old.startsAt)) return err('22023', 'That booking has started, so it can’t be changed here. Ring Hawktivity.');
    if (old && a.p_based_on && a.p_based_on !== old.version) return err('40001', 'Someone else changed this booking. Reload the page and try again.');
    var name = String(a.p_client_name || '').trim();
    if (!name || name.length > 40) return err('22023', 'Give the party a name of up to 40 letters (the board shows it)');
    var s = Date.parse(a.p_starts_at), e = Date.parse(a.p_ends_at), cut = darts ? s - GAP * 60000 : s;
    if (e - s < 30 * 60000) return err('22023', 'A booking is at least 30 minutes');
    if (s <= Date.now()) return err('22023', 'That start time has passed');
    if (darts && e - cut > 12 * 3600000) return err('22023', 'A booking with darts can be at most 11 h 50 min long');
    if (!darts && e - s > 12 * 3600000) return err('22023', 'A booking can be at most 12 hours long');
    if (paidUntil[loc] && paidUntil[loc] > cut) {
      var later = Math.ceil((paidUntil[loc] + (darts ? GAP : 0) * 60000) / 300000) * 300000;
      return err('22023', 'A group has paid to play until ' + hm(paidUntil[loc]) + '. Start the booking at ' + hm(later) + ' or later.');
    }
    var clash = bookings.filter(function (b) {
      if (b.locationId !== loc || b === old || b.cancelledAt) return false;
      return darts && b.darts ? Date.parse(b.publicLastEndAt) < e && cut < Date.parse(b.endsAt)
                              : Date.parse(b.startsAt) < e && s < Date.parse(b.endsAt);
    })[0];
    if (clash) return err('23P01', 'That overlaps "' + clash.clientName + '" (' + hm(clash.startsAt) + ' to ' + hm(clash.endsAt) + ').' +
      (darts && clash.darts ? ' The board needs ' + GAP + ' minutes between them.' : ''));
    var price = !darts ? null : challenge ? 0 : admin() && a.p_price_minor != null ? a.p_price_minor : Math.round(v.hourMinor * (e - s) / 3600000);
    var fields = { clientName: name, startsAt: new Date(s).toISOString(), endsAt: new Date(e).toISOString(), darts: darts,
      boardFrom: darts ? new Date(cut).toISOString() : null, publicLastEndAt: darts ? new Date(cut).toISOString() : null,
      priceMinor: price, currency: darts ? 'GBP' : null, collectedBy: !darts ? null : challenge ? 'hawktivity' : 'venue', notes: a.p_notes || null,
      kind: !darts ? 'room' : challenge ? 'challenge' : 'private', challengePriceMinor: challenge ? v.challengePriceMinor : null,
      lastCallAt: challenge ? new Date(e - 20 * 60000).toISOString() : null };
    var saved;
    if (old) {
      for (var k in fields) old[k] = fields[k];
      old.updatedAt = new Date().toISOString(); old.updatedBy = myEmail(); old.version = old.updatedAt; saved = old;
    } else {
      saved = mk(loc, name, 0, 0, 0, 1, 0, {});
      for (var j in fields) saved[j] = fields[j];
      saved.createdBy = myEmail();
      bookings.push(saved);
    }
    var out = view(); out.savedId = saved.id;
    return { data: out, error: null };
  }

  window.VENUE_BOOKINGS_MOCK = {
    signedIn: function () { return who === 'venue' || who === 'admin'; },
    email: myEmail,
    google: function () { who = 'admin'; },
    signOut: function () { who = null; },
    link: function (email) {
      return { ok: true, message: 'If that address can book the board, a sign-in link is on its way. Check your inbox (and junk).',
               devLink: location.pathname + '?mock&as=venue' };
    },
    call: function (name, a) {
      if (name === 'venue_bookings') return who ? { data: view(), error: null } : err('42501', 'Sign in with the link we email you to book the board');
      if (name === 'venue_booking_save') return saveBooking(a);
      if (name === 'venue_booking_cancel') {
        var b = bookings.filter(function (x) { return x.id === a.p_id; })[0];
        if (!b) return err('P0002', 'That booking no longer exists');
        if (!flags(b).canCancel) return err('22023', 'That booking has started, so it can’t be cancelled here. Ring Hawktivity.');
        b.cancelledAt = new Date().toISOString(); b.cancelledBy = myEmail();
        return { data: view(), error: null };
      }
      if (name === 'venue_booking_access_list') return admin() ? { data: access.slice(), error: null } : err('42501', 'Only a Hawktivity account can change who may book');
      if (name === 'venue_booking_access_grant') {
        var email = String(a.p_email || '').trim().toLowerCase();
        if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) return err('22023', 'That is not an email address: ' + a.p_email);
        if (/@hawktivity\.com$/.test(email)) return err('22023', 'Hawktivity accounts book every venue already: sign in with Google');
        var v = venues.filter(function (x) { return x.locationId === a.p_location_id; })[0];
        access = access.filter(function (x) { return !(x.email === email && x.locationId === a.p_location_id); });
        access.push({ email: email, locationId: a.p_location_id, venue: v.name, note: a.p_note, addedBy: myEmail(), addedAt: new Date().toISOString() });
        return { data: access.slice(), error: null };
      }
      if (name === 'venue_booking_access_revoke') {
        access = access.filter(function (x) { return !(x.email === a.p_email && x.locationId === a.p_location_id); });
        return { data: access.slice(), error: null };
      }
      if (name === 'venue_booking_quiz_list') return who ? { data: quizView(), error: null } : err('42501', 'Sign in with the link we email you to book the board');
      if (name === 'venue_booking_set_quiz') {
        if (!admin()) return err('42501', 'Only Hawktivity can turn on a quiz for a booking');
        var qb = bookings.filter(function (x) { return x.id === a.p_id; })[0];
        if (!qb) return err('P0002', 'That booking no longer exists');
        if (qb.cancelledAt) return err('22023', 'That booking was cancelled');
        if (Date.now() >= Date.parse(qb.endsAt)) return err('22023', 'That booking is over');
        if (a.p_round) quiz[qb.id] = { bookingId: qb.id, round: 'bible', setBy: myEmail(), setAt: new Date().toISOString() };
        else delete quiz[qb.id];
        return { data: quizView(), error: null };
      }
      return err('42883', 'mock has no ' + name);
    }
  };
})();
