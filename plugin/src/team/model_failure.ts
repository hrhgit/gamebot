/** Classify provider failures before deciding whether a route can receive more work. */
export const EXHAUSTED = /quota|usage limit|rate[_ -]limit|too many requests|weekly|insufficient|billing|\b429\b|额度/i
const DENIED = [
  String.raw`\b(?:permission|authentication)_error\b`,
  String.raw`\baccount\s+(?:(?:has been|is|was)\s+)?(?:(?:temporarily|permanently)\s+)?(?:suspended|disabled|banned|deactivated)\b`,
  String.raw`\binvalid[ _-]api[ _-]key\b`,
]
const PERMANENT_REFUSAL = new RegExp(DENIED.join('|'), 'i')
export const BLOCKED = new RegExp([
  ...DENIED,
  String.raw`\bHTTP(?:/\d+(?:\.\d+)?)?\s+(?:401|403|405)\b`,
  String.raw`^\s*(?:PI_AI_ERROR:\s*)?(?:401|403|405)(?=\s*(?:$|[:{])|\s+(?:Unauthorized|Forbidden|Method Not Allowed)\b)`,
].join('|'), 'i')
const GATEWAY_DNS = /\bDNS records?\s+points?\s+to\s+(?:a\s+)?prohibited IP address\b/i
const AUTH_OR_METHOD_STATUS = /\bHTTP(?:\/\d+(?:\.\d+)?)?\s+(?:401|405)\b/i

export type ModelFailureKind = 'blocked' | 'quota' | 'temporary'

export function classifyModelFailure(error: unknown): ModelFailureKind | undefined {
  const failure = error as { code?: string; message?: string; status?: number; statusCode?: number; response?: { status?: number } } | undefined
  const status = failure?.status ?? failure?.statusCode ?? failure?.response?.status
  const code = failure?.code ?? ''
  const message = failure?.message ?? String(error)
  if (PERMANENT_REFUSAL.test(code) || PERMANENT_REFUSAL.test(message) ||
    status === 401 || status === 405 || AUTH_OR_METHOD_STATUS.test(message)) return 'blocked'
  // This gateway sends a 403 for its own DNS configuration errors.
  if (GATEWAY_DNS.test(message)) return 'temporary'
  if (status === 403 || BLOCKED.test(code) || BLOCKED.test(message)) return 'blocked'
  if (status === 429 || EXHAUSTED.test(code) || EXHAUSTED.test(message)) return 'quota'
}
