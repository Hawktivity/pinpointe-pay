/* -----------------------------------------------------------------------------
 * Which Supabase project this copy of the page talks to.
 *
 * Both values here are meant to be public. The anon key is a publishable key:
 * on its own it grants nothing, because every table the suite touches is behind
 * row-level security scoped to that suite's own auth user. The Edge Functions
 * below are useless without a payload signed by a venue's own key, and none of
 * them takes money: card payments happen on Stripe's own page.
 *
 * Chosen by hostname rather than baked in, so the same commit can serve the
 * production domain and a preview without a build step.
 * -------------------------------------------------------------------------- */
(function () {
  'use strict';

  var PROJECTS = {
    dev: {
      url: 'https://kdwwhftbakaozgdzspeq.supabase.co',
      anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Imtkd3doZnRiYWthb3pnZHpzcGVxIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwMjEzNzcsImV4cCI6MjEwNDU5NzM3N30.D5SzNLJUCO1RxRL4NNauPwl1dj_AJH123dowpmZfM_I'
    },
    // The production project. Named explicitly rather than defaulted to: a real venue
    // silently talking to the dev project would take money against the wrong ledger.
    prod: {
      url: 'https://qtkldntrchsvgizwojvv.supabase.co',
      anonKey: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InF0a2xkbnRyY2hzdmdpendvanZ2Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODkwMjE0MDIsImV4cCI6MjEwNDU5NzQwMn0.oPRMFuZ21TKCggAQWPYitTMSMMLVm6fCShi3l6Oc2Cg'
    }
  };

  var host = window.location.hostname;
  var isLocal = host === 'localhost' || host === '127.0.0.1' || host === '' ||
                host === '[::1]' || /\.local$/.test(host);

  // The live domains. play.groupdarts.com since the GroupDarts move (27 Nov 2026);
  // pay.hawktivity.com until every link and bookmark has moved over (it redirects once
  // REDIRECT_OLD_HOST is on). Everything else -- the github.io copy the dev boards use,
  // a preview, a branch deploy -- is treated as dev.
  var LIVE_HOSTS = ['play.groupdarts.com', 'pay.hawktivity.com'];
  var project = LIVE_HOSTS.indexOf(host) !== -1 ? PROJECTS.prod : PROJECTS.dev;

  // The old address sends every page to the same path on the new one, keeping ?query and
  // #hash: story links in sent emails, ambassador invites, staff bookmarks, and a Stripe
  // return that left before the switch. Off until the boards point at the new address.
  var REDIRECT_OLD_HOST = false;
  if (REDIRECT_OLD_HOST && host === 'pay.hawktivity.com') {
    window.location.replace('https://play.groupdarts.com' + window.location.pathname +
      window.location.search + window.location.hash);
    return;
  }

  window.PAY_CONFIG = {
    // Despite its name, the page only ever asks this one to `describe` a code: what it
    // costs, whether it is paid for, whether the board has picked it up. The unlock a
    // member of staff used to do with it was retired on 14 Nov 2026 and now answers 410.
    functionUrl: project.url ? project.url + '/functions/v1/unlock-session' : '',

    // Where register.html posts. Separate endpoint because it is a different act:
    // registering costs nothing, so it must not sit behind -- or anywhere near --
    // the ones that deal in payments.
    registerUrl: project.url ? project.url + '/functions/v1/register-player' : '',

    // Where "pay by card" posts. Its own endpoint: it starts a payment and unlocks
    // nothing itself -- the board starts when Stripe's webhook records the sale. Whether
    // the button appears at all is not decided here -- the describe response says
    // whether this code can be paid for.
    checkoutUrl: project.url ? project.url + '/functions/v1/create-checkout' : '',

    // Where "Have a voucher?" posts: a one-time code the pub handed out, instead of paying.
    // Its own endpoint, like the card one: it spends a code and unlocks the board. Whether
    // the box shows at all is asked of the same endpoint (action
    // 'available'): only for a new session at a venue that has unspent codes.
    voucherUrl: project.url ? project.url + '/functions/v1/redeem-voucher' : '',

    // Where story.html fetches a guest's night from. The link in the email carries the token
    // after the #, and this is the only place the page sends it.
    storyUrl: project.url ? project.url + '/functions/v1/get-story' : '',

    // Where clips.html (the end-of-session "add your email" QR) lists the guests its code offers
    // and saves one guest's email. The venue-signed code is the only access check.
    lateEmailUrl: project.url ? project.url + '/functions/v1/late-email' : '',

    // Where free.html (15 minutes free, per person) signs a guest up for their own emailed code,
    // and where each adult at the board types it. The board's 15 MIN FREE code is the access
    // check at the board; a sign-up from home only ever mints a code for the address typed.
    freeUrl: project.url ? project.url + '/functions/v1/free-15' : '',

    // Where notebook.html (Ezra's notebook, Murder at Last Orders) reads the case the table has
    // found so far (GET) and sends a phone's vote (POST). Its code buys nothing.
    notebookUrl: project.url ? project.url + '/functions/v1/mystery-notebook' : '',

    // Ambassadors (25 Nov 2026): the pay page asks it whether to offer "Ambassador? Cover my
    // share" and covers the share with Face ID; ambassador.html enrols an invited ambassador's
    // phone; the dashboard invites them. See supabase/functions/ambassador.
    ambassadorUrl: project.url ? project.url + '/functions/v1/ambassador' : '',

    // Venue bookings (2 Dec 2026): dashboard/bookings/ asks it to email a venue person a sign-in
    // link. The bookings themselves are RPCs made with that person's own login.
    bookingsUrl: project.url ? project.url + '/functions/v1/venue-bookings' : '',

    // The project itself, for pages that sign in rather than call one function: the staff
    // dashboard (dashboard/) signs Hawktivity people in with Google through Supabase Auth.
    supabaseUrl: project.url,

    // The office board (darts-pc) runs on dev, so the office test controls
    // (dashboard/testing/) talk to dev from every copy of the page, the live one included.
    // Its functions refuse everything except the office board's own venue.
    officeTestProject: { url: PROJECTS.dev.url, anonKey: PROJECTS.dev.anonKey },

    anonKey: project.anonKey,
    environment: project === PROJECTS.prod ? 'prod' : 'dev'
  };

  // A local copy is driven from a fake so the screens can be walked through
  // without a Supabase project, Stripe or a real voucher. Deliberately gated on
  // the hostname: a deployed copy has no route to this code at all. A page with fakes of its
  // own names them in PAY_MOCK_SCRIPT before loading this file (notebook.html does).
  if (isLocal && new URLSearchParams(window.location.search).has('mock')) {
    var mockScript = typeof window.PAY_MOCK_SCRIPT === 'string' ? window.PAY_MOCK_SCRIPT : 'mock.js';
    document.write('<script src="' + mockScript + '"><\/script>');
  }
})();
