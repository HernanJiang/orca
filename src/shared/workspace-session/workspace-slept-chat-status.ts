import { lazyZodSchema } from '../schema/lazy-zod-schema'
import * as z from 'zod'
import { isAgentSessionId } from '../agent-session/lifecycle/agent-session-record'

export const MAX_WORKTREE_CHAT_STATUS_IDS = 2_048
export const WorktreeChatStatusIdSchema = lazyZodSchema(() => z.string().refine(isAgentSessionId))
export const WorktreeSleptChatSessionsSchema = lazyZodSchema(() =>
  z.record(WorktreeChatStatusIdSchema, z.number().nonnegative())
)

/** Only positively reported sleep marks override the saved tab's activity. */
export function readSleptChatStatus(
  rows: readonly { sleptChatSessions?: Record<string, number> }[]
): (sessionId: string) => { sleptAt: number } | undefined {
  const sleeping = new Map<string, number>()
  for (const { sleptChatSessions } of rows) {
    if (sleptChatSessions) {
      for (const [sessionId, sleptAt] of Object.entries(sleptChatSessions)) {
        sleeping.set(sessionId, sleptAt)
      }
    }
  }
  return (sessionId) => {
    const sleptAt = sleeping.get(sessionId)
    return sleptAt === undefined ? undefined : { sleptAt }
  }
}
