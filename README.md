# 🎄 CuteLink Christmas & New Year Maker — Premium Edition

A complete, working web app for creating interactive 6-page Christmas & New Year digital surprise cards, unlocking them with a **UPI QR payment (UTR + admin approval)** — the same way as the CuteLink Birthday Maker — and sharing them with a **private link** that only exists after you approve the payment.

- **10 unique templates × 6 pages = 60 pages**, each template with its own palette, fonts, ambient effects, layouts and surprise
- **Real canvas scratch cards** (touch + mouse + pen), 6 textures: gold metallic, silver glitter, rainbow, candy-cane Christmas, pink glitter, confetti — auto-reveal when ~55% is actually scratched, then confetti / hearts / fireworks
- 3D gift box, opening envelopes, typewriter letters, unrolling scroll, live New Year countdown, animated counters, naughty-or-nice list, gift sack, wish-upon-a-star, press-and-hold cocoa, clinking glasses, wish lanterns, timeline, flip-card snowflakes, tap-to-launch fireworks, ball drop, candle wish…
- Snow, stars, hearts, sparkles, bokeh, floating decorations and confetti on one lightweight canvas (paused when the tab is hidden; respects **prefers-reduced-motion**)
- **Background music** synthesized in the browser (Web Audio) — 6 public-domain carols, nothing to download, with play/pause
- Personalisation: names, every heading/message/list, letters, multiple photos per gallery (client-side resized), music — with **live preview**
- Full preview → **Unlock** → pay by UPI QR → enter UTR → you approve at `/admin.html` → published → share (Copy, WhatsApp, native Share, Open)
- **Zero npm dependencies** — plain Node 18+ server, vanilla JS (ES modules) frontend

---

## 1. Project structure

```
├── server/
│   ├── index.js        HTTP server, API routes, static files, payment verification & publishing
│   ├── config.js       Environment config (+ tiny .env loader)
│   ├── db.js           Storage adapters: Supabase (production) / local JSON (development)
│   └── templates.js    Allow-list of template ids
├── public/
│   ├── admin.html      Admin page: approve / reject UPI payments (password protected)
│   ├── index.html      Maker app (landing → templates → editor → preview → unlock → success)
│   ├── card.html       Public card viewer  (/c/<share-token>)
│   ├── demo.html       Public sample of any template (/demo.html?t=golden-new-year)
│   ├── css/app.css     Maker UI (premium light theme)
│   ├── css/card.css    Card engine: 10 themes + all page components
│   └── js/
│       ├── templates.js    The 10 templates and their 6-page stories
│       ├── components.js   Page components + editable field definitions
│       ├── card-runtime.js Mounts a card (all pages or one page for live preview)
│       ├── scratch.js      Canvas scratch card engine
│       ├── effects.js      Particle engine (snow, stars, hearts, confetti, fireworks…)
│       ├── music.js        Web Audio music player
│       ├── protect.js      Basic content protection for shared cards
│       ├── maker.js        Creation flow (router, editor, payment, sharing)
│       ├── viewer.js       Public viewer bootstrap
│       ├── api.js, images.js, dom.js
├── supabase/schema.sql Tables, constraints, RLS lockdown, private storage bucket
├── scripts/api-test.js End-to-end API + security test (npm test)
├── .env.example
└── package.json
```

## 2. The 10 templates

| # | Template | Look | 6-page story |
|---|----------|------|--------------|
| 1 | Christmas Wonderland | Red, green & gold · Great Vibes | Welcome (animated tree + fairy lights) → Ornament wishes → Polaroid memories → Envelope letter → 3D gift → **gold scratch "Reveal a Gift"** → Confetti finale |
| 2 | Snowy Christmas | Snow white & ice blue · Sacramento | Snow globe → Flip-snowflake reasons → Frosted photo slider → **silver glitter "Scratch Your Christmas Wish"** → Typewriter letter → Shake-the-globe finale |
| 3 | Santa's Surprise | Candy-cane red · Fredoka/Pacifico | Bouncing Santa → Naughty-or-Nice checklist (NICE stamp) → Santa's sack of gifts → Shuffle photo stack → **candy-cane "Lucky Scratch Card"** → Flying sleigh |
| 4 | Magical Winter Night | Midnight blue & silver · Cinzel | Moon + aurora → Wish upon a star → Constellation of photos → **silver "Secret Message"** → Unrolling scroll letter → Shooting stars |
| 5 | Cozy Christmas | Beige & warm brown · Playfair | Fireplace → Recipe card → Taped scrapbook → Press-and-hold cocoa → Kraft typewriter letter → Candle wish |
| 6 | Golden New Year | Black & luxury gold · Cinzel | **Live countdown** → Goodbye {last year} counters → Gold-framed memories → Letter for {new year} → **gold "New Year Fortune" + fireworks** → Happy New Year |
| 7 | Midnight Celebration | Purple & pink · Pacifico | Clock striking midnight → Resolutions → Photo-booth strip → Clink the glasses → **rainbow "Lucky Midnight Scratch"** → Ball drop |
| 8 | Fireworks Wishes | Night sky + neon · Fredoka | Tap-to-launch fireworks → Wish lanterns → Film-strip reel → **rainbow "Secret Message" + fireworks** → Glowing letter → Fireworks show |
| 9 | A Year With You | Romantic purple & pink · Dancing Script | Beating heart → Month-by-month timeline → Heart photo collage → **pink glitter "Secret Love Message"** → Love envelope → Hearts finale |
| 10 | My Best Year | Sunrise peach & coral · Playfair | Rising sun → Top-5 moments → Mosaic highlight reel → **confetti "New Year Fortune Card"** → Notebook letter → Sunrise finale |

