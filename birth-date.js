/*
 * Date of birth, as every guest page takes it: typed as DD/MM/YYYY, sent as YYYY-MM-DD.
 * Shared by register.html, free.html and ambassador.html so they read a date the same way.
 *
 * A two-digit year is read on its own (8 Dec 2026, office retest R10: 11/11/01 turned the
 * field red and nothing said why). 00 up to this year's two digits is 20xx, anything above
 * is 19xx: on 8 Dec 2026, 01 is 2001 and 27 is 1927. The pages write the full year back
 * into the field once it is left (expandYear), so the guest sees what was understood, and
 * never while typing: 19 on its way to 1990 must not read as 2019, an under-18.
 *
 * Plain script, no modules: also loaded by node for the checks (module.exports at the end).
 */
(function (root) {
  'use strict';

  var PARTS = [2, 2, 4];

  function pad(n) { return ('0' + n).slice(-2); }

  function todayOf(today) { return today instanceof Date ? today : new Date(); }

  function isoOf(date) {
    return date.getFullYear() + '-' + pad(date.getMonth() + 1) + '-' + pad(date.getDate());
  }

  /** Today as YYYY-MM-DD, local time. */
  function isoToday(today) { return isoOf(todayOf(today)); }

  /** Adds the slashes as you type; a typed separator ends a part, so 1/2/1990 is 01/02/1990. */
  function tidy(value) {
    value = value || '';
    var iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (iso) { return iso[3] + '/' + iso[2] + '/' + iso[1]; }

    var parts = [''];
    for (var i = 0; i < value.length; i++) {
      var ch = value.charAt(i);
      var at = parts.length - 1;
      if (/\d/.test(ch)) {
        if (parts[at].length === PARTS[at]) {
          if (at === 2) { break; }
          parts.push('');
          at++;
        }
        parts[at] += ch;
      } else if (/[\/\-. ]/.test(ch) && parts[at] !== '' && at < 2) {
        if (parts[at].length === 1) { parts[at] = '0' + parts[at]; }
        parts.push('');
      }
    }
    return parts.join('/');
  }

  /** The full year for a two-digit one: up to this year's two digits is 20xx, above is 19xx. */
  function fullYear(twoDigits, today) {
    var yy = +twoDigits;
    var now = todayOf(today).getFullYear();
    var century = now - now % 100;
    return yy <= now % 100 ? century + yy : century - 100 + yy;
  }

  /** DD/MM/YY becomes DD/MM/YYYY; anything else comes back as it was. */
  function expandYear(value, today) {
    var m = /^(\d{2})\/(\d{2})\/(\d{2})$/.exec(tidy(value));
    if (!m) { return value; }
    return m[1] + '/' + m[2] + '/' + fullYear(m[3], today);
  }

  /** YYYY-MM-DD for a real date typed as DD/MM/YYYY (or DD/MM/YY), from 1900 to today; else ''. */
  function toIso(value, today) {
    var m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(expandYear(value, today));
    if (!m) { return ''; }
    var d = +m[1], mo = +m[2], y = +m[3];
    var date = new Date(y, mo - 1, d);
    // 31/02 would roll over into March.
    if (date.getFullYear() !== y || date.getMonth() !== mo - 1 || date.getDate() !== d) { return ''; }
    var iso = m[3] + '-' + m[2] + '-' + m[1];
    return y >= 1900 && iso <= isoToday(today) ? iso : '';
  }

  /**
   * What is wrong with a typed date, in plain words, shown under the field; '' when it is a
   * date toIso takes. Empty gives 'missing' for the page to word, since each asks for a
   * different reason.
   */
  function problem(value, today) {
    var text = (value || '').trim();
    if (!text) { return 'missing'; }
    if (toIso(text, today)) { return ''; }
    var m = /^(\d{1,2})\/(\d{1,2})(?:\/(\d*))?$/.exec(tidy(text));
    if (!m || m[3] === undefined || m[3] === '') {
      return 'Type the day, month and year, like 25/12/1990.';
    }
    if (m[3].length !== 2 && m[3].length !== 4) { return 'Type the year in full, like 1990.'; }
    var y = m[3].length === 2 ? fullYear(m[3], today) : +m[3];
    var d = +m[1], mo = +m[2];
    var date = new Date(y, mo - 1, d);
    if (mo < 1 || mo > 12) { return 'The month is a number from 1 to 12, like 25/12/1990.'; }
    if (date.getMonth() !== mo - 1 || date.getDate() !== d) {
      return 'There’s no ' + pad(d) + '/' + pad(mo) + ' in ' + y + '. Check the day.';
    }
    if (y < 1900) { return 'Check the year, like 1990.'; }
    return 'That date hasn’t happened yet. Check the year.';
  }

  var api = {
    tidy: tidy,
    expandYear: expandYear,
    fullYear: fullYear,
    toIso: toIso,
    problem: problem,
    isoToday: isoToday
  };

  if (typeof module !== 'undefined' && module.exports) { module.exports = api; }
  root.BirthDate = api;
})(typeof window !== 'undefined' ? window : this);
