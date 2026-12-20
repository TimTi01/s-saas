import { Body, Controller, Module, Put } from '@nestjs/common'
import { z } from 'zod'
import { CurrentUser } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { ZodPipe } from '../common/zod.pipe.js'
import { DataStore } from '../store/data-store.js'

const text = (max = 5000) => z.string().max(max)
const settingsSchema = z.object({
  companyName: text(200),
  businessDescription: text(),
  workingHours: text(500),
  contactDetails: text(1000),
  productsAndServices: text(),
  pricingTerms: text(),
  paymentTerms: text(),
  deliveryAndInstallation: text(),
  warrantyConditions: text(),
  faq: z
    .array(z.object({ id: z.string().max(80), question: text(500), answer: text(2000) }))
    .max(50),
  restrictions: text(),
})

@Controller('settings')
class SettingsController {
  constructor(private readonly store: DataStore) {}

  /** Replaces the company information the AI assistant uses. */
  @Put()
  async save(
    @CurrentUser() user: SessionUser,
    @Body(new ZodPipe(settingsSchema)) body: z.infer<typeof settingsSchema>,
  ) {
    const table = this.store.table('settings')
    const row = { ...body, id: user.companyId, companyId: user.companyId }
    if (await table.get(user.companyId)) await table.update(user.companyId, row)
    else await table.insert(row)
    return { ok: true }
  }
}

@Module({ controllers: [SettingsController] })
export class SettingsModule {}
