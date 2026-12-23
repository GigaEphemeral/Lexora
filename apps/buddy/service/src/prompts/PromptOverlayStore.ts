import { mkdir, readFile, writeFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { promptOverlaySchema, type PromptOverlay, type PromptOverlayInput } from '../../../shared/prompts/promptOverlay'

/**
 * Persists the user prompt overlay under buddyHome/prompts/overlay.json.
 * Missing or corrupt files fall back to builtin (never crash sessions).
 */
export class PromptOverlayStore {
  readonly #path: string
  #cache: PromptOverlay | null = null

  constructor(buddyHome: string) {
    this.#path = join(buddyHome, 'prompts', 'overlay.json')
  }

  get path(): string {
    return this.#path
  }

  async read(): Promise<PromptOverlay> {
    if (this.#cache)
      return this.#cache
    try {
      const text = await readFile(this.#path, 'utf8')
      this.#cache = promptOverlaySchema.parse(JSON.parse(text))
      return this.#cache
    }
    catch {
      this.#cache = promptOverlaySchema.parse({})
      return this.#cache
    }
  }

  async write(input: PromptOverlayInput): Promise<PromptOverlay> {
    const next = promptOverlaySchema.parse(input)
    await mkdir(dirname(this.#path), { recursive: true, mode: 0o700 })
    await writeFile(this.#path, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 })
    this.#cache = next
    return next
  }
}
