# Barberly Booking Marketplace

Build a SaaS landing page + authenticated app shell for Barberly, a barber /
hair-stylist booking marketplace where customers find a stylist and book an
appointment online — and where barbers list a profile and publish their
schedule. Targeted at people who want to discover a good barber and book a
slot in a few taps. The site is barber-centric: barbers are the product. A
barber offers services (Cut / Color / Perm / Beard) at a starting price;
"styles" are not separate listings.

Design language — match this reference look closely (a clean, modern,
editorial e-commerce marketplace):

- Warm beige / cream palette on near-white backgrounds, with a dark
  near-black accent for buttons.
- Serif display headlines (refined fashion-editorial serif) paired with a
  clean sans-serif body (Inter or similar). Generous whitespace, rounded
  cards.
- Mobile responsive, tasteful subtle fade-in animations.

The site must include:

1. A public landing page (/) with, in this order:
   - Navbar: the wordmark "Barberly" top-left; a search field; and a dark
     rounded-pill "Login" button top-right. No other nav links in v1 (no
     Styles / Barbers / Book / Contact tabs — booking and barber browsing
     arrive in later milestones, and dead in-page anchors should not appear).
   - Hero: an eyebrow label "New Look", a big serif headline "Style with
     Confident Hair", two styled-hair / barber photos split left and right of
     the headline, and a centered search bar with placeholder "Find your
     stylist or search a style", plus filter chips: All / Cut / Color / Perm /
     Beard.
   - Trust logo strip: a horizontal row of partner-salon / brand logos
     directly under the hero.
   - Feature row (exactly 4 icon + label cells) under a heading "Best booking
     experience": Verified Barbers, Instant Booking, Secure Payment,
     Top-Rated Styles.
   - "Popular" grid: a heading "Popular" and a card grid of featured barbers
     (not styles). Each card shows a barber portrait, the barber's name, shop
     / location, a row of service chips (subset of Cut / Color / Perm /
     Beard), a star rating with review count, a "from $—" starting price, and
     a small "Popular" badge. Cards are clickable blocks with a hover lift
     (destination is a placeholder for v1).
   - Footer with copyright "© 2026 Barberly".

2. Authentication using Supabase Auth in the project owner's own Supabase project:
   - A combined Sign Up / Sign In page at /login with email + password.
   - On the Sign Up form, include a role selector as a TAB / segmented toggle
     at the top of the form with two options labeled "Customer" (role value
     customer) and "Barber" (role value shop). Default to Customer. Capture
     the choice in form state and pass it into the sign-up call's user
     metadata (options.data.role).
   - Sign Out functionality.
   - Email confirmation disabled for v1.

3. After signing in, land the user on /barbers, a simple authenticated shell:
   - A header with the Barberly wordmark on the left, and on the right: the
     greeting Hi {user.email}, then — only if the account's
     user_metadata.role === "shop" — a small rounded pill tag rendered next
     to the email reading "barber" (no tag is rendered for Customer
     accounts), then a Sign Out button.
   - Body content is role-aware:
   - Customer: 「附近的理髮師即將上線 — 下一個里程碑會加上瀏覽與預約功能。」 /
     "Barbers near you are coming soon — browse & booking arrive in the next
     milestone."
   - Barber: 「理髮師後台即將上線 — 下一個里程碑會加上個人檔案、服務項目與排班管理。」 /
     "Your barber dashboard is coming soon — profile, services & schedule
     arrive in the next milestone."

**Update:** barbers and customers now get working pages on `/barbers` instead of the placeholders
(see "Barber dashboard" and "Customer booking" below), so those parts of this v1 scope are
superseded.

Out of scope for v1: the barber onboarding form, the barber / services /
schedule tables, the booking flow, payments, and any custom database tables
(do NOT create barbers / bookings / profiles tables yet — only use Supabase's
default auth.users; capture the chosen role in auth user metadata only). Those
come in later milestones. Stick to landing page + role-tab auth + the
role-aware /barbers placeholder shell.

## Development

A static single-page app built with Vite, React and React Router. You need Node.js and npm.

```sh
npm install
npm run dev      # local dev server
npm test         # unit tests
npm run build    # production build in dist/
```

Supabase settings come from `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` in `.env`. Set
the same two variables in Vercel. Both are browser-safe; never add a secret key to `.env`.

Routes: `/`, `/login` and `/barbers`. `vercel.json` sends every path to `index.html` so that deep
links resolve in the browser.

## Barber dashboard

Accounts with the Barber role manage their shop on `/barbers`, in these tabs: shop and payout
details (`?tab=shop`), stylists with a style photo (`?tab=stylists`), and services with time slots
(`?tab=services`). They see who booked, with the email masked, in `?tab=bookings`.

The tables, access rules and photo bucket are in `supabase/migrations/`. Only a shop's owner can
change its rows or read its bank details. Admins see the account on each payout. Style photos are public by URL.

## Payments and payouts

Customers pay for a reserved booking in My Bookings, on a Stripe Checkout page. **Test mode only:
the functions refuse a live key, and nobody is charged.** Pay with the card 4242 4242 4242 4242, any
future date and any CVC.

Two Supabase Edge Functions in `supabase/functions/` do the work. `create-checkout` opens the page.
`confirm-payment` runs when the customer comes back and from Stripe's webhook, asks Stripe whether the
checkout was paid, and only then records the payment. Money for a booking that was cancelled or
already paid in the meantime is refunded. Setup:

1. Add the Stripe test key as the Edge Function secret `STRIPE_SECRET_KEY`. Never put it in `.env`.
2. In Stripe, add a webhook for `checkout.session.completed` to
   `https://<project>.supabase.co/functions/v1/confirm-payment`.
3. If the site's address changes, add it to `SITES` in `create-checkout`, which decides where customers
   return after paying.

Each payment is split 20% to the platform and 80% to the shop when it is recorded.

Admins get a Payouts page on `/barbers`: they group one shop's owed payments into a payout, make the
bank transfer themselves, then mark it as transferred. Shops follow their money in
`?tab=earnings`. An admin is a user with a row in `public.admins`, which can only be added in SQL:

```sql
insert into public.admins (user_id) select id from auth.users where email = '<email>';
```

## Customer booking

Accounts with the Customer role see every barber on `/barbers`, open one with `?barber=<id>` to pick a
service and a time slot, and manage their bookings in My Bookings (`?tab=bookings`).

A booking is `reserved` or `cancelled`. A slot holds one reserved booking at a time, and cancelling
opens it again. A paid booking can't be cancelled. Bookings are written only through the `book_slot` and
`cancel_booking` database functions and by `confirm-payment`, and customers can read only their own.
