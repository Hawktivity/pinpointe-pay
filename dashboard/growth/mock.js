/* -----------------------------------------------------------------------------
 * Made-up campaigns and link counts for the growth page, beside ../mock.js's made-up sessions.
 * Loaded only on a local copy opened with ?mock. Nothing here is real.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';
  function day(offset) { var d = new Date(Date.now() + offset * 864e5); return d.toISOString().slice(0, 10); }
  var n = 0;
  function camp(name, channel, feeds, ids, start, end, cost, note) {
    n++;
    return { id: 'mock-camp-' + n, name: name, channel: channel, feeds: feeds, locationIds: ids, startsOn: start, endsOn: end,
             costMinor: cost, note: note, updatedAt: new Date().toISOString(), updatedBy: 'seed' };
  }
  var campaigns = [
    camp('Staff codes and cards out', 'staff', 'staff', ['mock-rs'], day(-24), null, 0, 'Staff earn £2 per new paying group.'),
    camp('EPSOM leaflets (500 A5)', 'print', 'leaflet', [], day(-21), null, 6448, 'Vistaprint: leaflets + delivery.'),
    camp('Press release', 'press', null, [], day(-18), null, 0, null),
    camp('Post 1: launch reel', 'social', 'heard:social', ['mock-rs'], day(-17), null, 0, null),
    camp('Post 2', 'social', 'heard:social', ['mock-rs'], day(-15), null, 0, null),
    camp('Meta boost of post 1', 'paid_social', 'heard:social', [], day(-9), day(-6), 1500, '£5 a day for 3 days.'),
    camp('Free first go live', 'offer', 'free', [], day(-9), null, 0, null),
    camp('Winner Stays On Fridays', 'event', null, [], null, null, 0, 'Add the first Friday\'s date when it is set.')
  ];
  var hits = [];
  for (var i = 20; i >= 0; i--) {
    hits.push({ day: day(-i), path: '/qr/rising-sun', src: '', hits: 2 + (i * 7) % 9 });
    if (i < 12) hits.push({ day: day(-i), path: '/qr/metropolis', src: '', hits: 1 + (i * 5) % 6 });
    if (i < 10 && i > 5) hits.push({ day: day(-i), path: '/', src: 'meta', hits: 20 + (i * 13) % 30 });
  }
  window.GROWTH_MOCK = {
    rpc: function (name, args) {
      if (name === 'dashboard_growth') {
        return { data: { ok: true, campaigns: JSON.parse(JSON.stringify(campaigns)), linkHits: hits,
          venues: [{ locationId: 'mock-rs', name: 'The Rising Sun' }, { locationId: 'mock-oa', name: 'Oxford Arms' }] }, error: null };
      }
      if (name === 'dashboard_campaign_save') {
        var c = args.p_id ? campaigns.filter(function (x) { return x.id === args.p_id; })[0] : null;
        if (!c) { n++; c = { id: 'mock-camp-' + n }; campaigns.push(c); }
        c.name = args.p_name; c.channel = args.p_channel; c.feeds = args.p_feeds; c.locationIds = args.p_location_ids || [];
        c.startsOn = args.p_starts_on; c.endsOn = args.p_ends_on; c.costMinor = args.p_cost_minor; c.note = args.p_note;
        c.updatedBy = 'someone@hawktivity.com';
        return { data: { ok: true, campaign: JSON.parse(JSON.stringify(c)) }, error: null };
      }
      if (name === 'dashboard_campaign_delete') {
        campaigns = campaigns.filter(function (x) { return x.id !== args.p_id; });
        return { data: { ok: true }, error: null };
      }
      return { data: null, error: { message: 'mock has no ' + name } };
    }
  };
})();
