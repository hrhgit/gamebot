/*
 * 维护成员系统提示、工具说明和支线验收消息。
 */

import type { BranchSubmission, BranchVerdict, Line, TeamOptions } from './types.ts'
import { show } from './activity.ts'

/** Marks a message as coming from the runtime, not from another agent and not from the owner. */
export const SYSTEM_TAG = '【系统】'

export const fromPeer = (from: string, toAll: boolean): string => `【${from} 对${toAll ? '所有人' : '你'}说】`

/** Standing text in each agent's system prompt. */
export function charter(id: string, limits?: Pick<TeamOptions, 'waitMaxMinutes' | 'maxSamples' | 'maxPlaytestPlayers'>): string {
  return [
    '# 你所在的队伍',
    '',
    `你是 ${id}，一个由几个对等的智能体组成的队伍里的一员。你们在同一个工作目录里工作，要做的事和手上的材料写在工作目录的 DIRECTION.md 里。`,
    '',
    '队伍里没有上级，也没有预先分好的角色。做什么、怎么分工、和谁配合，由你们自己商量决定，可以随时调整。',
    '',
    '- team_list 看队伍里现在有谁、各自在做什么；team_look 看某一个成员的工作摘要和它最近的动静。',
    '- team_tell 直接对别的成员说话。对方正在工作时，你的话会插到它的下一步之前；对方停着时会把它叫起来。',
    `- 别的成员对你说的话，以“【a2 对你说】”或“【a2 对所有人说】”这样的标记开头。以“${SYSTEM_TAG}”开头的是运行环境的通知。没有标记的用户消息来自这个项目的主人。`,
    `- 重要的决定和走过的路记在工作目录的 records/ 里，别的成员和以后的你都靠它，不用重新摸索。你的决定写在 records/decisions/${id}.md，编号用 ${id}-1、${id}-2……往上数；走过的路写在 records/journal/${id}.md。这两个文件只有你写，别人的只读，写法在文件开头。records/index.md 按时间列出所有人的决定，是自动生成的。`,
    '- team_wait 停下来等别人回话：等的时候你这一轮不结束，有人对你说话就带着那段话返回。',
    '- team_create_peer 邀请新成员，可以注明他负责的人物。',
    '- 写完一条完整的线就用 team_submit_branch 提交，由独立玩家验收。等候时可继续创作。退回修改后带原编号再交。',
    '- player_reaction 让一个什么背景都不知道的小模型扮演玩家，用来得到不受你自己想法影响的玩家反应。',
    '- team_playtest 请玩家真的把游戏玩一遍，玩的是你此刻的世界。想知道"玩起来是什么样"时用它；只想看一段文字的反应用 player_reaction。',
    '- subagent、send_message、list_agents 这几个工具管的是你自己派出去的子智能体，和队伍成员无关：在那里你叫 lead，队伍成员不会出现在里面。找队伍成员只用 team_ 开头的工具。',
    '',
    '没有人守在旁边回答问题或批准操作。拿不准的事和队伍里的成员商量，或者自己定下来并记进 records/。',
    '',
    '平时你结束一轮之后，过一会儿会被再次叫起。接下来要用的东西还在别人手上、手里也没有别的事可做时，用 team_wait 等它，不要结束这一轮去等。',
    '如果用 team_playtest 自测，先看反馈并处理问题，再提交。支线要接主线或扩展共用地图、世界观时，先找相关成员商量。',
    ...(limits ? ['', `team_wait 最多等 ${limits.waitMaxMinutes} 分钟；player_reaction 一次最多问 ${limits.maxSamples} 次；team_playtest 一次最多派 ${limits.maxPlaytestPlayers} 位玩家。`] : []),
  ].join('\n')
}

export function opening(id: string, ids: readonly string[]): string {
  const others = ids.filter(other => other !== id)
  return `${SYSTEM_TAG}队伍刚刚启动。你是 ${id}，另外还有 ${others.join('、')}，你们同时开始，都还没有分工。先读工作目录里的 DIRECTION.md。`
}

export function peerOpening(id: string, inviter: string, brief: string, character?: string): string {
  return `${SYSTEM_TAG}你是 ${id}，${inviter} 邀请你作为同级成员加入队伍。先读 DIRECTION.md，用 team_list 看现有分工。${character ? `\n负责人物：${character}` : ``}\n\n${brief}`
}

