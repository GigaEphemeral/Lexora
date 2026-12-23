import type { BrowserWindow } from 'electron'
import { clipboard, ipcMain, shell } from 'electron'
import { join } from 'node:path'
import { ObservabilityDetailStore } from '../../../shared/observability/ObservabilityDetailStore'
import { observabilityQuerySchema } from '../../../shared/observability/observabilityApi'
import { defaultObservabilityUsage } from '../../../shared/observability/observabilityQuota'
import { DESKTOP_IPC_CHANNELS } from '../../shared/desktopApi'
import { assertTrustedSender } from '../ipc'

export function registerObservabilityIpc(
  buddyHome: string,
  getWindow: () => BrowserWindow | null,
): () => void {
  const store = new ObservabilityDetailStore({ root: join(buddyHome, 'observability') })

  ipcMain.handle(DESKTOP_IPC_CHANNELS.observabilityQuery, async (event, input: unknown) => {
    assertTrustedSender(event, getWindow())
    const query = observabilityQuerySchema.parse(input ?? {})
    try {
      return await store.query(query)
    }
    catch {
      return []
    }
  })

  ipcMain.handle(DESKTOP_IPC_CHANNELS.observabilityUsage, async (event) => {
    assertTrustedSender(event, getWindow())
    try {
      const usage = await store.usage()
      const quotaState = await store.quotaState()
      return { ...usage, quotaState, paths: store.paths }
    }
    catch {
      return { ...defaultObservabilityUsage(), quotaState: 'ok' as const, paths: store.paths }
    }
  })

  ipcMain.handle(DESKTOP_IPC_CHANNELS.observabilityClear, async (event) => {
    assertTrustedSender(event, getWindow())
    await store.clearDetails()
    return { ok: true as const }
  })

  ipcMain.handle(DESKTOP_IPC_CHANNELS.observabilityOpenDirectory, async (event) => {
    assertTrustedSender(event, getWindow())
    await store.ensure().catch(() => {})
    const error = await shell.openPath(store.paths.root)
    return { ok: !error, error: error || undefined }
  })

  ipcMain.handle(DESKTOP_IPC_CHANNELS.observabilityCopyPath, async (event) => {
    assertTrustedSender(event, getWindow())
    clipboard.writeText(store.paths.root)
    return { path: store.paths.root }
  })

  return () => {
    ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.observabilityQuery)
    ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.observabilityUsage)
    ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.observabilityClear)
    ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.observabilityOpenDirectory)
    ipcMain.removeHandler(DESKTOP_IPC_CHANNELS.observabilityCopyPath)
  }
}
