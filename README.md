# Chef's Kiss Food Truck Website

Node/Express + SQLite. Public one-page site, booking form, password-protected dashboard at `/admin`.

## Run
    npm install
    ADMIN_PASSWORD=pick-one npm start

Uses Node 20 (`.node-version`). Copy settings from `.env.example` into Render's environment.

## Photos
All in `public/images/`. Keep the file names and a swap just works.

| File | Where it shows |
| --- | --- |
| `logo.png`, `logo-word.png`, `og.jpg` | Hero, header and footer, social share. Cut from the menu board; replace with the original logo file when you get it. |
| `about.jpg` | About section |
| `catering.jpg` | Catering section |
| `gallery-1.jpg` to `gallery-9.jpg` | Gallery |

## Update the schedule
Sign in at `/admin`, open Truck Schedule, add a stop. Past stops drop off the website by themselves.

## Online orders
Customers order at `/order` and pay at the truck. In `/admin` on the Orders tab, set the location and pickup hours and tap Start taking orders. Ordering closes by itself at the last pickup time. New orders appear on that tab within 5 seconds; tap Turn on order sound on the device at the truck.

Sold-out items, prep minutes, orders per 15 minutes and tax percent are on the Menu & Settings tab.

Prices live in `lib/menu.js` and in the menu section of `public/index.html`. Change both.

## Before launch
- Use a paid Render instance. The free plan sleeps, which makes customers wait and can lose orders.
- Confirm whether menu prices include tax, then set Tax percent in the dashboard (default 8).
- Set `ADMIN_PASSWORD`. The dashboard stays locked until it is set.
- Add a persistent disk and set `DB_PATH` (for example `/var/data/chefs-kiss.db`). Without one, booking requests and schedule stops are erased on every redeploy.
- Set the `SMTP_*` values so booking requests get emailed to `NOTIFY_EMAIL`.
