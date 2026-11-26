/*
 * 告知成员试玩的范围与结论格式。
 */
export function playtestPrompt(focus: string | undefined, startId?: string): string {
  return [
    '审读冻结版本，只报玩家会遇到的问题，可引用 records/rulings.md 的判例编号。',
    startId ? `范围从登记起点 ${startId} 出发。` : '范围是整个游戏。',
    focus?.trim(),
    '用 player_finish 的 text 交报告。硬伤填 JSON，含问题 text、故障前公开走法 route、动作 action、预期 expected 和实际 observed。',
  ].filter(Boolean).join('\n')
}
