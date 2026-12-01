import { LOCAL_EXECUTION_HOST_ID } from '../../../../shared/execution-host/execution-host'
import { agentSessionStatusSleptAt } from '../../../../shared/agent-session/view/agent-session-status-slept-at'
import type { RuntimeWorktreePsResult } from '../../../../shared/worktree/catalog/runtime-worktree-contracts'
import { getStructuredAgentSessionHost } from '../../../native-chat/agent-session-wire/host/structured-agent-session-registry'

/** The paired desktop saves the tabs. Only this host can confirm which of its chats are asleep. */
export function projectWorktreePsSleptChatSessions(
  result: RuntimeWorktreePsResult,
  sessionIds: readonly string[] | undefined
): RuntimeWorktreePsResult {
  if (!sessionIds?.length) {
    return result
  }
  const host = getStructuredAgentSessionHost()
  if (!host) {
    return result
  }
  const localWorktrees = new Set(
    result.worktrees
      .filter((row) => !row.hostId || row.hostId === LOCAL_EXECUTION_HOST_ID)
      .map((row) => row.worktreeId)
  )
  const sleptByWorktree = new Map<string, Record<string, number>>()
  for (const sessionId of new Set(sessionIds)) {
    const record = host.deps.store.getConversation(sessionId)
    if (
      record?.sleptAt === undefined ||
      record.location.executionHostId !== LOCAL_EXECUTION_HOST_ID ||
      !localWorktrees.has(record.location.workspaceId)
    ) {
      continue
    }
    const sleptAt = agentSessionStatusSleptAt({
      sleptAt: record.sleptAt,
      hostExecutionOwned: host.readStatusSummary(sessionId)?.hostExecutionOwned
    })
    if (sleptAt === null) {
      continue
    }
    const worktreeId = record.location.workspaceId
    const sessions: Record<string, number> = sleptByWorktree.get(worktreeId) ?? Object.create(null)
    sessions[sessionId] = sleptAt
    sleptByWorktree.set(worktreeId, sessions)
  }
  if (sleptByWorktree.size === 0) {
    return result
  }
  return {
    ...result,
    worktrees: result.worktrees.map((row) => {
      const sleptChatSessions = sleptByWorktree.get(row.worktreeId)
      return sleptChatSessions && (!row.hostId || row.hostId === LOCAL_EXECUTION_HOST_ID)
        ? { ...row, sleptChatSessions }
        : row
    })
  }
}
