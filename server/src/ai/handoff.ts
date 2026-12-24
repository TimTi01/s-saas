/**
 * A safety net for hand-overs. The model is asked to say "handoff" / "next_actor" itself, but it
 * sometimes tells the customer that a colleague will join and still reports "no hand-over". The chat
 * must then wait for a person, not for the customer. These checks look at the words of the AI and
 * of the customer, in Russian and English.
 */

const PERSON_WORD = String.raw`(?:colleague|manager|specialist|team member|our (?:expert|team)|коллег\w*|менеджер\w*|специалист\w*|сотрудник\w*|эксперт\w*|мастер\w*)`

const AI_PROMISES_PERSON: RegExp[] = [
  // "a colleague will write / contact / join / continue / help"
  new RegExp(String.raw`${PERSON_WORD}.{0,70}(?:\bwill\b|'ll|going to|скоро|позже|вскоре|свяж\w*|напишет|напишут|подключ\w*|продолж\w*|ответит|ответят|поможет|помогут|подскажет|уточнит|посчита\w*|рассчита\w*)`, 'is'),
  // "I will ask / pass / connect a colleague"
  new RegExp(String.raw`(?:\bI(?:'ll| will)\b|let me|I am going to|I'm going to|попрошу|передам|подключу|позову|свяжу|переда\w+ (?:ваш|вас|диалог|чат)).{0,50}${PERSON_WORD}`, 'is'),
  /pass(?:ing)? (?:this|you|the chat|the conversation) (?:on )?to/i,
  /(?:hand(?:ing)? (?:this|you|the chat) over|передаю (?:вас|ваш|диалог|чат|вопрос))/i,
]

/** True when the reply tells the customer that a person will take over. */
export function replyPromisesPerson(reply: string): boolean {
  return AI_PROMISES_PERSON.some((re) => re.test(reply))
}

const CUSTOMER_ASKS_PERSON: RegExp[] = [
  /(?:позови\w*|позвать|соедин\w+|переключ\w+|дай\w*|хочу|хотел\w*|нужен|нужна|можно|могу).{0,25}(?:менеджер\w*|человек\w*|живого|оператор\w*|сотрудник\w*|консультант\w*|руководител\w*|начальник\w*)/i,
  /(?:живой|настоящий|реальный) (?:человек|менеджер|сотрудник)/i,
  /(?:не бот|не робот|вы бот|ты бот|вы робот|это бот|это робот).{0,40}(?:человек|менеджер|оператор)/i,
  /(?:talk|speak|connect|put me through|transfer)\b.{0,25}(?:to|with)\b.{0,15}(?:a |an |the |your )?(?:real |live |human |person|manager|agent|operator|someone|representative|staff)/i,
  /(?:real|live|actual) (?:person|human|manager)/i,
  /(?:human|manager|operator|representative|agent) (?:please|pls)\b/i,
]

/** True when the customer asks to talk to a person. */
export function customerAsksForPerson(text: string): boolean {
  return CUSTOMER_ASKS_PERSON.some((re) => re.test(text))
}
