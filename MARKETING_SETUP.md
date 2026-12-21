# Marketing setup — WordPress only (no Vercel needed)

Dashboard: **https://kafundawines.com/marketing** — log in with your WordPress account
(shop managers and administrators only).

## 1. Install (Code Snippets)

1. Snippets → open "Kafunda Marketing" (or Add New, type PHP).
2. Delete everything in the editor and paste the whole of `wordpress/kafunda-marketing-snippet.php`.
   It has no PHP opening tag on purpose — Code Snippets adds it.
3. Location: **Run everywhere** → Save Snippet (Active).

Alternative: Plugins → Add New → Upload `wordpress/kafunda-marketing.zip`. Use one or the other;
if both are active the second copy does nothing.

## 2. Settings tab (kafundawines.com/marketing → Settings)

- **From email**: an address on kafundawines.com, e.g. `offers@kafundawines.com`.
- **Send test email**. If it doesn't arrive, install **WP Mail SMTP** and connect your email provider.
- **OneSignal REST API key**: OneSignal → Settings → Keys & IDs → Add key → paste. The App ID is pre-filled.
- **Push sign-up on kafundawines.com**: tick only if OneSignal → Settings → Push → Web is set to
  Site URL `https://kafundawines.com` (OneSignal allows one website per app).
- **Send kafundawines.com visitors to the shop** (on by default): every public page opens the matching page on
  shop.kafundawines.com. wp-admin, `/marketing`, the API, photos, order payment/receipt links and password resets
  stay on kafundawines.com, and logged-in staff still see the WordPress site. Untick to bring the old site back.
- If another abandoned-cart plugin is active ("Cart reminders"), switch one of them off.

## 3. OneSignal abandoned-cart push (optional)

Journeys → New Journey: entry = tag `cart_update` exists → wait 1 hour → if tag still exists,
send "Your cart is waiting 🛒" linking to `https://kafundawines.com/cart/`.
This Journey runs inside OneSignal, so the night rule below doesn't cover it: add a Wait Until /
time window step there so it doesn't fire at night.
The site sets the tag on add-to-cart and removes it on the order-received page.

## What runs automatically

- Checkout on kafundawines.com saves the cart once a phone/email is typed.
- Reminder emails after 1 h and 24 h with a "Complete my order" link that refills the cart.
- Any processing/completed order with the same phone/email marks the cart recovered/converted.
- Past customers who gave an email join the offers list; every email has one-click unsubscribe.
- Email campaigns go out in small batches, never above the hourly and daily limits in Settings
  (100 an hour, 300 a day to start). Set these a little under your email provider's limit. Whatever
  is over waits in the queue. Cart reminders get first claim on the limit.
- If the mail server refuses 3 emails in a row, sending pauses for an hour and carries on from the
  same person, so nobody is skipped. The Email tab shows how much of the limit is used.
- If yesterday's automatic email is still queued when today's is ready, today's replaces it.
- Wrong emails are skipped: typos (gmial.com, gmail.con…), fake/placeholder addresses, domains that
  don't exist, and addresses the mail server refused. List + manual block in the Email tab.
- Every automatic push features one product from anywhere in the shop, sale or not, with its photo:
  all the drinks plus soft and energy drinks, cocktail mixers, gift offers and party supplies.
  Altar wine is left out so it never gets a joke.
- The wording is picked by the time and day (morning, lunch, afternoon, evening, Friday evening,
  weekends, Monday morning, month end). To add or change lines, edit `kafunda_mkt_copy()`.
- "Black November" and "Christmas Sale" only appear on products with a real sale price in WooCommerce,
  shown as was/now.
- Pushes only go out between 08:00 and 21:30 Kampala time. Manual pushes set for the night move to
  09:00 the next morning, night slots are removed on save, and a push expires at 22:00 so a phone
  that was off doesn't get it in the middle of the night.
- Ugandan holidays and special days keep their greeting and add a fitting bottle. Quiet days
  (Good Friday, Martyrs' Day, Eid) get one greeting, no products and no email.
- App pushes open the app (no web link on phones); website pushes open the link.

## shop.kafundawines.com (only if it gets redeployed)

The shop code now talks to the public WordPress endpoints (`/wp-json/kafunda/v1/mkt/public/*`),
so it needs **no new environment variables**. `/marketing` on the shop redirects to WordPress.