Years update automatically: in December 2026 cards say "Goodbye 2026 / Happy New Year 2027"; next year they roll forward.

---

## 3. Run it locally (5 minutes)

Requirements: **Node.js 18.17+** (no `npm install` needed — there are no dependencies).

```bash
cp .env.example .env          # then edit values
npm start                     # → http://localhost:3000
```

- If `SUPABASE_URL` / `SUPABASE_SERVICE_ROLE_KEY` are empty, the server uses a **local JSON file + disk uploads** in `./data` (development only).
- Set `ADMIN_PASSWORD` in `.env` (8+ characters). Without it the unlock screen says payments aren't set up — it never fakes a payment.
- Run the automated API/security test: `npm test` (UTR submission, UTR reuse, admin password, approve/reject, edit-locking, privacy of the public view, photo checks).

## 4. Supabase setup

1. Create a project at supabase.com.
2. **SQL Editor →** paste and run `supabase/schema.sql`. It creates `cards` and `payments`, constraints (a card can't be `published` unless `paid` with a `payment_id` and `share_token`; one payment id can unlock only one card), enables **RLS with no public policies**, and creates the **private** `card-photos` storage bucket.
3. **Project Settings → API**: copy the Project URL into `SUPABASE_URL` and the **service_role** key into `SUPABASE_SERVICE_ROLE_KEY`.

> The service-role key lives only on the server. The browser never talks to Supabase; every read/write goes through the API, which enforces ownership and payment status.

## 5. Payments — UPI QR with admin approval (same as the Birthday Maker)

1. Your QR is `public/img/upi-qr.jpg`. To change it, replace that file (keep the name) and update `UPI_ID` / `UPI_PAYEE_NAME` in the environment.
2. Set `ADMIN_PASSWORD` (8+ characters, keep it private). Without it the unlock screen shows "payments not set up".
3. **Customer:** Unlock → scans the QR (or saves it to the gallery / copies the UPI ID) → pays exactly the card price → pastes the 12-digit **UTR / UPI Ref No.** → sees "Payment under review". The page checks every 15 seconds and jumps to the share screen as soon as you approve; the card also shows in "My cards" on that phone.
4. **You:** open **`https://YOUR-DOMAIN/admin.html`**, log in, and for each waiting UTR check your UPI/bank app that the money arrived:
   - **Approve & publish** → the card is published and its private share link is created.
   - **Reject** (with a reason) → the card stays private; the customer sees your reason and can submit a corrected UTR.
5. Safety:
   - Submitting a UTR never publishes anything by itself — only your approval does.
   - A UTR can be used for only one card (enforced by a unique index in the database).
   - Admin actions need the password; wrong attempts are rate-limited.
   - Approving twice is harmless (same link).

> A static QR can't tell the server that money arrived, so every payment needs your approval — check the amount and UTR in your UPI app before approving.

## 6. Deploy (Render — same as your Birthday Maker)

1. Push this folder to a GitHub repo (keep `.env` out of git).
2. Render → **New → Web Service** → connect the repo.
   - Runtime: **Node** · Build command: `npm install` (does nothing, no deps) · Start command: `npm start`
3. **Environment** → add every variable from `.env.example` with real values. Set `PUBLIC_BASE_URL` to your final URL (e.g. `https://xmas.cutelink.in`).
4. Deploy, open `https://YOUR-DOMAIN/admin.html` and log in once to check the password works.
5. Optional: **Settings → Custom Domain**.

> On Render (and most hosts) the local disk is wiped on every deploy — always use Supabase in production.

Other hosts (Railway, a VPS with `pm2 start server/index.js`, etc.) work the same way: Node 18+, `npm start`, env vars. Put it behind HTTPS.

## 7. Security & privacy notes

- **Drafts**: creating a card returns a random 256-bit edit token, stored in the creator's browser; only its SHA-256 hash is in the database. Without the token a draft can't be read or edited (the API answers 404).
- **Before payment**: no share token exists, so no public URL can exist. The public API only serves rows that are `published`.
- **After payment**: the card is locked (no further edits) and readable only via `/c/<16-char random token>`. The public response contains only names, template, music, text and photo ids — no card id, tokens, payment ids or timestamps.
- **Photos**: type-checked by magic bytes, resized in the browser before upload, stored in a private bucket and streamed through the server only for the owner (draft) or the share link (published).
- All user text is inserted with DOM text nodes (never `innerHTML`), so card content can't inject scripts.
- Basic rate limiting on card creation, uploads, orders and verification.

### Content protection — what it does and doesn't do

Shared cards disable the right-click menu, text selection/copying, image dragging, Ctrl/Cmd+S/P/U and printing; they blur when the window loses focus and show a "This surprise is private" overlay when a capture shortcut (PrintScreen, macOS/Windows snipping keys) is detected. **No website can fully prevent screenshots or screen recording** — phone screenshots and external cameras can't be detected by browsers. The app never claims otherwise.

## 8. Changing price, templates and text

- Price: `CARD_PRICE_PAISE` (e.g. `9900` = ₹99). The server is the source of truth; the UI reads it from `/api/config`.
- Template copy, page order, effects, fonts and colours: `public/js/templates.js` (+ the theme block in `public/css/card.css`).
- Page behaviour: `public/js/components.js`. Editable fields per page type are in `FIELDS` at the top of that file.
- Adding a template: add it to `public/js/templates.js`, `server/templates.js` and the `check` list in `supabase/schema.sql`.

## 9. Housekeeping (optional)

Delete abandoned unpaid drafts older than 30 days (run occasionally in the SQL editor; remove their photos from the bucket too):

```sql
delete from public.cards
where publication_status = 'draft' and payment_status in ('unpaid','created','failed')
  and updated_at < now() - interval '30 days';
```
