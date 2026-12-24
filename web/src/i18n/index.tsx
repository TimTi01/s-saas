import { createContext, Fragment, useContext, useState, type ReactNode } from 'react'
import { ru } from './ru'

export type Lang = 'en' | 'ru'

const STORAGE_KEY = 'lang'

function initialLang(): Lang {
  try {
    const saved = localStorage.getItem(STORAGE_KEY)
    if (saved === 'en' || saved === 'ru') return saved
  } catch {
    // storage unavailable: fall through to the default
  }
  return 'ru'
}

let current: Lang = initialLang()

export function currentLang(): Lang {
  return current
}

/** Locale for Intl formatters (dates, numbers). */
export function currentLocale(): string {
  return current === 'ru' ? 'ru-RU' : 'en-GB'
}

/**
 * Translates an English UI text. The English text itself is the key; a missing translation
 * falls back to English. `{name}` placeholders are filled from `vars`.
 */
export function t(text: string, vars?: Record<string, string | number>): string {
  const base = current === 'ru' ? (ru[text] ?? text) : text
  if (!vars) return base
  return base.replace(/\{(\w+)\}/g, (m, k: string) => (k in vars ? String(vars[k]) : m))
}

/** Picks the word form for a number: English has two forms, Russian three (1 / 2-4 / 5+). */
export function plural(n: number, en: [string, string], ruForms: [string, string, string]): string {
  if (current === 'en') return n === 1 ? en[0] : en[1]
  const [one, few, many] = ruForms
  const mod10 = n % 10
  const mod100 = n % 100
  if (mod10 === 1 && mod100 !== 11) return one
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few
  return many
}

interface LangContextValue {
  lang: Lang
  setLang: (lang: Lang) => void
}

const LangContext = createContext<LangContextValue>({ lang: 'en', setLang: () => {} })

export function useLang(): LangContextValue {
  return useContext(LangContext)
}

/** Holds the language. The tree below is remounted on a switch, so every text is re-read. */
export function LangProvider({ children }: { children: ReactNode }) {
  const [lang, setLangState] = useState<Lang>(current)

  function setLang(next: Lang) {
    if (next === current) return
    current = next
    try {
      localStorage.setItem(STORAGE_KEY, next)
    } catch {
      // not persisted, still applied for this visit
    }
    document.documentElement.lang = next
    setLangState(next)
  }

  document.documentElement.lang = lang
  return (
    <LangContext.Provider value={{ lang, setLang }}>
      <Fragment key={lang}>{children}</Fragment>
    </LangContext.Provider>
  )
}

/** Texts the server stores in English (notifications, system notes in chats), recognised by shape. */
const STORED: { re: RegExp; ru: (m: RegExpMatchArray) => string }[] = [
  { re: /^New message from (.+)$/s, ru: (m) => `Новое сообщение от ${m[1]}` },
  { re: /^(.+) took over the conversation\. The AI is paused\.$/s, ru: (m) => `${m[1]} перехватил(а) диалог. ИИ приостановлен.` },
  { re: /^The AI could not answer \((.+)\)\. A manager should reply\.$/s, ru: (m) => `ИИ не смог ответить (${m[1]}). Должен ответить менеджер.` },
  { re: /^The AI reply could not be sent through WhatsApp: (.+)$/s, ru: (m) => `Ответ ИИ не удалось отправить через WhatsApp: ${m[1]}` },
  {
    re: /^The AI sent (\d+) replies in the last hour and was paused as a precaution\. A manager should check this chat\.$/s,
    ru: (m) => `ИИ отправил ${m[1]} ответов за последний час и был приостановлен в целях безопасности. Менеджеру нужно проверить этот чат.`,
  },
  {
    re: /^The AI reached its limit of (\d+) replies per hour and is paused until (\S+)\. It will continue by itself; you can also take over the chat\.$/s,
    ru: (m) => `ИИ достиг лимита ${m[1]} ответов в час и приостановлен до ${m[2]}. Он продолжит сам; вы также можете перехватить чат.`,
  },
  { re: /^Hourly limit reached\. It continues at (\S+), or take over the chat\.$/s, ru: (m) => `Достигнут часовой лимит. ИИ продолжит в ${m[1]}, либо перехватите чат.` },
  {
    re: /^The first message could not be sent \((.+)\)\. A manager should write to the customer\.$/s,
    ru: (m) => `Первое сообщение не удалось отправить (${m[1]}). Менеджеру нужно написать клиенту.`,
  },
  { re: /^Reason: (.+)$/s, ru: (m) => `Причина: ${m[1]}` },
  { re: /^Could not reach the exchange-rate service \((.+)\)\.$/s, ru: (m) => `Не удалось связаться с сервисом курсов валют (${m[1]}).` },
  { re: /^Could not read the DeepSeek balance \((.+)\)\.$/s, ru: (m) => `Не удалось прочитать баланс DeepSeek (${m[1]}).` },
  {
    re: /^The AI handed this chat over to a manager(?: \((.+)\))?\.$/s,
    ru: (m) => `ИИ передал этот чат менеджеру${m[1] ? ` (${m[1]})` : ''}.`,
  },
]

/** Translates a text that was written by the server in English; unknown texts stay as they are. */
export function translateStored(text: string): string {
  if (current !== 'ru' || !text) return text
  if (ru[text]) return ru[text]
  for (const { re, ru: make } of STORED) {
    const m = text.match(re)
    if (m) return make(m)
  }
  return text
}
