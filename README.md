# Pay for the board

The page a guest lands on after scanning the QR code on a dart board. It shows
what the venue is charging and takes the payment on the guest's own phone: by
card through Stripe Checkout, the whole group at once or one share each, or with
a one-time voucher code the venue handed out.

Public repository on purpose: it holds a static page and a publishable Supabase
key, and nothing else. There is no secret here to leak.

## How a board gets paid for

1. The suite quotes a price, signs it with the venue's key, and puts
   `https://pay.hawktivity.com/?c=<signed payload>` in a QR code on screen.
2. A guest scans it. This page calls the `unlock-session` Edge Function with
   `action: "describe"`. The function checks the signature **before** returning
   any figure, so the amount on screen is the venue's own price and not whatever
   the URL claimed. It also says whether the code is already paid for, whether it
   can be paid by card (`cardPayment`), and how far a split has got.
3. The guest taps **Pay by card**. The page asks `create-checkout` for a Stripe
   Checkout Session and sends the phone there. The charge is worked out on the
   server from the signed payload, never from anything the page sends.
4. Stripe sends the phone back with `?paid=1`. The board is started by Stripe's
   webhook, not by that redirect, so the page asks `describe` every couple of
   seconds until the sale appears, then shows the unlocked screen. If it never
   appears, the page says the payment went through and that the guest must not
   pay again.
5. The board hears the activation over Supabase Realtime, starts on its own, and
   records that it did. The page keeps asking `describe` whether the board has
   acknowledged the session. Only if it has not after about sixteen seconds does
   the page show a **six-digit fallback token** to type on the touchscreen, so a
   paid session is never stuck behind a network problem the guest cannot see or
   fix.

If `describe` says a code that is unpaid and in date cannot be paid by card, or
`create-checkout` refuses the venue, the page says the board can't take payment
right now and to ask a member of staff. There is no other route to offer.

Staff passwords no longer unlock a board. That route was retired on 14 Nov 2026:
`unlock-session` refuses anything but `describe` with HTTP 410 `bar_retired`, and
this page never sends it. A code paid that way before then can still be
re-scanned; the unlocked screen still shows who approved it.

## Splitting a payment

A group of two or more can pay together or each pay their own share. Every phone
scans the same code on the board. The page asks the card endpoint for a number of
*heads* (everyone, the rest, or one), the server works out the amount and holds
that share while its card form is open, and the board starts only once the shares
cover the price. Somebody who has paid their share waits on a screen that says so
and never offers to take it again; anything a group pays that does not end up as a
session is refunded automatically.

### Free minutes

Off-peak, every adult player's email with the offers box ticked adds 5 free minutes for the
group, up to 20 (26 Nov 2026; replaces the free 15's emailed codes). The board does the
counting and starts the free session itself; these pages only play their part:

- `register.html`: in the venue's free hours (register-player's describe says `freeMinutes`),
  the form opens with "5 free minutes for your group until 19:00 today ... No tick, no free
  minutes.", the offers box shows (unticked) before an email is typed, and an adult who leaves it
  unticked is asked once (`register.html?mock&c=x&case=freeminutes`). register-player records the
  box's words, so change both together. An under-18 sees none of it.
- `story.html`: once the clips page has been on screen for two seconds it posts get-story's
  `confirm`, which confirms the guest's address and with it their offers consent; never on
  opening the link, which mail scanners do (`story.html?demo&confirmed` shows the note).
- `dashboard/prices/`: a Free minutes card per venue: on or off, minutes per email, the most
  per group, and until when (weekdays, weekends).
- The sessions dashboard counts a free session as free time, at £0.

### Event night page

