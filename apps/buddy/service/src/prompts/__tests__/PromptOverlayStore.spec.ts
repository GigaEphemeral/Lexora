import { mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { PromptOverlayStore } from '../PromptOverlayStore'

const cleanups: string[] = []

afterEach(async () => {
  await Promise.all(cleanups.splice(0).map(path => rm(path, { recursive: true, force: true })))
})

describe('PromptOverlayStore', () => {
  it('defaults to builtin when missing and persists custom overlays', async () => {
    const root = await mkdtemp(join(tmpdir(), 'lexora-prompts-'))
    cleanups.push(root)
    const store = new PromptOverlayStore(root)
    expect(await store.read()).toEqual({ presetId: 'builtin' })
    const saved = await store.write({ presetId: 'custom', customSystem: 'You are a local assistant.' })
    expect(saved).toEqual({ presetId: 'custom', customSystem: 'You are a local assistant.' })
    expect(await new PromptOverlayStore(root).read()).toEqual(saved)
  })

  it('recovers from corrupt files without throwing', async () => {
    const root = await mkdtemp(join(tmpdir(), 'lexora-prompts-'))
    cleanups.push(root)
    const store = new PromptOverlayStore(root)
    await store.write({ presetId: 'concise' })
    await writeFile(store.path, '{not-json', 'utf8')
    expect(await new PromptOverlayStore(root).read()).toEqual({ presetId: 'builtin' })
  })
})
