import { Injectable } from '@nestjs/common'
import type { CustomerRow, Id } from '../common/types.js'
import { newId, normalizePhone, phoneKey } from '../common/util.js'
import { DataStore } from '../store/data-store.js'

@Injectable()
export class CustomersService {
  constructor(private readonly store: DataStore) {}

  /** Finds a customer by phone number (ignoring formatting) or creates one. No duplicates. */
  async upsertByPhone(
    companyId: Id,
    phone: string,
    name: string | null,
  ): Promise<{ customer: CustomerRow; reused: boolean }> {
    const table = this.store.table('customers')
    const key = phoneKey(phone)
    const existing = await table.findOne({ companyId, phoneKey: key })
    if (existing) {
      if (!existing.name && name) {
        return { customer: await table.update(existing.id, { name }), reused: true }
      }
      return { customer: existing, reused: true }
    }
    const customer = await table.insert({
      id: newId('cu'),
      companyId,
      name,
      phone: normalizePhone(phone),
      phoneKey: key,
      createdAt: Date.now(),
    })
    return { customer, reused: false }
  }
}
