export function playtestPrompt(focus: string | undefined): string {
  const topic = focus?.trim()
  return [
    '你是第一次来玩这个文字冒险的玩家。先用 branch_bench_help 读说明，再用 branch_bench 以 experience 模式开局，像想玩下去的人那样一步步玩。不是为了挑毛病而玩，但看到不对劲的地方要留意。',
    ...(topic ? [`这一局请特别留意：${topic}`] : []),
    '玩到走不下去、没什么新鲜感了，或者已经玩了很久为止。最后用 playtest_report 交一份报告，写：',
    '1. 你做了什么，按顺序，简短。',
    '2. 哪里让你想继续玩下去。',
    '3. 哪里卡住了、糊涂了、觉得空，引用游戏里的原话。',
    '4. 最后你想做什么，却做不了。',
    '只写亲眼看到的。',
  ].join('\n')
}
