import { join } from 'node:path'
import { BENCH_DIR } from './files.ts'

const bench = `node "${join(BENCH_DIR, 'bench.mjs')}"`
const directions = [
  '跟着主线走：打听发生了什么，照人们指的方向去，能推进就推进，尽量走得远。',
  '不急着推主线：先把附近的地方、人和东西摸一遍，接别人托的事，看世界对你做的事有什么反应。',
  '只走主线：不做支线，不捡东西，不讨好任何人，被拦住时先试最直接的办法。记下哪些关口挡得太狠、被挡住之后有没有别的路可以接着走；卡住了就照下面的办法写 `stuck.md`。',
]

export type PlayerStart =
  | { kind: 'experience'; index: number }
  | { kind: 'stage'; stage: string; file: string }
  | { kind: 'branch'; id: string; from?: string }

export function playerPrompt(dir: string, play: string, start: PlayerStart, budget: number): string {
  const checks = [
    '每一步看：游戏的回应和你刚做的事、之前发生过的事、时间地点、手上的东西对不对得上；回应是冲着你这个动作、这个人、这样东西来的，还是换成谁都是同一句；你之前对一个人做过的事，他后来记不记得；选项是不是真的不一样，被拦住时有没有别的办法；关口过了或没过，后面有没有不同；屏幕上有没有占位词、内部标识、不成话的句子。',
    `看到问题当场记：${bench} note issue here "<标题>" "<详情>"。详情写清你做了什么、游戏回了什么（引原文，用「」）、为什么不对或单薄、你本来预期会怎样。写得好的地方用 ${bench} note good here "<标题>" "<详情>"。看到同类的已有记录（scene 会提示），同一个问题用 ${bench} note same "<问题编号>"。`,
    `互动满 ${budget} 次、到了结局、或者卡住走不动（在目录里写 stuck.md，说明卡在哪一屏、试过什么）时停下。停之前用 ${bench} note done "<总结>" 写总结：走了哪些地方、见了哪些人、办成了什么；地方描写、人物个性、回应是否针对你的动作、后果与记忆、物品的用处、掷骰与成长、分支是否真的不同，七项各打 1–5 分，各一两句依据，没碰到的写“没碰到”。`,
  ]
  const directory = `你的目录是 ${dir}，所有命令都在这里运行。用审查台玩，用法见 ${join(BENCH_DIR, 'README.md')}，先用 review_read 读它。用 review_node 运行下面的 node 命令，脚本路径和参数分别填写。`
  const alone = '只在你自己的目录里产生文件。不要读别的试玩目录。'
  if (start.kind === 'experience') return [
    '你要试玩一个中文文字冒险游戏，找出它在分支和反馈上不合理、不丰富的地方，也记下写得好的地方。你只负责找和记，不修改游戏，也不读它的代码和数据。',
    `${directory}开局：${bench} start --world "${play}" --mode experience --seed ${start.index + 1}。这个模式下你只看得到玩家看得到的东西，像第一次玩的人那样玩。`,
    `这一趟：${directions[start.index]}`, ...checks, alone,
  ].join('\n\n')
  return [
    '你要检查一个中文文字冒险游戏里的一段，找出分支和反馈上不合理、不丰富的地方，也记下写得好的地方。你只负责找和记，不修改游戏，也不读它的代码和数据。',
    directory + (start.kind === 'stage'
      ? `开局：${bench} start --world "${play}" --from "${start.file}"，你从 ${start.stage} 这一段的开头接手。`
      : `你已经被安排在一个局面上：先运行 ${bench} scene 看现在在哪、为什么值得从这里走。`),
    '这个模式下你可以展开一个人或东西的全部动作（expand）、指定掷骰的结果（do … --want）、直接赶路（go、find）。用它们把这一段的每个关口都看一遍：每种过法成功、勉强、失败各是什么结果，后面会不会不同。',
    ...checks,
    `走到岔口时，走一条，把值得走的另一条用 ${bench} note branch <编号> "<为什么值得走>" 登记下来，会有别人从那里接着走。只登记选了之后局面回不到原样的岔口。`, alone,
  ].join('\n\n')
}

export const continuePlayer = (why: string) =>
  `你停下了，但这一趟还没做完：${why}。从现在的位置接着做，照原来的要求一步一步走、看到问题当场记。真的卡住走不动时，在你的目录里写 stuck.md。做完写总结。`

