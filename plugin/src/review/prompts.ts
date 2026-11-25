/*
 * 维护后台试玩和整理反馈的提示。
 */
// Agent-facing text for the review squad. Hand-written; keep it short: goal, what matters, required formats.

export const EXPERIENCE_DIRECTIONS = [
  '跟着主线走，尽量走得远。',
  '不急着推主线：把附近的地方、人和东西摸一遍，接别人托的事；也试试答应了不去办、有人求你不理，过一阵回来看看。',
  '只走主线，而且走得很省：不做支线、不捡东西、不讨好任何人。看一个什么都没准备的玩家会不会被哪里挡死。',
  '一路选强硬、损人的做法。和好好做的实际后果相比，记下哪里有得有失、哪里总是更糟。',
]

const inspectTools = '每屏列出当前可以去的地方、可以打开的菜单或可以选择的菜单项。用 `do <编号>` 行动。用 `expand [编号]` 试演结果；支持时用 `do <编号> --want <结果 id>` 指定结果，有问题按编号记。下一屏选项不同的岔路会登记供续走。'

export type PlayerStart =
  | { kind: 'experience'; index: number }
  | { kind: 'branch'; id: string; from?: string }
  | { kind: 'registered'; id: string; author?: string }

export function playerPrompt(_dir: string, _play: string, start: PlayerStart): string {
  const opening = start.kind === 'experience'
    ? '先用 scene 查看分配好的开局。体验模式跟普通玩家看到的一样。'
    : `你已经在一个局面上了，先 \`bench scene\` 看现在在哪、为什么值得从这里走。${inspectTools}`
  const trip = start.kind === 'experience'
    ? EXPERIENCE_DIRECTIONS[start.index] ?? EXPERIENCE_DIRECTIONS[0]
    : '从这里接着走，看这条路后面和别的路有什么不同。'
  return [
    '你要试玩一个中文文字冒险游戏，找出它哪里不合理、哪里单薄，也记下写得好的地方。只凭屏幕上的字判断。',
    `用 branch_bench 玩，args 填命令和参数，如 ["scene"]。用法见 branch_bench_help。${opening}`,
    trip,
    ...(start.kind === 'registered' ? ['对照起点的作者设想和实际局面，对不上的用 `note issue here` 记下。'] : []),
    '留意做或没做的后果。同屏记下后果相同、明显更差没人会选、看不出为何可选的选项，以及尚未见过或听过的名字。',
    '看到问题当场记：刚做的那一步出的问题用 `note issue last`，这一屏本身的问题用 `note issue here`。写清你做了什么、游戏回了什么（引原文）、哪里不对。写得好的用 `note good`。',
    '沿这条路线继续走，观察关键选择的后果。到了结局、确实卡住，或已经验证这条路线并回到走过的局面时，结束这一趟。',
    '最后用 player_finish 的 text 写下走过的地方、看到的后果和还要验证的问题。卡住时填 stuck: true。',
  ].join('\n\n')
}

export const continuePlayer = (why: string) =>
  `这一趟还没做完：${why}。先 \`bench scene\` 看现在在哪，接着做。`

export function organizerPrompt(): string {
  return [
    '整理这一轮试玩。用 organizer_read 读 play/ 的快照、players/ 的记录、branches.json 和 characters.json。用 reports/coverage.txt、reports/verify.json 辅助核实。',
    '合并重复问题，保留原观察和问题编号。未复现的写明证据不足；好的地方也记下。不要臆测。',
    '用 organizer_submit 提交 JSON：{"issues":[{"ids":["问题编号"],"text":"核实后的问题","to":"team"}],"good":["亮点"]}。to 可填支线编号、人物负责人编号、maintainer（共用逻辑、引擎、接口、检查），其余填 team。',
  ].join('\n\n')
}

export const resumeTurn = '从刚才停止的地方接着做，照原来的任务继续。'
