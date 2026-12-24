# AI Sales Assistant

A multi-tenant sales workspace (conversations, Kanban pipeline, analytics, customers, settings) where an AI assistant chats with leads on **WhatsApp** and hands over to a manager when needed.

- **Web** (`web/`): React, TypeScript, Vite, Tailwind, shadcn/ui.
- **API** (`server/`): NestJS (TypeScript). Data lives in one JSON file (`data/db.json`) for now; PostgreSQL can replace it later behind the `DataStore` interface.
- **WhatsApp**: [WAHA](https://waha.devlike.pro/) (unofficial WhatsApp Web gateway, runs in Docker).
- **AI**: DeepSeek (`deepseek-flash`).

> WAHA is unofficial. Use a spare WhatsApp number, never a number you cannot lose. The AI only answers incoming messages; the first message to a customer is written by a manager. Do not use real customer data in the test.

## How it works

1. A manager creates a lead (name, phone, notes about earlier communication). This creates the customer and the chat. The notes become internal context for the AI and are never sent to the customer.
2. The manager sends the first WhatsApp message. When the customer replies, WAHA calls the API webhook, the AI answers using the company settings, and the web UI updates within a few seconds.
3. The AI hands the chat over (status **Needs manager**) for price calculation, hard questions or complaints. It may move a lead only up to **Calculation**. A manager can take over or hand back at any time. Replying from the phone also pauses the AI.

## Run everything with Docker

Requirements: Docker Desktop.

1. Copy `.env.example` to `.env` and fill in every value. The file holds secrets: never commit or share it. The DeepSeek key goes only here.
2. Start: `docker compose up -d --build`
3. Open <http://localhost:8080>. Link the WhatsApp number in the app: **Settings → WhatsApp → Connect**, then scan the QR code with the spare number (WhatsApp → Linked devices). Every company links its own number; **Disconnect** unlinks it so another account can be used. (The WAHA dashboard at <http://localhost:3000/dashboard> still works for debugging.)

If you already run a standalone WAHA (for example in `C:\waha`), stop it first (port 3000) and copy its `sessions` folder to `waha/sessions` to keep the linked account.

### Create a user (no public sign-up)

The script edits `db.json`, so stop the API first:

```
docker compose stop api
docker compose run --rm -e ADD_USER_PASSWORD="<password>" api node dist/scripts/add-user.js --company "Company name" --name "Full Name" --email you@example.com --username login
docker compose start api
```

Passwords are stored hashed only.

### Create a service administrator

The administrator (you, the owner of the service) sees all companies in the admin panel. Create the account the same way and add `--role admin`. An administrator has **no company of their own**: they only watch over clients (companies, chats read-only, analytics, costs, invitations) and see no Conversations/Pipeline/Customers pages. No `--company` is needed:

```
docker compose stop api
docker compose run --rm -e ADD_USER_PASSWORD="<password>" api node dist/scripts/add-user.js --name "Your Name" --email you@example.com --username owner --role admin
docker compose start api
```

Without `--role` the user is a normal company user (`member`). Local development: `npm run user:add -- --name "Your Name" --email you@example.com --username owner --role admin` with `ADD_USER_PASSWORD` set.

### Administrator panel and invitations

Sign in as the administrator (see above) to open **Administration** in the menu:

- **Clients**: every company with its numbers (users, customers, chats, messages, AI tokens, WhatsApp). Open a company to read its chats (read-only, every opening is logged in the audit log) and to write **Company information**: the free text the AI uses to answer for this company. The same tab has two more texts that define the AI manager of that company: **Communication style** (tone, formality, depth of answers) and **Behaviour and goal** (what it does, where it leads the customer, when a colleague must step in and when the company information is enough). Each replaces the built-in default completely; if left empty, the default from `server/src/ai/prompt.ts` is used (a button inserts it for editing). Fixed rules always stay on: honesty, safety, no profanity, hand-over for legal questions, program code, complaints and requests for a person. The company's own users cannot see or edit any of this.
- **AI costs**: what the AI spends per day and per company, in USD, EUR, THB, RUB, AUD, GBP or CNY, with charts, token counts, cost per AI reply and the live DeepSeek account balance. Token prices are typed in by hand (there is no public price API); exchange rates are downloaded twice a day from a free service (`open.er-api.com`) and can be overridden by hand. If the rate service cannot be reached the page says so and uses the last known rates. Costs are counted from the moment this feature was installed.
- **Invitations**: create a one-time sign-up link (it expires). Whoever opens it creates a company and a normal user, never an administrator. The link is shown once; only its hash is stored.
- **Service settings**: follow-up message rules and the audit log.

**Follow-ups.** When a customer goes silent after an AI message, the AI can send one short, personal reminder inside the same conversation. The administrator sets whether it is on (off by default), the steps (default 4 h, then 24 h, then 24 h after the previous one) and the daily sending window in company time (default 10:00-20:00). Hard rules: never more than one per day per chat (and at most `FOLLOW_UP_DAILY_CAP` per company per day), at most 3 per silence, only while the AI is in control and the last message is the AI's. It stops when the customer writes (a new silence then starts), writes "stop" / "не пишите" and similar (then never again in that chat), a manager takes over, the chat needs a manager or is closed, or the lead is lost or sold. If the AI sees nothing sensible to follow up on (the customer already said goodbye) it sends nothing. A reminder that is more than 2 hours late, for example after the server was down, is dropped instead of sent. Follow-ups are marked "follow-up" in the chat. Writing first from an unofficial WhatsApp number can get the number blocked, so switch it on deliberately.

A company's users only see their own data. Their **Settings** page contains the WhatsApp connection (QR code) and nothing else.

### Backup

`docker compose cp api:/data/db.json ./db-backup.json`

## Local development

```
cd server && npm install && npm run start:dev    # API on :4000, needs server/.env (see .env.example)
cd web && npm install && npm run dev             # Vite proxies /api to :4000
```

Checks: `npx tsc --noEmit` in `server/`, `npx tsc -b` in `web/`.

## Languages (EN / RU)

The interface can be switched between English and Russian with the **EN | RU** toggle (bottom of the sidebar, and on the login and sign-up pages). The choice is remembered in the browser; English is the default.

How it works: every UI text in the code is written in English inside `t('...')` (from `web/src/i18n`). Russian versions live in `web/src/i18n/ru.ts`, keyed by the English text. A text without a Russian version simply stays in English. To add a text, write it with `t('Your text')` and add a line to `ru.ts`; `{name}` placeholders are filled from the second argument.

Not translated on purpose: messages written by customers, the AI and managers (they stay as written), and the company information the administrator types.

## API overview

`POST /api/auth/login|logout`, `GET /api/auth/me`, `GET /api/snapshot` (all tenant data, polled every few seconds), `POST /api/conversations`, `POST /api/conversations/:id/messages|read`, `PUT /api/conversations/:id/status|control`, `POST /api/leads`, `PUT /api/leads/:id/stage`, `POST /api/leads/:id/lost|reopen`, `PUT /api/settings`, `GET /api/system/status`, `GET /api/health`, `POST /api/webhooks/waha` (HMAC-signed, public).

## Analytics definitions

All "days" use the service time zone: UTC+7 (Bangkok) by default, switchable to UTC+3 (Moscow) by an administrator in Service settings → Time zone. The same zone drives the follow-up window and the date the AI knows. `COMPANY_TIMEZONE` in `.env` only sets the starting value.

| Metric | Definition |
|---|---|
| Customers in progress | Customers with at least one lead that is not lost and not yet in **Sale**. |
| New conversations | Conversations created today. |
| Leads created today | Leads created today. |
| Completed sales | Leads currently in **Sale** that reached it within the last 30 days. |
| Activity chart | Per day: conversations created, leads created, leads that reached Sale. |

These are working definitions and still need to be confirmed with the product owner.

## Conversation statuses

`AI working`, `Needs manager`, `Manager handling`, `Waiting for customer reply`, `Closed`. A conversation is controlled either by the AI or by a manager. Taking over pauses the AI; handing back resumes it.

**Who acts next.** The AI reports `handoff` and `next_actor` with every answer. As a safety net the server also reads the words: if the AI tells the customer that a colleague will write, or the customer asks for a person, the chat becomes `Needs manager` (never `Waiting for customer reply`).

**Hourly AI limit.** At most `AI_MAX_REPLIES_PER_HOUR` (20) AI replies per chat per hour. When it is reached the AI pauses in that chat (one note and one notification), and continues by itself when the oldest counted reply is an hour old. A manager's message, taking over, or handing back resets the count and lifts the pause.

**Pipeline stages.** New lead → Qualification → Calculation → Ready to measure → Measurement booked → Ready to pay → Sale. A refusal is "Lost" (shown as "Отказ"). The AI moves the lead by itself, judging from the whole conversation (it is told the current stage and answers with where the deal really is), and every move is written to the lead's history as made by the AI. It never moves a lead to Sale (a manager confirms that), never moves it back over a stage a manager set by hand, and marks a clear refusal as Lost (a manager can return it). Managers can always drag cards themselves.

**Chat summary.** Opening a chat makes the AI write a short overview (need, what was discussed, stage, objections, agreements, next step) if the chat changed since the last one; it is saved and also shown in the lead card. At most one short model call per chat visit, none if nothing changed.

**First message.** When creating a lead, tick "The AI leads the conversation itself" (off by default) and the AI writes the first message: personal if you filled in the previous communication, a short greeting otherwise. Unticked: the chat starts in the manager's hands and the AI stays quiet.

## Decisions and open items

- Only WhatsApp. One WhatsApp number belongs to one company.
- Leads are created manually; a lead can be marked **Lost** and reopened.

Not built yet: automatic follow-ups for lost leads (8h/24h), AI-drafted first message, PostgreSQL store, official WhatsApp API, media messages, code splitting. The Docker setup has not been run end to end yet.

## Security notes

- Secrets live only in `.env` on the server machine. `.env`, `waha/` and `data/` are git-ignored.
- Login uses an HttpOnly cookie, rate limiting, and hashed passwords. Every query is scoped to the user's company.
- Set a spending limit in your DeepSeek account.
