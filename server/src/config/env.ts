import { z } from 'zod'

// Load a local .env file when running outside Docker (Node 20.12+).
try {
  process.loadEnvFile()
} catch {
  // No .env file: values come from the real environment (Docker Compose).
}

const bool = z
  .enum(['true', 'false'])
  .default('false')
  .transform((v) => v === 'true')

const schema = z.object({
  PORT: z.coerce.number().int().default(4000),
  DATA_DIR: z.string().default('./data'),

  JWT_SECRET: z.string().min(32, 'JWT_SECRET must be at least 32 characters'),
  /** Set to true when the site is served over HTTPS. */
  COOKIE_SECURE: bool,
  COMPANY_TIMEZONE: z.string().default('Asia/Bangkok'),

  WAHA_URL: z.string().url().default('http://localhost:3000'),
  WAHA_API_KEY: z.string().default(''),
  WAHA_SESSION: z.string().default('default'),
  /** Must equal WHATSAPP_HOOK_HMAC_KEY of the WAHA container. */
  WAHA_WEBHOOK_HMAC_KEY: z.string().default(''),
  /** Company (id or name) that owns the WhatsApp number. Optional if there is only one company. */
  WHATSAPP_COMPANY: z.string().optional(),

  DEEPSEEK_API_KEY: z.string().default(''),
  DEEPSEEK_BASE_URL: z.string().url().default('https://api.deepseek.com'),
  DEEPSEEK_MODEL: z.string().default('deepseek-flash'),
  /** Quiet time after the customer's last message before the AI answers (people send one thought in pieces). */
  AI_DEBOUNCE_MS: z.coerce.number().int().min(0).default(7000),
  /** Extra waiting when the last message looks unfinished ("I want", "about the colour of..."). */
  AI_WAIT_MORE_MS: z.coerce.number().int().min(0).default(6000),
  /** The AI never waits longer than this from the first unanswered message. */
  AI_MAX_WAIT_MS: z.coerce.number().int().min(0).default(30000),
  /** Free source of USD exchange rates (open.er-api.com format). */
  FX_RATES_URL: z.string().url().default('https://open.er-api.com/v6/latest/USD'),
  /** How often the background job looks for customers who went silent. */
  FOLLOW_UP_TICK_MS: z.coerce.number().int().min(1000).default(60_000),
  /** Safety cap: follow-ups one company may send per day, whatever the rules say. */
  FOLLOW_UP_DAILY_CAP: z.coerce.number().int().min(0).default(40),
  /** A follow-up that is later than this after its due time is dropped (for example after the server was down). */
  FOLLOW_UP_MAX_OVERDUE_MS: z.coerce.number().int().min(0).default(2 * 60 * 60 * 1000),
  AI_MAX_HISTORY: z.coerce.number().int().min(2).default(20),
  /** Safety valve against loops and spam: after this many AI replies per hour a manager is called. */
  AI_MAX_REPLIES_PER_HOUR: z.coerce.number().int().min(1).default(20),
})

const parsed = schema.safeParse(process.env)
if (!parsed.success) {
  console.error('Invalid configuration:')
  for (const issue of parsed.error.issues) {
    console.error(`  - ${issue.path.join('.')}: ${issue.message}`)
  }
  console.error('Check your .env file (see .env.example).')
  process.exit(1)
}

export const env = parsed.data
export type Env = typeof env
