import { BadRequestException, type PipeTransform } from '@nestjs/common'
import type { ZodType } from 'zod'

/** Validates request bodies with a zod schema and returns a clear 400 on failure. */
export class ZodPipe<T> implements PipeTransform<unknown, T> {
  constructor(private readonly schema: ZodType<T>) {}

  transform(value: unknown): T {
    const result = this.schema.safeParse(value)
    if (!result.success) {
      const first = result.error.issues[0]
      const where = first?.path.length ? `${first.path.join('.')}: ` : ''
      throw new BadRequestException(`${where}${first?.message ?? 'Invalid request'}`)
    }
    return result.data
  }
}
