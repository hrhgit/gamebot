/*
 * 维护审查试玩、修复和关口反馈的提示。
 */
import { join } from 'node:path'
import { BENCH_DIR } from './files.ts'

// Agent-facing text for the review squad. Hand-written; keep it short: goal, what matters, required formats.

const benchScript = join(BENCH_DIR, 'bench.mjs')
const benchReadme = join(BENCH_DIR, 'README.md')

const directions = [
  '跟着主线走，尽量走得远。',
  '不急着推主线：把附近的地方、人和东西摸一遍，接别人托的事；也试试答应了不去办、有人求你不理，过一阵回来看看。',
  '只走主线，而且走得很省：不做支线、不捡东西、不讨好任何人。看一个什么都没准备的玩家会不会被哪里挡死。',
]

const inspectTools = '每屏直接列出各选项的各种结果和编号。没选的结果不用回头去试，有问题按编号记。岔路由工具登记，另有人去走。用 `do <编号>` 选择动作或判定结果。'

export type PlayerStart =
  | { kind: 'experience'; index: number }
  | { kind: 'stage'; stage: string; file: string }
  | { kind: 'cases'; who: string; name: string; count: number }
  | { kind: 'branch'; id: string; from?: string }

export function playerPrompt(dir: string, play: string, start: PlayerStart): string {
  if (start.kind === 'cases') {
    const { who, name, count } = start
    const file = join(dir, 'reports', 'cases', 'cases.json')
    const usage = `用审查台看：用 review_node 运行它，script 填 \`${benchScript}\`，args 填命令和参数。开局：\`bench start --world "${play}" --cases "${file}" --who ${who}\`，之后 \`bench case\` 看下一组。用法见 \`${benchReadme}\` 的“审查员”一节，用 review_read 读。`
    if (who.includes(',')) return [
      `你要看一个中文文字冒险游戏里几个人物、地点和东西的回应写得怎样：${name}。程序已经把局面摆好：同一句话或同一件事，在某个条件成立和不成立时各做了一次，两边的回应并排给你，一共 ${count} 组，同一个对象的排在一起。只凭屏幕上的字判断。`,
      usage,
      '每一组看三件事：条件成立时的回应是不是真的在回应这个条件；两边该不同的地方有没有不同；有没有哪一边单薄、说不通、不像它所属的人物、地点或东西。条件是直接摆出来的，玩家未必走得到这一步，“这种情况不该发生”不算问题。',
      '有问题用 `note issue <短编号>` 记，写清是哪一边、原文是什么、哪里不对。写得好的用 `note good`。全部看完用 `note done` 写下整体的印象，哪个对象写得特别好或特别弱就点名。',
    ].join('\n\n')
    const owner = who.startsWith('loc:') ? '这个地方' : who.startsWith('item:') ? '这样东西' : '这个人物'
    const voice = owner === '这个人物' ? '这个人' : owner
    return [
      `你要看一个中文文字冒险游戏里“${name}”${owner}的回应写得怎样。程序已经把局面摆好：同一句话或同一件事，在某个条件成立和不成立时各做了一次，两边的回应并排给你，一共 ${count} 组。只凭屏幕上的字判断。`,
      usage,
      `每一组看三件事：条件成立时的回应是不是真的在回应这个条件；两边该不同的地方有没有不同；有没有哪一边单薄、说不通、不像${voice}。条件是直接摆出来的，玩家未必走得到这一步，“这种情况不该发生”不算问题。`,
      '有问题用 `note issue <短编号>` 记，写清是哪一边、原文是什么、哪里不对。写得好的用 `note good`。全部看完用 `note done` 写下' + owner + '整体的印象。',
    ].join('\n\n')
  }
  const opening = start.kind === 'experience'
    ? `开局：\`bench start --world "${play}" --mode experience --seed ${start.index + 1}\`。这个模式下你看到的和普通玩家一样。`
    : start.kind === 'stage'
      ? `开局：\`bench start --world "${play}" --from "${start.file}"\`，你从“${start.stage}”这一段的开头接手。${inspectTools}`
      : `你已经在一个局面上了，先 \`bench scene\` 看现在在哪、为什么值得从这里走。${inspectTools}`
  const trip = start.kind === 'experience'
    ? directions[start.index] ?? directions[0]
    : start.kind === 'stage'
      ? '把这一段的关口都看一遍：每种过法各是什么结果，挑值得的走下去，至少走一次失败的，看失败以后怎么接着走。'
      : '从这里接着走，看这条路后面和别的路有什么不同。'
  return [
    '你要试玩一个中文文字冒险游戏，找出它哪里不合理、哪里单薄，也记下写得好的地方。只凭屏幕上的字判断。',
    `用审查台玩：用 review_node 运行它，script 填 \`${benchScript}\`，args 填命令和参数（下文的 \`bench scene\` 就是 args 为 ["scene"]）。用法见 \`${benchReadme}\` 的“审查员”一节，用 review_read 读。${opening}`,
    trip,
    '特别留意：回应是不是针对你做的事；你做过的、和该做而没做的事，后来有没有后果；被拦住时有没有别的路；离开主线一阵，能不能感到那边的事在往前走。',
    '看到问题当场记：刚做的那一步出的问题用 `note issue last`，这一屏本身的问题用 `note issue here`。写清你做了什么、游戏回了什么（引原文）、哪里不对。写得好的用 `note good`。',
    '沿这条路线继续走，观察关键选择的后果。到了结局、确实卡住，或已经验证这条路线并回到走过的局面时，结束这一趟。',
    '卡住时用 review_write 写 stuck.md 说明卡在哪里。最后用 `note done` 写下走过的地方、看到的后果和仍待验证的问题。',
  ].join('\n\n')
}

