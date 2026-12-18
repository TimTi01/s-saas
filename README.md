# AI Sales Assistant (frontend MVP)

A web workspace where businesses manage customer conversations handled by an AI assistant, track leads on a Kanban sales pipeline, see basic analytics and keep a customer database.

> **Status: frontend prototype.** There is no backend yet. All data is mock data stored in the browser (`localStorage`), so the whole UI can be tested without any server, database or API key.

## Features

| Section | What it does |
|---|---|
| **Conversations** | Searchable list (name or phone), status filter, unread highlighting, "New conversation" dialog with internal context for the AI, full chat view with message history, status control and AI / manager hand-over. |
| **Sales Pipeline** | Five-stage Kanban board (New Lead, Qualification, Calculation, Measurement, Sale) with drag and drop, "New lead" dialog, lead details with related chat and stage history, "Mark as lost". |
| **Analytics** | Four KPI cards and an activity chart with a period selector (today, 7/30/90 days, custom range, single day). |
| **Customers** | Searchable and sortable customer table, customer details with related conversations and leads. Duplicates are avoided by phone number. |
| **Settings** | Structured company form (company, products, pricing, delivery, warranty, FAQ, restrictions) that the AI assistant will use as knowledge. |

Also: login page (no public registration), light / dark theme saved between sessions, responsive layout (desktop and mobile), strict separation of data between companies (tenants).

## Tech stack

- React 19, TypeScript, Vite
- Tailwind CSS 4, shadcn/ui, Lucide icons
- React Router
- dnd-kit (drag and drop), Recharts (chart)

## Getting started

Requires Node.js 20 or newer.

```bash
cd web
npm install
npm run dev      # http://localhost:5173
```

Other scripts:

```bash
npm run build    # type-check and production build into web/dist
npm run preview  # serve the production build locally
npm run lint     # oxlint
```

### Demo accounts

Accounts are created by an administrator in the real product. In this prototype two demo accounts exist (the login page has "Fill in" buttons):

| Company | Username | Password |
|---|---|---|
| Brightview Windows | `anna` | `demo1234` |
| Northside Joinery | `ben` | `demo1234` |

Each company only sees its own customers, conversations, leads and settings. Passwords are stored in plain text **only because this is mock data**; a real backend must store password hashes.

Use **Settings > Demo data > Reset demo data** to restore the original sample data.

### Testing the AI flow without a backend

Open any conversation and expand **Demo tools** at the bottom. "Send as customer" pretends the customer wrote a message. If the AI is in control it answers with a canned reply. Messages mentioning a price, quote or estimate make the AI hand over: the status changes to **Needs manager**. Press **Take over** to write as a manager.

## Project structure

```
web/src
  components/
    ui/            shadcn/ui primitives (generated, do not edit by hand)
    layout/        app shell, sidebar, theme switch, auth guard
    *.tsx          shared pieces (PageHeader, StatusBadge, SimpleSelect, ...)
  features/        one folder per section
    auth/  conversations/  pipeline/  analytics/  customers/  settings/
  services/        ALL data access and business rules (the only code that changes data)
  data/            types, constants, demo seed data, localStorage-backed store
  hooks/           useTenant: data of the signed-in user's company only
  lib/             formatting, phone helpers, utils
  config.ts        app name and company timezone
```

Rules used throughout:

- UI components never touch storage directly. They read through `useTenant()` and write through `services/*`.
- Every record has a `companyId`. `useTenant()` filters all reads by the signed-in user's company and services derive the company from the session on every write.
- Customers, conversations and leads are separate entities linked by IDs. One customer has one chat per channel and can have many leads.

## Connecting a real backend

The `services/` folder is the seam. Replace the functions in it with REST calls and replace `useTenant()` with data fetching (for example React Query). Screens and components should not need to change. The REST API, PostgreSQL schema, authentication and the AI integration are still to be designed (see below).

## Analytics definitions

All "days" use the company timezone, `Asia/Bangkok` (set in `web/src/config.ts`).

| Metric | Definition |
|---|---|
| Customers in progress | Customers with at least one lead that is not lost and not yet in **Sale**. |
| New conversations | Conversations created today. |
| Leads created today | Leads created today. |
| Completed sales | Leads currently in **Sale** that reached it within the last 30 days. |
| Activity chart | Per day: conversations created, leads created, leads that reached Sale. |

These are working definitions and still need to be confirmed with the product owner.

## Conversation statuses

`AI working`, `Needs manager`, `Manager handling`, `Waiting for customer`, `Closed`. A conversation is controlled either by the AI or by a manager. Taking over pauses the AI; handing back resumes it.

## Decisions and open items (TBD)

Decisions made for this prototype:

- Only WhatsApp is shown as a channel. MAX was removed.
- Leads are created manually by a manager. Creating one also creates the customer and the chat, and the "previous communication" note becomes the internal context for the AI. That context is never sent to the customer.
- A lead can be marked **Lost** and returned to the pipeline later.

Not built yet:

- Backend, database (PostgreSQL preferred), real authentication and admin tooling for creating accounts.
- Real AI replies (DeepSeek is the planned provider) and conversation lifecycle rules: when the AI hands over, which fields it collects for a price calculation, when it may move a lead.
- WhatsApp integration through WAHA. Note that WhatsApp restricts messages sent first to a customer, so the first message should be sent or approved by a manager.
- Automatic follow-up messages for lost leads (for example after 8 and 24 hours).
- Exact lead fields and lead editing.
- Final fields of the Settings form.
- Code splitting (the production bundle is about 1 MB before gzip).

## Security notes

- Never commit API keys. Secrets belong in environment variables on the server, never in the frontend bundle.
- Demo credentials and data in this repository are fake.
