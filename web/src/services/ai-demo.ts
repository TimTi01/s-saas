/**
 * Placeholder for the real AI assistant. It only exists so the conversation
 * screen can be tested without a backend. Replace with an API call later.
 */
export interface DemoReply {
  text: string
  needsManager: boolean
}

const HANDOFF = /price|cost|quote|how much|calculat|estimate|discount/i

export function demoAiReply(customerText: string): DemoReply {
  if (HANDOFF.test(customerText)) {
    return {
      needsManager: true,
      text: 'Thanks! A price calculation has to be prepared by our manager. I have passed your details on, and they will contact you shortly.',
    }
  }
  return {
    needsManager: false,
    text: 'Thanks for the details! Could you also tell me the approximate sizes and the preferred timing?',
  }
}
