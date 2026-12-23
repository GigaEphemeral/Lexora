import type { ApplicationDiagnostic } from '../diagnostics/applicationDiagnostic'
import type { ObservabilityBus, ObservabilityLevel } from './ObservabilityBus'
import type { ObservabilityDomain } from './observabilityDomains'
import type { ObservabilityDetailStore } from './ObservabilityDetailStore'

export function observabilityDomainForDiagnostic(diagnostic: ApplicationDiagnostic): ObservabilityDomain {
  const event = diagnostic.event
  const component = diagnostic.component ?? ''
  if (event.startsWith('provider.request') || event.includes('provider.') || component.includes('provider'))
    return 'api'
  if (event.startsWith('skill.') || event.includes('skill') || component.includes('skill'))
    return 'skill'
  if (event.startsWith('mcp.') || event.includes('mcp') || component.includes('mcp') || diagnostic.connectorId)
    return 'mcp'
  if (event.includes('approval') || event.includes('permission'))
    return 'permission'
  if (event.includes('compaction') || event.includes('prompt') || event.includes('context'))
    return 'context'
  if (event.includes('tool.'))
    return 'tool'
  if (event.includes('storage') || component.includes('storage'))
    return 'storage'
  return 'agent'
}

export function forwardApplicationDiagnostic(bus: ObservabilityBus, diagnostic: ApplicationDiagnostic) {
  return bus.emit(observabilityDomainForDiagnostic(diagnostic), diagnostic.event, {
    level: diagnostic.level as ObservabilityLevel,
    durationMs: diagnostic.durationMs,
    context: {
      runId: diagnostic.runId,
      turnId: diagnostic.turnId,
      conversationId: diagnostic.conversationId,
      sessionId: diagnostic.sessionId,
      spaceId: diagnostic.spaceId,
      providerId: diagnostic.providerId,
      toolName: diagnostic.method,
    },
    payload: {
      component: diagnostic.component,
      errorCode: diagnostic.errorCode,
      providerRequest: diagnostic.providerRequest,
      connectorId: diagnostic.connectorId,
    },
  })
}

/** Persist bus events into the detail store; write failures are swallowed (never crash the app). */
export function attachObservabilityDetailStore(bus: ObservabilityBus, store: ObservabilityDetailStore): () => void {
  return bus.subscribe((event) => {
    void store.append(event).catch(() => {})
  })
}
