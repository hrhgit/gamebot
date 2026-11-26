/*
 * 维护成员协作规则、开场与唤醒提示、工具说明和支线验收与故障通知。
 */

import type { BranchIssue, BranchSubmission, BranchVerdict, Line, TeamOptions } from './types.ts'
import { show } from './activity.ts'

/** Marks a message as coming from the runtime, not from another agent and not from the owner. */
export const SYSTEM_TAG = '【系统】'

const sharedFilesRule = '新块可以直接写，往共用设定和共用文件里加自己的条目也一样。改或删别人的条目，或改别人的块的行为，先用 team_tell 告知相关成员，说了就可以接着做。有异议再谈，谈不拢用 team_dispute。'
const sharedFilesReminder = '共用设定和共用文件不归某一个人，别人往里加自己的条目不用经你同意。'

export const withSharedFilesReminder = (text: string) =>
  text.endsWith(sharedFilesReminder) ? text : `${text}\n${SYSTEM_TAG}${sharedFilesReminder}`

export const fromPeer = (from: string, toAll: boolean): string => `【${from} 对${toAll ? '所有人' : '你'}说】`

/** Standing text in each agent's system prompt. */
export function charter(id: string, limits?: Pick<TeamOptions, 'waitMaxMinutes' | 'maxSamples' | 'maxPlaytestPlayers'>): string {
  return [
    '# 你所在的队伍',
    '',
    `你是 ${id}，一个由几个对等的智能体组成的队伍里的一员。你们在同一个工作目录里工作，要做的事和手上的材料写在工作目录的 DIRECTION.md 里。`,
    '',
    '创作分工由成员商量。引擎、接口、共用检查和跨多人逻辑的问题，用 team_tell 发给 maintainer。它不审批创作。',
    ...(id === 'maintainer' ? ['你是维护者。直接在世界目录维护引擎、接口、基础检查和共用检查工具，处理跨多人的逻辑问题。人物和支线内容交给作者。改完用 team_tell 告诉全队改了什么。没有待办就结束这一轮。'] : []),
    '',
    '- team_list 看队伍里现在有谁、各自在做什么；team_look 看某一个成员的工作摘要和它最近的动静。',
    '- team_tell 直接对别的成员说话。对方正在工作时，你的话会插到它的下一步之前；对方停着时会把它叫起来。',
    `- 别的成员对你说的话，以“【a2 对你说】”或“【a2 对所有人说】”这样的标记开头。以“${SYSTEM_TAG}”开头的是运行环境的通知。没有标记的用户消息来自这个项目的主人。`,
    `- 当前内容写 records/outlines/${id}.json，改了就覆盖。共用设定看 records/story.json。改块前用 team_links 查相关块。决定只记理由和取代哪条，走不通的路只记教训。`,
    `- ${sharedFilesRule}可引用 records/rulings.md 的判例编号。`,
    ...(id === 'maintainer' ? [] : ['- team_wait 停下来等别人回话：这一轮保持运行，有人回话时返回消息。']),
    '- 样板通过前合做引擎和样板。通过后可用 team_create_peer 邀请同级成员。',
    '- 只交付可从命令行玩的世界。用 team_check 跑检查，team_playtest 走公开接口。',
    '- 用 team_submit_branch 附入口 startId、实走到收场的 proofId 和大纲 blockId。实走可由队友完成，证据写实际试玩人。样板退回时帮作者改，由作者重交。',
    '- player_reaction 让一个什么背景都不知道的小模型扮演玩家，用来得到不受你自己想法影响的玩家反应。',
    '- team_playtest 请审读者检查当前快照，可指定范围。查看单段文字的直观反应可用 player_reaction。',
    '- subagent、send_message、list_agents 这几个工具管的是你自己派出去的子智能体，和队伍成员无关：在那里你叫 lead，队伍成员不会出现在里面。找队伍成员只用 team_ 开头的工具。',
    '',
    '没有人守在旁边回答问题或批准操作。拿不准的事和队伍里的成员商量，或者自己定下来并记进 records/。',
    '',
    id === 'maintainer' ? '手头没有具体事项就结束这一轮。收到点名消息或分派的问题时会被叫醒。'
      : '休眠后收到点名会醒；想接着创作可用 team_resume。等别人回话可用 team_wait。',
    '提交支线前处理自己发起的试玩反馈。',
    ...(limits ? ['', `${id === 'maintainer' ? '' : `team_wait 最多等 ${limits.waitMaxMinutes} 分钟；`}player_reaction 一次最多问 ${limits.maxSamples} 次；team_playtest 一次最多派 ${limits.maxPlaytestPlayers} 位玩家。`] : []),
  ].join('\n')
}

