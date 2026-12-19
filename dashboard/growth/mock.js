/* -----------------------------------------------------------------------------
 * Made-up campaigns and link counts for the growth page, beside ../mock.js's made-up sessions.
 * Loaded only on a local copy opened with ?mock. Nothing here is real.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';
  function day(offset) { var d = new Date(Date.now() + offset * 864e5); return d.toISOString().slice(0, 10); }
  var n = 0;
  function camp(name, channel, feeds, ids, start, end, cost, note, stage, reach) {
    n++;
    return { id: 'mock-camp-' + n, name: name, channel: channel, feeds: feeds, locationIds: ids, startsOn: start, endsOn: end,
             costMinor: cost, note: note, stage: stage || null, reach: reach || null, updatedAt: new Date().toISOString(), updatedBy: 'seed' };
  }
  var campaigns = [
    camp('Staff codes and cards out', 'staff', 'staff', ['mock-rs'], day(-24), null, 0, 'Staff earn £2 per new paying group.', 'come'),
    camp('EPSOM leaflets (500 A5)', 'print', 'leaflet', [], day(-21), null, 6448, 'Vistaprint: leaflets + delivery.', 'hear', 500),
    camp('Press release', 'press', null, [], day(-18), null, 0, null, 'hear'),
    camp('Post 1: launch reel', 'social', 'heard:social', ['mock-rs'], day(-17), null, 0, null, 'hear'),
    camp('Post 2', 'social', 'heard:social', ['mock-rs'], day(-15), null, 0, null, 'hear'),
    camp('Table QR cards', 'print', 'queue', ['mock-rs'], day(-12), null, 1200, null, 'look'),
    camp('Meta boost of post 1', 'paid_social', 'heard:social', [], day(-9), day(-6), 1500, '£5 a day for 3 days.', 'hear'),
    camp('Free first go live', 'offer', 'free', [], day(-9), null, 0, null, 'come'),
    camp('Winner Stays On Fridays', 'event', null, [], null, null, 0, 'Add the first Friday\'s date when it is set.', 'return'),
    camp('Want-longer prompt on the board', 'other', null, [], null, null, 0, null)
  ];
  var hits = [];
  for (var i = 20; i >= 0; i--) {
    hits.push({ day: day(-i), path: '/qr/rising-sun', src: '', hits: 2 + (i * 7) % 9 });
    if (i < 12) hits.push({ day: day(-i), path: '/qr/metropolis', src: '', hits: 1 + (i * 5) % 6 });
    if (i < 10 && i > 5) hits.push({ day: day(-i), path: '/', src: 'meta', hits: 20 + (i * 13) % 30 });
    // Results per ad (18 Dec 2026): visits tagged with one ad's id.
    if (i < 6) hits.push({ day: day(-i), path: '/', src: 'meta-120210000000001', hits: 6 + (i * 5) % 7 });
    if (i < 4) hits.push({ day: day(-i), path: '/gift', src: 'meta-120210000000002', hits: 3 + i });
    if (i < 3) { hits.push({ day: day(-i), path: '/championship', src: 'pub-rising-sun', hits: 4 + i }); hits.push({ day: day(-i), path: '/championship', src: 'pay-unlocked', hits: 2 }); hits.push({ day: day(-i), path: '/championship', src: 'board-qr-x', hits: 1 }); }
  }
  var queue = [];
  for (var j = 12; j >= 0; j--) {
    queue.push({ day: day(-j), locationId: 'mock-rs', src: j % 2 ? 'qr' : '', status: 'done', played: true, n: 1 + j % 3 });
    if (j % 3 === 0) queue.push({ day: day(-j), locationId: 'mock-rs', src: 'qr', status: 'left', played: false, n: 1 });
    if (j < 5 && j % 2 === 0) queue.push({ day: day(-j), locationId: 'mock-rs', src: 'meta-120210000000001', status: 'done', played: true, n: 1 });
  }
  window.GROWTH_MOCK = {
    rpc: function (name, args) {
      if (name === 'dashboard_growth') {
        return { data: { ok: true, campaigns: JSON.parse(JSON.stringify(campaigns)), linkHits: hits, queue: queue,
          venues: [{ locationId: 'mock-rs', name: 'The Rising Sun' }, { locationId: 'mock-oa', name: 'Oxford Arms' }],
          // Heard of us (18 Dec 2026): made-up Meta reach. ?mock&meta=none: no token yet.
          metaAds: /[?&]meta=none/.test(location.search)
            ? { lastRun: { at: new Date().toISOString(), outcome: 'no_token', detail: 'META_ADS_TOKEN is not set' }, lastOk: null, periods: [], daily: [] }
            : { lastRun: { at: new Date().toISOString(), outcome: 'ok', detail: 'mock' }, lastOk: new Date().toISOString(),
                periods: ['8w', '13w', 'all'].reduce(function (a, p) {
                  return a.concat([{ period: p, locationId: null, since: day(-9), until: day(0), reach: 2140, impressions: 3870 },
                                   { period: p, locationId: 'mock-rs', since: day(-9), until: day(0), reach: 610, impressions: 900 }]);
                }, []),
                daily: [],
                // Results per ad (18 Dec 2026): made-up impressions, clicks and spend per ad.
                adRows: [
                  { adId: '120210000000001', ad: 'Free first go reel', adset: 'Epsom 18-45', campaign: 'Groups December', locationId: null,
                    firstDay: day(-6), lastDay: day(0), impressions: 4120, linkClicks: 63, spendMinor: 2100, currency: 'GBP' },
                  { adId: '120210000000002', ad: 'Gift a game', adset: 'Epsom 25-55', campaign: 'Christmas gifts', locationId: null,
                    firstDay: day(-4), lastDay: day(0), impressions: 2230, linkClicks: 18, spendMinor: 1400, currency: 'GBP',
                    giftVisits: 12, giftsSold: 2, giftMinor: 3200 },
                  { adId: '120210000000003', ad: 'Winner Stays On', adset: 'Epsom 18-45', campaign: 'Groups December', locationId: null,
                    firstDay: day(-3), lastDay: day(-1), impressions: 980, linkClicks: 4, spendMinor: 500, currency: 'GBP' }
                ] } }, error: null };
      }
      if (name === 'dashboard_clips_page') {
        // Made-up clips-page counts, week by week (Mondays), for the two mock pubs.
        var rows = [];
        function mon(w) { var d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7 * w); return d.toISOString().slice(0, 10); }
        [0, 1, 2, 3].forEach(function (w) {
          ['mock-rs', 'mock-oa'].forEach(function (loc, v) {
            var k = 4 - w + v;
            function add(metric, n, minor) { if (n > 0) rows.push({ week: mon(w), locationId: loc, metric: metric, n: n, minor: minor || 0, isTest: false }); }
            add('emails', 18 * k, 0); add('opened', 12 * k, 0);
            add('tap_share', 4 * k, 6 * k); add('tap_download', 3 * k, 5 * k); add('tap_whatsapp', 2 * k, 2 * k);
            add('tap_rematch', k, k); add('tap_review', k, k); add('tap_gift', k + 1, k + 2);
            add('offers_joined', 2 * k, 0); add('offers_morning_after', w ? 2 * k : 0, 0);
            add('rematch_made', 5 * k, 0); add('rematch_used', Math.max(0, k - 2), Math.max(0, k - 2) * 400);
            add('gift_sold_clips', Math.max(0, k - 3), Math.max(0, k - 3) * 2000); add('gift_sold_site', v, v * 1000);
            add('gift_redeemed', w > 1 ? 1 : 0, 2000);
          });
        });
        return { data: { ok: true, rows: rows, venues: [] }, error: null };
      }
      if (name === 'dashboard_gift_campaigns') {
        // Made-up gift campaigns: two weeks of rows (Mondays) and the last 7 days.
        function monday(w) { var d = new Date(); d.setUTCDate(d.getUTCDate() - ((d.getUTCDay() + 6) % 7) - 7 * w); return d.toISOString().slice(0, 10); }
        function r(campaign, loc, visits, sold, refunded, isTest) {
          return { campaign: campaign, locationId: loc, visits: visits, sold: sold, takingsMinor: sold * 2000, refunded: refunded || 0, isTest: !!isTest };
        }
        var last7 = [r('fb', '', 212, 0), r('fb', 'mock-rs', 0, 5, 1), r('fb', 'mock-oa', 0, 2), r('ig', '', 96, 0), r('ig', 'mock-rs', 0, 2),
                     r('poster-rs', 'mock-rs', 41, 3), r('mailer', '', 130, 0), r('mailer', 'mock-oa', 0, 4), r('nub', '', 18, 0),
                     r('(none)', '', 75, 0), r('(none)', 'mock-rs', 0, 3), r('meta-xmas-week', '', 9, 0), r('fb', 'mock-rs', 3, 1, 0, true)];
        var rows = [];
        [0, 1].forEach(function (w) {
          last7.forEach(function (x) {
            var k = w ? 0.5 : 1;
            rows.push({ week: monday(w), campaign: x.campaign, locationId: x.locationId, visits: Math.round(x.visits * k), sold: Math.round(x.sold * k),
                        takingsMinor: Math.round(x.sold * k) * 2000, refunded: w ? 0 : x.refunded, isTest: x.isTest });
          });
        });
        return { data: { ok: true, rows: rows, last7: last7, visitsSince: monday(1) }, error: null };
      }
      if (name === 'dashboard_campaign_save') {
        var c = args.p_id ? campaigns.filter(function (x) { return x.id === args.p_id; })[0] : null;
        if (!c) { n++; c = { id: 'mock-camp-' + n }; campaigns.push(c); }
        c.name = args.p_name; c.channel = args.p_channel; c.feeds = args.p_feeds; c.locationIds = args.p_location_ids || [];
        c.startsOn = args.p_starts_on; c.endsOn = args.p_ends_on; c.costMinor = args.p_cost_minor; c.note = args.p_note;
        if (args.p_stage != null) c.stage = args.p_stage || null;
        if (args.p_reach != null) c.reach = args.p_reach || null;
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
