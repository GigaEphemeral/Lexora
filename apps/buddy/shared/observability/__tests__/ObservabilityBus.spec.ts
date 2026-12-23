import { describe, expect, it, vi } from 'vitest'
import { ObservabilityBus } from '../ObservabilityBus'
import { observabilityQuotaState, defaultObservabilityUsage } from '../observabilityQuota'
import { redactObservabilityRecord } from '../redactObservability'

describe('ObservabilityBus', () => {
  it('emits structured events with sequence and context', () => {
    const bus = new ObservabilityBus()
    const seen: string[] = []
    bus.subscribe(event => seen.push(`${event.domain}:${event.event}:${event.runId}`))
    const record = bus.emit('api', 'api.request.completed', {
      level: 'info',
      durationMs: 12,
      context: { runId: 'run-1', conversationId: 'c-1' },
      payload: { status: 200 },
    })
    expect(record).toMatchObject({
      domain: 'api',
      event: 'api.request.completed',
      runId: 'run-1',
      sequence: 1,
      durationMs: 12,
    })
    expect(seen).toEqual(['api:api.request.completed:run-1'])
  })

  it('filters by domain and min level', () => {
    const bus = new ObservabilityBus({ domains: ['skill', 'mcp'], minLevel: 'warn' })
    expect(bus.emit('api', 'api.request.started')).toBeNull()
    expect(bus.emit('skill', 'skill.loaded', { level: 'info' })).toBeNull()
    expect(bus.emit('skill', 'skill.failed', { level: 'warn' })?.event).toBe('skill.failed')
  })

  it('can be disabled and reconfigured', () => {
    const bus = new ObservabilityBus({ enabled: false })
    expect(bus.emit('agent', 'run.completed')).toBeNull()
    bus.configure({ enabled: true, domains: ['agent'] })
    expect(bus.emit('agent', 'run.completed')?.domain).toBe('agent')
  })

  it('redacts secrets in payloads by default', () => {
    const bus = new ObservabilityBus()
    const record = bus.emit('api', 'api.request.started', {
      payload: {
        Authorization: 'Bearer secret-token',
        apiKey: 'sk-abcdefghijklmnopqrstuvwxyz',
        nested: { password: 'hunter2', ok: 'visible' },
      },
    })
    expect(record?.payload).toEqual({
      Authorization: '[REDACTED]',
      apiKey: '[REDACTED]',
      nested: { password: '[REDACTED]', ok: 'visible' },
    })
  })

  it('isolates rejecting listeners without breaking emit', async () => {
    const bus = new ObservabilityBus()
    const good = vi.fn()
    bus.subscribe(async () => {
      throw new Error('sink failed')
    })
    bus.subscribe(good)
    bus.emit('mcp', 'mcp.invoke.completed', { context: { runId: 'r' } })
    await Promise.resolve()
    expect(good).toHaveBeenCalledOnce()
  })
})

describe('redactObservabilityRecord', () => {
  it('scrubs bearer-like values in free text', () => {
    expect(redactObservabilityRecord({ note: 'Authorization Bearer abc.def.ghi' }).note).toContain('[REDACTED]')
  })
})

describe('observabilityQuotaState', () => {
  it('reports warn / critical / over against quota', () => {
    const base = defaultObservabilityUsage(0)
    expect(observabilityQuotaState({ ...base, usedBytes: 0 })).toBe('ok')
    expect(observabilityQuotaState({ ...base, usedBytes: Math.floor(base.quotaBytes * 0.85) })).toBe('warn')
    expect(observabilityQuotaState({ ...base, usedBytes: Math.floor(base.quotaBytes * 0.96) })).toBe('critical')
    expect(observabilityQuotaState({ ...base, usedBytes: base.quotaBytes })).toBe('over')
  })
})