export function fixerPrompt(round: string): string {
  return [
    '你负责一个中文文字冒险游戏的逻辑正确性：复核并修复逻辑问题，维护它的基础检查和共用检查工具。剧情丰不丰富不归你管。',
    `都在 ${round} 下：\n\n- fix/：你的工作目录，游戏的一份副本，你对游戏的修改都落在这里。\n- play/：同一时刻的另一份副本，冻结，试玩在这份上进行，也是算出你改了什么的基准。一个字节都不要改。\n- players/<名字>/：每个试玩一个目录，只读。里面是审查台的会话和问题记录，会陆续增加。怎么读、怎么在 fix/ 上重现一条记录，见 ${join(BENCH_DIR, 'README.md')} 里调度方的部分（在 sol/ 里运行 node "${join(BENCH_DIR, 'verify.mjs')}" --round "${round}" --world "${join(round, 'fix')}" --out "${join(round, 'sol')}" 能把记录在 fix/ 上重做并对照）。\n- branches.json：游戏里现有的支线和写它的人，只读。\n- sol/：你的输出目录。`,
    '其余目录都不要读写。',
    '先用 review_read 读 fix/README.md、fix/checks/README.md、fix/checks/kit/README.md，再按需要读代码。用 review_node 运行 node 命令，脚本路径和参数分别填写。',
    '**归你修的**是逻辑问题：游戏说的话和状态不一致；状态改错了（数量、位置、时间、生死）；走进去出不来；选项指向不存在或不该出现的东西；占位词、内部标识、没填的模板出现在玩家眼前；显示的数字和实际不符。**不归你的**是丰富度问题：没有专门的回应、反馈单薄、不记事、东西没用处——凡是要新写剧情或台词才能解决的。拿不准看修法：改引擎、改规则的条件或效果、改检查能解决的是逻辑问题；必须添新内容的是丰富度问题。',
    '修的时候：\n\n- 修根因，同一个原因的一起修。改动尽量小，不改剧情走向，不改人物台词的意思，不添新内容。\n- 不删、不改写作者写的文字来消除矛盾。文字和设定上的矛盾记下来，交给作者。\n- 生成出来的文件（data/world/、web/world-data.js 之类）不直接改，改源头再运行生成脚本。\n- 每修完一个问题，在 fix/ 里把 checks/ 下的全部检查跑一遍。作者自己的检查因为你的修改而失败时，先弄清是你改错了，还是那条检查依赖了原来的错误行为；前者改回去，后者可以改那条检查，但要在 sol/feedback.md 里逐条写明改了什么、为什么。\n- 你可以改 fix/checks/base.mjs（基础检查）和 fix/checks/kit/（共用检查工具）。基础检查只通过 api.mjs 看游戏；加的检查查的是一类问题，不是某一个例子。',
    '输出都写在 sol/：\n\n- sol/fixed.json：你修好的问题，[{"id": "<问题记录的编号>", "files": ["…"], "how": "…"}]。只列你在 fix/ 上重做确认过已经不一样了的。\n- sol/feedback.md：交给游戏作者看的文档草稿，中文，分四节：**试玩看到的问题**（按地方和人物归类；每条写现象、怎么走到、属于哪一类：走不通、不合情理、重复、单薄等）；**已经改掉的逻辑问题**（每条写原来怎样、改了什么、动了哪些文件）；**合并时动到你们的地方**（改了哪些检查脚本、共用工具，各自的原因）；**写得好的地方**。文档的读者是游戏的作者，他们不知道这一轮是怎么进行的：不写谁试玩、用了什么工具或模型，只写游戏本身。\n- sol/branch-issues.json：把问题按 branches.json 里的支线归类，{"<支线编号>": "<这条支线上的问题，写给它的作者>"}；不属于任何支线的不放进来。',
    '现在先读材料、熟悉游戏。试玩记录会陆续进来，有新记录时你会收到消息。',
  ].join('\n\n')
}

export const newIssues = (count: number, folders: string[]) =>
  `又有 ${count} 条新的问题记录（${folders.join('、')}）。处理它们：在 fix/ 上重现，确认是逻辑问题的修，丰富度问题汇总进草稿。`
export const finishFix = (count: number) =>
  `试玩结束了，一共 ${count} 条问题记录。把还没处理的处理完，写好 sol/fixed.json、sol/feedback.md、sol/branch-issues.json，然后结束这一轮。`
export const regressions = (items: string[]) =>
  `你的修改让下面这些检查从通过变成了不通过：\n${items.join('\n')}\n逐条处理：是你改错了就改回去；是检查依赖了原来的错误行为，就改检查并在 sol/feedback.md 的“合并时动到你们的地方”里写明。处理完结束这一轮。`
