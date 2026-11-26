/*
 * 指定整体审读范围与反馈格式。
 */
export interface PlayerStart {
  kind?: 'reader'
  id: string
  blocks: string[]
  pending: Array<{ id: string; pendingId?: string; text: string }>
  global?: boolean
}

export function playerPrompt(start: PlayerStart): string {
  return [
    start.global ? '全局审读。核对主线段落、人物、结局、跨线因果，以及初玩者是否看得懂、知道下一步、理解时间与代价。检查强硬和损人的走法是否走得通、有什么后果。'
      : `审读这些块及其关联：${start.blocks.join('、') || '共用内容'}。`,
    '只报玩家实际遇到的问题，可引用 records/rulings.md。用 player_finish 交 text（可写“问题”小节）；每项 hard 填 JSON，含问题 text、故障前 route、动作 action、预期 expected、实际 observed。',
    start.pending.length ? '这些待修在 pending 逐条填“编号 仍在／已修／未核实”，仍在或已修再附一句观察或走法：' +
      start.pending.map(row => (row.pendingId ?? row.id) + ' ' + row.text).join('；') : '',
  ].filter(Boolean).join('\n')
}

export function organizerPrompt(): string {
  return '根据分工归并冻结记录和摘要中的问题，保留证据。用 organizer_submit 交 {"issues":[{"ids":[],"text":"反馈","to":"team"}],"good":["亮点"]}。ids 可填记录编号或摘要行，to 可填支线、负责人、maintainer 或 team。'
}
export const resumeTurn = '从刚才停止的地方接着做，照原来的任务继续。'
