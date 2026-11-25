/** Everything the team's runtime says to the agents. Each text is read by an agent while it works. */

import type { Branch, BranchSubmission, Line, TeamOptions } from './types.ts'
import { show } from './activity.ts'

/** Marks a message as coming from the runtime, not from another agent and not from the owner. */
export const SYSTEM_TAG = '【系统】'

export const fromPeer = (from: string, toAll: boolean): string => `【${from} 对${toAll ? '所有人' : '你'}说】`

/** Standing text in each agent's system prompt. */
export function charter(id: string, parent?: string, limits?: Pick<TeamOptions, 'waitMaxMinutes' | 'maxSamples' | 'maxPlaytestPlayers'>): string {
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
    ...(parent ? [] : ['- team_fork 分出一个分身去写一条支线：分身带着你到此刻为止的全部记忆，从那一刻起是一个独立的成员，专门把这条支线写完；你接着做自己的事。']),
    '- player_reaction 让一个什么背景都不知道的小模型扮演玩家，用来得到不受你自己想法影响的玩家反应。',
    '- team_playtest 请玩家真的把游戏玩一遍，玩的是你此刻的世界。想知道"玩起来是什么样"时用它；只想看一段文字的反应用 player_reaction。',
    '- subagent、send_message、list_agents 这几个工具管的是你自己派出去的子智能体，和队伍成员无关：在那里你叫 lead，队伍成员不会出现在里面。找队伍成员只用 team_ 开头的工具。',
    '',
    '没有人守在旁边回答问题或批准操作。拿不准的事和队伍里的成员商量，或者自己定下来并记进 records/。',
    '',
    '平时你结束一轮之后，过一会儿会被再次叫起。接下来要用的东西还在别人手上、手里也没有别的事可做时，用 team_wait 等它，不要结束这一轮去等。',
    ...(parent ? [
      '',
      '如果你用 team_playtest 请玩家试玩，先看完这次所有玩家的反馈，处理其中需要修改的地方，再用 team_rest 送验。送验后会另派玩家验收你的支线。',
      `你是 ${parent} 的分身，负责写完一条支线。写完后用 team_rest 把它交出来：会有人只凭你写的入口，按玩家的走法把这条支线实际走一遍。走得完、是一段完整的事、够丰富，就算写完，之后你停下休息，不会再被定时叫起；这条支线以后有问题时会有人直接来找你。没过会把意见交给你，改完再交。这条支线的去向是“以后影响主线”或“直接通向结局”时，要用 team_tell 和管主线那一段的成员说好怎么接。这条支线要拓展世界观或地图时，先用 team_tell 和其他成员商量。`,
    ] : []),
    ...(limits ? ['', `team_wait 最多等 ${limits.waitMaxMinutes} 分钟；player_reaction 一次最多问 ${limits.maxSamples} 次；team_playtest 一次最多派 ${limits.maxPlaytestPlayers} 位玩家。`] : []),
  ].join('\n')
}

export function opening(id: string, ids: readonly string[]): string {
  const others = ids.filter(other => other !== id)
  return `${SYSTEM_TAG}队伍刚刚启动。你是 ${id}，另外还有 ${others.join('、')}，你们同时开始，都还没有分工。先读工作目录里的 DIRECTION.md。`
}

export function peerOpening(id: string, inviter: string, brief: string): string {
  return `${SYSTEM_TAG}你是 ${id}，${inviter} 邀请你作为同级成员加入队伍。先读 DIRECTION.md，用 team_list 看看现有分工。下面是 ${inviter} 给你的创作方向，有需要可以用 team_tell 找它商量。\n\n${brief}`
}