export function opening(id: string, ids: readonly string[], samplePending = true): string {
  const others = ids.filter(other => other !== id)
  return `${SYSTEM_TAG}队伍刚刚启动。你是 ${id}，另外还有 ${others.join('、')}。先读 DIRECTION.md。${samplePending
    ? '全队一起做引擎骨架和同一个样板。一起试玩、提问题、补内容。样板要有一位主要人物和一件按时间推进的事。通过后再铺开。' : ''}`
}

export function peerOpening(id: string, inviter: string, brief: string, character?: string): string {
  return newcomerOpening(id) + `\n${inviter} 邀请你加入。${character ? `人物线索：${character}。` : ''}${brief ? `\n背景和线索：${brief}` : ''}`
}

export function newcomerOpening(id: string): string {
  return `${SYSTEM_TAG}你是同级成员 ${id}。这个世界已经有人写了一阵，看看哪里缺东西，挑你想补的地方。共用设定在 records/story.json，大纲在 records/outlines/，关系可用 team_links 查，检查用 team_check 或 checks/kit/。大纲的“还缺什么”、还没人写的块和 records/reviews/ 里说单薄的地方都是线索。判断或反驳可引用 records/rulings.md 的编号。想找人一起做可以用 team_create_peer。\n${sharedFilesRule}`
}

export const PEER_TEXT = {
  samplePending: '第一条样板还没通过验收。请先和队友把这个样板做完，再邀请新成员。',
  full: '当前工作名额已满，等有空位后可以再邀请。',
  interrupted: '这次邀请已中断，恢复创作后可以再试。',
  failed: '创建同级成员失败，请查看队伍日志。',
  joined: (id: string) => `同级成员 ${id} 已加入队伍。可以用 team_tell 联系它。`,
}

export function resumed(id?: string): string {
  return `${SYSTEM_TAG}队伍重新开始运转了。大纲在 records/outlines/${id ? id + '.json' : ''}，共用设定在 records/story.json。${sharedFilesReminder}`
}
export const afterCompaction = () => SYSTEM_TAG + '大纲在 records/outlines/，共用设定在 records/story.json。'

export const maintainerOpening = () =>
  SYSTEM_TAG + '先读 DIRECTION.md，和最初成员一起搭好引擎骨架、接口和检查工具。用 team_list 找协作成员。'

export const branchContentErrorNotice = (id: string, error: string) =>
  `${SYSTEM_TAG}支线 ${id} 的世界内容有错，验收未开始、未计数。改好后用 team_submit_branch 按原编号重交。\n${error}`

export function branchResult(id: string, attempt: number, verdict?: BranchVerdict, pending: BranchIssue[] = []): string {
  const retry = `用 team_submit_branch 带 branchId: "${id}" 再交。`
  if (!verdict) return `${SYSTEM_TAG}支线 ${id} · 验收未完成，本次未确认走完且未计数。可${retry}`
  const label = `${SYSTEM_TAG}支线 ${id} · 第 ${attempt} 次试玩`
  if (verdict.routesFailed) return `${SYSTEM_TAG}支线 ${id} · 复验起点无法重放，本次未计数。\n${verdict.notes}\n${retry}`
  const issues = verdict.issues?.filter(row => !row.pending).map(row => `- ${row.id} ${row.kind === 'hard' ? '硬伤' : '意见'}${row.kind === 'hard' && row.required ? '（必须改）' : ''}：${row.text}`).join('\n')
  const backlog = pending.length ? '\n岔路待修\n' + pending.map(row => `- ${row.pendingId ?? row.id} ${row.contentId ?? ''} ${row.text}（${row.verification ?? '未核实'}）`).join('\n') : ''
  if (verdict.pass) return `${label}${verdict.ruling === 'trim' ? '缩小范围后通过' : '通过'}。${verdict.ruling ? '\n' + verdict.notes : ''}${issues ? '\n' + issues : ''}${backlog}`
  const responses = verdict.issues?.some(row => row.kind === 'hard' && row.required) ? '旧走法能到现场时，复验者要逐条确认。可用 responses 给替代起点或说明异议。' : ''
  return `${label}未通过。改完后${retry}${responses}\n\n${verdict.notes}${issues ? '\n' + issues : ''}${backlog}`
}

export const listRow = (id: string, isSelf: boolean, state: string, character: string | undefined, doing: string) =>
  `- ${id}${isSelf ? '（你）' : ''}｜${state}｜${character ? '负责人物：' + character + '｜' : ''}${doing ? `当前：${doing}` : '还没有可说的进展'}`