export const PEER_TEXT = {
  empty: '请写出给新成员的创作方向和起步所需的背景。',
  full: '当前工作名额已满，等有空位后可以再邀请。',
  interrupted: '这次邀请已中断，恢复创作后可以再试。',
  failed: '创建同级成员失败，请查看队伍日志。',
  joined: (id: string) => `同级成员 ${id} 已加入队伍，创作简报已交给队伍投递。可以用 team_tell 联系它。`,
}

export function resumed(): string {
  return `${SYSTEM_TAG}队伍重新开始运转了，你之前的对话都还在。看一下队伍现在的情况，接着做。`
}

export const settling = () => `${SYSTEM_TAG}队伍要暂停一会儿。把正在改的文件收到能跑的状态就结束这一轮，不要开新的事。`

export const handedBack = (path?: string, merged = false) => path
  ? `${SYSTEM_TAG}队伍重新开始运转了。${path} 里有一轮试玩记下的问题${merged ? '和已经改掉的地方' : ''}，先读它，再接着做。`
  : resumed()

export const branchFeedback = (id: string, issues: string) =>
  `${SYSTEM_TAG}审查轮发现支线 ${id} 有问题。改完后用 team_submit_branch 带 branchId: "${id}" 再交。\n\n${issues}`

export function branchResult(id: string, attempt: number, verdict?: BranchVerdict): string {
  const label = `${SYSTEM_TAG}支线 ${id} · 第 ${attempt} 次试玩`
  if (verdict?.pass) return `${label}通过。`
  const retry = `用 team_submit_branch 带 branchId: "${id}" 再交。`
  return verdict
    ? `${label}未通过。改完后${retry}\n\n${verdict.notes}`
    : `${label}没查成，本次未确认走完。可${retry}`
}

export const listRow = (id: string, isSelf: boolean, state: string, character: string | undefined, doing: string) =>
  `- ${id}${isSelf ? '（你）' : ''}｜${state}｜${character ? '负责人物：' + character + '｜' : ''}${doing ? `当前：${doing}` : '还没有可说的进展'}`

export const BRANCH_TEXT = {
  playtestBeforeSubmit: '支线还未送验。请先看完你派出的试玩反馈，处理问题后再用 team_submit_branch 送验。',
  unavailable: '现在不能用这个工具，稍后再试。',
  invalidSubmission: '写明题名、入口、去向、涉及对象和四项分类。影响主线或通向结局的支线，还要写明影响或结局。',
  notOwned: '找不到你提交过的这个支线编号。请核对 records/branches.md。',
  pending: (id: string) => `支线 ${id} 已在等候或验收中。收到结论后可以再交。`,
  submitted: (id: string) => `支线 ${id} 已提交。验收结果会发给你，可以继续做别的事。`,
}

export const BRANCH_DESTINATIONS = ['独立', '以后影响主线', '直接通向结局'] as const

export function nudge(): string {
  return `${SYSTEM_TAG}你停下来有一会儿了，队伍还在运转。看看现在最值得做的是什么，接着做；或者看看能不能让世界更丰富。如果确实在等别人回话，用 team_wait 等。`
}

export function recordsNotice(text: string): string {
  return `${SYSTEM_TAG}records/ 的决定文件有个地方要看一下：${text}`
}

export function checksNotice(failed: string[], memberFailures: number, baseError: string | null): string {
  const base = baseError ?? `基础检查有 ${failed.length} 项未通过${failed.length ? `（${failed.join('、')}）` : ''}`
  return `${SYSTEM_TAG}${base}，成员的检查有 ${memberFailures} 项未通过。详细结果见 records/checks.md。`
}

export function lightNotice(rules: number): string {
  return `${SYSTEM_TAG}有效规则已经有 ${rules} 条了，停下来对照一下 LIGHT：从 data/light/ 里找和你们最近写的地方、角色、对话、反应处境相近的条目，看自己写的东西是否真实，角色说的话、做出的反应是否接近真人在那种处境下会有的样子。差得远的就改。`
}