export const PEER_TEXT = {
  forbidden: '只有正式成员可以邀请同级成员。',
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

export const branchWake = (issues: string) => `${SYSTEM_TAG}你写的那条支线有几处要处理，见下。处理完再用 team_rest 交出来。\n\n${issues}`

export function forkOpening(id: string, parent: string, task: string): string {
  return `${SYSTEM_TAG}你是刚从 ${parent} 分出来的分身，编号是 ${id}。到刚才那一刻为止的全部经历是你和 ${parent} 共有的；从现在起你们是两个独立的成员，${parent} 会继续它手上的事，你不用替它做，也不用向它汇报。你负责把下面这条支线写完：\n\n${task}`
}

export function forkNotice(id: string, parent: string, task: string): string {
  const brief = task.replace(/\s+/g, ' ')
  return `${SYSTEM_TAG}${parent} 分出了一个分身 ${id}，去写一条支线：${brief.length > 300 ? brief.slice(0, 300) + '…' : brief}`
}

export const branchLabel = (parent: string, branch: Branch) => `${parent} 的分身｜支线 ${branch.id}：${branch.brief.replace(/\s+/g, ' ')}`
export const restingLabel = '在休息'
export const restPendingLabel = '等人走一遍支线'
export const branchTellReceipt = (id: string, queued: boolean) => `${id}（${queued ? '等有空位会被叫起' : '已送到'}）`
export const listRow = (id: string, isSelf: boolean, state: string, branch: string | undefined, doing: string) =>
  `- ${id}${isSelf ? '（你）' : ''}｜${state}｜${branch ? branch + '｜' : ''}${doing ? `当前：${doing}` : '还没有可说的进展'}`
export const forkStarted = (id: string) => `分身 ${id} 已经开始写支线。你接着做自己的事。`
export const restFailed = (notes: string) => `走了一遍，还不行。意见如下，改完再用 team_rest 交出来。\n\n${notes}`
export const restRecovered = (result: string) => `${SYSTEM_TAG}${result}`

export const BRANCH_TEXT = {
  forkForbidden: '分身不能再分身。',
  forkEmpty: '没有写给分身的话，没有分。写清楚它接下来负责什么。',
  forkFull: '现在同时在做事的成员已经满了，没有分。等有人停下再分。',
  forkFailed: '分身没有成功。',
  forkInterrupted: '这次没有分身，接着做时可以再试。',
  onlyFork: '只有分身能把支线交出来。',
  playtestBeforeRest: '支线还未送验。请先看完你派出的试玩反馈，处理需要修改的地方，然后再用 team_rest 送验。',
  unavailable: '现在不能用这个工具，稍后再试。',
  invalidSubmission: '写明入口、去向、涉及的对象和四项分类（长度、走法、分段方式、收场后的回响）。以后影响主线或直接通向结局的支线，还要写清影响或结局。',
  submitted: '交上去了，这一轮到这里结束。没过会把意见发给你。',
  resubmit: '这次提交没有走完。接着做时，请用 team_rest 再交一次。',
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
  list: '列出队伍里现在的所有成员：编号、当前在做什么、是否在休息；分身还会列出是谁分出来的、在写哪条支线。',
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
  fork: '分出一个分身去写一条支线。分身带着你到此刻为止的全部记忆，从这一刻起是一个独立的成员，专门负责把这条支线写完；你继续做自己的事。想到一条值得写的支线、而自己手上还有别的事时用。',
  forkBrief: '这条支线是什么：大致的起因、会牵扯到谁和哪些地方、打算怎么收场、是哪一种去向。分身和你有同样的记忆，不用重复背景，写清楚这条支线本身。',
  createPeer: '邀请一个和你同级的正式成员，从空白会话开始，长期负责一个创作方向。新成员和你共享工作目录，也能邀请同事和派分身。你可以继续手上的创作。',
  peerBrief: '写给新成员的第一条消息。它从空白会话读到这份简报，请说明它可以从哪件事写起，给出理解这件事所需的背景和相关文件。',
  rest: '这条支线写完了，把它交出来并停下休息。交出后会有人只凭你在这里写的入口，按玩家的走法把这条支线实际走一遍，看三件事：走不走得完；是不是一段完整的事（有起因、有经过、有它自己的收场）；够不够丰富。交出后这一轮就结束。没过会把意见发给你，改完再交；过了你就停下休息，不再被定时叫起，这条支线以后有问题会有人直接找你。',
  restEntry: '玩家怎么碰上这条支线：在哪儿、对谁或对什么做什么。写到一个没看过你工作的人照着能走进去。',
  restDestination: '这条支线的去向：独立（结束了什么都不影响）、以后影响主线（当下结束，留下的东西以后影响主线或结局）、直接通向结局（走到头游戏结束）。',
  restImpact: '去向不是“独立”时必填：影响落在主线的哪一处、怎么看得出来；或者通向哪个结局。',
  restInvolves: '这条支线涉及的地方、人物和东西，写名字。',
  restLength: '按 story/支线的长度与形式.md 填代表走法：小事件、短支线、标准支线或长支线。长短明显不同的走法分开写。',
  restRoute: '单线到底、分岔后汇合或分岔后各自收场。可组合，简述在哪处分开或汇合。',
  restPacing: '一次处理完、连续多段或间隔多段。分段时说明下一段怎么开始。',
  restAftermath: '当场收束、日后有回响、改变别的路或引出续篇。举一个已实现的后果，说明玩家不介入或走开会怎样。',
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
    '用审查台玩：用 branch_bench 运行它，args 填命令和参数；用法用 branch_bench_help 看，读“审查员”一节。开局：`bench start --world ../world`。每屏直接显示各选项的结果，用 `do <编号>` 选择动作或判定结果，用 `go`、`find` 赶路。',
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
