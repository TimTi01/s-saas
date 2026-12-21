import { Controller, Get, NotFoundException, Param, Res } from '@nestjs/common'
import type { Response } from 'express'
import { AllowAdmin, CurrentUser } from '../auth/auth.types.js'
import type { SessionUser } from '../common/types.js'
import { DataStore } from '../store/data-store.js'
import { MediaService } from './media.service.js'

@Controller('media')
export class MediaController {
  constructor(
    private readonly store: DataStore,
    private readonly media: MediaService,
  ) {}

  /** Serves a file of a message, only to users of the company that owns it. */
  @AllowAdmin()
  @Get(':messageId')
  async get(
    @CurrentUser() user: SessionUser,
    @Param('messageId') messageId: string,
    @Res() res: Response,
  ) {
    const msg = await this.store.table('messages').get(messageId)
    // Administrators may open files of any company (read-only support access, see the audit log).
    if (!msg || !msg.media || (msg.companyId !== user.companyId && user.role !== 'admin')) {
      throw new NotFoundException()
    }
    const { kind, mimetype, filename } = msg.media
    const inline = kind !== 'file'
    res.setHeader('Content-Type', inline ? mimetype : 'application/octet-stream')
    res.setHeader('Cache-Control', 'private, max-age=86400')
    res.setHeader(
      'Content-Disposition',
      inline
        ? 'inline'
        : `attachment; filename="${(filename ?? 'file').replace(/[^\w.\- ]/g, '_')}"`,
    )
    res.sendFile(this.media.pathFor(msg.companyId, msg.id), (err) => {
      if (err && !res.headersSent) res.status(404).end()
    })
  }
}
