const SECRET_KEY = /^(authorization|api[_-]?key|token|password|passwd|secret|cookie|set-cookie|x-api-key|access[_-]?token|refresh[_-]?token)$/i
const SECRET_VALUE = /\b(sk-[a-z0-9]{8,}|bearer\s+[a-z0-9._\-]+|ghp_[a-z0-9]{20,})\b/gi

const MAX_STRING = 2 * 1024
const REDACTED = '[REDACTED]'

export function redactObservabilityValue(value: unknown, depth = 0): unknown {
  if (depth > 6)
    return '[Truncated]'
  if (typeof value === 'string') {
    const trimmed = value.length > MAX_STRING ? `${value.slice(0, MAX_STRING)}…` : value
    return trimmed.replace(SECRET_VALUE, REDACTED)
  }
  if (Array.isArray(value))
    return value.slice(0, 50).map(item => redactObservabilityValue(item, depth + 1))
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {}
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
      out[key] = SECRET_KEY.test(key) ? REDACTED : redactObservabilityValue(entry, depth + 1)
    }
    return out
  }
  return value
}

export function redactObservabilityRecord<T extends Record<string, unknown>>(record: T): T {
  return redactObservabilityValue(record) as T
}