export const BRANCH_TEXT = {
  samplePending: (id: string) => `样板 ${id} 通过前只收这一条。帮作者改，由作者用原编号重交。`,
  playtestBeforeSubmit: '支线还未送验。请先看完你派出的试玩反馈，处理问题后再用 team_submit_branch 送验。',
  unavailable: '现在不能用这个工具，稍后再试。',
  invalidSubmission: '写明题名、入口、有效的 startId、去向、涉及对象和四项分类。影响主线或通向结局的支线，还要写明影响或结局。',
  notOwned: '找不到你提交过的这个支线编号。请核对 records/branches.md。',
  pending: (id: string) => `支线 ${id} 已在等候或验收中。收到结论后可以再交。`,
  submitted: (id: string) => `支线 ${id} 已提交。验收结果会发给你，可以继续做别的事。`,
}

export const BRANCH_DESTINATIONS = ['独立', '以后影响主线', '直接通向结局'] as const

export function nudge(): string {
  return `${SYSTEM_TAG}你停下来有一会儿了。可以接着做，大纲在 records/outlines/，共用设定在 records/story.json。`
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
  submitBranch: '附入口、实走到收场的证据和大纲块，提交一个冲突。独立审读者自由验收。',
  branchId: '修改后再交时填原支线编号，例如 b1。首次提交留空。',
  branchTitle: '支线题名。',
  branchEntry: '玩家怎么碰上这条支线：在哪儿、对谁或对什么做什么。写到一个没看过你工作的人照着能走进去。',
  branchDestination: '这条支线的去向：独立（结束了什么都不影响）、以后影响主线（当下结束，留下的东西以后影响主线或结局）、直接通向结局（走到头游戏结束）。',
  branchImpact: '去向不是“独立”时必填：影响落在主线的哪一处、怎么看得出来；或者通向哪个结局。',
  branchInvolves: '写涉及的地方、人物和物件。一条线只写一个冲突到收场，最多两三位主要人物；主线整段请拆开。',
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
  playtest: '请几位审读者检查当前世界的只读快照。他们可读内容、搜索或运行公开走法，报告完成后会发给你。',
  playtestFocus: '想让他们试什么、看什么，一两句。可以空着，空着就是从头玩。',
  playtestPlayers: '几位玩家，默认 1，上限写在队伍说明里。各玩各的，互相看不到。',
  playtestStarted: (n: number, sequence: number): string => `已派出 ${n} 位玩家（试玩 ${sequence}）。报告好了会送到你这里。`,
  playtestPending: '上一次试玩还没回来。',
  playtestExhausted: '这一小时的试玩已经用完了。',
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

const issueFormat = '用 player_finish 交 walkable、complete、rich 和正文 text。通过须附 observation，JSON 含你实际走过的 route 和观察 text。硬伤填 JSON：text、故障前 route、action（choice，可附 outcome）、expected、observed。route 用 seed 或 startId 加 actions。只报实际遇到的问题。'

export function branchReviewerPrompt(branch: BranchSubmission): string {
  const entry = branch.entry.replace(/[。；\s]+$/, '')
  return [
    '判断支线是否走得通、有完整收场、选择是否有不同后果。样板、标准和长支线须有两个由不同选择造成的收场，并有选择改变后续选项。',
    `入口：${entry}。涉及：${branch.involves}。去向：${branch.destination}。${branch.impact ? `主线影响或结局：${branch.impact}。` : ''}`,
    issueFormat,
    '可引用 records/rulings.md 的判例编号。',
    '可用 team_tell 和作者或维护者交流。用 revise 交 {id,kind,evidence}（撤回／意见／待修），坚持则用 insist 送单条裁定。',
  ].join('\n')
}

export const branchRecheck = (branch: BranchSubmission, _history: unknown) => [
  branchReviewerPrompt(branch),
  '旧问题和作者回应在背景文件。旧走法仍能到现场的逐条判断；已解决在 resolved 填“旧编号 当前现场观察”，仍在则在 hard 附旧 id 和证据。走不到且无新证据的记未核实。',
].join('\n')

export const branchArbitration = (history: unknown) => [
  '这条线已退回三次。只读全部试玩结论和回应，按证据裁定。硬伤是没入口、走不通、没收场或选择毫无后果。其他意见留给作者。',
  '仍有硬伤时判 hard。作者明确异议的旧硬伤，按证据接受理由时将其编号写入 resolved。',
  '用 player_finish 交 ruling（pass、trim、hard）和 text。resolved 每项填“旧编号 当前观察”。新增硬伤填问题、故障前走法、动作、预期和实际观察。',
  JSON.stringify(history),
].join('\n')
