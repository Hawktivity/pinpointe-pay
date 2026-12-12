/* -----------------------------------------------------------------------------
 * "(GMT+X)" after every time the dashboard shows (Richard, 12 Dec 2026: "I'm never
 * sure what times are displayed"). Each page formats its times in a zone of its own
 * (UK time, a venue's zone, or this browser's), so the label is worked out from the
 * same zone and the same moment: a summer time in London reads (GMT+1), a winter one
 * (GMT+0), whichever zone the reader sits in.
 *
 *   gmt(date, zone)        -> '(GMT+1)'   zone defaults to Europe/London; null = this browser
 *   withGmt(text, date, zone) -> text + ' (GMT+1)'
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var cache = {};

  function offset(date, zone) {
    var key = zone || '';
    var f = cache[key];
    if (!f) {
      var o = { hour: 'numeric', timeZoneName: 'shortOffset' };
      if (zone) o.timeZone = zone;
      try { f = new Intl.DateTimeFormat('en-GB', o); } catch (e) { f = null; }
      cache[key] = f;
    }
    if (!f) return 'GMT';
    var part = f.formatToParts(date).filter(function (p) { return p.type === 'timeZoneName'; })[0];
    var name = part ? part.value : 'GMT';
    // 'GMT' alone is zero offset; 'UTC' on some engines. Spell both as GMT+0.
    return name === 'GMT' || name === 'UTC' ? 'GMT+0' : name.replace('UTC', 'GMT');
  }

  window.gmt = function (date, zone) {
    var d = date instanceof Date ? date : new Date(date == null ? Date.now() : date);
    if (isNaN(d)) d = new Date();
    return '(' + offset(d, zone === undefined ? 'Europe/London' : zone) + ')';
  };

  window.withGmt = function (text, date, zone) {
    return text ? text + ' ' + window.gmt(date, zone) : text;
  };
})();
