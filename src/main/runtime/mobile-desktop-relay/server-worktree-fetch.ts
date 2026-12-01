import { z } from 'zod'
import {
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { isStructuredTab } from '../../../shared/agent-session/view/structured-agent-session-tab'
import { isAgentSessionId } from '../../../shared/agent-session/lifecycle/agent-session-record'
import type { MobileRelayServerWorktreeRow } from '../../../shared/remote-runtime/relay/mobile-relay-hosts-contract'
import type { RuntimeRpcResponse } from '../../../shared/remote-runtime/rpc/runtime-rpc-envelope'
import type { WorkspaceSessionState } from '../../../shared/workspace-session/workspace-session-state-types'
import {
  MAX_WORKTREE_CHAT_STATUS_IDS,
  WorktreeSleptChatSessionsSchema
} from '../../../shared/workspace-session/workspace-slept-chat-status'

// Default pages stop at 200; the phone has no pagination.
const SERVER_WORKTREE_LIMIT = 10_000
// Stay below the phone 30s timeout so hung servers can fall back to cached rows.
export const SERVER_FETCH_TIMEOUT_MS = 5_000

const WorktreePsReplySchema = lazyZodSchema(() =>
  z.object({
    worktrees: z.array(
      z.looseObject({
        sleptChatSessions: WorktreeSleptChatSessionsSchema.optional().catch(undefined)
      })
    )
  })
)

export type PairedWorkspaceSessionLookup = (
  hostId: ExecutionHostId
) => Pick<WorkspaceSessionState, 'unifiedTabs'> | null

function pairedServerWorktreePsParams(
  session: ReturnType<PairedWorkspaceSessionLookup> | undefined
) {
  const params = { limit: SERVER_WORKTREE_LIMIT, supportsWorktreeVisibilitySourceDefaults: true }
  const ids = new Set<string>()
  for (const tabs of Object.values(session?.unifiedTabs ?? {})) {
    for (const tab of tabs) {
      if (isStructuredTab(tab) && isAgentSessionId(tab.entityId)) {
        ids.add(tab.entityId)
      }
      if (ids.size === MAX_WORKTREE_CHAT_STATUS_IDS) {
        return { ...params, chatSleepStatusIds: [...ids] }
      }
    }
  }
  return ids.size > 0 ? { ...params, chatSleepStatusIds: [...ids] } : params
}

export async function fetchPairedServerWorktreeRows(
  environmentId: string,
  call: (method: string, params: unknown) => Promise<RuntimeRpcResponse<unknown>>,
  getWorkspaceSession?: PairedWorkspaceSessionLookup
): Promise<MobileRelayServerWorktreeRow[] | null> {
  const hostId = toRuntimeExecutionHostId(environmentId)
  const response = await call(
    'worktree.ps',
    pairedServerWorktreePsParams(getWorkspaceSession?.(hostId))
  )
  const reply = response.ok ? WorktreePsReplySchema.safeParse(response.result) : null
  if (!reply?.success) {
    return null
  }
  // Collapse server-relative local/SSH hosts to the server id, matching the desktop sidebar.
  return reply.data.worktrees.map((row) => ({ ...row, hostId }))
}
