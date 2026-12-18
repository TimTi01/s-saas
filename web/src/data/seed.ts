import type {
  Actor,
  AppState,
  Company,
  CompanySettings,
  Conversation,
  ConversationStatus,
  Customer,
  ID,
  Lead,
  LeadEvent,
  Message,
  MessageSender,
  StageId,
} from './types'
import { STAGES } from './constants'

export const DATA_VERSION = 1

const MIN = 60_000
const HOUR = 60 * MIN
const DAY = 24 * HOUR

function mulberry32(seed: number) {
  let a = seed
  return () => {
    a |= 0
    a = (a + 0x6d2b79f5) | 0
    let t = Math.imul(a ^ (a >>> 15), 1 | a)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const AI_ACTOR: Actor = { type: 'ai', name: 'AI assistant' }
const stageIds = STAGES.map((s) => s.id)

interface Scenario {
  name: string | null
  phone: string
  daysAgo: number
  status: ConversationStatus
  unread?: boolean
  context?: string
  /** [sender, text, minutes after conversation start] */
  messages: [MessageSender, string, number][]
  lead?: { stage: StageId; description: string; value: number | null; lost?: boolean }
}

const brightviewScenarios: Scenario[] = [
  {
    name: 'James Wilson',
    phone: '+61412345678',
    daysAgo: 0.08,
    status: 'needs_manager',
    unread: true,
    context:
      'The customer previously contacted the sales manager by phone. They are interested in installing windows in a private house. They need two standard windows and one custom-sized window. The manager promised to prepare a preliminary estimate.',
    messages: [
      ['ai', 'Hi James! Thanks for your call earlier. I can help collect the details for your window estimate. Could you share the sizes of the two standard windows?', 1],
      ['customer', 'Sure, both are 1200 x 1500 mm. The custom one is an arched window, about 900 mm wide.', 18],
      ['ai', 'Great, thank you. Do you prefer white or wood-effect frames, and is this a new build or a replacement?', 19],
      ['customer', 'White frames, replacement. Can you tell me the exact price for all three?', 33],
      ['ai', 'The exact price needs a manual calculation for the arched window. I have passed your details to our manager, who will send you an estimate shortly.', 34],
    ],
    lead: { stage: 'calculation', description: '2 standard windows + 1 custom arched window', value: 3200 },
  },
  {
    name: 'Priya Nair',
    phone: '+61433221100',
    daysAgo: 2.4,
    status: 'waiting_customer',
    messages: [
      ['customer', 'Hello, do you install double glazing in apartments?', 0],
      ['ai', 'Yes, we do. Do you own the apartment, and do you need approval from a building committee?', 2],
      ['customer', 'I own it. I will check with the committee and come back.', 40],
      ['ai', 'Sounds good. Message me whenever you are ready and we will plan the next step.', 41],
    ],
    lead: { stage: 'qualification', description: 'Double glazing for a 2-bedroom apartment', value: null },
  },
  {
    name: 'Lucas Brown',
    phone: '+61401998877',
    daysAgo: 6,
    status: 'manager_handling',
    messages: [
      ['customer', 'Can someone come and measure our windows next week?', 0],
      ['ai', 'Of course. I will ask our manager to confirm a time with you.', 1],
      ['manager', 'Hi Lucas, this is Anna. Does Tuesday at 10:00 work for you?', 90],
      ['customer', 'Tuesday works. The address is 14 Harbour Street.', 125],
      ['manager', 'Perfect, see you then.', 130],
    ],
    lead: { stage: 'measurement', description: 'Measurement for 6 windows, 14 Harbour Street', value: 7800 },
  },
  {
    name: 'Mia Thompson',
    phone: '+61422334455',
    daysAgo: 14,
    status: 'closed',
    messages: [
      ['customer', 'Hi, I would like to order the sliding door we discussed.', 0],
      ['ai', 'Great news, Mia! I will pass this to our manager to confirm the order.', 1],
      ['manager', 'Order confirmed. Deposit invoice sent to your email.', 45],
      ['customer', 'Paid. Thank you!', 600],
    ],
    lead: { stage: 'sale', description: 'Sliding patio door 2400 mm', value: 4100 },
  },
  {
    name: 'Daniel Kim',
    phone: '+61477112233',
    daysAgo: 0.3,
    status: 'ai_working',
    unread: true,
    messages: [
      ['customer', 'Hi, how long does installation take?', 0],
      ['ai', 'For a standard window, installation usually takes 1 to 2 hours. How many windows do you need?', 1],
      ['customer', 'Around eight, a full ground floor.', 6],
    ],
    lead: { stage: 'new_lead', description: 'Ground floor windows (about 8)', value: null },
  },
  {
    name: 'Sarah Mitchell',
    phone: '+61466778899',
    daysAgo: 9,
    status: 'closed',
    messages: [
      ['customer', 'Thanks, but we decided to go with another company.', 0],
      ['ai', 'Understood, thank you for letting us know. Feel free to contact us any time.', 1],
    ],
    lead: { stage: 'qualification', description: 'Kitchen window replacement', value: 1500, lost: true },
  },
  {
    name: null,
    phone: '+66812345678',
    daysAgo: 0.02,
    status: 'ai_working',
    unread: true,
    messages: [['customer', 'Hello, is anyone there? I saw your ad.', 0]],
  },
  {
    name: 'Emily Zhang',
    phone: '+61455009911',
    daysAgo: 4,
    status: 'waiting_customer',
    context:
      'Customer was referred by Mia Thompson. Interested in a quote for a bay window. Prefers contact in the evenings.',
    messages: [
      ['ai', 'Hi Emily! Mia mentioned you are looking for a bay window. Could you tell me the wall width?', 5],
      ['customer', 'About 2.8 m. I will send a photo tomorrow.', 300],
    ],
    lead: { stage: 'qualification', description: 'Bay window, wall width about 2.8 m', value: null },
  },
]

const northsideScenarios: Scenario[] = [
  {
    name: 'Oliver Grant',
    phone: '+61411000222',
    daysAgo: 1.2,
    status: 'needs_manager',
    unread: true,
    messages: [
      ['customer', 'I need a custom oak staircase quote.', 0],
      ['ai', 'Happy to help. How many steps, and is there a turn in the staircase?', 1],
      ['customer', 'Fourteen steps, one 90 degree turn.', 12],
      ['ai', 'Thanks! A manager will calculate the price and get back to you.', 13],
    ],
    lead: { stage: 'calculation', description: 'Oak staircase, 14 steps, 90 degree turn', value: 9500 },
  },
  {
    name: 'Chloe Adams',
    phone: '+61422000333',
    daysAgo: 5,
    status: 'waiting_customer',
    messages: [
      ['customer', 'Do you make built-in wardrobes?', 0],
      ['ai', 'Yes, we do. What room is it for, and what is the approximate width?', 1],
    ],
    lead: { stage: 'new_lead', description: 'Built-in wardrobe', value: null },
  },
  {
    name: 'Noah Evans',
    phone: '+61433000444',
    daysAgo: 20,
    status: 'closed',
    messages: [
      ['customer', 'The cabinets look great, thank you!', 0],
      ['manager', 'Glad you like them, Noah!', 15],
    ],
    lead: { stage: 'sale', description: 'Kitchen cabinets', value: 12400 },
  },
]

const firstNames = ['Liam', 'Ava', 'Ethan', 'Isla', 'Mason', 'Zoe', 'Jack', 'Ruby', 'Leo', 'Grace', 'Henry', 'Ella', 'Jacob', 'Chloe', 'Max', 'Nina', 'Tom', 'Amy']
const lastNames = ['Smith', 'Jones', 'Taylor', 'Walker', 'White', 'Hall', 'Young', 'King', 'Wright', 'Scott', 'Green', 'Baker', 'Turner', 'Moore', 'Reed']
const products = ['Window replacement', 'Sliding door', 'Double glazing', 'Bay window', 'Skylight', 'Entrance door', 'Bathroom window', 'Patio doors']
const stageWeights: StageId[] = ['new_lead', 'new_lead', 'qualification', 'qualification', 'qualification', 'calculation', 'calculation', 'measurement', 'sale', 'sale']

interface Builder {
  customers: Customer[]
  conversations: Conversation[]
  messages: Message[]
  leads: Lead[]
  leadEvents: LeadEvent[]
  n: number
}

function id(b: Builder, prefix: string): ID {
  b.n += 1
  return `${prefix}_${b.n}`
}

function buildLeadHistory(b: Builder, lead: Lead, managerName: string, now: number) {
  const target = stageIds.indexOf(lead.stage)
  const span = Math.max(now - lead.createdAt, HOUR)
  b.leadEvents.push({
    id: id(b, 'le'),
    companyId: lead.companyId,
    leadId: lead.id,
    kind: 'created',
    fromStage: null,
    toStage: 'new_lead',
    at: lead.createdAt,
    by: { type: 'user', name: managerName },
  })
  for (let i = 1; i <= target; i++) {
    b.leadEvents.push({
      id: id(b, 'le'),
      companyId: lead.companyId,
      leadId: lead.id,
      kind: 'stage_changed',
      fromStage: stageIds[i - 1],
      toStage: stageIds[i],
      at: lead.createdAt + (span * i) / (target + 1),
      by: i <= 2 ? AI_ACTOR : { type: 'user', name: managerName },
    })
  }
  if (lead.lost) {
    b.leadEvents.push({
      id: id(b, 'le'),
      companyId: lead.companyId,
      leadId: lead.id,
      kind: 'marked_lost',
      fromStage: lead.stage,
      toStage: null,
      at: lead.createdAt + span * 0.9,
      by: { type: 'user', name: managerName },
    })
  }
}

function addScenario(b: Builder, companyId: ID, s: Scenario, managerName: string, now: number) {
  const start = now - s.daysAgo * DAY
  const customer: Customer = {
    id: id(b, 'cu'),
    companyId,
    name: s.name,
    phone: s.phone,
    createdAt: start,
  }
  b.customers.push(customer)

  const convId = id(b, 'co')
  let last = start
  for (const [sender, body, minutes] of s.messages) {
    const at = Math.min(start + minutes * MIN, now - MIN)
    last = Math.max(last, at)
    b.messages.push({
      id: id(b, 'm'),
      companyId,
      conversationId: convId,
      sender,
      body,
      createdAt: at,
    })
  }
  const lastSender = s.messages[s.messages.length - 1]?.[0]
  b.conversations.push({
    id: convId,
    companyId,
    customerId: customer.id,
    channel: 'whatsapp',
    status: s.status,
    controlMode:
      s.status === 'manager_handling' || lastSender === 'manager' ? 'manager' : 'ai',
    initialContext: s.context ?? null,
    unread: s.unread ?? false,
    createdAt: start,
    lastMessageAt: last,
  })

  if (s.lead) {
    const lead: Lead = {
      id: id(b, 'ld'),
      companyId,
      customerId: customer.id,
      conversationId: convId,
      stage: s.lead.stage,
      description: s.lead.description,
      value: s.lead.value,
      lost: s.lead.lost ?? false,
      createdAt: start,
    }
    b.leads.push(lead)
    buildLeadHistory(b, lead, managerName, now)
  }
}

function addBulk(b: Builder, companyId: ID, count: number, seed: number, phonePrefix: string, managerName: string, now: number) {
  const rnd = mulberry32(seed)
  const pick = <T,>(arr: T[]) => arr[Math.floor(rnd() * arr.length)]
  for (let i = 0; i < count; i++) {
    const daysAgo = 1 + rnd() * 57
    const phone = `${phonePrefix}${String(Math.floor(rnd() * 90_000_000) + 10_000_000)}`
    const withLead = rnd() < 0.75
    const stage = pick(stageWeights)
    const lost = withLead && rnd() < 0.12
    const closedStatus: ConversationStatus = stage === 'sale' || lost ? 'closed' : 'waiting_customer'
    const product = pick(products)
    addScenario(
      b,
      companyId,
      {
        name: `${pick(firstNames)} ${pick(lastNames)}`,
        phone,
        daysAgo,
        status: daysAgo > 10 ? 'closed' : closedStatus,
        messages: [
          ['customer', `Hi, I am interested in: ${product.toLowerCase()}.`, 0],
          ['ai', 'Thanks for reaching out! Could you tell me a bit more about what you need?', 2],
          ['customer', 'Sure, I will send details shortly.', 30],
        ],
        lead: withLead
          ? {
              stage,
              description: product,
              value: stage === 'new_lead' || rnd() < 0.3 ? null : Math.round((1000 + rnd() * 9000) / 100) * 100,
              lost,
            }
          : undefined,
      },
      managerName,
      now,
    )
  }
}

const brightviewSettings: CompanySettings = {
  companyName: 'Brightview Windows',
  businessDescription:
    'We supply and install energy-efficient windows and doors for private houses and apartments.',
  workingHours: 'Mon-Fri 09:00-18:00, Sat 10:00-14:00',
  contactDetails: 'hello@brightview.test, +61 2 5550 0100',
  productsAndServices:
    'uPVC and aluminium windows, sliding and entrance doors, double glazing, custom-sized and arched windows.',
  pricingTerms:
    'Standard windows from $450 per unit installed. Custom sizes are calculated by a manager. 30% deposit to start production.',
  paymentTerms: 'Bank transfer or card. Balance due on completion.',
  deliveryAndInstallation:
    'Production takes 2-3 weeks. Installation of a standard window takes 1-2 hours. Free measurement visit.',
  warrantyConditions: '10 years on frames and glass, 2 years on installation.',
  faq: [
    { id: 'faq_1', question: 'Do you remove the old windows?', answer: 'Yes, removal and disposal are included in the installation price.' },
    { id: 'faq_2', question: 'Can I get a free measurement?', answer: 'Yes, a manager will arrange a free measurement visit.' },
  ],
  restrictions:
    'Do not promise exact prices for custom sizes or installation dates. Pass such requests to a manager.',
}

const northsideSettings: CompanySettings = {
  companyName: 'Northside Joinery',
  businessDescription: 'Custom joinery: staircases, wardrobes and kitchen cabinets.',
  workingHours: 'Mon-Fri 08:00-16:30',
  contactDetails: 'info@northside.test',
  productsAndServices: 'Oak and pine staircases, built-in wardrobes, kitchen cabinets.',
  pricingTerms: 'All work is priced individually after a manager review.',
  paymentTerms: '40% deposit, balance on delivery.',
  deliveryAndInstallation: 'Lead time 4-6 weeks. Installation included within 50 km of the workshop.',
  warrantyConditions: '5 years on workmanship.',
  faq: [],
  restrictions: 'Never quote prices. Always pass pricing questions to a manager.',
}

export function createSeed(now = Date.now(), sessionUserId: ID | null = null): AppState {
  const companies: Company[] = [
    { id: 'c_brightview', name: 'Brightview Windows' },
    { id: 'c_northside', name: 'Northside Joinery' },
  ]
  const b: Builder = {
    customers: [],
    conversations: [],
    messages: [],
    leads: [],
    leadEvents: [],
    n: 0,
  }

  for (const s of brightviewScenarios) addScenario(b, 'c_brightview', s, 'Anna Collins', now)
  addBulk(b, 'c_brightview', 34, 42, '+614', 'Anna Collins', now)
  for (const s of northsideScenarios) addScenario(b, 'c_northside', s, 'Ben Harper', now)
  addBulk(b, 'c_northside', 8, 7, '+614', 'Ben Harper', now)

  return {
    version: DATA_VERSION,
    sessionUserId,
    companies,
    users: [
      {
        id: 'u_anna',
        companyId: 'c_brightview',
        name: 'Anna Collins',
        email: 'anna@brightview.test',
        username: 'anna',
        password: 'demo1234',
      },
      {
        id: 'u_ben',
        companyId: 'c_northside',
        name: 'Ben Harper',
        email: 'ben@northside.test',
        username: 'ben',
        password: 'demo1234',
      },
    ],
    customers: b.customers,
    conversations: b.conversations,
    messages: b.messages,
    leads: b.leads,
    leadEvents: b.leadEvents,
    settings: {
      c_brightview: brightviewSettings,
      c_northside: northsideSettings,
    },
  }
}
