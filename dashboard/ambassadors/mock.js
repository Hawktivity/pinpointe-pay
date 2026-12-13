/* -----------------------------------------------------------------------------
 * Made-up ambassadors for walking through the ambassadors page without Google or a
 * database. Loaded only on a local copy opened with ?mock (config.js gates it on the
 * hostname), never on a deployed one. Nobody here is real.
 *
 * &as=outsider: an account that may not manage ambassadors.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var now = Date.now();
  function ago(days) { return new Date(now - days * 864e5).toISOString(); }

  var people = [
    { id: 'a1', email: 'jess.example@example.com', firstName: 'Jess', lastName: 'Example', status: 'active',
      invitedAt: ago(9), invitedBy: 'richard@hawktivity.com', inviteExpiresAt: null, invitesSent: 1,
      enrolledAt: ago(8), endedAt: null, endedBy: null, note: 'Uni darts society', isTest: false,
      coveredToday: true, coversToday: 2, covers: 6, coveredMinor: 2750, lastCoverAt: ago(0),
      voucherCode: 'JESS2', newGroups: 4, earnedMinor: 2230, paidMinor: 1000, balanceMinor: 1230, monthEarnedMinor: 1230 },
    { id: 'a2', email: 'sam.example@example.com', firstName: 'Sam', lastName: null, status: 'invited',
      invitedAt: ago(1), invitedBy: 'richard@hawktivity.com', inviteExpiresAt: new Date(now + 13 * 864e5).toISOString(),
      invitesSent: 1, enrolledAt: null, endedAt: null, endedBy: null, note: null, isTest: false,
      coveredToday: false, coversToday: 0, covers: 0, coveredMinor: 0, lastCoverAt: null,
      voucherCode: null, newGroups: 0, earnedMinor: 0, paidMinor: 0, balanceMinor: 0, monthEarnedMinor: 0 },
    { id: 'a3', email: 'old.example@example.com', firstName: 'Kit', lastName: 'Former', status: 'ended',
      invitedAt: ago(40), invitedBy: 'richard@hawktivity.com', inviteExpiresAt: null, invitesSent: 1,
      enrolledAt: ago(39), endedAt: ago(5), endedBy: 'richard@hawktivity.com', note: null, isTest: false,
      coveredToday: false, coversToday: 0, covers: 3, coveredMinor: 1500, lastCoverAt: ago(12),
      voucherCode: null, newGroups: 1, earnedMinor: 650, paidMinor: 0, balanceMinor: 650, monthEarnedMinor: 0 }
  ];
  var ym = function (back) {
    var d = new Date(); d = new Date(d.getFullYear(), d.getMonth() - back, 1);
    return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
  };
  var payouts = { a1: [{ id: 'p1', paidAt: ago(12), amountMinor: 1000, method: 'wise', reference: 'Wise 1234' }] };
  var months = {
    a1: [{ month: ym(0), games: 3, coveredMinor: 1500, othersPaidMinor: 4300, commissionMinor: 430, newGroups: 4, voucherMinor: 800, earnedMinor: 1230 },
         { month: ym(1), games: 3, coveredMinor: 1250, othersPaidMinor: 6000, commissionMinor: 600, newGroups: 2, voucherMinor: 400, earnedMinor: 1000 }],
    a3: [{ month: ym(1), games: 3, coveredMinor: 1500, othersPaidMinor: 4500, commissionMinor: 450, newGroups: 1, voucherMinor: 200, earnedMinor: 650 }]
  };
  var nextPay = 2;
  function statement(id) {
    var p = people.filter(function (x) { return x.id === id; })[0];
    var paid = (payouts[id] || []).reduce(function (t, x) { return t + x.amountMinor; }, 0);
    p.paidMinor = paid;
    p.balanceMinor = p.earnedMinor - paid;
    return { ok: true, id: id, firstName: p.firstName, lastName: p.lastName, email: p.email, isTest: false,
      currency: 'GBP', commissionPercent: 10, minimumPayoutMinor: 1000,
      earnedMinor: p.earnedMinor, paidMinor: paid, balanceMinor: p.balanceMinor,
      months: months[id] || [], games: [], newGroups: [], payouts: (payouts[id] || []).slice() };
  }
  var next = 4;

  window.AMBASSADORS_MOCK = {
    email: params.get('as') === 'outsider' ? 'someone@gmail.com' : 'richard@hawktivity.com',
    call: function (name, args) {
      if (params.get('as') === 'outsider') return { error: { code: '42501', message: 'not allowed' } };
      if (name === 'dashboard_ambassadors') return { data: JSON.parse(JSON.stringify(people)) };
      if (name === 'dashboard_ambassador_statement') return { data: statement(args.p_id) };
      if (name === 'dashboard_ambassador_payout') {
        var st = statement(args.p_id);
        if (args.p_amount_minor > st.balanceMinor) return { data: { ok: false, error: 'That is more than they are owed.' } };
        (payouts[args.p_id] = payouts[args.p_id] || []).unshift({ id: 'p' + nextPay++, paidAt: new Date().toISOString(),
          amountMinor: args.p_amount_minor, method: 'wise', reference: args.p_reference || null });
        return { data: statement(args.p_id) };
      }
      if (name === 'dashboard_ambassador_void_payout') {
        for (var id in payouts) {
          var before = payouts[id].length;
          payouts[id] = payouts[id].filter(function (x) { return x.id !== args.p_payout_id; });
          if (payouts[id].length !== before) return { data: statement(id) };
        }
        return { data: { ok: false, error: 'That payment is already gone. Reload the page.' } };
      }
      if (name === 'dashboard_end_ambassador') {
        people.forEach(function (p) { if (p.id === args.p_id) { p.status = 'ended'; p.endedAt = new Date().toISOString(); p.endedBy = 'richard@hawktivity.com'; } });
        return { data: { ok: true } };
      }
      return { error: { message: 'unknown rpc ' + name } };
    },
    invoke: function (body) {
      if (body.action === 'admin_invite') {
        var existing = people.filter(function (p) { return p.email === body.email.toLowerCase() && p.status !== 'ended'; })[0];
        if (!existing) {
          people.unshift({ id: 'a' + next++, email: body.email.toLowerCase(), firstName: body.firstName || null, lastName: null,
            status: 'invited', invitedAt: new Date().toISOString(), invitedBy: 'richard@hawktivity.com',
            inviteExpiresAt: new Date(now + 14 * 864e5).toISOString(), invitesSent: 1, enrolledAt: null,
            endedAt: null, endedBy: null, note: body.note || null, isTest: false, coveredToday: false,
            covers: 0, coveredMinor: 0, lastCoverAt: null });
        }
        return { data: { ok: true, id: 'x', created: !existing, enrolled: false, sent: 'dev',
          devLink: 'http://localhost:8916/ambassador.html?mock&i=mock-invite-token-0000000000' } };
      }
      if (body.action === 'admin_resend') {
        return { data: { ok: true, sent: 'sent' } };
      }
      return { data: { ok: false, message: 'Something went wrong. Try again.' } };
    }
  };
})();