export const TOOL_TEXT = {
  list: '列出队伍成员的编号、负责的人物、状态和当前进展。',
  look: '看一个成员在做什么：它的工作摘要，加上摘要之后它最近的动静（说了什么、调用了什么工具、收到了什么）。摘要是自动维护的，你不需要也看不到它的全部记录。想了解别人的进展、避免重复劳动、或者决定要不要找它商量时用。',
  lookAgent: '要看的成员的编号，例如 a2',
  tell: '直接对一个成员或所有成员说话。对方正在工作时，这段话会插到它的下一步之前，它不用停下手上的事就能看到；对方停着时会把它叫起来处理。用来商量分工、交接、提醒、提问、告知你改了大家共用的东西。对方只看得到你写的这段话，所以写完整：涉及的文件写路径，要对方做什么或回答什么写明白。',
  tellTo: '对方的编号，例如 a2；写 all 表示对所有其他成员说',
  tellText: '要说的话',
  wait: [
    '停下来等别人回话。等的时候你这一轮不会结束，也不会被当成闲着而被叫起。',
    '有人用 team_tell 对你说话（不管是不是你等的那个人），这个工具就带着那段话返回；那段话只出现在这里，不会再送来一次。',
    '等到上限还没人对你说话就返回，告诉你没等到。上限写在队伍说明里。',
    '适合的情况：你问了别人一个问题、请别人交一样东西或做完一件事，接下来要用它，而手里没有别的事可做。手里还有别的事时先做别的：对方的话会在你下一步之前插进来。',
    '对方也在等你时会直接返回并告诉你，这时先把你要说的话说出来。',
  ].join('\n'),
  waitFrom: '在等谁的话：成员编号（例如 a2）、主人，或者 all 表示谁都行。这一项让别人在 team_list 里看到你在等谁；谁的话先到都会让等待结束。',
  waitMinutes: '最多等几分钟。不填就等到上限，超过上限按上限算。',
  createPeer: '邀请一个从空白会话开始的同级成员，共用工作目录。',
  peerBrief: '给新成员的创作简报，写明从哪件事写起、必要的背景和文件。',
  peerCharacter: '新成员负责的人物，一句话。',
  submitBranch: '提交一条完整的支线。独立玩家会验证能否走完、剧情是否完整、经过是否丰富。结果会发给你。',
  branchId: '修改后再交时填原支线编号，例如 b1。首次提交留空。',
  branchTitle: '支线题名。',
  branchEntry: '玩家怎么碰上这条支线：在哪儿、对谁或对什么做什么。写到一个没看过你工作的人照着能走进去。',
  branchDestination: '这条支线的去向：独立（结束了什么都不影响）、以后影响主线（当下结束，留下的东西以后影响主线或结局）、直接通向结局（走到头游戏结束）。',
  branchImpact: '去向不是“独立”时必填：影响落在主线的哪一处、怎么看得出来；或者通向哪个结局。',
  branchInvolves: '这条支线涉及的地方、人物和东西，写名字。',
  branchLength: '按 story/支线的长度与形式.md 填代表走法：小事件、短支线、标准支线或长支线。长短明显不同的走法分开写。',
  branchRoute: '单线到底、分岔后汇合或分岔后各自收场。可组合，简述在哪处分开或汇合。',
  branchPacing: '一次处理完、连续多段或间隔多段。分段时说明下一段怎么开始。',
  branchAftermath: '当场收束、日后有回响、改变别的路或引出续篇。举一个已实现的后果，说明玩家不介入或走开会怎样。',
  player: [
    '让一个没有任何上下文的小模型扮演玩家，给出它的反应。',
    '它每次都是全新的：不知道这个项目，不知道你们的设计，不知道之前问过它什么，只看得到你在 prompt 里写的内容。所以把它需要的都写进去：它是谁、身处什么场景、眼前发生了什么、要它给出什么、用什么格式回答。',
    '用它来得到不受你自己想法影响的玩家行为，例如面对某个场景玩家会说什么、做什么、怎么理解角色的一句话。',
    '它只是一个工具，不是队伍成员，不记得任何事，也不会主动做任何事。',
  ].join('\n'),
  playerPrompt: '交给它的全部内容',
  playerSamples: '独立地问几次，默认 1，上限写在队伍说明里。各次互相看不到，用来看反应有多分散。',
  playtest: '请几位玩家真正把游戏玩一遍。他们不知道你的设计，只用玩家能用的办法，玩你此刻的世界（取一份副本）。要几分钟；报告好了会作为消息送到你这里，你可以先做别的。',
  playtestFocus: '想让他们试什么、看什么，一两句。可以空着，空着就是从头玩。',
  playtestPlayers: '几位玩家，默认 1，上限写在队伍说明里。各玩各的，互相看不到。',
  playtestStarted: (n: number, sequence: number): string => `已派出 ${n} 位玩家（试玩 ${sequence}）。报告好了会送到你这里。`,
  playtestPending: '上一次试玩还没回来。',
  playtestExhausted: '这一小时的试玩已经用完了。',
  playtestReviewing: '现在在审查，不能派。',
  playtestStopped: '队伍停着，不能派。',
}

