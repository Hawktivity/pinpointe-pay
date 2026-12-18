/* -----------------------------------------------------------------------------
 * Gift vouchers, sold vs played (18 Dec 2026). Shared by the sessions page
 * (/dashboard/) and the growth page (/dashboard/growth/) so both show the same numbers
 * from the same call: dashboard_gift_sales(from) (pinpointe-supabase
 * 20261218150000_dashboard_gift_vouchers.sql). One row per paid, unrefunded gift sold or
 * played since `from`: soldAt, playedAt, locationId, priceMinor, isTest.
 *
 * A gift is income on the day it was SOLD. Playing it later adds no money; the pages
 * only mark it. "Not played yet" is what was sold in the period and is still to come in.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';
  var TZ = 'Europe/London';
  var SVGNS = 'http://www.w3.org/2000/svg';
  var fmtKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit' });
  var fmtHourKey = new Intl.DateTimeFormat('en-CA', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', hourCycle: 'h23' });
  var fmtShort = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, day: 'numeric', month: 'short' });
  var fmtHour = new Intl.DateTimeFormat('en-GB', { timeZone: TZ, hour: '2-digit', hourCycle: 'h23' });
  var fmtMoney = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP' });
  var fmtMoney0 = new Intl.NumberFormat('en-GB', { style: 'currency', currency: 'GBP', maximumFractionDigits: 0 });

  function money(minor) { return fmtMoney.format((minor || 0) / 100); }
  function moneyShort(minor) { return (minor % 100 ? fmtMoney : fmtMoney0).format((minor || 0) / 100); }
  function s(tag, attrs, text) {
    var el = document.createElementNS(SVGNS, tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    if (text != null) el.textContent = text;
    return el;
  }

  // The rows, or null when this database has no dashboard_gift_sales yet (the page then says so
  // and everything else still loads). A 42501 is passed on as null too: the page's own main call
  // reports the refusal.
  function load(sb, from, mock) {
    var iso = from ? from.toISOString() : null;
    if (mock) return Promise.resolve(mock.gifts ? mock.gifts(from) : []);
    if (!sb) return Promise.resolve(null);
    return sb.rpc('dashboard_gift_sales', { p_from: iso })
      .then(function (r) { return r.error ? null : (r.data || []); }, function () { return null; });
  }

  // The rows for the filters on the page: tests only when asked for, one venue or all.
  function filter(rows, opts) {
    return (rows || []).filter(function (g) {
      return (opts.tests || !g.isTest) && (!opts.venue || opts.venue === 'all' || g.locationId === opts.venue);
    });
  }

  // start: a Date (the period's first instant) or null for all time.
  function inPeriod(at, start) { return !!at && (!start || new Date(at) >= start); }

  // Totals for a period. played counts every gift played in the period, whenever it was sold;
  // open is the gifts sold in the period not played yet (and not past their expiry).
  function summary(rows, start) {
    var now = Date.now();
    var t = { sold: { n: 0, minor: 0 }, played: { n: 0, minor: 0 }, open: { n: 0, minor: 0 }, expired: { n: 0, minor: 0 } };
    (rows || []).forEach(function (g) {
      var p = g.priceMinor || 0;
      if (inPeriod(g.soldAt, start)) {
        t.sold.n++; t.sold.minor += p;
        if (!g.playedAt) {
          if (g.expiresAt && new Date(g.expiresAt).getTime() <= now) { t.expired.n++; t.expired.minor += p; }
          else { t.open.n++; t.open.minor += p; }
        }
      }
      if (inPeriod(g.playedAt, start)) { t.played.n++; t.played.minor += p; }
    });
    return t;
  }

  // Running totals of value sold and value played, by UK day (by hour when the period is one
  // day). Both lines follow the gifts SOLD in the period, so the gap at the end is exactly
  // "not played yet" (expired gifts aside, which the note names).
  function renderRunning(box, rows, opts) {
    box.replaceChildren();
    var start = opts.start || null;
    var sold = (rows || []).filter(function (g) { return inPeriod(g.soldAt, start); });
    if (!sold.length) {
      var e = document.createElement('div'); e.className = 'empty';
      e.textContent = opts.emptyText || 'No gift vouchers sold in this period.';
      box.append(e);
      return;
    }
    var hourly = !!opts.hourly;
    var keyOf = function (d) { return (hourly ? fmtHourKey : fmtKey).format(d); };
    // Buckets from the period's start (or the first sale) to now.
    var first = start || new Date(Math.min.apply(null, sold.map(function (g) { return new Date(g.soldAt).getTime(); })));
    var buckets = [], index = {};
    var stepMs = hourly ? 3600e3 : 864e5;
    var t0 = hourly ? first.getTime() : first.getTime() + 12 * 3600e3;   // midday: clear of clock changes
    var end = Date.now() + (hourly ? 0 : 12 * 3600e3);
    for (var t = t0; t <= end + 1; t += stepMs) {
      var d = new Date(t), k = keyOf(d);
      if (index[k] == null) { index[k] = buckets.length; buckets.push({ key: k, label: hourly ? fmtHour.format(d) : fmtShort.format(d), sold: 0, played: 0 }); }
    }
    if (!buckets.length) buckets.push({ key: keyOf(new Date()), label: fmtShort.format(new Date()), sold: 0, played: 0 });
    function bucketOf(at) {
      var k = keyOf(new Date(at));
      if (index[k] != null) return buckets[index[k]];
      return k < buckets[0].key ? buckets[0] : buckets[buckets.length - 1];
    }
    sold.forEach(function (g) {
      bucketOf(g.soldAt).sold += g.priceMinor || 0;
      if (g.playedAt) bucketOf(g.playedAt).played += g.priceMinor || 0;
    });
    var cs = 0, cp = 0;
    buckets.forEach(function (b) { cs += b.sold; cp += b.played; b.cs = cs; b.cp = cp; });

    var W = Math.max(300, box.clientWidth || 600), H = 220, padL = 44, padR = 118, padT = 10, padB = 24;
    var plotW = W - padL - padR, plotH = H - padT - padB;
    var maxV = Math.max(1000, cs);
    var steps = [500, 1000, 2000, 2500, 5000, 10000, 20000, 25000, 50000, 100000, 200000, 500000];
    var step = steps.filter(function (st) { return maxV / st <= 4; })[0] || Math.ceil(maxV / 4 / 100000) * 100000;
    var top = Math.ceil(maxV / step) * step;
    var y = function (v) { return padT + plotH - (v / top) * plotH; };
    var n = buckets.length;
    var x = function (i) { return padL + (n === 1 ? plotW / 2 : (plotW * i) / (n - 1)); };
    var svg = s('svg', { viewBox: '0 0 ' + W + ' ' + H, height: H, role: 'img',
      'aria-label': 'Gift vouchers sold and played, running totals: ' + money(cs) + ' sold, ' + money(cp) + ' played, ' + money(cs - cp) + ' not played yet' });
    for (var v = 0; v <= top; v += step) {
      svg.append(s('line', { x1: padL, x2: padL + plotW, y1: y(v), y2: y(v), stroke: 'var(--grid, #2a2a32)', 'stroke-width': 1 }));
      svg.append(s('text', { x: padL - 8, y: y(v) + 4, 'text-anchor': 'end' }, moneyShort(v)));
    }
    var soldPts = buckets.map(function (b, i) { return x(i).toFixed(1) + ',' + y(b.cs).toFixed(1); });
    var playPts = buckets.map(function (b, i) { return x(i).toFixed(1) + ',' + y(b.cp).toFixed(1); });
    if (n === 1) {   // one day: draw it as a short flat run so it can be seen
      soldPts = [(x(0) - 20) + ',' + y(cs), (x(0) + 20) + ',' + y(cs)];
      playPts = [(x(0) - 20) + ',' + y(cp), (x(0) + 20) + ',' + y(cp)];
    }
    svg.append(s('path', { d: 'M' + soldPts.join('L') + 'L' + playPts.slice().reverse().join('L') + 'Z',
      fill: 'var(--c-gift, #a16ee0)', 'fill-opacity': 0.22 }));
    svg.append(s('path', { d: 'M' + soldPts.join('L'), fill: 'none', stroke: 'var(--c-gift, #a16ee0)', 'stroke-width': 3, 'stroke-linejoin': 'round' }));
    svg.append(s('path', { d: 'M' + playPts.join('L'), fill: 'none', stroke: 'var(--c-gift-ring, #cfb3f5)', 'stroke-width': 2.5, 'stroke-dasharray': '6 4', 'stroke-linejoin': 'round' }));
    // End labels, kept apart when the two lines end close together.
    var xe = padL + plotW + 8, ys = y(cs) + 4, yp = y(cp) + 4;
    if (yp - ys < 16) yp = ys + 16;
    if (yp > padT + plotH + 4) { yp = padT + plotH + 4; ys = Math.min(ys, yp - 16); }
    svg.append(s('text', { x: xe, y: ys, class: 'gift-lbl' }, money(cs) + ' sold'));
    svg.append(s('text', { x: xe, y: yp, class: 'gift-lbl' }, money(cp) + ' played'));
    if (cs - cp > 0) {
      var xm = n === 1 ? x(0) - 26 : x(n - 1) - 8, ym = (y(cs) + y(cp)) / 2 + 4;
      svg.append(s('text', { x: xm, y: ym, 'text-anchor': 'end', class: 'gift-lbl' }, money(cs - cp) + ' not played yet'));
    }
    var every = Math.ceil(n / Math.max(1, Math.floor(plotW / 52)));
    buckets.forEach(function (b, i) {
      if (i % every === 0 || i === n - 1) {
        if (i !== n - 1 && n - 1 - i < every) return;   // leave room for the last label
        svg.append(s('text', { x: x(i), y: H - 6, 'text-anchor': 'middle' }, b.label));
      }
    });
    box.append(svg);
  }

  // Midnight in London on a UK day ('YYYY-MM-DD'), as an instant: the growth page's periods
  // start on a Monday's key.
  function londonMidnightOfKey(key) {
    var p = key.split('-').map(Number);
    var guess = Date.UTC(p[0], p[1] - 1, p[2]);
    var parts = {};
    new Intl.DateTimeFormat('en-GB', { timeZone: TZ, year: 'numeric', month: '2-digit', day: '2-digit',
      hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).formatToParts(new Date(guess))
      .forEach(function (x) { parts[x.type] = +x.value; });
    var wall = Date.UTC(parts.year, parts.month - 1, parts.day, parts.hour, parts.minute);
    return new Date(guess - (wall - guess));
  }

  window.giftsView = { load: load, filter: filter, summary: summary, renderRunning: renderRunning, money: money,
                       londonMidnightOfKey: londonMidnightOfKey };
})();
