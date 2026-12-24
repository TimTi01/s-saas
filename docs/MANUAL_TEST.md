# Manual test checklist

A walk-through of the whole flow, from creating a lead to the AI replying on WhatsApp.

**You need:** the three containers running (`waha`, `api`, `web`), a user account, a filled-in `.env` (DeepSeek key, WAHA API key, webhook secret) and a **spare WhatsApp number** linked to WAHA. Use a second phone or number to play the customer. Do not test with real customers.

## 0. Preparation

1. Run `docker compose ps`. `waha`, `api` and `web` must all be `running`.
2. Open **Settings → WhatsApp**. The badge must say **Connected** with your number. If not, press **Connect WhatsApp** and scan the QR code with the spare number (WhatsApp → Linked devices → Link a device).
3. Log in at http://localhost:8080. **No warning banners should be shown.** If one is, it tells you what is missing:
   - "WAHA cannot be reached": WAHA is down or `WAHA_API_KEY` is wrong.
   - "AI replies are off": `DEEPSEEK_API_KEY` is empty.
   - "webhook secret is not set": `WAHA_WEBHOOK_HMAC_KEY` is empty.
4. The administrator opens **Clients → (your company) → Company information** and writes what the AI should know: what the company sells, prices and what affects them, working hours, contacts, common questions and rules. Click **Save**. The AI answers from this text.

## 1. Create a lead

1. Go to **Sales Pipeline → New lead**. Enter a name, the **customer test number** (with country code) and notes about earlier communication (for example "asked about the price of 3 windows"). Tick **The AI leads the conversation itself** if you want the AI to write the first message.
2. The lead appears in the **New Lead** column. A chat appears under **Conversations** and a customer under **Customers**.
3. Open the lead card. **Activity history** shows "Lead created".

## 2. First message (written by the manager)

1. Open the chat and click **Take over**. Send a greeting.
2. The message arrives on the customer test number and shows in the chat as sent by the manager.
3. Click **Return to AI**. The status becomes **AI working**.

## 3. The AI replies

1. From the customer number, reply with something simple, for example "Hi, what are your working hours?".
2. After a few seconds the phone shows "typing…", then the reply arrives. It is short, based on the company information, and does not invent facts. The AI answers in the customer's language.
3. Both messages are visible in the chat in the web app.
4. The notes from step 1 are **never** sent to the customer. They are internal context for the AI only.

## 4. Hand-over to a manager

1. The customer writes: "How much for 3 windows 120x140?".
2. The AI does not quote a price. It says a manager will get back to them. The chat status becomes **Needs manager** and the lead moves to **Calculation**. The history shows the move by the AI.
3. The customer sends another message. The AI stays silent while the chat is in **Needs manager**.

## 5. Manager takes over

1. Click **Take over** and reply with a price.
2. The customer receives the message.
3. Reply from the phone itself, outside the web app. The AI pauses and the message appears in the chat.
4. **Return to AI** turns the AI on again.

## 6. Pipeline

1. Drag the lead between columns and check **Activity history**.
2. Click **Mark as lost**, then **Return to pipeline**.
3. Press F5. Everything is still there.

## 7. Other checks

- **Unknown number:** a number that is not in the system writes to the WhatsApp number. A new chat appears and the AI replies.
- **Analytics:** the numbers match what you created.
- **Customers:** the list and the customer card.
- **Dark theme**, **log out** and log in again.
- **Restart:** run `docker compose restart api`. Data is still there and you stay logged in.
- **Backup:** `docker compose cp api:/data/db.json ./db-backup.json`.

## If something does not work

- `docker compose logs api --tail 50`: backend errors.
- `docker compose logs waha --tail 50`: WhatsApp events.
- Note the step number and what you see. Steps 2 to 5 matter most: they depend on the real WAHA and DeepSeek connections.