At a private event the board takes a group photo after every game, and get-story sends the
viewer's own as `groupPhotos` (27 Nov 2026). When a guest's own page has any, `story.html`
shows the event layout (`#event`) instead: the GroupDarts logo with the venue beside it, the
newest photo they are in, games / wins / best 3 darts, "Save all N photos", their clips with a
Share to row (Instagram and TikTok open the phone's share sheet with the video; Facebook and
WhatsApp share the page's own link), and a card per game with its photo and lineup. A page
without group photos, and the group leader's and parents' pages, render exactly as before.
Walk through it with `story.html?demo=event` (add `&selfie` for the end-of-night photo).

### Ambassadors

Once a day an ambassador's own share of a new game is covered, up to £5, while the rest of
the group pays the rest by card (25 Nov 2026). Where the programme has ambassadors, a quiet
**Ambassador? Cover my share** link appears under the card buttons for a new game of two or
more; it proves who they are with the phone's passkey (Face ID) and puts a covered share,
with no card behind it, into the group's split. Every phone then reads "Jess's share is
covered" and splits the rest. Hawktivity invites ambassadors from `/dashboard/ambassadors/`;
the emailed link opens `ambassador.html`, where they give their name and date of birth,
accept the terms and save the passkey. The rules live in the `ambassador` Edge Function and
pinpointe-supabase migration `20261125090000`.

## Vouchers

A venue can hand out one-time codes. Where it has unspent ones, a quiet **Have a
voucher?** link appears under the card button for a new session. The code goes to
`redeem-voucher`, which spends it and starts the board for one session, up to the
time printed on the voucher, for any number of players. It is not offered once
part of a group has paid by card.

## Got a Code? (Dec 2026)

A group types a staff code (SAM7: 20% off their first paid game, £2 to Sam) or a leaflet code
(EPSOM) on the **board's** screen before they pay. The board puts the discount into the signed
quote (`dc`, `fp`, `pct`, `dn`, with `amt` already discounted), so this page only shows it:
the full price struck through and "20% off · code SAM7", on the pay screen, on a split
share's screen and on the receipt. The line appears only when `amt = fp - (fp*pct+50)/100`
and describe is charging that same amount; a quote without the fields looks as it always did.
A quiet line under the card button says where codes go, and a `discount_gone` refusal from
`create-checkout` is shown as sent. Walk it with `?mock&c=x&disc` (add `&case=split`,
`splitpartial`, `ext`, ... or `&disc=EPSOM`), and `?mock&c=x&case=discountgone`.

`dashboard/codes/` is where the team adds and removes codes: staff codes by venue (Add, New
number, Remove), leaflet codes, package batches (whose codes appear on the venue's voucher
page), a month picker with each venue's total owed to staff, and a CSV of the month. It calls
`dashboard_codes`, `codes_add_staff`, `codes_retire`, `codes_add_leaflet` and
`codes_add_package_batch` (pinpointe-supabase), which answer dashboard viewers only.

## Why the amount is not read from the URL

An earlier draft displayed `amt` straight out of the payload. A guest could craft
a link claiming £2.00 and the page would agree with them. Hence `describe`:
signature first, figures second.

## Files

| File | |
| --- | --- |
| `index.html` | the whole page: five screens, no framework, no build step |
| `register.html` | the separate page for adding a player to the board from a phone |
| `config.js` | which Supabase project to talk to, chosen by hostname |
| `mock.js` | fake endpoints for walking the screens on a laptop |
| `.nojekyll` | stops GitHub Pages running the files through Jekyll |
| `dashboard/vouchers/index.html` | free-darts voucher codes for pub staff, every venue, behind Google sign-in |
| `dashboard/vouchers/mock.js` | made-up venues and codes for walking the staff page on a laptop (`/dashboard/vouchers/?mock`) |
| `staff/index.html`, `staff/rising-sun.html` | old and short staff addresses; both redirect to `/dashboard/vouchers/` |
| `dashboard/index.html` | Hawktivity's sessions dashboard, behind Google sign-in |
| `dashboard/mock.js` | made-up sessions for walking the dashboard on a laptop (`/dashboard/?mock`) |
| `dashboard/prices/index.html` | each venue's darts prices, and changing them, for Hawktivity Google accounts |
| `dashboard/prices/mock.js` | made-up venues and prices for walking the price page on a laptop (`/dashboard/prices/?mock`, `&as=outsider`, `&fail=1`) |
| `ambassador.html` | an invited ambassador sets up their phone: name, date of birth, terms, passkey (`ambassador.html?mock&i=x`, `&case=invitephone`, `inviteexisting`, `inviteexpired`). Without `&i`, the ambassador's app: Face ID in, how to play free, what they're owed and their statement (`ambassador.html?mock`, `&token` to start signed in, `&case=appnew`, `appnotamb`) |
| `ambassador.webmanifest` | lets an ambassador add the app to their home screen |
| `passkey.js` | passkey (Face ID) helpers shared by `index.html` and `ambassador.html` |
| `dashboard/ambassadors/index.html` | invite, follow and end ambassadors, for Hawktivity Google accounts |
| `dashboard/codes/index.html` | staff, leaflet and package codes, and what is owed for them each month, for dashboard viewers |
| `dashboard/codes/mock.js` | made-up codes for walking that page on a laptop (`/dashboard/codes/?mock`, `&as=outsider`, `&fail=1`, `&empty=1`) |
| `dashboard/growth/index.html` | what brings groups in: new groups per week per pub stacked by source, campaign markers, source table (paid, extended, cost per paying group), free-first-go conversion, heard-from board vs phone, QR/link counts, and the campaigns list the team edits (pinpointe-supabase 20261211120000) |
| `dashboard/growth/mock.js` | made-up campaigns and link counts for that page; sessions come from `dashboard/mock.js` (`/dashboard/growth/?mock`) |
| `dashboard/zone.js` | `gmt(date, zone)` → `(GMT+1)`: the offset every dashboard time is labelled with, worked out for that moment and that page's zone |
| `dashboard/gifts.js` | Gift vouchers sold vs played on the sessions and growth pages: loads `dashboard_gift_sales`, the period's totals (sold, played, not played yet) and the running-totals chart, so both pages show the same numbers |
| `dashboard/insiders.js` | The "Leave out" choice on the sessions and growth pages: drops sessions paid with Brian Howe's cards, or any Howe's (`dashboard_insider_payments`; cards learned from Stripe by the `insider-cards` function) |
| `dashboard/ambassadors/mock.js` | made-up ambassadors for walking that page on a laptop (`/dashboard/ambassadors/?mock`, `&as=outsider`) |
| `notebook.html` | Ezra's notebook for Murder at Last Orders: the case so far, private crosses on suspects, and the table's WHO / HOW / WHY vote. Polls the `mystery-notebook` Edge Function with the board's signed `note` code; no account, no typed text |
| `murder/notebook-mock.js` | a made-up Case 1 for walking the notebook on a laptop (`notebook.html?mock=1`, `&case=briefing`, `accusing`, `closed`, `waiting`, `offline`, `bad`) |
| `murder/portraits/` | the 22 suspect, victim and witness portraits the notebook shows, 270x336 greyscale |

### Staff voucher pages

`pay.hawktivity.com/staff/` (it redirects to `/dashboard/vouchers/`) lists free-darts codes for
pub staff to hand out. People sign in with Google, exactly as on the sessions dashboard, and
share its login. The page reads one database function, `staff_vouchers()`
(pinpointe-supabase migration `20261122180000`), which returns only the venues the signed-in
account may see and only codes that can still be spent:

- a `hawktivity.com` Google account sees every venue, with a switch between them, and gets a
  "Who can see codes" panel to add or remove anyone else;
- any other Google account sees exactly the venues it has been added to (table
  `staff_venue_access`), and nothing if none.

The codes live in the database (`staff_voucher_codes`), never in this public repository. The
page asks again every 30 seconds, so a code drops off as soon as a guest uses it. "Handed out"
is remembered per phone. To put a new batch on the page, an operator runs
`create_staff_voucher_batch(location, count, label, prefix, minutes)` in SQL; it never prints
the codes. `add_staff_voucher_codes(batch, codes[])` puts an already-printed batch on it.

Until 22 Nov 2026 the Rising Sun had its own page, `staff/rising-sun.html`, with its codes
AES-sealed under a shared password. That address now opens the new page on the Rising Sun.
The page sits under `/dashboard/` because that is where Google sign-in may return to.

### Sessions dashboard

`pay.hawktivity.com/dashboard/` shows every session on our boards: when, where, how many
played, card or voucher, what was paid, and which games. People sign in with Google through
Supabase Auth. The page reads one database function, `dashboard_sessions(from, to)`
(pinpointe-supabase migration `20261116110000`), which answers only a verified Google account
on hawktivity.com or one listed in `dashboard_viewers`, and never a board's own login. Nothing
on the page is a security boundary. Preview deploys of this repo talk to the dev project, as
with every other page here.

To let someone outside hawktivity.com in, add their Google address (lower case) to
`public.dashboard_viewers` on the production project.

Each guest who was sent a clips email gets a **Their page** link in the session's People
list. It opens `story.html#staff=<claim id>`, the story page's staff view: the database keeps
no copy of a guest's link (only its hash), so the staff view uses this browser's dashboard
sign-in instead, and `get-story` lets it in only for a viewer who may see people. Opening it
there does not count as the guest opening their email.

### Prices

`pay.hawktivity.com/dashboard/prices/` (linked as **Prices** from the dashboard for
hawktivity.com accounts) shows what each venue's board charges and changes it, with no SQL and
no game release: a board on release 1.42.39 or later re-reads its venue's active `pricing` row
at every welcome screen. The page uses three database functions (pinpointe-supabase migration
`20261123200000`), which answer only a dashboard viewer whose verified Google account is on
hawktivity.com; outside dashboard viewers and boards are refused:

- `dashboard_prices()`: every venue with a board or a price, its active row, any scheduled
  rows, and earlier rows;
- `dashboard_set_price(...)`: a new price, either now (the active row is retired and the next
  version goes in active) or from a date and time in London (the next version goes in
  inactive with `effective_from`). A save never changes an existing row's prices. **Edit** on a
  scheduled price fills the form with it, start included, and the save passes `p_replaces`
  (migration `20261123210000`), so that price is retired in the same step;
- `dashboard_cancel_price(id)`: **Delete** on a scheduled price, before it starts. The price on
  the board now can be replaced but not deleted: a board always needs a price.

A pg_cron job, `pricing-activate-due`, switches on any scheduled price within 5 minutes of its
start. The page previews the board's welcome line and each length's price with the board's own
rules (`PaymentWording.PriceLine`, `PriceCalculator.Quote` in pinpointe-social-suite); if those
change, change the copies at the top of the page's script too.


## Running it locally

```sh
python -m http.server 8080
```

Then open a scenario. The mock only loads from localhost, and only with `?mock`:

| URL | |
| --- | --- |
| `localhost:8080/?mock&c=x` | a £70 session; Pay by card comes back paid |
| `localhost:8080/?mock&c=x&case=ext` | buying more time mid-session |
| `localhost:8080/?mock&c=x&case=join` | one more player joining a running session |
| `localhost:8080/?mock&c=x&case=paid` | a code already paid for |
| `localhost:8080/?mock&c=x&case=fallback` | paid, but the board never answers: the six digits |
| `localhost:8080/?mock&c=x&case=cardpending&paid=1` | back from the card page; the sale never lands |
| `localhost:8080/?mock&c=x&case=cardoff` | the card endpoint refuses the venue |
| `localhost:8080/?mock&c=x&case=nocard` | describe says this code can't be paid by card |
| `localhost:8080/?mock&c=x&case=voucher` | vouchers offered; `RS-TEST-GOOD` works once |
| `localhost:8080/?mock&c=x&case=expired` | past its half hour |
| `localhost:8080/?mock&c=x&case=altered` | a forged payload |
| `localhost:8080/?mock&c=x&case=offline` | no network |
| `localhost:8080/?mock&c=x&logo` | a venue logo at the top (add `&logo` to any case; a placeholder, not a real venue's) |
| `localhost:8080/?mock&c=x&logo=broken` | a logo that fails to load: the page must look as it does with none |
| `localhost:8080/?mock&c=x&case=split` | 4 players, £20: pay for everyone or just my share |
| `localhost:8080/?mock&c=x&case=splitpartial` | £5 of £20 paid: my share, or the rest |
| `localhost:8080/?mock&c=x&case=splitheld` | the rest is mid-payment on another phone |
| `localhost:8080/?mock&c=x&case=sharepaid&paid=1&s=x` | my share is in, the group's never is |
| `localhost:8080/?mock&c=x&case=splitdone&paid=1&s=x` | my share is in, then the group finishes |
| `localhost:8080/?mock&c=x&case=splitcovered` | already covered after CHANGE lowered the price |
| `localhost:8080/?mock&c=x&case=splitexpired` | part paid, this phone's code has run out |
| `localhost:8080/?mock&c=x&case=ambassador` | "Ambassador? Cover my share": Face ID covers it, then this phone's covered share |
| `localhost:8080/?mock&c=x&case=ambused` | the ambassador has had today's share: refused |
| `localhost:8080/?mock&c=x&case=ambcovered` | Jess's share is covered; the rest share £15 |
| `localhost:8080/?mock&c=x&case=ambcovered8` | the same with 8 players: shares under £5, so one pays the rest |
| `localhost:8080/?mock&c=x&case=ambreleased&s=x` | this phone covered its share but the group never paid |

The full list of cases, including the refund ones, is at the top of `mock.js`.

## Deploying

There is no build step, so a push to `main` is a deploy, to two places:

- **Production: `pay.hawktivity.com`**, served by the Cloudflare Pages project
  `hawktivity-pay`. `config.js` keys off that hostname to pick the production
  Supabase project.
- **Dev: this repository's GitHub Pages site**, which is what the dev boards'
  QR codes point at. Every host other than `pay.hawktivity.com` talks to the dev
  project.

Do **not** give this repository's GitHub Pages site a custom domain. Pages then
redirects the github.io address to it, and every dev board would land on the
production page and be refused.

Everything in the repository root is served publicly, this file included, so
nothing here may carry a product brand: the payment flow is unbranded on
purpose. Keep it that way in new files too.

If the page is down a group cannot pay at all, by card or by voucher, and
nothing on the board gets round that. The six-digit token is no help here: it
exists only once a payment has gone through, and it covers the other failure,
a paid session the board never hears about.
