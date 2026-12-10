/* 审读结论、可选笔记和讨论回复的工具参数。 */
export interface PlayerConclusion {
  precedent?: string
  text: string
  notes?: string
  walkable?: boolean
  complete?: boolean
  rich?: boolean
  hard?: string[]
  advice?: string[]
  resolved?: string[]
  observation?: string
  effectEvidence?: string
  pending?: string[]
  ruling?: string
  revise?: string[]
  insist?: string[]
}

