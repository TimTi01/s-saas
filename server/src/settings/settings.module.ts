import { Injectable, Logger, Module, type OnModuleInit } from '@nestjs/common'
import { DataStore } from '../store/data-store.js'

/** Fields of the old settings form, from before the company information became one free-form text. */
interface LegacyFields {
  businessDescription?: string
  workingHours?: string
  contactDetails?: string
  productsAndServices?: string
  pricingTerms?: string
  paymentTerms?: string
  deliveryAndInstallation?: string
  warrantyConditions?: string
  faq?: { question?: string; answer?: string }[]
  restrictions?: string
}

const SECTIONS: [keyof LegacyFields, string][] = [
  ['businessDescription', 'About the company'],
  ['workingHours', 'Working hours'],
  ['contactDetails', 'Contact details'],
  ['productsAndServices', 'Products and services'],
  ['pricingTerms', 'Pricing and what affects it'],
  ['paymentTerms', 'Payment terms'],
  ['deliveryAndInstallation', 'Delivery and installation'],
  ['warrantyConditions', 'Warranty'],
  ['restrictions', 'Rules the assistant must follow'],
]

export function legacyKnowledge(row: LegacyFields): string {
  const parts: string[] = []
  for (const [key, title] of SECTIONS) {
    const text = String(row[key] ?? '').trim()
    if (text) parts.push(`${title}:\n${text}`)
  }
  const faq = (row.faq ?? [])
    .filter((f) => f.question?.trim() && f.answer?.trim())
    .map((f) => `Q: ${f.question!.trim()}\nA: ${f.answer!.trim()}`)
    .join('\n\n')
  if (faq) parts.push(`Frequently asked questions:\n${faq}`)
  return parts.join('\n\n')
}

/** Turns the fields of the old settings form into the new free-form text, once. */
@Injectable()
class SettingsMigration implements OnModuleInit {
  private readonly log = new Logger('SettingsMigration')

  constructor(private readonly store: DataStore) {}

  async onModuleInit(): Promise<void> {
    const table = this.store.table('settings')
    for (const row of await table.list()) {
      if (typeof row.knowledge === 'string') continue
      const knowledge = legacyKnowledge(row as unknown as LegacyFields)
      await table.update(row.id, { knowledge })
      this.log.log(`Company information of ${row.companyId} converted to free-form text.`)
    }
  }
}

@Module({ providers: [SettingsMigration] })
export class SettingsModule {}
