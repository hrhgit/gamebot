import { ReasoningEffortId } from '@deepseek-ai/dsh-llm'

/** Let dsh apply adapter defaults when a panel override leaves the effort empty. */
export function reasoning(effort: string) {
  return effort ? { reasoningEffort: ReasoningEffortId(effort) } : {}
}
