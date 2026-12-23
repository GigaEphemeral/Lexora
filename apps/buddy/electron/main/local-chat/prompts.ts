import type { LocalChatIpcContext } from './registrar'
import { promptsRpc } from '../../../shared/prompts/promptApi'
import { promptOverlayRpc } from '../../../shared/prompts/promptOverlay'
import { LOCAL_CHAT_IPC_CHANNELS } from '../../shared/localChatApi'

export function registerPromptsIpc({ handle, request }: LocalChatIpcContext) {
  handle(LOCAL_CHAT_IPC_CHANNELS.promptsGet, () => request(promptsRpc.get, {}))
  handle(LOCAL_CHAT_IPC_CHANNELS.promptsOverlayGet, () => request(promptOverlayRpc.get, {}))
  handle(LOCAL_CHAT_IPC_CHANNELS.promptsOverlaySet, input => request(promptOverlayRpc.set, input))
}