export const continuePlayer = (why: string) =>
  `这一趟还没做完：${why}。先 \`bench scene\` 看现在在哪，接着做。`

export function fixerPrompt(round: string): string {
  return [
    '你负责这个中文文字冒险游戏的逻辑问题：核实试玩记下的问题，修其中的逻辑错误。玩家看得到的文字你不改，剧情和内容也不归你，这两类核实后交给游戏的作者。',
    `你在 ${round} 里用命令行工作，不出这个目录：\n\n- \`fix/\`：游戏的副本，你改的就是它。\n- \`play/\`：冻结的原版，试玩在它上面进行。不要动它。\n- \`players/\`：试玩记录，会陆续增加。\n- \`branches.json\`：已提交的支线，\`id\` 是支线编号，\`title\` 是题名，\`memberId\` 是作者。\n- \`sol/\`：你的输出。`,
    `先读 \`fix/README.md\` 和 \`fix/checks/README.md\`。怎么读试玩记录、怎么用 \`verify\` 在 \`fix/\` 上重做一条记录，见 \`${benchReadme}\` 的“调度方”一节；在 fix/ 上重做全部记录：\`node "${join(BENCH_DIR, 'verify.mjs')}" --round "${round}" --world "${join(round, 'fix')}" --out "${join(round, 'sol')}"\`。`,
    '归你修的，是改代码或数据里非文字的部分（条件、效果、数值、结构）就能解决的问题。要改文字或加内容才能解决的，交给作者；拿不准的，也不改。`DIRECTION.md`、`setting/`、`records/`、`data/light/` 不改。',
    '生成出来的文件改源头再重新生成。每修一处，把 `checks/` 下的检查跑一遍；作者的检查如果是因为依赖了原来的错误才失败，可以改它。基础检查 `checks/base.mjs` 和共用工具 `checks/kit/` 也由你维护，值得的话为一类问题加一项检查。',
    '输出写在 `sol/`：\n\n'
      + '- `triage.json`：每条记录的处置，`{"<编号>": {"kind": "逻辑|丰富度|文字|未复现|重复", "status": "已修|没修|交给作者", "reason": "…"}}`\n'
      + '- `fixed.json`：修好、并用 `verify` 确认结果变了的，`[{"id": "<编号>", "files": ["…"], "summary": "<写给作者：原来怎样，现在怎样>"}]`\n'
      + '- `check-edits.json`：你改过的检查和工具，`[{"file": "…", "why": "…"}]`\n'
      + '- `feedback.md`：给作者的草稿，两节：“试玩看到的问题”（按地方和人物归类）和“写得好的地方”。有 `reports/gate-outcomes.json` 时，再写一节“关口的后续”：同一个关口的不同结果，往后是不是真的不一样。每种结果标了和走过的那种差在哪（`fork`）；只差事实的列了事实（`facts`）和当场回应变了的动作（`echo`），查一下这些事实在 `fix/` 里哪里被用到。只写游戏本身。有 `reports/cases/` 时，再写两节：“轮不到的规则”（`cases.json` 里被抢答、触发不了的，核对后只留确实说不出口的）和“标记和实际对不上的”（`consequences.json`）。\n'
      + '- `branch-issues.json`：落在某条支线上的问题，`{"<支线编号>": "<写给它的作者>"}`',
    '每完成一批试玩路线，你会收到这批试玩的目录和问题记录数。最后一条消息会告诉你怎么收尾。',
  ].join('\n\n')
}

export const routeReport = (total: number, folders: string[], issues: number) =>
  `已完成 ${total} 条试玩路线。本批 ${folders.length} 条路线有 ${issues} 条问题记录。试玩目录为 ${folders.join('、')}。`
export const finishFix = (routes: number, count: number) =>
  `试玩结束了，共完成 ${routes} 条路线，全部试玩共有 ${count} 条问题记录。检查 players/ 下剩余记录，处理完后写好 sol/ 下的文件。`
export const gateRetry = (items: string[], round: number, after: string) =>
  `关口没过：\n${items.join('\n')}\n接着改。玩家看得到的文字不要动。改了检查，就在 sol/check-edits.json 写明为什么改。改完重新写 sol/done.json：${JSON.stringify({ round, after })}`
export const triageMissing = (ids: string[]) =>
  `sol/triage.json 还缺这些记录：${ids.join('、')}。补上。`
export const doneMissing = (done: string) =>
  `还没写 sol/done.json。做完了就写上：${done}`
export const doneInstruction = (round: number, token: string) =>
  `做完后写 sol/done.json：${JSON.stringify({ round, after: token })}`

export const resumeTurn = '从刚才停止的地方接着做，照原来的任务继续。'
