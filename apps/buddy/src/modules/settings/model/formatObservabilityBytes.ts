/** Compact byte formatting for observability quota UI (R-21). */
export function formatObservabilityBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0)
    return '0 B'
  const units = ['B', 'KB', 'MB', 'GB'] as const
  let value = bytes
  let unit = 0
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024
    unit += 1
  }
  if (unit === 0)
    return `${Math.round(value)} ${units[unit]}`
  const formatted = value >= 10 ? value.toFixed(1) : value.toFixed(2).replace(/\.?0+$/, '')
  return `${formatted} ${units[unit]}`
}
