/* -----------------------------------------------------------------------------
 * Fake endpoints, for walking the page's screens on a laptop.
 *
 * Loaded only from a localhost copy, and only with ?mock in the URL -- config.js
 * is what enforces both, so a deployed copy never fetches this file.
 *
 * Card (and a voucher) is the only way to pay, so every case starts from the card
 * button. Scenarios, chosen with &case=:
 *   (default)     a £70 session for 7: Pay by card "pays" and comes back as cardreturn
 *   ext           an extension to a session already running
 *   join          one more player buying a seat on a session already running
 *   paid          a code already paid for by card
 *   paidbar       a code a member of staff unlocked before that was retired (14 Nov 2026):
 *                 the done screen still names who approved it
 *   expired       a code past its half hour
 *   altered       a forged payload
 *   offline       the network is down
 *   fallback      the card payment lands but the board never answers -- the only way to
 *                 see the six digits at all
 *   cardreturn    back from the card page; the row lands on the third ask
 *   cardpending   back from the card page and the row never lands
 *   cardoff       the button shows but checkout refuses the venue: nothing can take payment
 *   nocard        describe says card is not on offer for an unpaid code: nothing can take
 *                 payment, and the page says so
 *   voucher       vouchers offered: RS-TEST-GOOD works once, RS-USED-0000, RS-GONE-0000
 *                 and anything else are refused; RUTH2 or EPSOM (a Got a Code? code) is
 *                 sent to the board
 *   cardonly      the same as voucher (kept so old links still work)
 *
 * Split payments -- a card-only venue, 4 players, 30 min, £20.00 (£5.00 a head):
 *   split         nobody has paid: Pay for everyone / Pay just my share
 *                 (&players=8: £2.50 a head, under the £5 minimum: Pay for everyone only)
 *   splitpartial  £5 of £20 paid: Pay my share / Pay the rest
 *   splitheld     £5 paid and the other £15 is in somebody's card form right now; the
 *                 checkout refuses until "They gave up? Pay the rest" is used
 *   sharepaid     back from paying my £5 share; the rest of the group never pays
 *   splitdone     back from paying my £5 share; the group finishes, the board starts
 *   splitwhole    back from a payment that finished the split (everyone, or the rest)
 *   splitcovered  CHANGE lowered the price below what was already paid: nothing to pay
 *   splitexpired  £5 of £20 paid, but this phone's code has run out
 *   sharerefund   (with &s=x) my £5 is paid but the group never finished: it is going back
 *   splitrace     (with &s=x) a friend paid the last share at the same moment; the board is
 *                 running and my £5 is going back
 *   splitlate     too late tonight: the checkout refuses, the board closes at 22:50
 *   sharelate     (with &s=x) my £5 landed after closing time: the board never started and
 *                 it is going back
 *   sharemovedon  (with &s=x) the whole group paid, but the board had already gone on to
 *                 another game (CANCEL, then a new group): it is all going back
 * In the voucher case, RS-LATE-0000 is refused as too late tonight.
 * Codes typed on the phone (18 Dec 2026), in every new or ext case nobody has paid by card
 * (add &nocodes for a server that offers none):
 *   PHONETEST, RUTH2, EPSOM  20% staff or leaflet codes: need an email and the offers tick;
 *                 had@example.com has had one already
 *   RM12345       a rematch code, 20% and no email
 *   FREE100       a 100% code: the game is paid there and then
 *   coded         (case) another phone has already put RUTH2 on this £70 game
 *
 * Got a Code? (Dec 2026): a staff or leaflet code typed on the board puts its discount into the
 * signed quote (dc, fp, pct, dn; amt already discounted). Add &disc to any case above and the
 * mock swaps the &c= code for a payload carrying one, its full price worked back from the
 * case's amount so describe agrees with it: SAM7 at 20% by default, &disc=EPSOM for a leaflet
 * code, &pct=25 for another percent. Not on a join, which is never discounted.
 *   discountgone  a discounted £70 quote whose code went (retired, or the hold lapsed) before
 *                 the card form opened: create-checkout refuses with discount_gone
 * e.g. ?mock&c=x&disc  ·  ?mock&c=x&case=split&disc  ·  ?mock&c=x&case=splitpartial&disc=EPSOM
 *
 * Every describe answer names the board "Metropolis board 1", the way two boards in one venue
 * are told apart (Nov 2026). &board=<name> names it something else; &board= (empty) sends no
 * name, which is what an unnamed board or an older backend answers.
 * Ambassadors (25 Nov 2026), the same £20 for 4:
 *   ambassador    nobody has paid: "Ambassador? Play free · £5.00"; Face ID covers it,
 *                 then the screen is this phone's covered share and £15 still to pay
 *   ambused       the same, but another ambassador covered theirs a moment ago: refused
 *   ambcovered    Jess (an ambassador) has covered hers: the rest share £15
 *   ambcovered8   &players=8 of the same: Jess's £2.50, the other seven owe £2.50 each,
 *                 under the £5 minimum, so one of them pays the rest
 *   ambreleased   (with &s=x) this phone covered its share but the group never paid: not used
 * ambassador.html, the invite page, with &i=anything:
 *   (default)     a new ambassador: details, terms, Face ID
 *   invitephone   already enrolled: a link for another phone
 *   inviteexisting  this phone already has their passkey: "Use the Face ID already here"
 *   inviteexpired an expired link
 * ambassador.html with no &i, the ambassador's app (13 Dec 2026):
 *   (default)     Face ID opens it: owed £12.30 (due), two months of statement
 *   appnew        just enrolled: nothing earned yet
 *   appnotamb     the Face ID is not an ambassador's: refused
 *   Add &token to start signed in (as a phone that opened it earlier this week).
 * Add &back=1&s=x to any of them to see Stripe's back link release a held share
 * (window.lastRelease). Every checkout request is kept on window.checkoutRequests.
 * Add &logo to any of them for a venue logo at the top (a placeholder, not any real venue's),
 * or &logo=broken for one that fails to load, which must leave the page as it was.
 *
 * Staff passwords are retired: anything sent to unlock-session other than describe
 * gets the real endpoint's 410 bar_retired, and is kept on window.unlockRequests --
 * which the page should leave empty.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var params = new URLSearchParams(window.location.search);
  var scenario = params.get('case') || 'new';
  // The board's name in describe's answer. See the note at the top.
  var boardName = params.has('board') ? params.get('board') : 'Metropolis board 1';
  // Back from the (fake) card page: Stripe's success link carries paid=1.
  var returning = params.get('paid') === '1';
  // describe's venueLogoUrl, for &logo. A drawn placeholder: no venue's real artwork here.
  var PLACEHOLDER_LOGO = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="440" height="110" viewBox="0 0 440 110">' +
    '<text x="220" y="76" text-anchor="middle" font-family="Georgia, serif" font-style="italic" ' +
    'font-size="64" fill="#f2a33a">test venue</text></svg>');
  var venueLogo = !params.has('logo') ? null
    : params.get('logo') === 'broken' ? 'https://logo.invalid/venue-logos/none.png'
    : PLACEHOLDER_LOGO;
  var polls = 0;
  var ackPolls = 0;

  // ---- Got a Code? -----------------------------------------------------------------------
  // The amount describe answers for each case, so the discounted payload's amt matches it.
  var discounted = params.has('disc') || scenario === 'discountgone';
  if (discounted && scenario !== 'join') {
    var CASE_AMOUNT = { ext: 3500, splitcovered: 1000 };
    var SPLIT_LIKE = ['split', 'splitpartial', 'splitheld', 'sharepaid', 'splitdone', 'splitwhole',
      'splitexpired', 'sharerefund', 'splitrace', 'splitlate', 'sharelate', 'sharemovedon',
      'ambassador', 'ambused', 'ambcovered', 'ambcovered8', 'ambreleased'];
    var amt = CASE_AMOUNT[scenario] || (SPLIT_LIKE.indexOf(scenario) >= 0 ? 2000 : 7000);
    var pct = Number(params.get('pct')) || 20;
    // The smallest full price that the board's rule (off = (fp * pct + 50) / 100) brings to amt.
    var fp = amt;
    while (fp - Math.floor((fp * pct + 50) / 100) < amt) fp++;
    var claims = {
      k: scenario === 'ext' ? 'ext' : 'new', sid: 'mock-session', loc: 'mock-venue', ste: 'mock-lane',
      amt: amt, dc: '0f6d2c1e-4b7a-4c3e-9a51-6e2f8d0b7a11', fp: fp, pct: pct,
      dn: (params.get('disc') || 'SAM7').toUpperCase(), iat: Math.floor(Date.now() / 1000), n: 'mock-nonce'
    };
    var payload = btoa(JSON.stringify(claims)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
    var swapped = new URL(window.location.href);
    swapped.searchParams.set('c', payload + '.mock-signature');
    window.history.replaceState(null, '', swapped.toString());
  }
  // Set once a voucher has been spent, so describe starts reporting that the board picked
  // the session up.
  var unlocked = false;

  /**
   * Whether the board has said it applied this activation.
   *
   * The page polls describe for this and only offers the six digits once it has given up,
   * so the mock has to be able to say no indefinitely -- `fallback` and `cardpending` are
   * the boards that never answer, and they are the only way to see the digits panel at all.
   * Everything else answers on the second ask, which is about what a real one does.
   */
  function acknowledged(paid) {
    if (!paid && !unlocked) return false;
    if (scenario === 'fallback' || scenario === 'cardpending') return false;
    // Already redeemed and long since picked up -- a guest reopening their own link.
    if (scenario === 'paid') return true;
    ackPolls++;
    return ackPolls >= 2;
  }

  function later(value, ms) {
    return new Promise(function (resolve, reject) {
      window.setTimeout(function () {
        if (value instanceof Error) { reject(value); } else { resolve(value); }
      }, ms == null ? 600 : ms);
    });
  }

  /** Adds the board's name to a describe answer that succeeded, as the real one does. */
  function withBoardName(answer) {
    return answer.then(function (result) {
      if (result && result.data && result.data.ok) result.data.boardName = boardName || null;
      return result;
    });
  }

  function body(data, status) {
    return { status: status || 200, data: data };
  }

  // ---- split payments -----------------------------------------------------------------
  var SPLIT_CASES = ['split', 'splitpartial', 'splitheld', 'sharepaid', 'splitdone',
    'splitwhole', 'splitcovered', 'splitexpired', 'sharerefund', 'splitrace',
    'splitlate', 'sharelate', 'sharemovedon',
    'ambassador', 'ambused', 'ambcovered', 'ambcovered8', 'ambreleased'];
  // Set once the ambassador case's Face ID has covered this phone's share.
  var ambCovered = false;
  var splitPolls = 0;
  var coveredSettled = false;
  // What this phone paid, carried through the fake Stripe round trip in the URL.
  var mineMinor = Number(params.get('mockamt')) || 500;

  function splitDescribe(request) {
    var base = {
      ok: true, players: 4, minutes: 30, amountMinor: 2000, currency: 'GBP', kind: 'new',
      suiteId: '9f2c41ab-0e55-4a71-9c8e-2b3d5f6a7c81', expiresInSeconds: 1524,
      alreadyPaid: false, approvedBy: null, paidVia: null, fallbackToken: null,
      cardPayment: true, barPayment: false, splitPayment: true,
      split: null, share: null, codeExpired: false, boardAcknowledged: false
    };
    // &players=N changes the group size, e.g. 8 for £2.50 a head (under the £5 minimum share).
    if (Number(params.get('players')) > 0) base.players = Number(params.get('players'));
    var partial = { paidMinor: 500, heldMinor: 0, payers: 1, remainingMinor: 1500 };

    if (scenario === 'splitpartial') {
      base.split = partial;
    } else if (scenario === 'splitheld') {
      base.split = { paidMinor: 500, heldMinor: 1500, payers: 1, remainingMinor: 1500 };
    } else if (scenario === 'splitexpired') {
      base.split = partial;
      base.codeExpired = true;
      base.cardPayment = false;
      base.expiresInSeconds = 0;
    } else if (scenario === 'splitcovered') {
      // The board re-quoted for 2 players after three of the original four had paid £5.
      base.players = 2;
      base.amountMinor = 1000;
      base.split = { paidMinor: 1500, heldMinor: 0, payers: 3, remainingMinor: -500 };
      if (coveredSettled) {
        base.alreadyPaid = true;
        base.paidVia = 'card';
        base.fallbackToken = '481902';
        base.boardAcknowledged = acknowledged(true);
      }
    } else if (scenario === 'sharerefund') {
      // The split was closed unfinished; describe reports the share and what is going back.
      base.share = { state: 'paid', amountMinor: 500, heads: 1, splitState: 'abandoned', returnedMinor: 500 };
    } else if (scenario === 'sharelate') {
      // Closed because the money landed too late to start the clock before closing time.
      base.share = { state: 'paid', amountMinor: 500, heads: 1, splitState: 'abandoned', returnedMinor: 500,
        splitReason: 'past_closing', latestEndLocal: '22:50' };
    } else if (scenario === 'sharemovedon') {
      // Every share was paid, but the board was already on another game and never took it
      // (backend 20261115190000, board_never_started).
      base.share = { state: 'paid', amountMinor: 500, heads: 1, splitState: 'abandoned', returnedMinor: 500,
        splitReason: 'board_never_started' };
    } else if (scenario === 'splitrace') {
      base.share = { state: 'paid', amountMinor: 500, heads: 1, splitState: 'complete', returnedMinor: 500 };
      base.alreadyPaid = true;
      base.paidVia = 'card';
      base.fallbackToken = '481902';
      base.cardPayment = false;
      base.splitPayment = false;
      base.boardAcknowledged = acknowledged(true);
    } else if (scenario === 'sharepaid' || scenario === 'splitdone' || scenario === 'splitwhole') {
      splitPolls++;
      // The webhook lands on the second ask, as it does for a whole card payment.
      var landed = splitPolls >= 2;
      base.share = { state: landed ? 'paid' : 'held', amountMinor: mineMinor, heads: 1 };
      base.split = landed
        ? { paidMinor: 500, heldMinor: 0, payers: 1, remainingMinor: 1500 }
        : { paidMinor: 0, heldMinor: mineMinor, payers: 0, remainingMinor: 2000 };
      // splitdone: the rest of the group pays a few asks later; splitwhole: this payment
      // was the one that finished it.
      var complete = (scenario === 'splitdone' && splitPolls >= 5)
        || (scenario === 'splitwhole' && landed);
      if (complete) {
        base.split = { paidMinor: 2000, heldMinor: 0, payers: 4, remainingMinor: 0 };
        base.alreadyPaid = true;
        base.paidVia = 'card';
        base.fallbackToken = '481902';
        base.cardPayment = false;
        base.splitPayment = false;
        base.boardAcknowledged = acknowledged(true);
      }
    }

    if ((scenario === 'ambassador' && ambCovered) || scenario === 'ambcovered' || scenario === 'ambcovered8') {
      var cover = scenario === 'ambcovered8' ? 250 : 500;
      if (scenario === 'ambcovered8') base.players = 8;
      base.split = { paidMinor: cover, heldMinor: 0, payers: 0, remainingMinor: 2000 - cover,
        cover: { minor: cover, heads: 1, firstName: 'Jess' },
        perHeadMinor: Math.ceil((2000 - cover) / (base.players - 1)) };
      if (scenario === 'ambassador') {
        base.share = { state: 'paid', amountMinor: 500, heads: 1, paidVia: 'ambassador', splitState: 'open', returnedMinor: 0 };
      }
    } else if (scenario === 'ambreleased') {
      base.share = { state: 'released', amountMinor: 500, heads: 1, paidVia: 'ambassador', splitState: 'abandoned',
        splitReason: 'nobody_finished', returnedMinor: 0 };
    }

    if (request && !request.share) base.share = null;
    return later(body(base), 250);
  }

  window.checkoutRequests = [];

  function splitCheckout(request) {
    if (request.action === 'release') {
      window.lastRelease = request;
      return later(body({ ok: true, released: true }), 200);
    }
    if (scenario === 'splitlate') {
      return later(body({
        ok: false, reason: 'past_closing', latestEndLocal: '22:50', longestFitting: 15,
        message: 'Too late for 30 minutes tonight: the last game has to finish by 22:50. '
          + 'Go back to the board and choose 15 minutes or less.'
      }, 409));
    }
    if (scenario === 'splitcovered') {
      coveredSettled = true;
      return later(body({ ok: true, settled: true }), 500);
    }
    if (scenario === 'splitheld' && !request.ignoreHolds) {
      return later(body({
        ok: false, reason: 'held_elsewhere', heldMinor: 1500, paidMinor: 500,
        remainingMinor: 1500,
        message: 'Someone is paying the rest on another phone right now.'
      }, 409));
    }

    var paidAlready = scenario === 'split' ? 0 : 500;
    var left = 2000 - paidAlready;
    var amount = Math.min(left, 500 * Math.max(1, request.heads || 4));
    var back = new URL(window.location.href);
    back.searchParams.set('paid', '1');
    back.searchParams.set('s', 'mock-share-' + window.checkoutRequests.length);
    back.searchParams.set('mockamt', String(amount));
    back.searchParams.set('case', amount >= left ? 'splitwhole' : 'sharepaid');
    return later(body({
      ok: true, url: back.toString(), amountMinor: amount, currency: 'GBP',
      shareId: 'mock-share-' + window.checkoutRequests.length
    }), 700);
  }

  function describe(request) {
    if (SPLIT_CASES.indexOf(scenario) >= 0) {
      return splitDescribe(request);
    }
    if (scenario === 'offline') {
      return later(new Error('Failed to fetch'), 1200);
    }
    if (scenario === 'expired') {
      return later(body({
        ok: false, reason: 'expired',
        message: 'This code has expired. Scan the new code on the screen.'
      }, 400));
    }
    if (scenario === 'altered') {
      return later(body({
        ok: false, reason: 'altered',
        message: 'This code has been altered or was not issued by this venue.'
      }, 400));
    }
    // An old code re-scanned after it was paid for. `paidbar` is a sale a member of staff
    // took in person before that was retired: describe still names them, and the page must
    // cope with that without offering the route.
    if (scenario === 'paid' || scenario === 'paidbar') {
      return later(body({
        ok: true, players: 7, minutes: 60, amountMinor: 7000, currency: 'GBP',
        kind: 'new', suiteId: '9f2c41ab-0e55-4a71-9c8e-2b3d5f6a7c81',
        expiresInSeconds: 900, alreadyPaid: true,
        approvedBy: scenario === 'paidbar' ? 'Dani' : null,
        paidVia: scenario === 'paidbar' ? 'bar' : 'card',
        cardPayment: false, barPayment: false,
        fallbackToken: '481902',
        boardAcknowledged: acknowledged(true)
      }));
    }

    // Back from the card page. The row is written by the webhook, not by the redirect, so
    // the page asks again every couple of seconds until it appears -- here on the third
    // ask, which is roughly what a real one looks like. `cardpending` never answers yes,
    // so the "do not pay again" screen can be seen without breaking anything; `fallback`
    // lands, but its board never says it has the session.
    if (scenario === 'cardreturn' || scenario === 'cardpending'
        || (scenario === 'fallback' && returning)) {
      polls++;
      var landed = scenario !== 'cardpending' && polls >= 3;
      return later(body({
        ok: true, players: 7, minutes: 60, amountMinor: 7000, currency: 'GBP',
        kind: 'new', suiteId: '9f2c41ab-0e55-4a71-9c8e-2b3d5f6a7c81',
        expiresInSeconds: 900,
        alreadyPaid: landed,
        approvedBy: null,
        paidVia: landed ? 'card' : null,
        cardPayment: false,
        barPayment: false,
        fallbackToken: landed ? '481902' : null,
        boardAcknowledged: acknowledged(landed)
      }), 250);
    }

    // A join is always exactly one head and its minutes are what is LEFT to play, not time
    // bought -- which is the case the page used to get wrong in three places.
    if (scenario === 'join') {
      return later(body({
        ok: true, players: 1, minutes: 45, amountMinor: 750, currency: 'GBP',
        kind: 'join', suiteId: '9f2c41ab-0e55-4a71-9c8e-2b3d5f6a7c81',
        expiresInSeconds: 1524, alreadyPaid: false, approvedBy: null,
        cardPayment: true, barPayment: false,
        boardAcknowledged: acknowledged(false)
      }));
    }

    return later(body({
      ok: true,
      players: 7,
      minutes: scenario === 'ext' ? 30 : 60,
      amountMinor: scenario === 'ext' ? 3500 : 7000,
      currency: 'GBP',
      kind: scenario === 'ext' ? 'ext' : 'new',
      suiteId: '9f2c41ab-0e55-4a71-9c8e-2b3d5f6a7c81',
      expiresInSeconds: 1524,
      alreadyPaid: false,
      approvedBy: null,
      // Every code that is unpaid and in date is payable by card -- the real endpoint says
      // so even for a venue with no settings row. `nocard` is the one that does not, to show
      // the page copes rather than offering a route that is gone.
      cardPayment: scenario !== 'nocard',
      // Always false since 14 Nov 2026; the page no longer reads it.
      barPayment: false,
      boardAcknowledged: acknowledged(false)
    }));
  }

  /**
   * The card endpoint. Stripe is not involved: a successful "checkout" sends the page back
   * to itself with ?paid=1, which is exactly the shape of the real round trip.
   */
  function checkout(request) {
    window.checkoutRequests.push(request);
    if (SPLIT_CASES.indexOf(scenario) >= 0) {
      return splitCheckout(request);
    }
    if (scenario === 'discountgone') {
      return later(body({
        ok: false, reason: 'discount_gone',
        message: 'The code on this game can’t be used any more. Go back to the board, '
          + 'clear the code and scan the new QR to pay the full price, or ask at the bar.'
      }, 409));
    }
    if (scenario === 'cardoff') {
      // The page writes its own words for this refusal whatever the endpoint says; this is
      // the endpoint's current wording.
      return later(body({
        ok: false, reason: 'not_enabled',
        message: 'This board is not taking payment right now. Ask a member of staff.'
      }, 403));
    }

    var back = new URL(window.location.href);
    back.searchParams.set('paid', '1');
    back.searchParams.set('case', scenario === 'fallback' ? 'fallback' : 'cardreturn');
    return later(body({ ok: true, url: back.toString(), amountMinor: 7000, currency: 'GBP' }), 700);
  }

  // The staff-password unlock, retired 14 Nov 2026. The real endpoint now refuses anything
  // but describe with this, and the page must never send it -- window.unlockRequests is
  // there to prove that.
  window.unlockRequests = [];

  function retiredUnlock(request) {
    window.unlockRequests.push(request);
    return later(body({
      ok: false, reason: 'bar_retired',
      message: 'Staff passwords no longer unlock a board. Pay on this page to start it.'
    }, 410));
  }

  // "How did you hear about us?" after paying (18 Dec 2026). Kept on window.heardAnswers so a
  // check can see what the page sent.
  window.heardAnswers = [];
  function heard(request) {
    window.heardAnswers.push(request);
    return later(body({ ok: true }), 200);
  }

  // A code typed on a phone (see voucherTransport): the server keeps it as a paid 'discount'
  // share of the game's split, so describe reports it inside split.paidMinor, with
  // remainingMinor and perHeadMinor already after it and payers counting card payers only.
  var phoneCode = scenario === 'coded'
    ? { minor: 1400, percent: 20, display: 'RUTH2', label: 'Ruth’s code' } : null;

  function withPhoneCode(answer) {
    return answer.then(function (result) {
      var d = result && result.data;
      if (!phoneCode || !d || !d.ok || d.alreadyPaid) return result;
      var split = d.split || { paidMinor: 0, heldMinor: 0, payers: 0, remainingMinor: d.amountMinor };
      var cardPaid = split.paidMinor || 0;
      var amt = d.amountMinor;
      if (phoneCode.percent >= 100) {
        d.alreadyPaid = true;
        d.paidVia = 'card';
        d.fallbackToken = '481902';
        d.cardPayment = false;
        d.splitPayment = false;
        d.boardAcknowledged = acknowledged(true);
      }
      d.splitPayment = d.splitPayment !== false && !d.alreadyPaid;
      d.split = {
        paidMinor: cardPaid + phoneCode.minor, heldMinor: split.heldMinor || 0,
        payers: split.payers || 0, remainingMinor: amt - cardPaid - phoneCode.minor,
        perHeadMinor: Math.ceil((amt - phoneCode.minor) / Math.max(1, d.players))
      };
      return result;
    });
  }

  window.PAY_CONFIG.transport = function (request) {
    return request.action === 'describe' ? withPhoneCode(withBoardName(describe(request)))
      : request.action === 'heard' ? heard(request)
      : retiredUnlock(request);
  };

  window.PAY_CONFIG.checkoutTransport = checkout;

  // Vouchers, offered in the `voucher` and `cardonly` cases. RS-TEST-GOOD works once; then
  // "already used". RS-USED-0000 is used, RS-GONE-0000 revoked; anything else is unknown.
  var voucherSpent = false;
  var MOCK_CODES = {
    PHONETEST: { percent: 20, label: 'Tess’s code', email: true },
    RUTH2: { percent: 20, label: 'Ruth’s code', email: true },
    EPSOM: { percent: 20, label: 'Leaflet code', email: true },
    RM12345: { percent: 20, label: 'Rematch code', email: false },
    FREE100: { percent: 100, label: 'Sam’s code', email: false }
  };
  var CASE_PRICE = { ext: 3500, join: 750 };
  window.codeRequests = [];

  window.PAY_CONFIG.voucherTransport = function (request) {
    var offered = scenario === 'voucher' || scenario === 'cardonly';
    // Codes: a new game or extra time, no code from the board, nobody paid by card.
    var cardPaidCase = ['splitpartial', 'splitheld', 'sharepaid', 'splitdone', 'splitwhole',
      'splitcovered', 'splitexpired', 'sharerefund', 'splitrace', 'sharelate', 'sharemovedon',
      'ambcovered', 'ambcovered8', 'paid', 'paidbar', 'cardreturn', 'cardpending', 'join'];
    var codes = !params.has('nocodes') && !discounted && cardPaidCase.indexOf(scenario) < 0;
    if (request.action === 'available') {
      return later(body({
        ok: true, available: offered && scenario !== 'ext' && !phoneCode, maxMinutes: 60,
        codes: codes && !phoneCode, discount: phoneCode ? Object.assign({}, phoneCode) : null
      }), 200);
    }
    var typed = String(request.voucher || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
    if (request.action === 'code') {
      window.codeRequests.push(request);
      var known = MOCK_CODES[typed];
      if (known) {
        if (!codes) {
          return later(body({ ok: false, reason: 'others_paid',
            message: 'Someone in your group has already paid at the full price, so the code can’t go on this game. Keep it for your next one.' }, 409));
        }
        if (known.email && !request.email) {
          return later(body({ ok: false, reason: 'needs_email',
            message: 'Add your email and tick the offers box to use this code. It’s one first-game discount per person.' }, 409));
        }
        if (request.email && request.offers !== true) {
          return later(body({ ok: false, reason: 'needs_offers',
            message: 'Tick the offers box to use this code with your email.' }, 400));
        }
        if (String(request.email || '').toLowerCase() === 'had@example.com') {
          return later(body({ ok: false, reason: 'had_discount',
            message: 'That email has already had a first-game discount.' }, 409));
        }
        var price = CASE_PRICE[scenario] || (SPLIT_CASES.indexOf(scenario) >= 0 ? 2000 : 7000);
        var off = Math.floor((price * known.percent + 50) / 100);
        phoneCode = { minor: off, percent: known.percent, display: typed, label: known.label,
          fullMinor: price, payMinor: price - off };
        if (known.percent >= 100) unlocked = true;
        return later(body({ ok: true, result: 'discount', discount: Object.assign({}, phoneCode),
          repeat: false, completed: known.percent >= 100,
          fallbackToken: known.percent >= 100 ? '481902' : undefined }), 700);
      }
      if (!offered || !/^RS/.test(typed)) {
        return later(body({ ok: false, reason: 'unknown',
          message: 'That code wasn’t recognised. Check it and try again.' }, 404));
      }
      // RS-...: a pub voucher, on to the voucher path below exactly as the server does.
    }
    if (typed === 'RSTESTGOOD' && !voucherSpent) {
      voucherSpent = true;
      unlocked = true;
      return later(body({
        ok: true, players: 7, minutes: 60, amountMinor: 7000, currency: 'GBP', kind: 'new',
        paidVia: 'voucher', fallbackToken: '481902'
      }), 800);
    }
    if (typed === 'RSTESTGOOD' || typed === 'RSUSED0000') {
      return later(body({ ok: false, reason: 'used', message: 'That voucher has already been used.' }, 409));
    }
    if (typed === 'RSLATE0000') {
      return later(body({
        ok: false, reason: 'past_closing', latestEndLocal: '22:50', longestFitting: null,
        message: 'Darts have finished for tonight. The last game has to finish by 22:50.'
      }, 409));
    }
    if (typed === 'RUTH2' || typed === 'EPSOM') {
      return later(body({
        ok: false, reason: 'discount_code',
        message: typed + ' is a 20% off code for the board’s touchscreen. Tap GOT A CODE? on the '
          + 'board and type it there. The board then shows the lower price and a new QR code to scan.'
      }, 409));
    }
    if (typed === 'RSGONE0000') {
      return later(body({ ok: false, reason: 'revoked', message: 'That voucher is no longer valid.' }, 410));
    }
    return later(body({
      ok: false, reason: 'unknown',
      message: 'That voucher code wasn’t recognised. Check it and try again.'
    }, 404));
  };

  // register.html. Says whether the registration was for an under-18, from the date of
  // birth, the way the real endpoint does, so both done screens can be seen. Records the
  // last submission on window.lastRegistration for checking what the page sent.
  //
  // Remembered players (register.html only), chosen with &case=:
  //   (default)    passkeys offered; Join finds "Sam", Remember me saves
  //   nopasskeys   a backend that doesn't offer them: the page looks as it always did
  //   unknown      Join's passkey was forgotten on our side
  //   cancel       the guest cancels Face ID, on Join and on Remember me
  //   sameemail    Remember me keeps everything but the email
  //   nocodes      a backend that can't email codes: no new-phone route
  //   norecover    a new phone's email has no saved details
  //   event        a private event's short form: no date of birth, photo offered at once
  //   minorphoto   a board that asks the parent about an under-18's photo: offered to them too
  // New phone: the code is always 123456 and the date of birth 17/05/1990.
  // The phone's passkey store is faked too (PAY_CONFIG.passkeys), so no real Face ID or
  // Windows Hello prompt ever appears.
  function fakeCredential(kind) {
    var b = function (n) { return new Uint8Array(n).buffer; };
    var response = kind === 'create'
      ? { clientDataJSON: b(8), attestationObject: b(8), getTransports: function () { return ['internal']; } }
      : { clientDataJSON: b(8), authenticatorData: b(8), signature: b(8), userHandle: b(16) };
    return {
      id: 'mock-credential', rawId: b(16), type: 'public-key', response: response,
      authenticatorAttachment: 'platform', getClientExtensionResults: function () { return {}; }
    };
  }
  function refused() {
    var e = new Error('The operation either timed out or was not allowed.');
    e.name = 'NotAllowedError';
    return e;
  }
  function alreadyHere() {
    var e = new Error('The user attempted to register an authenticator that contains one of the credentials already registered with the relying party.');
    e.name = 'InvalidStateError';
    return e;
  }
  window.PAY_CONFIG.passkeys = {
    create: function () {
      return later(scenario === 'cancel' ? refused()
        : scenario === 'inviteexisting' ? alreadyHere() : fakeCredential('create'), 700);
    },
    get: function () { return later(scenario === 'cancel' ? refused() : fakeCredential('get'), 700); }
  };
  var mockOptions = {
    create: { challenge: 'AAAA', rp: { id: 'localhost', name: 'GroupDarts' },
              user: { id: 'AAAAAAAAAAAAAAAAAAAAAA', name: 'Sam', displayName: 'Sam' },
              pubKeyCredParams: [{ type: 'public-key', alg: -7 }] },
    get: { challenge: 'AAAA', rpId: 'localhost', allowCredentials: [] }
  };

  window.PAY_CONFIG.registerTransport = function (request) {
    if (request.action === 'describe') {
      return later(body({ ok: true, suiteName: 'Lane 1', expiresInSeconds: 1500, registered: 0, full: false,
                          remember: scenario !== 'nopasskeys',
                          emailCodes: scenario !== 'nopasskeys' && scenario !== 'nocodes',
                          // &case=freeminutes: in the venue's free hours (26 Nov 2026).
                          freeMinutes: scenario === 'freeminutes' ? { perEmail: 5, until: '19:00' } : null,
                          // &case=event: a private event's short form, no date of birth asked.
                          event: scenario === 'event'
                            ? { clientName: 'Acme Ltd', endsAt: new Date(Date.now() + 3 * 3600e3).toISOString() }
                            : null,
                          // &case=minorphoto: the board holds an under-18's photo for their parent.
                          minorPhoto: scenario === 'minorphoto' }));
    }
    if (request.action === 'email_code') {
      window.lastEmailCode = request;
      return later(body({ ok: true }), 500);
    }
    if (request.action === 'verify_email') {
      return later(body(request.emailCode === '123456'
        ? { ok: true, emailTicket: 'mock-ticket-' + request.purpose + '-00000000000000' }
        : { ok: false, reason: 'wrong', message: 'That’s not the code. Check the email and try again.' },
        request.emailCode === '123456' ? 200 : 400), 300);
    }
    if (request.action === 'recover_options') {
      if (scenario === 'norecover' || request.dateOfBirth !== '1990-05-17') {
        return later(body({ ok: false, reason: 'not_found',
          message: 'We couldn’t find saved details for that email and date of birth. Fill in the form, then choose Remember me.' }, 404));
      }
      return later(body({ ok: true, firstName: 'Sam', challengeId: '00000000-0000-4000-8000-000000000003',
                          options: mockOptions.create }), 300);
    }
    if (request.action === 'recover') {
      window.lastRecover = request;
      return later(body({ ok: true, firstName: 'Sam', suiteName: 'Lane 1', alreadyOn: false,
                          photoKept: true, forgetToken: 'mock-forget-token-0000000000' }));
    }
    if (request.action === 'join_options') {
      return later(body({ ok: true, challengeId: '00000000-0000-4000-8000-000000000001', options: mockOptions.get }), 300);
    }
    if (request.action === 'enrol_options') {
      return later(body({ ok: true, challengeId: '00000000-0000-4000-8000-000000000002', options: mockOptions.create }), 300);
    }
    if (request.action === 'join') {
      window.lastJoin = request;
      if (scenario === 'unknown') {
        return later(body({ ok: false, reason: 'unknown_passkey',
          message: 'We don’t have that one saved any more. Fill in the form instead.' }, 400));
      }
      return later(body({ ok: true, firstName: 'Sam', suiteName: 'Lane 1', alreadyOn: false,
                          photoKept: true, forgetToken: 'mock-forget-token-0000000000' }));
    }
    if (request.action === 'enrol') {
      window.lastEnrol = request;
      return later(body({ ok: true, firstName: request.firstName, emailKept: scenario !== 'sameemail',
                          forgetToken: 'mock-forget-token-0000000000' }));
    }
    if (request.action === 'forget') {
      window.lastForget = request;
      return later(body({ ok: true }));
    }
    window.lastRegistration = request;
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(request.dateOfBirth || '');
    // &case=event: the "I'm 18 or over" tick stands in for a date of birth, as at the endpoint.
    if (!m && request.adultConfirmed === true && scenario === 'event') {
      return later(body({ ok: true, firstName: request.firstName, suiteName: 'Lane 1', underEighteen: false,
                          photoKept: false, marketingConsent: request.marketingConsent === true, canRemember: false }));
    }
    if (!m) {
      return later(body({ ok: false, reason: 'no_birth_date', message: 'Enter your date of birth.' }, 400));
    }
    var now = new Date();
    var had = now.getMonth() + 1 > +m[2] || (now.getMonth() + 1 === +m[2] && now.getDate() >= +m[3]);
    var minor = now.getFullYear() - +m[1] - (had ? 0 : 1) < 18;
    return later(body({
      ok: true, firstName: request.firstName, suiteName: 'Lane 1',
      underEighteen: minor, photoKept: !minor && !!request.photo,
      photoHeldForParent: minor && !!request.photo && scenario === 'minorphoto',
      marketingConsent: !minor && request.marketingConsent === true,
      canRemember: !minor && scenario !== 'nopasskeys'
    }));
  };


  // The ambassador app's answer: a made-up ambassador, Jess, this month and last.
  function mockAmbassadorApp(fresh) {
    var now = new Date();
    var ym = function (back) {
      var d = new Date(now.getFullYear(), now.getMonth() - back, 1);
      return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0');
    };
    var at = function (days) { return new Date(now.getTime() - days * 864e5).toISOString(); };
    var statement = fresh
      ? { currency: 'GBP', commissionPercent: 10, minimumPayoutMinor: 1000, earnedMinor: 0, paidMinor: 0,
          balanceMinor: 0, months: [], games: [], payouts: [] }
      : { currency: 'GBP', commissionPercent: 10, minimumPayoutMinor: 1000, earnedMinor: 2430, paidMinor: 1200,
          balanceMinor: 1230,
          months: [
            { month: ym(0), games: 8, coveredMinor: 4100, othersPaidMinor: 12300, commissionMinor: 1230, earnedMinor: 1230 },
            { month: ym(1), games: 7, coveredMinor: 4000, othersPaidMinor: 12000, commissionMinor: 1200, earnedMinor: 1200 }
          ],
          games: [
            { at: at(1), venue: 'Metropolis Epsom', players: 4, coverMinor: 500, othersPaidMinor: 1500, commissionMinor: 150 },
            { at: at(3), venue: 'The Rising Sun', players: 2, coverMinor: 1000, othersPaidMinor: 1000, commissionMinor: 100 },
            { at: at(6), venue: 'Metropolis Epsom', players: 5, coverMinor: 400, othersPaidMinor: 1800, commissionMinor: 180 }
          ],
          payouts: [{ id: 'p1', paidAt: at(12), amountMinor: 1200, method: 'wise', reference: 'Wise 1234' }] };
    return { ok: true, firstName: 'Jess', lastName: 'Example', termsVersion: '2026-12-13', statement: statement };
  }
  if (new URLSearchParams(window.location.search).has('token')) {
    try { window.localStorage.setItem('groupdarts-ambassador-token', 'mock-app-token-000000000000000000'); } catch (e) { /* */ }
  }

  // Ambassadors: the pay page's "Ambassador? Play free", and ambassador.html. Every
  // request is kept on window.ambassadorRequests.
  window.ambassadorRequests = [];
  window.PAY_CONFIG.ambassadorTransport = function (request) {
    window.ambassadorRequests.push(request);
    if (request.action === 'cover_options') {
      var offered = (scenario === 'ambassador' || scenario === 'ambused') && !ambCovered;
      return later(body({ ok: true, offered: offered, coverMinor: 500,
        challengeId: '00000000-0000-4000-8000-000000000004', options: mockOptions.get }), 200);
    }
    if (request.action === 'cover') {
      if (scenario === 'ambused') {
        return later(body({ ok: false, reason: 'split_has_cover',
          message: 'An ambassador’s share is already covered on this game. It’s one per game.' }, 409), 500);
      }
      ambCovered = true;
      return later(body({ ok: true, coverMinor: 500, firstName: 'Jess', shareId: 'mock-cover-share',
        repeat: false, complete: false }), 500);
    }
    if (request.action === 'invite') {
      if (scenario === 'inviteexpired') {
        return later(body({ ok: false, reason: 'invite_expired',
          message: 'This invite link has run out. Ask us for a new one.' }, 400));
      }
      return later(body({ ok: true, firstName: 'Jess', lastName: scenario === 'invitephone' ? 'Mock' : null,
        email: 'j***@example.com', enrolled: scenario === 'invitephone', termsVersion: '2026-12-13', passkeys: true }), 300);
    }
    if (request.action === 'enrol_options') {
      var m = /^(\d{4})-/.exec(request.dateOfBirth || '');
      if (m && new Date().getFullYear() - +m[1] < 18) {
        return later(body({ ok: false, reason: 'under_18', message: 'Ambassadors are 18 and over.' }, 400));
      }
      return later(body({ ok: true, challengeId: '00000000-0000-4000-8000-000000000005', options: mockOptions.create }), 300);
    }
    if (request.action === 'enrol_existing_options') {
      return later(body({ ok: true, challengeId: '00000000-0000-4000-8000-000000000006', options: mockOptions.get }), 300);
    }
    if (request.action === 'enrol' || request.action === 'enrol_existing') {
      window.lastAmbassadorEnrol = request;
      return later(body({ ok: true, firstName: request.firstName }), 500);
    }
    if (request.action === 'app_options') {
      return later(body({ ok: true, challengeId: '00000000-0000-4000-8000-000000000007', options: mockOptions.get }), 200);
    }
    if (request.action === 'app' || request.action === 'app_data') {
      if (request.action === 'app' && scenario === 'appnotamb') {
        return later(body({ ok: false, reason: 'not_ambassador',
          message: 'This phone isn’t set up as an ambassador’s. Your group pays as normal.' }, 403), 400);
      }
      var app = mockAmbassadorApp(scenario === 'appnew');
      if (request.action === 'app') app.token = 'mock-app-token-000000000000000000';
      return later(body(app), 400);
    }
    if (request.action === 'app_signout') {
      return later(body({ ok: true }), 100);
    }
    return later(body({ ok: false, reason: 'unknown', message: 'Something went wrong. Try again.' }, 400));
  };

  // Six quick asks rather than fifteen slow ones, so the "still confirming" screen can be
  // reached in a few seconds instead of half a minute.
  window.PAY_CONFIG.paymentPollAttempts = 6;
  window.PAY_CONFIG.paymentPollMs = 500;

  // Same reasoning for the wait on the board: sixteen seconds is right in a pub and
  // tedious on a laptop, and the thing being walked through is which panel appears,
  // not how long it took.
  window.PAY_CONFIG.boardAckTries = 4;
  window.PAY_CONFIG.boardAckPollMs = 400;

  // And for a share payer waiting on the rest of the group: quick asks, and few enough that
  // `sharepaid` reaches its "Check again" button in about ten seconds.
  window.PAY_CONFIG.splitPollMs = 700;
  window.PAY_CONFIG.splitPollTries = 14;

  // &logo: describe's venueLogoUrl on every answer that succeeded, as the real one sends it.
  // Wraps whatever transport is set above, so it stacks with anything else that does.
  if (venueLogo) {
    var answerWithoutLogo = window.PAY_CONFIG.transport;
    window.PAY_CONFIG.transport = function (request) {
      var answer = answerWithoutLogo(request);
      if (request.action !== 'describe') return answer;
      return Promise.resolve(answer).then(function (result) {
        if (result && result.data && result.data.ok) {
          result = body(Object.assign({}, result.data, { venueLogoUrl: venueLogo }), result.status);
        }
        return result;
      });
    };
  }

  // clips.html, the end-of-session "add your email" QR. Lists three guests; &case=expired
  // shows an out-of-date code. Records the last add on window.lastLateEmail.
  window.PAY_CONFIG.lateEmailTransport = function (request) {
    if (scenario === 'expired') {
      return later(body({ ok: false, reason: 'expired',
        message: 'This code has expired. Ask at the bar if you missed it.' }, 400));
    }
    if (request.action === 'describe') {
      return later(body({ ok: true, venue: 'The Rising Sun', expiresInSeconds: 1500,
        players: [{ id: 101, name: 'Priya' }, { id: 102, name: 'Tom' }, { id: 103, name: 'Sam' }] }));
    }
    window.lastLateEmail = request;
    // Give a night out (17 Dec 2026): Priya and Tom are adults; Sam is an under-18 whose parent
    // consented, so late-email does not say adult and the page shows no gift.
    var picked = { 101: 'Priya', 102: 'Tom', 103: 'Sam' }[request.playerId] || 'Priya';
    return later(body({ ok: true, venue: 'The Rising Sun', name: picked, applied: true,
      locationId: 'b96c8db0-925a-49a7-8bec-c6d5da02255f', adult: request.playerId !== 103 }));
  };

  // Obvious on screen, so a mocked run is never mistaken for a real one.
  window.addEventListener('DOMContentLoaded', function () {
    var flag = document.createElement('div');
    flag.textContent = 'MOCK · case=' + scenario;
    flag.style.cssText =
      'position:fixed;left:0;right:0;bottom:0;z-index:99;background:#d08a2c;' +
      'color:#1a1206;font:600 10px/1 Montserrat,sans-serif;letter-spacing:.16em;' +
      'text-transform:uppercase;text-align:center;padding:8px 6px';
    document.body.appendChild(flag);
  });
})();
