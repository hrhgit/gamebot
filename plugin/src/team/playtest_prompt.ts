/*
 * 给成员发起的试玩提供体验目标和报告格式。
 */
export function playtestPrompt(focus: string | undefined, startId?: string): string {
  const topic = focus?.trim()
  return [
    '你是第一次来玩这个文字冒险的玩家。用 branch_bench 执行 scene 查看局面，用 do 行动。用法见 branch_bench_help。像想玩下去的人那样玩，看到不对劲的地方要留意。',
    ...(startId ? ['对照作者设想和实际局面，记下不符的地方。'] : []),
    ...(topic ? [`这一局请特别留意：${topic}`] : []),
    '玩到走不下去、没什么新鲜感了，或者已经玩了很久为止。最后用 player_finish 的 text 交报告，卡住时填 stuck: true。写：',
    '1. 你做了什么，按顺序，简短。',
    '2. 哪里让你想继续玩下去。',
    '3. 哪里卡住了、糊涂了、觉得空，引用游戏里的原话。',
    '4. 最后你想做什么，却做不了。',
    '只写亲眼看到的。',
  ].join('\n')
}
