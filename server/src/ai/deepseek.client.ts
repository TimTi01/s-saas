import { Injectable, Logger } from '@nestjs/common'
import { env } from '../config/env.js'
import { sleep } from '../common/util.js'
import { UsageService } from '../usage/usage.service.js'

export interface ChatMessage {
  role: 'system' | 'user' | 'assistant'
  content: string
}

export class AiError extends Error {
  constructor(
    message: string,
    readonly retryable: boolean,
  ) {
    super(message)
  }
}

@Injectable()
export class DeepseekClient {
  private readonly log = new Logger('DeepseekClient')

  constructor(private readonly usage: UsageService) {}

  get enabled(): boolean {
    return env.DEEPSEEK_API_KEY.length > 0
  }

  /**
   * Asks the model for a JSON answer. Retries on empty or temporary errors. JSON mode sometimes
   * returns an empty message, so the last attempt asks without it (the prompt still demands JSON,
   * and parseAiAnswer accepts plain text too).
   */
  async completeJson(messages: ChatMessage[], companyId: string, maxTokens = 400): Promise<string> {
    let lastError: AiError | undefined
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        const content = await this.request(messages, attempt < 3, companyId, maxTokens)
        if (content.trim()) return content
        lastError = new AiError('The model returned an empty answer.', true)
      } catch (err) {
        if (!(err instanceof AiError)) throw err
        lastError = err
        if (!err.retryable) throw err
      }
      await sleep(800 * attempt)
    }
    throw lastError ?? new AiError('Unknown AI error.', false)
  }

  private async request(messages: ChatMessage[], jsonMode: boolean, companyId: string, maxTokens: number): Promise<string> {
    let res: Response
    try {
      res = await fetch(`${env.DEEPSEEK_BASE_URL}/chat/completions`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        },
        body: JSON.stringify({
          model: env.DEEPSEEK_MODEL,
          messages,
          temperature: 0.4,
          // Short human-sized replies keep the cost per conversation tiny.
          max_tokens: maxTokens,
          ...(jsonMode ? { response_format: { type: 'json_object' } } : {}),
          // Thinking mode is slower and more expensive; not needed for chat replies.
          thinking: { type: 'disabled' },
          stream: false,
        }),
        signal: AbortSignal.timeout(40_000),
      })
    } catch (err) {
      throw new AiError(`DeepSeek is not reachable: ${(err as Error).message}`, true)
    }

    if (!res.ok) {
      const detail = (await res.text().catch(() => '')).slice(0, 200)
      const retryable = res.status === 429 || res.status >= 500
      const hint =
        res.status === 401
          ? ' (check DEEPSEEK_API_KEY)'
          : res.status === 402
            ? ' (insufficient balance on the DeepSeek account)'
            : ''
      throw new AiError(`DeepSeek answered ${res.status}${hint}: ${detail}`, retryable)
    }

    const data = (await res.json()) as {
      choices?: {
        finish_reason?: string
        message?: { content?: string | null; reasoning_content?: string | null }
      }[]
      usage?: {
        prompt_tokens?: number
        completion_tokens?: number
        prompt_cache_hit_tokens?: number
        prompt_cache_miss_tokens?: number
      }
    }
    const u = data.usage
    // Token counts only. Message text is never logged.
    this.log.log(
      `usage in=${u?.prompt_tokens ?? '?'} (cached ${u?.prompt_cache_hit_tokens ?? 0}) out=${u?.completion_tokens ?? '?'}`,
    )
    if (u) {
      // Every request is billed, also the ones with an empty answer.
      const hit = u.prompt_cache_hit_tokens ?? 0
      const miss = u.prompt_cache_miss_tokens ?? Math.max(0, (u.prompt_tokens ?? 0) - hit)
      await this.usage
        .record(companyId, env.DEEPSEEK_MODEL, {
          promptCacheHit: hit,
          promptCacheMiss: miss,
          completion: u.completion_tokens ?? 0,
        })
        .catch((err) => this.log.warn(`Could not record usage: ${(err as Error).message}`))
    }
    const choice = data.choices?.[0]
    const content = choice?.message?.content ?? ''
    if (!content.trim()) {
      // Diagnostics only: lengths and the stop reason, never the text.
      this.log.warn(
        `empty answer (json mode ${jsonMode ? 'on' : 'off'}): finish_reason=${choice?.finish_reason ?? '?'}, ` +
          `content ${content.length} chars, reasoning ${choice?.message?.reasoning_content?.length ?? 0} chars`,
      )
    }
    return content
  }
}
