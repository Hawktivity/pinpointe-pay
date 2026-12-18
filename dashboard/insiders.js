// Leave out insiders' payments (Richard, 12 Dec 2026). The Howes are too involved to count as
// arm's-length customers, so the sessions and growth pages can leave out any session that one of
// their cards paid for: Brian Howe's cards only, or every Howe's.
//
// Which cards are theirs is worked out on the server (insider-cards learns each payment's card
// from Stripe; dashboard_insider_payments lists our payments made by an insider's card). This
// file holds the choice, shared by both pages, and applies it to a session row: a row is left out
// if any of its Stripe payments is on that list.
(function () {
  'use strict';
  var KEY = 'hawktivity-dashboard-insiders';
  var CHOICES = [
    ['', 'Everyone'],
    ['brian', 'Leave out Brian Howe’s cards'],
    ['howes', 'Leave out all the Howes’ cards']
  ];
  var WHO = { brian: 'Brian Howe’s cards', howes: 'the Howes’ cards' };

  // The saved choice. With none saved yet, the page's own default (the growth page leaves out all
  // the Howes' cards; the sessions page shows everyone). Choosing Everyone is saved too, so it sticks.
  function mode(def) {
    var fallback = WHO[def] ? def : '';
    try { var v = localStorage.getItem(KEY); return v == null ? fallback : (WHO[v] ? v : ''); } catch (e) { return fallback; }
  }

  window.insiders = {
    mode: mode,
    setMode: function (v) { try { localStorage.setItem(KEY, WHO[v] ? v : ''); } catch (e) {} },

    // Fill a <select> with the three choices, showing the saved one.
    fill: function (select, def) {
      select.textContent = '';
      CHOICES.forEach(function (c) {
        var o = document.createElement('option');
        o.value = c[0]; o.textContent = c[1];
        select.appendChild(o);
      });
      select.value = mode(def);
    },

    // { byCheckout: { cs_...: 'brian' | 'howe' }, unchecked: n }, or an empty list on failure
    // (the page then leaves nothing out, and says so).
    load: function (sb, from, mock) {
      var empty = { byCheckout: {}, unchecked: 0, failed: true };
      var ask = mock && mock.insiders ? Promise.resolve({ data: mock.insiders(from), error: null })
        : sb.rpc('dashboard_insider_payments', { p_from: from ? from.toISOString() : null });
      return ask.then(function (r) {
        if (r.error || !r.data) return empty;
        var by = {};
        (r.data.payments || []).forEach(function (p) { by[p.checkoutSession] = p.circle; });
        return { byCheckout: by, unchecked: r.data.unchecked || 0, failed: false };
      }, function () { return empty; });
    },

    // Should this session row (as dashboard_sessions returns it) be left out?
    leaveOut: function (raw, list, m) {
      if (!m || !list) return false;
      return (raw.activations || []).some(function (a) {
        return (a.stripe || []).some(function (p) {
          var circle = p && list.byCheckout[p.checkoutSession];
          return circle && (m === 'howes' || circle === 'brian');
        });
      });
    },

    // One line for under the filters: what was left out, and how complete the picture is.
    note: function (m, left, list) {
      if (!m) return '';
      if (!list || list.failed) return 'Could not load which payments were ' + WHO[m] + ', so nothing is left out.';
      var t = 'Leaving out ' + left + (left === 1 ? ' session' : ' sessions') + ' paid with ' + WHO[m] + '.';
      if (list.unchecked) t += ' ' + list.unchecked + ' newer card ' + (list.unchecked === 1 ? 'payment is' : 'payments are') +
        ' still being checked with Stripe (every 10 minutes).';
      return t;
    }
  };
})();