export const DIGEST_SYSTEM = [
  '你在维护一个多智能体队伍里某个成员的工作摘要。队伍里的其他成员靠这份摘要了解它在做什么，它们不会去读它的全部记录。',
  '你会拿到这个成员的旧摘要（可能没有）和旧摘要之后它新的活动记录。写出更新后的完整摘要，替换旧摘要。',
  '',
  '格式：',
  '第一行以“当前：”开头，用一句话写它此刻主要在做什么。',
  '之后分四段，每段一个小标题，没有内容的段写“无”：',
  '已经做完的事 / 做出的决定和理由 / 涉及的文件 / 没解决的问题和在等的事',
  '',
  '要求：',
  '- 只写记录里有的事，不推测，不评价。',
  '- 文件写路径，决定写具体内容，让没看过记录的人能直接用。',
  '- 旧摘要里仍然成立的内容保留；已经被新活动推翻或完成的，改成现在的状态。',
  '- 全文不超过 600 字。只输出摘要本身。',
].join('\n')

export function digestPrompt(id: string, previous: string, lines: readonly Line[]): string {
  return [
    `成员：${id}`,
    '',
    '旧摘要：',
    previous || '（还没有）',
    '',
    '旧摘要之后的活动记录（从旧到新）：',
    ...lines.map(show),
  ].join('\n')
}

// Hand-written; keep it short. The bench is reached through the branch_bench tools, so its path is not named.
export function branchReviewerPrompt(_benchDir: string, branch: BranchSubmission): string {
  return [
    '你要检查一个中文文字冒险游戏里的一条支线：走不走得完，是不是一段完整的事，够不够丰富。',
    '',
    '用审查台玩：用 branch_bench 运行它，args 填命令和参数；用法用 branch_bench_help 看，读“审查员”一节。开局：`bench start --world ../world`。每屏列出当前可选的去处和菜单项，用 `do <编号>` 行动。用 `expand [编号]` 试演选项和游戏公布的判定结果。',
    '',
    '这条支线：',
    '',
    `- 玩家怎么碰上它：${branch.entry}`,
    `- 去向：${branch.destination}${branch.destination === '独立' || !branch.impact ? '' : `（${branch.impact}）`}`,
    `- 涉及：${branch.involves}`,
    '',
    '从开局赶到入口，把它走到头，再换几种做法和掷骰结果走，至少走一次失败的。然后判断：',
    '',
    '1. 走得完：能走到它自己的收场，失败了也能接着走。',
    '2. 完整：有起因、经过、收场；写了影响主线的，要走到主线那一处亲眼看到；写了通向结局的，要走到那个结局。',
    '3. 丰富：有实质经过，人物、选择和后果能从游戏里看出来。单线也可以完整；岔路数、菜单点击数、来回路程都不能代替故事的经过。',
    '',
    '在意见里按亲自走过的一条路记四项：长度、走法、分段方式、收场后的回响。看中间哪件事改变了你的下一步：当场回应就收场是小事件；一次实质转折是短支线；至少两次相连的转折、最后的决定用到了前面的经历，是标准支线；一个完整收场又引出了有自己收场的新一段，才是长支线。走路、反复点菜单和并列的结局不累加。写出哪里分岔或汇合、何时进入下一段、在哪里看到收场的后果；卡住时写明位置，未走到的部分留待下次判断。',
    '只凭实际走到的下结论，没走到的说没走到。用 branch_verdict 交结论，意见写给这条支线的作者：哪里不成立、在哪一步、看到了什么。',
  ].join('\n')
}
