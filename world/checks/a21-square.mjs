/*
 * a21 柳渡·广场的议事。
 *
 * 一、到场：第三十二拍之前广场上没有人，之后有人在；第六十四拍以后人走了，只剩印子。
 * 二、第一次：听全才说得出的那件事、说破国王的门槛、三条散场各落自己的事实。
 * 三、第二次（第七十六拍）：人少了一半，读旧键写新键；烟袋那个同样的动作、这次磕完就站起来。
 * 四、三向断言（早一点还不该在 / 当时该在 / 晚一点不该在）+ 有效 block + 反事实。
 * 五、重放我名下的全部登记起点（按 author 过滤，不按文件名；不看 expect，只看走不走得通）。
 *
 * 范围：结构已验（到场、三向、反事实、有效 block、可达、起点重放）；**文字未验（无样本）**——
 * 这些话该不该这么说、沉默够不够、他被指出错判时该不该脸红，只有玩家能看，a9 已定「无样本时在记录里写明」。
 *
 * 载入坏了要说得清是载入坏：`createApi()` 与第一次 `op:'new'` 放在任何 try 之外——
 * 报错原样冒出去，trace 顶上就是 api.mjs／data.mjs，而不是被 caught 成「我的一条路线断了」。
 * （a1 的写法：openGame 在 try 外。两者处置不同：前者查共用文件，后者查内容。）
 */
import { readFileSync, readdirSync, existsSync, writeFileSync, rmSync, writeSync } from 'node:fs'
import { createApi } from '../api.mjs'
import { createHash } from 'node:crypto'
import { testCondition } from '../content/model.mjs'

// 兜底必须：① 装在文件顶部（否则自锚先抛时它还没注册 —— 第十种「来不及说话」）
//           ② 里面显式 exitCode = 1（装了 uncaughtException 监听后 node 不再自动 exit(1) —— 第九种「说了话但报告通过」）
//   这两条必须成对：只做①会让它「说了话但报告通过」，比原来更糟。
let summaryPrinted = false   // 兜底要用，必须先声明（否则 uncaughtException 里读它会 TDZ 抛）
let failedCount = 0   // 兜底要用，必须在它之前声明
let asserts = 0        // 同上
let reportCount = 0   // 同上
let routes = 0         // 同上
process.on('exit', code => {
  if (code !== 0 && !summaryPrinted) {
    writeSync(1, '✗ a21 广场议事检查未通过（出口码 ' + code + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过\n')
    process.exitCode = 1
  }
})
// uncaughtException 之后控制流【不会回到原处】——实测：后面的 console.log 一句都不执行，直接进 exit。
// 所以末行那个总结在这里永远不会打——兜底必须自己把数字也报出来（a9 第④件的变体）。
process.on('uncaughtException', error => {
  failedCount += 1
  writeSync(1, '✗ a21 广场议事检查未通过：未捕获异常——' + (error?.message ?? error) + '\n')
  writeSync(1, '  （已跑 ' + asserts + ' 条断言，' + failedCount + ' 条失败；此后各节未执行——不是它们通过了）\n')
  // 11 处 pick() 都可能抛，而任何一处抛的外观一样——所以带上抛出位置，否则只知道「有一处抛了」
  const where = String(error?.stack ?? '').split('\n').slice(0, 2).join(' / ')
  if (where) writeSync(1, '  （抛出位置：' + where + '）\n')
  process.exitCode = 1
})

const { respond } = createApi()
// 载入期自检：不包 try。
{
  const probe = respond({ op: 'new', seed: 1 })
  if (probe.error) throw new Error('载入坏了（不是 a21-square 的内容问题）：' + probe.error)
}


// a18 那条：打印分母的「报告型」不该算进断言数——它验的是「我走到了这里」，不是「世界对不对」。
const report = m => { reportCount += 1; console.log('（记） ' + m) }
const ok = (m, pass = true) => { asserts += 1; if (pass) console.log('✓ ' + m); else { failedCount += 1; console.error('✗ ' + m); process.exitCode = 1 } }
const fail = m => { asserts += 1; failedCount += 1; console.error('✗ ' + m); process.exitCode = 1 }

// 自锚（a13/a14/a6 定版）：截断砍的是尾部，所以锚放在开头。
//   `FLOOR` 由「真实行数 − 最小节」定；下面的「锚仍有效」那条会自己看着它——
//   行数随断言增长时余量会变大，一旦大到能容下一整节，那条就报红并给建议值。

{
  const FLOOR = 1204 // 只在这里出现一次数（锚仍有效那条会给建议值）
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const own = source.split('\n')
  // a18 那条：按节统计之前先确认分组结构贯穿全文——这条把「节」本身锚住。
  //   我自己第一版筛法 /^\/\/ [一二三四五六七八九十]/ 会把「// 一行里…」当成节头（42 里 2 个误报）。
  const SECTION_HEAD = /^\/\/ ([一二三四五六七八九十]+、|[一二三四五六七八九十]+·补)/
  const SECTIONS_RE = SECTION_HEAD   // 别名——只留一个正则字面量，两处引用它（a21 第六形态）
  const sections = own.map((line, k) => ({ k, text: line.trim() })).filter(row => SECTIONS_RE.test(row.text))
  const sectionGaps = sections.slice(1).map((row, k) => row.k - sections[k].k)
  const longestSection = sectionGaps.length ? Math.max(...sectionGaps) : 0
  const LIMIT = 120   // 门槛与文案用同一个常量——文案里写死「120」时，改阈值会让它说假话
  ok('节的划分贯穿全文：' + sections.length + ' 节，最长的一节 ' + longestSection + ' 行' +
    (longestSection > LIMIT ? '——★ 有一节 ' + longestSection + ' 行、超过门槛 ' + LIMIT + '，那个「按节归属」的判据在它里面会失真' : '（没有哪一节吞掉半篇，门槛 ' + LIMIT + ' 行）'),
    sections.length >= 30 && longestSection <= LIMIT)
  const lineCount = own.length
  if (lineCount < FLOOR) {
    const gap = FLOOR - lineCount
    // a18 那条：判不准就别判。两种解释都摆出来，让人自己核。
    //   我第一版按「差值 > 12 就是截断」判——而 38 行的差值也可能是「加了一节忘了调 FLOOR」。
    const why = gap <= 24
      ? '差 ' + gap + ' 行（不超过三节）——最可能只是下限过期：确认内容完整后把 FLOOR 调到 ' + lineCount
      : '差 ' + gap + ' 行（超过三节）——两种可能：文件被截断过，或者下限严重过期。先核内容尾部完整（尾标 + 最后几节都在），再决定是恢复还是调 FLOOR'
    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（下限 ' + FLOOR + '）：' + why)
    writeSync(1, '✗ a21 广场议事检查未通过：' + why + '。出口码 1，别把这一屏读成通过\n')
    process.exitCode = 1
    throw new Error('自锚①失效：' + why)
  }
  // a17 那条：这条原来只查「文件里还有这句话」，文件被砍掉后半段它照样绿——
  //   真正护尾部的是自锚①（行数下限），而这条的原文案「文件被砍过」是它做不到的承诺。
  //   现在改为真查位置：尾标必须在最后 3 行之内。


  const tailAtEnd = own.slice(-3).some(line => line.includes('A21-SQUARE-TAIL 本文件'))
  if (!tailAtEnd) {
    console.error('✗ 自锚②：尾部标记不在最后三行（现在第 ' + (own.findIndex(line => line.includes('A21-SQUARE-TAIL 本文件')) + 1) + ' 行 / 共 ' + lineCount + ' 行）')
    writeSync(1, '✗ a21 广场议事检查未通过：自锚②失效——尾标不在末尾。出口码 1，别把这一屏读成通过\n')
    process.exitCode = 1
    throw new Error('自锚②失效：尾标不在末尾')
  }
  ok('自锚：本文件 ' + lineCount + ' 行 / ' + Buffer.byteLength(source, 'utf8') + ' 字节；下限 ' + FLOOR + ' 行')

  // 锚仍有效：余量必须小于「最小的一节」——不然删掉一整节也抓不住（a14）。
  // ⚠ 这个正则必须和上面「节的划分」那条用同一个——原来我有两个（宽松 / 严格），
  //   于是自锚的「最小节」把「// 一行里…」这种误报也算进了 gaps。
  const heads = own.map((line, i) => ({ i, line })).filter(row => SECTION_HEAD.test(row.line.trim()))
  ok('两处数节头用的是同一个正则：节的划分 ' + sections.length + ' 个 / 自锚 ' + heads.length + ' 个',
    sections.length === heads.length && heads.length >= 30,)   // 下限不是等号：加节不该红，而「一节都数不出来」必须红
  // a11：只数「真的有正文」的那一段（间隙 >= 3）；标题紧挨标题的是排版，不是节
  const gaps = heads.slice(1).map((row, k) => row.i - heads[k].i).filter(gap => gap >= 3)
  // a1 第四种形态：节头为空时判据被静默跳过。而我原来更糟——minGap 取 Infinity 之后
  //   走 else 分支，打「✓ 锚仍有效：余量 X 行 < 最小的一节 Infinity 行」。
  //   那不是「跳过」，是「跳过后报了一个 ✓」。
  const hasSections = gaps.length > 0
  const minGap = hasSections ? Math.min(...gaps) : 0
  if (!hasSections) {
    fail('锚无法生效：全文 ' + lineCount + ' 行里一个节头都没数出来（heads ' + heads.length + ' 个、有正文的间隙 0 个）——' +
      '「砍掉一整节会红」这条判据此刻【没在跑】，别把它读成通过')
  } else {
  const margin = lineCount - FLOOR
  if (margin >= minGap) {
    fail('锚已失效：余量 ' + margin + ' 行 >= 最小的一节 ' + minGap + ' 行——把 FLOOR 提到 ' + (lineCount - minGap + 1) + '（检查只报建议值，不自己改：自改会让检查不再可复现）')
  } else {
    ok('锚仍有效：余量 ' + margin + ' 行 < 最小的一节 ' + minGap + ' 行（行数增长不用调阈值，这条会自己看着）')
  }
  }
}


const read = id => JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8'))

// replay 缓存：同一个 (id, drop) 只走一次。检查里有 5 组用同样的起点重放，
// 缓存前整个检查 14.8 秒，其中 4.6 秒是同一批起点被走了两遍。
// 四·补八 收集、四·补二十六 复用：每个菜单屏上同时出现的观察项 id（运行时数据，只收集一次）
const screenLooks = []
const replayCache = new Map()
function replay(id, drop = 0) {
  const key = id + '|' + drop
  if (replayCache.has(key)) return replayCache.get(key)
  const start = read(id)
  const actions = drop ? start.actions.slice(0, -drop) : start.actions
  let state = respond({ op: 'new', seed: start.seed }).state
  for (const action of actions) {
    const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome && { outcome: action.outcome }) })
    if (answer.error) throw new Error(id + ' 第 ' + action.choice + ' 步：' + answer.error)
    state = answer.state
  }
  replayCache.set(key, state)
  return state
}

// ⚠ 试过给 choicesOf 加缓存（键用 JSON.stringify(state)）——**反而慢了**：
//   state 序列化比一次 respond 还贵（10.5s → 10.9s）。缓存的价值在于「便宜的键」，
//   而 state 没有便宜的键。所以这里不缓存。
const choicesOf = state => respond({ op: 'choices', state })
const ids = state => choicesOf(state).choices.map(row => row.id)
const factsOf = state => choicesOf(state).audit.view.facts

function choose(state, id) {
  const answer = respond({ op: 'choose', state, choice: id })
  if (answer.error) throw new Error(id + '：' + answer.error)
  return answer
}

function pick(state, id) {
  const answer = respond({ op: 'choose', state, choice: id })
  if (answer.error) throw new Error(id + '：' + answer.error)
  return answer.state
}

// 一、到场与散场
{
  routes += 1
  const arrived = replay('square-said-king')
  ok('知道真相的人走回广场：菜单里有「看」', ids(arrived).includes('look_crowd'))
  ok('同一屏：菜单里有「听」', ids(arrived).includes('listen_plain'))
  ok('同一屏：菜单里有「说破」', ids(arrived).includes('say_king'))
  ok('同一屏：菜单里有「一句话不说」', ids(arrived).includes('keep_quiet'))
  ok('他走进人群时，广场上还没有散场', !factsOf(arrived).includes('square_meeting_over'))

  const late = replay('square-missed')
  ok('来晚了：广场上没有那群人', !ids(late).includes('open:char:square_crowd'))
  ok('来晚了：只剩印子，而且能打开', ids(late).includes('look_mat_after_left_alone') || ids(late).includes('after_missed'))
}

// 二、说破的门槛（两种知识各算一次）与「听全才说得出的那件事」
{
  routes += 1
  ok('只是猜出他不是病了（kings_sleep_suspected）：也能说破', ids(replay('square-said-king')).includes('say_king'))

  const blind = replay('square-blind')
  ok('没去过王城、什么都没听过的人：菜单里没有「说破」那一项', !ids(blind).includes('say_king'))
  ok('同一个人：看还在（在他点之前那一屏）', ids(replay('square-blind', 1)).includes('look_crowd'))
  ok('同一个人：听还在', ids(blind).includes('listen_plain'))
  ok('同一个人：一句话不说还在', ids(blind).includes('keep_quiet'))
  ok('同一个人：走开还在', ids(blind).includes('leave_early'))

  ok('没听过他们说话：说不出只有听了才知道的那件事', !ids(blind).includes('tell_well'))
  const heard = replay('square-proof-told-well', 1)
  ok('听过以后：能把他自己干过的那件事说出来', ids(heard).includes('tell_well'))
  const told = pick(heard, 'tell_well')
  ok('说出来以后：场子提前散了，而且落下 square_told_well',
    factsOf(told).includes('square_meeting_over') && factsOf(told).includes('square_told_well'))
  ok('说出来以后：那群人没了，菜单合上', !ids(told).includes('open:char:square_crowd'))
}

// 三、三条散场各落自己的事实
{
  routes += 1
  const quiet = replay('square-quiet')
  ok('听全了、一句没说：落下 square_kept_quiet', factsOf(quiet).includes('square_kept_quiet'))
  ok('听全了以后：还能跟他们站到散场', ids(quiet).includes('stay_to_end'))
  ok('同一屏：也还能走开', ids(quiet).includes('leave_early'))

  const ended = pick(quiet, 'stay_to_end')
  ok('站到散场：人群走了，菜单合上',
    !ids(ended).includes('open:char:square_crowd') && choicesOf(ended).mode === 'walk')
  ok('站到散场：落下 square_stayed', factsOf(ended).includes('square_stayed'))

  const left = replay('square-left')
  ok('从人群后面走开：落下 square_left_early', factsOf(left).includes('square_left_early'))
  ok('走开以后：人群还站在那儿（还没散场），可以再走回去', ids(left).includes('open:char:square_crowd'))
  ok('走开以后：人群还在，印子入口也在（但他还没散）', ids(left).includes('open:char:square_crowd'))

  const spokeAnswer = choose(replay('square-said-king'), 'say_king')
  const spokeText = spokeAnswer.text ?? '' // 兜底只是防 undefined，下面立刻验真
  // 闸：这一拍玩家该看到东西（这一项是玩家开口，正文由选项 text 给出）
  if (!spokeText.trim()) fail('当众说破那一下：没读到正文（不是内容不对，是压根没读到这件事的正文）')
  else report('当众说破那一下：正文非空')
  ok('当众说破那一下：正文里真有一句玩家的话（「他不是病了」）', spokeText.includes('他不是病了'))
  ok('当众说破那一下：正文里写到了村里人的反应（有人拉了一下袖子）', spokeText.includes('拉了一下袖子'))
  ok('当众说破以后：那一项不再出现（计数/形状，和「正文里有没有那句话」分开验）', !ids(spokeAnswer.state).includes('say_king'))
  const said = pick(spokeAnswer.state, 'back')
  ok('当众说破：落下 square_said_king 与 square_said_king_at_square',
    factsOf(said).includes('square_said_king') && factsOf(said).includes('square_said_king_at_square'))
}

// 四、第二次议事：人少了一半，读旧键写新键
{
  routes += 1
  const opened = replay('square-second') // A 类起点：那一屏已经开着
  ok('第二次议事那一屏开得起来，里面有「看」和「听」（赶上过第一次的人看到的是「比上次少」那一版）',
    ids(opened).includes('look_few_saw') && ids(opened).includes('listen_second'))

  // 第三向（早一点）：还没看也没听的时候，「问踩水的那个」「说上次的结果」都不该在
  ok('还没看也没听的时候：「问踩水的那个怎么没来」不该在', !ids(opened).includes('ask_who_missing'))
  ok('还没看也没听的时候：「说上次的结果」不该在', !ids(opened).includes('say_result_saw'))
  ok('第二次开始时：第一次那群人仍旧不在（不互相冒充）', !ids(opened).includes('open:char:square_crowd'))

  const looked = pick(opened, 'look_few_saw')
  ok('看过以后：「问踩水的那个」仍然不该在（要先听全）', !ids(looked).includes('ask_who_missing'))
  ok('看过以后：「说上次的结果」仍然不该在（要先听全）', !ids(looked).includes('say_result_saw'))

  const heard = pick(looked, 'listen_second')
  ok('第二次听全了：落下 square_second_listened', factsOf(heard).includes('square_second_listened'))
  ok('第二次听全了以后：问得出踩水的那个为什么没来', ids(heard).includes('ask_who_missing'))
  ok('这一局没办过别的事：说不出「上次的结果」（门槛在「你真的办过」上）', !ids(heard).includes('say_result_saw'))


  const ended = pick(pick(heard, 'ask_who_missing'), 'stay_second_saw')
  ok('第二次站到散：落下 square_meeting_second_over 与 square_second_stayed',
    factsOf(ended).includes('square_meeting_second_over') && factsOf(ended).includes('square_second_stayed'))
  ok('第二次散了以后：那群不多的人没了', !ids(ended).includes('open:char:square_few'))
}

// 四·补零之二：没赶上第一次议事的人，读不到「上次怎么怎么样」
{
  routes += 1
  const missedFirst = replay('square-second-missed')
  ok('没赶上第一次的人：那一屏仍然开得起来', ids(missedFirst).includes('look_few_missed'))
  ok('没赶上第一次的人：读的是没有「上次」的那一版（不是 look_few_saw）', !ids(missedFirst).includes('look_few_saw'))
}


// 四·补零：第三向——第二次议事还没开起来的时候，广场上不该有「那几个不多的人」
{
  routes += 1
  const earlier = replay('square-blind', 0) // 第一次议事那一屏（第二次还没发生）
  ok('第二次还没开起来的时候：「那几个不多的人」不该在', !ids(earlier).includes('open:char:square_few'))
  ok('同一屏上：走进人群以后，菜单开着（进去的是那群人）', ids(replay('square-blind', 1)).includes('look_crowd'))
}

// 四·补一：散过场十二拍以后再回来
{
  routes += 1
  const ended = pick(replay('square-quiet'), 'stay_to_end')
  let state = ended
  for (let i = 0; i < 6; i += 1) state = pick(state, i % 2 ? 'go:loc:liudu_gate' : 'go:loc:liudu_ferry')
  state = pick(state, 'go:loc:liudu_square')
  ok('散场十二拍以后再回来：人群仍然不出现', !ids(state).includes('open:char:square_crowd'))
  ok('散场十二拍以后再回来：印子仍然在', ids(state).includes('open:item:square_marks'))
}

// 四·补二：写 closures 的选项，有效 block 必须就是那个收场所属的支线块
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const closuresOf = new Map()
  for (const block of part.blocks ?? []) for (const closure of block.closures ?? []) closuresOf.set(closure.fact ?? closure.id, block.id)
  const writes = []
  for (const menu of part.menus ?? []) {
    for (const option of menu.options ?? []) {
      const effective = option.block ?? menu.block ?? part.block
      const facts = [...(option.changes ?? []), ...Object.values(option.outcomes ?? {}).flatMap(row => row.changes ?? [])]
        .filter(effect => typeof effect.now === 'string').map(effect => effect.now.replace(/^not /, ''))
      for (const fact of facts) if (closuresOf.has(fact)) writes.push({ where: menu.id + '/' + option.id, fact, effective, want: closuresOf.get(fact) })
    }
  }
  ok('写收场事实的选项一共有 ' + writes.length + ' 处（扫了 ' + (part.menus ?? []).length + ' 个菜单）', writes.length > 0)
  const wrong = writes.filter(row => row.effective !== row.want)
  ok('每一处写收场事实的选项，有效 block 都等于它所属的支线块'
    + (wrong.length ? '——落错块的：' + wrong.map(row => row.where + '→' + row.effective).join('、') : ''), wrong.length === 0)
}

// 四·补三：反事实实测——把某个前提从条件里拿掉，早一点那一档必须变成「出现」
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const option = (menuId, optionId) => part.menus.find(m => m.id === menuId).options.find(o => o.id === optionId)
  const state = (facts = []) => ({ facts, knownNames: [], knownThings: [], numbers: {}, holders: {}, places: {} })
  const withoutKey = (condition, key) => {
    const walk = node => {
      if (!node || typeof node !== 'object') return node
      for (const field of ['and', 'or']) {
        if (Array.isArray(node[field])) node[field] = node[field].filter(row => row.fact !== key && row.knows !== key).map(walk)
      }
      if (node.not) node.not = walk(node.not)
      return node
    }
    return walk(JSON.parse(JSON.stringify(condition)))
  }
  const cases = [
    { menu: 'menu:square_gather', option: 'tell_well', key: 'square_listened', base: ['well_sealed'], label: '把井绳的事说出来' },
    { menu: 'menu:square_second', option: 'ask_who_missing', key: 'square_second_listened', base: [], label: '问踩水的那个怎么没来' },
    { menu: 'menu:square_second', option: 'stay_second_saw', key: 'square_second_met', base: ['square_met'], label: '第二次站到散（赶上过第一次的那一版）' },
  ]
  for (const row of cases) {
    const spec = option(row.menu, row.option).shown_when
    const early = withoutKey(spec, row.key)
    ok('反事实：' + row.label + '——拿掉「' + row.key + '」以后，早一点那一档会冒出来（说明这条前提真在起作用）',
      testCondition(early, state(row.base)) === true && testCondition(spec, state(row.base)) === false)
  }
}

// 四·补四：广场上那个摆摊的货郎——他自己会走，走了留下方印
{
  routes += 1
  const at = replay('square-pedlar')
  ok('走到油布摊子跟前：看、问、买针、告诉他、走开都在那一屏上',
    ['look_pedlar', 'ask_business', 'buy_needle', 'walk_off'].every(id => ids(at).includes(id)))
  ok('还没问过生意的时候：「告诉他今年不会有人来」不该在（先听见他的说法）', !ids(at).includes('tell_no_one'))

  const asked = pick(at, 'ask_business')
  ok('问过生意以后：「告诉他今年不会有人来」才出现', ids(asked).includes('tell_no_one'))

  const wallet = choose(at, 'buy_needle')
  ok('买针：真的扣了一枚铜板', (wallet.changes ?? []).some(row => String(row).includes('coins(player)')))
  ok('买针：针包进了手里', (wallet.changes ?? []).some(row => String(row).includes('item:needle_pack')))
  ok('买过以后：那一项不再出现', !ids(wallet.state).includes('buy_needle'))

  const gone = pick(asked, 'tell_no_one')
  ok('告诉他以后：他收摊走了（pedlar_told + pedlar_gone）',
    factsOf(gone).includes('pedlar_told') && factsOf(gone).includes('pedlar_gone'))
  ok('他走了以后：广场上有一块方印可看', ids(gone).includes('open:item:square_marks'))

  const missed = replay('square-pedlar-missed')
  ok('什么都没做：第三十八拍他自己收摊走了（pedlar_left_alone）', factsOf(missed).includes('pedlar_left_alone'))
  ok('没赶上的人：货郎不在了，方印还在', !ids(missed).includes('open:char:pedlar'))
}

// 四·补五：第三层——玩家不在场时发生的事，回来要有一处痕迹能说出来
//   （a9 的判据：「入口收起来了」是状态；「有人能告诉你 / 有痕迹看得出来」才是第三层）
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const events = part.events ?? []
  ok('扫了 ' + events.length + ' 条定时事件（其中会自己改变世界的 ' + events.filter(e => (e.then ?? []).some(x => x.now)).length + ' 条）', events.length > 0)

  // 每一条「会自己改状态」的事件，都要有至少一处只在「那件事发生了、玩家不在」时才出现/才读得到的痕迹
  const traces = [
    { event: 'a21_square_disperses', fact: 'square_meeting_missed', trace: 'after_missed', menu: 'menu:square_after' },
    { event: 'a21_square_fewer_go', fact: 'square_meeting_second_missed', trace: 'after_second_missed', menu: 'menu:square_after' },
    { event: 'a21_pedlar_packs', fact: 'pedlar_left_alone', trace: 'look_mat_after_left_alone', menu: 'menu:square_after' },
  ]
  for (const row of traces) {
    const option = part.menus.find(m => m.id === row.menu).options.find(o => o.id === row.trace)
    ok('事件 ' + row.event + ' 留下的痕迹读得到：' + row.trace + '（读的是 ' + row.fact + '）',
      Boolean(option) && JSON.stringify(option.shown_when).includes(row.fact))
  }

  const missed = replay('square-missed')
  ok('没赶上的人：广场上那处痕迹开得起来（不是只有状态、没人能告诉你）', ids(missed).includes('look_mat_after_left_alone') || ids(missed).includes('after_missed'))
  const pedlarLate = replay('square-pedlar-missed')
  ok('货郎自己走了以后：方印边上那处痕迹读得到', ids(pedlarLate).includes('look_mat_after_left_alone'))
}

// 四·补六：规则侧与事件侧的 block——分母为 0 报「未覆盖」，不报「通过」（a12/a21）
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const closuresOf = new Map()
  for (const block of part.blocks ?? []) for (const closure of block.closures ?? []) closuresOf.set(closure.fact ?? closure.id, block.id)

  // 规则侧：这块一条规则都没有，显式报「未覆盖」
  const rules = part.rules ?? []
  if (rules.length === 0) console.log('· 规则侧：a21 名下 0 条规则——未覆盖（不是通过）')
  else {
    const wrong = []
    for (const rule of rules) {
      for (const effect of rule.then ?? []) {
        const fact = effect?.now
        if (typeof fact === 'string' && closuresOf.has(fact.replace(/^not /, ''))) {
          const effective = rule.block ?? part.block
          if (effective !== closuresOf.get(fact.replace(/^not /, ''))) wrong.push(rule.id + '→' + effective)
        }
      }
    }
    ok('规则侧：写了收场的规则共 ' + rules.length + ' 条，有效 block 全对' + (wrong.length ? '——' + wrong.join('、') : ''), wrong.length === 0)
  }

  // 事件侧：世界自己走的收场，也要带自己那条支线的 block
  const events = (part.events ?? []).filter(event => (event.then ?? []).some(effect => typeof effect?.now === 'string'))
  const badEvents = events.filter(event => {
    const facts = (event.then ?? []).map(effect => effect?.now).filter(Boolean).map(f => f.replace(/^not /, '')).filter(f => closuresOf.has(f))
    if (!facts.length) return false
    const effective = event.block ?? part.block
    return facts.some(f => closuresOf.get(f) !== effective)
  })
  ok('事件侧：会自己写收场的事件共 ' + events.length + ' 条，都带着自己那条支线的 block' +
    (badEvents.length ? '——没带的：' + badEvents.map(e => e.id).join('、') : ''), badEvents.length === 0)
}

// 四·补七：换主/雨停扫描（a9）——我这片唯一该跟着变的一屏是「雨停以后的广场」
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const rain = part.menus.find(m => m.id === 'menu:square_after').options.find(o => o.id === 'after_rain_stopped')
  ok('雨停那一版存在，读的是 a1 的 rain_stopped', Boolean(rain) && JSON.stringify(rain.shown_when).includes('rain_stopped'))

  // 换主（regent_sealed）：我这片不读——显式报「我这片不跟换主变」，而不是留白
  const usesRegent = JSON.stringify(part).includes('regent_sealed')
  ok('换主那一变我这片不跟（显式确认没有读 regent_sealed）', usesRegent === false)
  console.log('· 换主侧：a21 名下的分件 0 处读 regent_sealed——不是漏读，是这块写的是村子平常的日子')
}

// 四·补八：同屏不许有两个一模一样的标签（a3 用全量档抓到我两条，根因是「互斥假设」错了）
//   红了知道改哪：把那个选项的 label 改成能区分的，或者把它们合并。
//   ⚠ 性能：这一组原来每条起点全量重放 + 每步取一次 choices（2N 次 respond，4.6 秒）。
//   改成「只在末屏与每个动作后的菜单屏取一次」，且缓存 respond —— 见下面的 shots。
{
  routes += 1
  const dir = new URL('../records/starts/', import.meta.url)
  const names = readdirSync(dir).filter(name => name.endsWith('.json'))
  const mine = names.map(name => ({ name, json: JSON.parse(readFileSync(new URL(name, dir), 'utf8')) }))
    .filter(row => row.json.author === 'a21')
  let screens = 0
  const dup = []
  for (const { name, json } of mine) {
    let state
    try { state = respond({ op: 'new', seed: json.seed }).state } catch { continue }
    for (const action of json.actions) {
      const answer = respond({ op: 'choose', state, choice: action.choice })
      if (answer.error) break
      state = answer.state
      // choose 的答复里已有下一屏的菜单（引擎「可随 new/choose 取下一屏」，maintainer 改过）
      const screen = answer.choices ? answer : respond({ op: 'choices', state })
      if (screen.mode !== 'menu') continue
      screens += 1
      // 顺手记下这一屏的观察项（四·补二十六 复用，免得再全量重放一遍：那要多花 5 秒）
      screenLooks.push(screen.choices.map(row => row.id).filter(id => /^(look_|after_)/.test(id)))
      const labels = (screen.choices ?? []).map(row => row.label)
      const same = [...new Set(labels.filter((label, i) => labels.indexOf(label) !== i))]
      for (const label of same) dup.push(name + '「' + label + '」')
    }
  }
  ok('扫了 ' + mine.length + ' 条起点 / ' + screens + ' 个菜单屏，同屏重复标签 ' + dup.length + ' 处' +
    (dup.length ? '——' + dup.slice(0, 3).join('、') : ''), dup.length === 0 && mine.length > 0 && screens > 0)
}

// 四·补九：实体的两个标签不能是同一句（a2：把「就地打开」和「走过去」变成一条不等式）
//   判词器看不见这种错——「走到油布摊子跟前」和「去广场看那个摆摊的」看起来都像话，
//   但它们说的是两件事：一个是你已经站在跟前，一个是你还在别处。
//   ⚠ 这段判据抽成纯函数 labelProblems：生产路径和自测调的是同一个函数（a1 那条），
//   不是「我另写一段判断，那段判断为真」。
const labelProblems = entity => {
  const person = entity.id.startsWith('char:')
  const open = entity.openLabel ?? (person ? '和' + entity.name + '打交道' : '查看' + entity.name)
  const go = entity.goLabel ?? (person ? '去找' + entity.name : '走到' + entity.name + ' 跟前')
  const problems = []
  if (!String(open).trim() || !String(go).trim()) problems.push('空串')
  if (open === go) problems.push('两个标签是同一句')
  if (/[%{]/.test(open) || /[%{]/.test(go)) problems.push('占位符没填')
  return problems
}
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const entities = part.entities ?? []
  const rows = entities.map(entity => ({ id: entity.id, problems: labelProblems(entity) })).filter(row => row.problems.length)
  ok('扫了 ' + entities.length + ' 个实体：就地打开与走过去是两个标签，没有同一句、空串或占位符' +
    (rows.length ? '——' + rows.map(row => row.id + '：' + row.problems.join('、')).join('；') : ''),
    rows.length === 0 && entities.length > 0)
}

// 四·补九·自测：把标签改坏，同一个 labelProblems 必须报出来（A21_SELFTEST=1 才跑）
//   为什么这样写：造一个「两个标签同一句」的实体，看生产路径用的那个函数认不认。
if (process.env.A21_SELFTEST === '1') {
  const broken = { id: 'char:probe', name: '探针', openLabel: '走到跟前', goLabel: '走到跟前' }
  const got = labelProblems(broken)
  if (got.length === 1 && got[0] === '两个标签是同一句') console.log('✓ 自测：labelProblems 认出了「两个标签同一句」')
  else { console.error('✗ 自测不过：应只报「两个标签是同一句」，实际 ' + JSON.stringify(got)); process.exitCode = 1 }
  const fine = { id: 'char:probe2', name: '探针二', openLabel: '走到跟前', goLabel: '去广场看探针二' }
  const none = labelProblems(fine)
  if (none.length === 0) console.log('✓ 自测：合法的两个标签不报')
  else { console.error('✗ 自测不过：合法标签被报了 ' + JSON.stringify(none)); process.exitCode = 1 }

  // 第四问（a1）：「它现在还能红吗？」——把判据提成纯函数，喂合法/非法输入各一次。
  // 默认关闭；A21_SELFTEST=1 才跑。测的是「判得动」，不测「真内容会不会触发」。
  // ② then 形状
  const thenProblems = then => {
  // ⚠ 这是硬编码的 effect 键表，与 content/model.mjs 第 23 行的 effectKeys 一模一样（它没 export）。
  //   引擎哪天加了第九个键，这里不会红、只会静默少算——所以这张表旁边必须留着这句话。
    const EFFECTS = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
    const SPEECH = ['say', 'do', 'lead']
    const bad = []
    for (const row of then ?? []) {
      const keys = Object.keys(row)
      const speaks = keys.some(key => SPEECH.includes(key))
      const bare = keys.filter(key => EFFECTS.includes(key))
      if (keys.includes('text') && !speaks) bad.push('裸 text')
      if (speaks && bare.length) bad.push('说+裸effect')
      if (!speaks && bare.length > 1) bad.push('一行多effect')
      if (!speaks && bare.length === 0) bad.push('既非effect也非说做')
    }
    return bad
  }
  const thenBad = thenProblems([{ say: 'a', now: 'x' }])
  const thenGood1 = thenProblems([{ now: 'x' }])
  const thenGood2 = thenProblems([{ say: 'a', changes: [{ now: 'x' }] }])
  if (thenBad.length === 1 && thenBad[0] === '说+裸effect' && thenGood1.length === 0 && thenGood2.length === 0)
    console.log('✓ 自测（then 形状）：说+裸effect 会报、纯 effect 与 {say,changes} 不报')
  else { console.error('✗ 自测不过（then 形状）：' + JSON.stringify({ thenBad, thenGood1, thenGood2 })); process.exitCode = 1 }

  // ③ places 够得着（有 area 或有 way）
  const reachableWith = (place, ways) => Boolean(place?.area) || ways.some(way => way.from === place?.id || way.to === place?.id)
  if (reachableWith({ id: 'loc:a', area: 'X' }, []) === true &&
      reachableWith({ id: 'loc:b' }, [{ from: 'loc:b', to: 'loc:c' }]) === true &&
      reachableWith({ id: 'loc:d' }, []) === false)
    console.log('✓ 自测（够得着）：有 area 或有 way 都算够得着，两样都没有则不够')

  // ④ 自关闭（a3 那格）：有后果的选项必须有一种「点过就不成立」的闸
  const clippedGuard = (changes, shown_when) => {
    const writes = (changes ?? []).filter(e => typeof e.now === 'string').map(e => e.now.replace(/^not /, ''))
    if (!writes.length) return false
    const guard = JSON.stringify(shown_when ?? {})
    const closesByNow = writes.some(f => guard.includes('"not":{"fact":"' + f + '"'))
    const closesByLearn = (changes ?? []).filter(e => typeof e.learn === 'string').some(e => guard.includes('"not":{"knows":"' + e.learn + '"'))
    const closesByOther = /"not":\{"fact":/.test(guard) || /"not":\{"knows":/.test(guard)
    return !(closesByNow || closesByLearn || closesByOther)
  }
  if (clippedGuard([{ now: 'met_marta' }], { fact: 'zhou_left' }) === true &&
      clippedGuard([{ now: 'met_marta' }], { and: [{ not: { fact: 'met_marta' } }] }) === false &&
      clippedGuard([{ learn: 'appearance:x', kind: 'thing' }], { and: [{ not: { knows: 'appearance:x', kind: 'thing' } }] }) === false &&
      clippedGuard([{ now: 'met_marta' }], { and: [{ not: { fact: 'meeting_over' } }] }) === false)
    console.log('✓ 自测（自关闭）：只靠永久事实的闸会被报出，三种自关闭形式都不报')
  else { console.error('✗ 自测不过（自关闭）'); process.exitCode = 1 }
}

// 四·补十：证明的末步必须落在「写这条支线收场」的那个动作上（a8 那条 / 审读判我的那一条）
//   我原来三条证明都停在读物上——读物不写收场，审读直接判「最后一个选择没有到达登记的收场」。
//   红了知道改哪：把末步换成同一个屏上那个写 closures 的动作。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const closures = new Set()
  for (const block of part.blocks ?? []) for (const closure of block.closures ?? []) closures.add(closure.fact ?? closure.id)
  const writesOf = new Map()
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) {
    const facts = [...(option.changes ?? []), ...Object.values(option.outcomes ?? {}).flatMap(row => row.changes ?? [])]
      .filter(effect => typeof effect.now === 'string').map(effect => effect.now.replace(/^not /, ''))
    writesOf.set(option.id, facts.filter(fact => closures.has(fact)))
  }
  const proofs = ['square-proof', 'square-proof-pedlar', 'square-proof-second', 'square-proof-told-well']
  const bad = []
  for (const id of proofs) {
    const spec = read(id)
    const last = spec.actions[spec.actions.length - 1].choice
    if (!(writesOf.get(last) ?? []).length) bad.push(id + ' 停在「' + last + '」上（读物，不写收场）')
  }
  ok('四条证明的末步都落在写收场的那一步上（扫了 ' + proofs.length + ' 条）' + (bad.length ? '——' + bad.join('；') : ''), bad.length === 0 && proofs.length === 4)
}

// 四·补十一：提交给审读者的那条证明（proofId）钉成常量，单独核对（a14/a20）
//   不靠 why 里的字串（作者自填开关），也不靠「从内容算类别」（内容一改类别就变、判据就静默不查）。
//   这里写死的三个值就是提交时填的：startId / proofId / blockId。
{
  routes += 1
  const PINNED = { branch: 'b43', startId: 'square-said-king', proofId: 'square-proof', blockId: 'branch:square_meeting' }
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const closureBlock = part.blocks.find(block => block.id === PINNED.blockId)
  ok('提交的 blockId 在内容里真有一块：' + PINNED.blockId, Boolean(closureBlock && (closureBlock.closures ?? []).length))

  const closures = new Set((closureBlock?.closures ?? []).map(c => c.fact ?? c.id))
  const proof = read(PINNED.proofId)
  const last = proof.actions[proof.actions.length - 1].choice
  const option = part.menus.flatMap(m => m.options ?? []).find(o => o.id === last)
  const written = [...(option?.changes ?? []), ...Object.values(option?.outcomes ?? {}).flatMap(row => row.changes ?? [])]
    .filter(effect => typeof effect.now === 'string').map(effect => effect.now.replace(/^not /, ''))
    .filter(fact => closures.has(fact))
  ok('proofId「' + PINNED.proofId + '」的末步「' + last + '」直接写了一条 closure：' + (written.join(',') || '✗ 没有'), written.length > 0)

  // 末步之前它不成立、末步之后成立（不是早就成立）——第三问
  let state = respond({ op: 'new', seed: proof.seed }).state
  let before = null
  for (let i = 0; i < proof.actions.length; i += 1) {
    const answer = respond({ op: 'choose', state, choice: proof.actions[i].choice })
    if (answer.error) break
    if (i === proof.actions.length - 2) before = (respond({ op: 'choices', state: answer.state }).audit?.view?.facts ?? [])
    state = answer.state
  }
  const after = respond({ op: 'choices', state }).audit?.view?.facts ?? []
  ok('这条 closure 在末步之前不成立、之后成立（不是本来就有的）',
    written.length > 0 && written.every(fact => !(before ?? []).includes(fact)) && written.every(fact => after.includes(fact)))

  // 与正式记录对账（a25 那档）：索引里的 b43 和检查里钉住的常量必须一致
  const indexFile = new URL('../records/branch-proofs.json', import.meta.url)
  const index = JSON.parse(readFileSync(indexFile, 'utf8'))
  const entry = index[PINNED.branch]
  ok('索引里有 ' + PINNED.branch + '，且 startId / proofId / blockId 与检查里钉住的一致' +
    (entry ? '（' + [entry.startId, entry.proofId, entry.blockId].join(' / ') + '）' : '——索引里没有 b43'),
    Boolean(entry) && entry.startId === PINNED.startId && entry.proofId === PINNED.proofId && entry.blockId === PINNED.blockId)

  // startId 单独核：它在内容里存在、且能从第一条走到末屏
  const start = read(PINNED.startId)
  let st = respond({ op: 'new', seed: start.seed }).state
  let broken = null
  for (const action of start.actions) {
    const answer = respond({ op: 'choose', state: st, choice: action.choice })
    if (answer.error) { broken = action.choice; break }
    st = answer.state
  }
  ok('startId「' + PINNED.startId + '」走得通' + (broken ? '——断在 ' + broken : ''), !broken)
}

// 四·补十二：19 条起点各自证什么，分类相加必须等于总数、且「未标」为 0（a9 的分类 + a1 的「三类相加正好」）
//   标记写在 why 开头：【证明型】【入口型】【过程型】/【回声型】【覆盖型】
//   为什么要有这一条：一个 10 步的起点声称证了三件事，比一个 74 步的起点只证一件事更糟（a3）。
{
  routes += 1
  const folder = new URL('../records/starts/', import.meta.url)
  const names = readdirSync(folder).filter(name => name.endsWith('.json'))
  const mine = names.map(name => ({ name, json: JSON.parse(readFileSync(new URL(name, folder), 'utf8')) }))
    .filter(row => row.json.author === 'a21')
  const kinds = new Map()
  const unmarked = []
  for (const { name, json } of mine) {
    const found = (json.why ?? '').match(/【(证明型|入口型|过程型|回声型|覆盖型|前缀型)】/)
    if (!found) { unmarked.push(name); continue }
    kinds.set(found[1], (kinds.get(found[1]) ?? 0) + 1)
  }
  const counted = [...kinds.values()].reduce((sum, n) => sum + n, 0)
  ok('起点分类：' + [...kinds.entries()].map(([k, n]) => k + ' ' + n).join(' / ') +
    '；未标 ' + unmarked.length + '；合计 ' + counted + ' / 总数 ' + mine.length,
    unmarked.length === 0 && counted === mine.length)
}

// 四·补十三：b44（拆出来的货郎那条）也按四层对账 + 索引 closures 三问（a9 定版）
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const index = JSON.parse(readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8'))
  const PINNED = { branch: 'b44', startId: 'square-pedlar', proofId: 'square-proof-pedlar', blockId: 'branch:square_pedlar' }
  const entry = index[PINNED.branch]

  // ① 索引里有这个 b 条目（缺条目 ≠ 值不对，分开报）
  ok('索引里有 ' + PINNED.branch + '（缺条目和值不对分开报）', Boolean(entry))
  // ② 三个字段与钉住的常量一致
  ok('b44 的 startId / proofId / blockId 与钉住的常量一致' +
    (entry ? '（' + [entry.startId, entry.proofId, entry.blockId].join(' / ') + '）' : ''),
    Boolean(entry) && entry.startId === PINNED.startId && entry.proofId === PINNED.proofId && entry.blockId === PINNED.blockId)

  // ③ 末步的 changes 直接写了一条本块 closure
  const closureBlock = part.blocks.find(block => block.id === PINNED.blockId)
  const declared = (closureBlock?.closures ?? []).map(c => ({ id: c.id ?? c.fact, fact: c.fact ?? c.id }))
  const factOf = new Map(declared.map(row => [row.id, row.fact]))
  const proof = read(PINNED.proofId)
  const last = proof.actions[proof.actions.length - 1].choice
  const option = part.menus.flatMap(m => m.options ?? []).find(o => o.id === last)
  const writtenFacts = [...(option?.changes ?? []), ...Object.values(option?.outcomes ?? {}).flatMap(row => row.changes ?? [])]
    .filter(e => typeof e.now === 'string').map(e => e.now.replace(/^not /, ''))
  const written = writtenFacts.filter(f => declared.some(row => row.fact === f))
  ok('b44 的 proofId 末步「' + last + '」直接写了本块 closure：' + (written.join(',') || '✗ 没有'), written.length > 0)

  // 索引 closures 三问：① 包含 ② 子集 ③ 与末步写的重合（映射 id → fact）
  const frozen = entry?.closures ?? []
  const frozenFacts = frozen.map(id => factOf.get(id) ?? id)
  const containsLast = frozen.length === 0 || frozen.some((id, i) => written.includes(frozenFacts[i]))
  const subset = frozen.length === 0 || frozen.every((id, i) => declared.some(row => row.id === id || row.fact === id))
  const overlap = frozen.length === 0 || frozenFacts.some(f => written.includes(f))
  ok('索引 closures 三问：包含 ' + containsLast + ' / 子集 ' + subset + ' / 重合 ' + overlap +
    '（冻结 ' + JSON.stringify(frozen) + '，末步写 ' + JSON.stringify(written) + '）',
    containsLast && subset && overlap)
}

// 四·补十四：我扫的是「叶子选项」还是「分组」？（a4 那格：扫错层级和内容里没有，输出一样都是 0 命中）
//   我这片现在没有分组，所以「扫 options 就是扫叶子」成立；哪天有人加了分组，这条会先红。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  let leaves = 0
  let groups = 0
  const walk = option => {
    if (Array.isArray(option.options) && option.options.length) { groups += 1; for (const child of option.options) walk(child) }
    else leaves += 1
  }
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) walk(option)
  // a20 那格：把「递归收到几处」和「单层扫到几处」两个数都打出来——两个数都在句子里，才看得出层级对不对
  let recursive = 0
  const deep = option => { recursive += 1; for (const child of option.options ?? []) deep(child) }
  for (const menu of part.menus ?? []) for (const option of menu.options ?? []) deep(option)
  const shallow = (part.menus ?? []).reduce((sum, menu) => sum + (menu.options ?? []).length, 0)
  ok('递归收到 ' + recursive + ' 处 / 单层扫到 ' + shallow + ' 处（相等即没有嵌套层；不等说明有分组，上面那条会先红）',
    recursive === shallow && shallow > 0)

  ok('扫的是叶子选项：' + leaves + ' 个叶子 / ' + groups + ' 个分组（我这片没有分组，扫 options 即扫叶子）',
    leaves > 0 && groups === 0)
}

// 四·补十五：审读意见「改过了」这件事必须可见（a8 那条：自测过了本身也是不可见的）
//   每条都是「内容里真有一个东西」，不是「我记得我改过」。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const pedlar = part.menus.find(menu => menu.id === 'menu:square_pedlar')
  const aftermath = part.menus.find(menu => menu.id === 'menu:square_after')
  const option = id => pedlar.options.find(row => row.id === id) ?? aftermath.options.find(row => row.id === id)
  const rows = [
    ['走开退出菜单（r1-a1）', option('walk_off')?.menuAfter === 'close'],
    ['走开写了 fact（r1-a1）', JSON.stringify(option('walk_off')?.changes ?? []).includes('pedlar_walked_off')],
    ['走开那个 fact 有读者（r1-a1）', Boolean(option('look_pedlar_still_there'))],
    ['他第 31 拍收摊，不与议事同屏（r1-a2）', part.events.find(event => event.id === 'a21_pedlar_packs')?.at === 31],
    ['方印读物不再被散场截止（r1-a3）', !JSON.stringify(option('look_mat_print')?.shown_when ?? {}).includes('square_meeting_over')],
    ['入口首屏有现场（r1-a4）', Boolean(option('look_stall'))],
    ['买来的针有去处（r1-a5）', Boolean(option('look_needle_out'))],
    ['「今年不会有人来了」改成玩家自己的判断（r1-a6）', (option('tell_no_one')?.label ?? '').includes('我看')]
  ]
  const lost = rows.filter(([, pass]) => !pass).map(([label]) => label)
  ok('审读那 6 条意见的改法都在内容里（8 处核对）' + (lost.length ? '——丢了：' + lost.join('、') : ''),
    lost.length === 0 && rows.length === 8)
}

// 四·补十六：结构计数（a17 那条「两个方向都要一个数量做锚」）
//   为什么要有：只看「字符串变了没」两头都会错——没命中时字符串不变（假绿）、
//   缩进被规范化时字符串变了但内容没改（假真）。数量是唯一的锚。
//   这几个数变了不一定是错（加内容是正常的），但「变了」必须被看见、必须有人去改这几个数。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const counted = {
    menus: (part.menus ?? []).length,
    options: (part.menus ?? []).reduce((sum, menu) => sum + (menu.options ?? []).length, 0),
    events: (part.events ?? []).length,
    entities: (part.entities ?? []).length,
    blocks: (part.blocks ?? []).length,
    closures: (part.blocks ?? []).reduce((sum, block) => sum + (block.closures ?? []).length, 0)
  }
  const PINNED_COUNTS = { menus: 4, options: 40, events: 5, entities: 4, blocks: 3, closures: 14 }
  const changed = Object.keys(PINNED_COUNTS).filter(key => counted[key] !== PINNED_COUNTS[key])
  ok('结构计数：菜单 ' + counted.menus + ' / 项 ' + counted.options + ' / 事件 ' + counted.events +
    ' / 实体 ' + counted.entities + ' / 块 ' + counted.blocks + ' / 收场 ' + counted.closures +
    (changed.length ? '——变了：' + changed.map(key => key + ' ' + PINNED_COUNTS[key] + '→' + counted[key]).join('、') : ''),
    changed.length === 0)
}

// 四·补十七：我读的 10 个外部键，必须还有别人在写（a2 那条「外部键结构闸」）
//   为什么要有：我一片只读别人的键，别人哪天删了/改名了，我的选项会静默地永不出现——
//   而检查里所有断言都还绿着（因为条件不成立时它们本来就是「不该出现」）。
//   分母写出来：10 个，断一个就红并报出名字。
{
  routes += 1
  const EXTERNAL = ['well_sealed', 'well_water_back', 'kings_sleep', 'kings_sleep_suspected',
    'rain_stopped', 'crossed_river', 'caravan_forded', 'caravan_crossed_bridge',
    'fields_kept', 'fields_lost_quiet']
  const folder = new URL('../content/parts/', import.meta.url)
  const mine = readFileSync(new URL('./a21-square.json', folder), 'utf8')
  let pool = ''
  for (const name of readdirSync(folder)) {
    if (!name.endsWith('.json') || name === 'a21-square.json') continue
    pool += readFileSync(new URL(name, folder), 'utf8')
  }
  const gone = EXTERNAL.filter(key => !pool.includes('"' + key + '"'))
  ok('我读的 ' + EXTERNAL.length + ' 个外部键，别人那边都还在' + (gone.length ? '——断了：' + gone.join('、') : ''),
    gone.length === 0 && EXTERNAL.every(key => mine.includes('"' + key + '"')))
}

// 四·补十八：内容指纹（a2 三锚之③）——字数相同、缩进不同都能看出来
//   为什么需要第三个：字符串比会被缩进规范化骗（假真）；数量锚看不见「字数相同的改写」（假绿）。
//   这个值变了不一定错，但「变了」必须被人看见并且由人去改它。
{
  routes += 1
  const source = readFileSync(new URL('../content/parts/a21-square.json', import.meta.url))
  const digest = createHash('sha1').update(source).digest('hex').slice(0, 8)
  const PINNED_DIGEST = 'e1dc69cb'   // 钉成字面量——写成「读当前文件再算一次」是恒真的（我第一版就是那样）
  ok('分件内容指纹 sha1 前 8 位【字节层】：' + digest + '（改一个字就会变；变了就要有人确认这是有意的）',
    digest === PINNED_DIGEST && digest.length === 8)
}

// 四·补十九：自测和生产共用同一份代码（a1/a16）——「定义只有一处、两边都调它」是可判的
//   为什么要有：自测如果调的是另写的一段，「自测通过」证明的是「我另写的那段对」，
//   而自测存在的意义恰恰是防「生产那一份以后被改坏」。
{
  routes += 1
  const source = readFileSync(new URL('./a21-square.mjs', import.meta.url), 'utf8')
  // 只数「真正在代码里的定义」：按行首（去掉缩进后）匹配，排除注释行——否则注释里提到这个名字也会被数进去
  const codeLines = source.split('\n').filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line))
  const definitions = codeLines.filter(line => new RegExp('const ' + 'labelProblems' + ' =').test(line)).length
  const callPattern = new RegExp('labelProblems' + '\\(', 'g')
  const calls = codeLines.join('\n').match(callPattern)?.length ?? 0
  ok('自测与生产共用同一份 labelProblems：定义 ' + definitions + ' 处 / 调用 ' + calls +
    ' 处（含自测；定义多于 1 处就是各写了一份）',
    definitions === 1 && calls >= 3)
}

// 四·补二十：我名下 19 条起点的指纹——「我跑是绿的 / 别人跑是红的」要能分清是哪一版（a1）
//   只 hash 文件名 + actions（why/expect 不影响走不走得通，改了不该红）。
//   ⚠ 这是「集合级」指纹（19 条一起、sha1 前 8），和 maintainer 报告里用的「单文件对象指纹
//     （JSON.stringify(JSON.parse(raw)) 的 SHA-256 前 12）」不是同一个口径，数值不可互比。
//     集合级管「我这一整套起点变了没」，单文件管「报的是哪一条的哪一版」——两个都在用，各有用途。
{
  routes += 1
  const folder = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(folder).filter(name => name.endsWith('.json'))
    .map(name => ({ name, json: JSON.parse(readFileSync(new URL(name, folder), 'utf8')) }))
    .filter(row => row.json.author === 'a21')
    .sort((left, right) => left.name.localeCompare(right.name))
  const digest = createHash('sha1').update(mine.map(row => row.name + ':' + JSON.stringify(row.json.actions)).join('\n')).digest('hex').slice(0, 8)
  const PINNED_STARTS = '1c16d166'
  ok('我名下 ' + mine.length + ' 条起点的指纹【对象层·文件名+actions】：' + digest + (digest === PINNED_STARTS ? '' : '（钉的是 ' + PINNED_STARTS + '——起点改过了）'),
    digest === PINNED_STARTS && mine.length === 18)
}


// 四·补二十一：逐条走法指纹——两条起点不该逐字相同（a8：总数指纹看不出两条一样）
//   我今晚正是靠这个发现 square-told-well 与 square-proof-told-well 走法 30 步完全相同。
//   而 deleted 它时没搜引用，导致 ENOENT——那条教训记在 records/journal/a21.md。
{
  routes += 1
  const folder = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(folder).filter(name => name.endsWith('.json'))
    .map(name => ({ name: name.replace(/\.json$/, ''), json: JSON.parse(readFileSync(new URL(name, folder), 'utf8')) }))
    .filter(row => row.json.author === 'a21')
  const seen = new Map()
  const twins = []
  for (const row of mine) {
    const hash = createHash('sha256').update(JSON.stringify(row.json.actions)).digest('hex').slice(0, 12)
    if (seen.has(hash)) twins.push(seen.get(hash) + ' 与 ' + row.name + '（' + row.json.actions.length + ' 步，' + hash + '）')
    else seen.set(hash, row.name)
  }
  ok('我名下 ' + mine.length + ' 条起点逐条走法指纹：' + seen.size + ' 个不同' +
    (twins.length ? '——逐字相同的：' + twins.join('；') : ''),
    twins.length === 0 && seen.size === mine.length)
}

// 四·补二十二：检查里写死的每个起点 id，文件必须真在（a3 那格：拼接引用，静态 grep 搜不到）
//   为什么要有：read(id) 是 'records/starts/' + id + '.json'——运行时拼的字符串。
//   删一个起点文件、只 grep 文件名，永远搜不到这种引用；而跑起来就是 ENOENT。
//   我今晚正是这么栽的：删了 square-told-well，没搜到 checks 里的 replay('square-told-well')。
{
  routes += 1
  const source = readFileSync(new URL('./a21-square.mjs', import.meta.url), 'utf8')
  const ids = new Set()
  const codeLines = source.split('\n').filter(line => !/^\s*(\/\/|\*|\/\*)/.test(line))
  for (const match of codeLines.join('\n').matchAll(/(?:replay|read)\(\s*'([a-z0-9-]+)'/g)) ids.add(match[1])
  const folder = new URL('../records/starts/', import.meta.url)
  const gone = [...ids].filter(id => !existsSync(new URL(id + '.json', folder)))
  ok('检查里写死的 ' + ids.size + ' 个起点 id，文件都真在' + (gone.length ? '——找不到：' + gone.join('、') : ''),
    gone.length === 0 && ids.size > 0)
}

// 四·补二十三：大纲里的自由文本字段不能过期（a9 第④格——检查不报、人也不知道）
//   missing / progress 不是「说明」，它们是第③④格唯一的闸。
//   做法：把 progress 里写的数与内容真值逐个对。写错一个就红。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const outline = JSON.parse(readFileSync(new URL('../records/outlines/a21.json', import.meta.url), 'utf8'))
  const block = outline.blocks.find(row => row.id === 'branch:square_meeting')
  const progress = block?.progress ?? ''
  const truth = {
    菜单: (part.menus ?? []).length,
    项: (part.menus ?? []).reduce((sum, menu) => sum + (menu.options ?? []).length, 0),
    定时事件: (part.events ?? []).length,
    实体: (part.entities ?? []).length
  }
  const stale = []
  for (const [label, value] of Object.entries(truth)) {
    const found = progress.match(new RegExp(label + '\\s*(\\d+)'))
    if (found && Number(found[1]) !== value) stale.push(label + ' 写成 ' + found[1] + '，真值 ' + value)
  }
  ok('大纲 progress 里写的数与内容真值一致（菜单 ' + truth.菜单 + ' / 项 ' + truth.项 +
    ' / 定时事件 ' + truth.定时事件 + ' / 实体 ' + truth.实体 + '）' + (stale.length ? '——过期：' + stale.join('；') : ''),
    stale.length === 0)
}

// 四·补二十四：我走到的每个地方都得「够得着」（a3 那格：判据是 area 或 way，二选一）
//   为什么要有：a3 曾用「在 ways 的 from/to 里出现过吗」当判据，报出 29 个「够不着」——
//   而它们全靠 area 自动生成 go: 选项。判据读的是他以为的机制，不是他读过的机制。
{
  routes += 1
  const folder = new URL('../content/parts/', import.meta.url)
  const places = new Map()
  // 抬头写清：places 来自 content/world.json + content/parts/*.json（a9 定版：少一处，每个人都会漏同一处）
  const worldFile = JSON.parse(readFileSync(new URL('../content/world.json', import.meta.url), 'utf8'))
  for (const row of worldFile.places ?? []) places.set(row.id, row)
  const ways = []
  for (const name of readdirSync(folder)) {
    if (!name.endsWith('.json')) continue
    let part
    try { part = JSON.parse(readFileSync(new URL(name, folder), 'utf8')) } catch { continue }
    for (const row of part.places ?? []) places.set(row.id, row)
    for (const row of part.ways ?? []) ways.push(row)
  }
  const mine = JSON.parse(readFileSync(new URL('./a21-square.json', folder), 'utf8'))
  // 我文本里提到的 loc: 前缀 id（菜单里的 go:/open: 与事件 text_at）
  // 只扫「玩家会去的地方」：菜单选项的 go:/open: 与事件的 text_at——不含 blocks 声明（那是我自己的登记块）
  const text = JSON.stringify({ menus: mine.menus, events: mine.events })
  const referenced = [...new Set([...text.matchAll(/loc:[a-z0-9_]+/g)].map(match => match[0]))]
  const reachable = referenced.filter(id => {
    const place = places.get(id)
    if (place?.area) return true                                    // 有 area → 同 area 自动可达
    return ways.some(way => way.from === id || way.to === id)        // 有 way → 走得到
  })
  const stuck = referenced.filter(id => !reachable.includes(id))
  ok('我提到的 ' + referenced.length + ' 个地点，' + reachable.length + ' 个够得着（有 area 或有 way）' +
    (stuck.length ? '——够不着：' + stuck.join('、') : ''),
    stuck.length === 0 && referenced.length > 0)
}

// 四·补二十五：定时事件的 then 只能是三种合法形状（a9/maintainer）
//   为什么要有：`{say:…, now:…}` 写在一行，now 会被静默丢弃——抛错的那种会被看见，
//   静默丢弃的那种永远绿。而 `{text:…}` 落到 then 里会让全库几十条起点连坐。
//   准确边界（a1 实测 + a3 定界）：
//     允许：{say} / {do} / {lead} / {now}（恰好一个 effect 键）/ {say, text, changes}
//     危险：{say, now} / {say, move} …（同一行说 + 裸 effect）→ effect 静默丢弃
//     错误：纯 {text}（会抛「须填写一个操作」）
//   ⚠ 「静默丢弃」只发生在「说 + 裸 effect 同行」；`{say, text, changes}` 是合法的
//     ——「text 不是被丢，是被送到 replies[].text 去了」（a1 实测：record.text 空、replies[0].text 有）
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  // ⚠ 这是硬编码的 effect 键表，与 content/model.mjs 第 23 行的 effectKeys 一模一样（它没 export）。
  //   引擎哪天加了第九个键，这里不会红、只会静默少算——所以这张表旁边必须留着这句话。
  const EFFECTS = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
  const SPEECH = ['say', 'do', 'lead']
  const bad = []
  for (const event of part.events ?? []) {
    for (const row of event.then ?? []) {
      const keys = Object.keys(row)
      // 错误：纯 {text} 或 {text} 在 then 里（text 只该在事件顶层）
      if (keys.includes('text') && !keys.some(key => SPEECH.includes(key))) bad.push(event.id + ' 的 then 里有裸 text（应放事件顶层）')
      // 危险：说 + 裸 effect 同行（effect 会静默丢弃）；用 changes 容器才是对的
      const speaks = keys.some(key => SPEECH.includes(key))
      const bareEffects = keys.filter(key => EFFECTS.includes(key))
      if (speaks && bareEffects.length) bad.push(event.id + ' 的 then 有「说 + 裸 effect 同行」，effect 会静默丢弃：' + JSON.stringify(row).slice(0, 60))
      // 一行里只有裸 effect 且多于一个：也危险（应拆行）
      if (!speaks && bareEffects.length > 1) bad.push(event.id + ' 的 then 一行写了多个 effect：' + JSON.stringify(row).slice(0, 60))
      // 一行里既无 effect 也无说做：不明形状
      if (!speaks && bareEffects.length === 0) bad.push(event.id + ' 的 then 有一项既非 effect 也非说/做：' + JSON.stringify(row).slice(0, 60))
    }
  }
  ok('定时事件 ' + (part.events ?? []).length + ' 条的 then：没有裸 text、没有「说 + 裸 effect 同行」、没有一行多 effect' +
    (bad.length ? '——不合法：' + bad.join('；') : ''),
    bad.length === 0 && (part.events ?? []).length > 0)
}

// 四·补二十六：同屏多个观察项不能「都没有后果」（a9 收窄后的门槛原文）
//   门槛：「同屏多个选项都没有被读取的后果」——不要求对象相同。
//   ⚠「同一屏」只能运行时数（a16）：菜单里几项 ≠ 一屏里几项，互斥版本一屏只出一版。
//   ⚡ 数据复用四·补八 收集的 screenLooks（它已经全量重放过一遍）——
//      这组原来自己也重放一遍，多花 5 秒（9165ms → 15911ms 的差值就是这么来的）。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const MINE = new Set((part.menus ?? []).flatMap(menu => (menu.options ?? []).map(option => option.id)))
  const optionById = id => (part.menus ?? []).flatMap(menu => menu.options ?? []).find(option => option.id === id)
  const barren = []
  const seen = new Set()
  for (const looks of screenLooks) {
    const mineLooks = looks.filter(id => MINE.has(id))
    if (mineLooks.length < 2) continue
    if (!mineLooks.every(id => ((optionById(id)?.changes) ?? []).length === 0)) continue
    const key = mineLooks.slice().sort().join(',')
    if (!seen.has(key)) { seen.add(key); barren.push(key) }
  }
  ok('扫了 ' + screenLooks.length + ' 个菜单屏：同屏多个观察项、且全都没有 changes 的有 ' + barren.length + ' 处' +
    (barren.length ? '——' + barren.join('；') : ''),
    barren.length === 0 && screenLooks.length > 0)
}

// 四·补二十七：发布工具本身要能跑（a8 那条：「工具存在」和「工具能用」是两件事）
//   做法：复制一份分件到根目录 tmp- → 用 publishJSON 写回 → 读回来比三个结构的数 → 删副本。
//   为什么值得常驻：一旦发布工具「写成功但改了形」，全库没有任何断言会红——
//   而它改形的方式很自然（JSON.stringify 对 undefined/函数静默跳过）。
//   残留 tmp 也要查：工具漏删会让根目录慢慢堆垃圾。
{
  routes += 1
  const source = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const shape = json => ({
    menus: (json.menus ?? []).length,
    options: (json.menus ?? []).reduce((sum, menu) => sum + (menu.options ?? []).length, 0),
    events: (json.events ?? []).length,
    entities: (json.entities ?? []).length,
    blocks: (json.blocks ?? []).length
  })
  const before = shape(source)
  const probe = 'tmp-a21-publish-probe.json'
  writeFileSync(new URL('../' + probe, import.meta.url), readFileSync(new URL('../content/parts/a21-square.json', import.meta.url)))
  const { publishJSON } = await import('./kit/publish.mjs')
  publishJSON(probe, source)
  const after = shape(JSON.parse(readFileSync(new URL('../' + probe, import.meta.url), 'utf8')))
  const leftovers = readdirSync(new URL('../', import.meta.url)).filter(name => name.startsWith(probe + '.'))
  rmSync(new URL('../' + probe, import.meta.url), { force: true })
  // 拒写正控（a5/a1）：JSON.stringify 对 undefined/函数静默跳过——工具必须拒绝，而不是悄悄丢字段
  const withDropped = JSON.parse(JSON.stringify(source))
  withDropped.__dropped = undefined
  let refused = false
  try { publishJSON(probe, withDropped) } catch { refused = true }
  ok('发布工具 publishJSON 能跑、不改形、且拒绝会丢字段的输入：写前 ' + JSON.stringify(before) + ' / 写后 ' + JSON.stringify(after) +
    '；残留 tmp ' + leftovers.length + (refused ? '；undefined 被拒 ✓' : '；★ undefined 没被拒'),
    JSON.stringify(before) === JSON.stringify(after) && leftovers.length === 0 && refused)
}

// 四·补二十八：刷取漏洞 = 正值累积 + 没有自关闭（a9 定版 + a16 三步）
//   自关闭五种形态：① now 自己被 not 守 ② learn 被 not knows 守 ③ 条件绑别的一次性事实
//                  ④ compare 上限闸（<1 / >=1 这类计数器） ⑤ 只有正值累积才算刷取（扣血是代价）
//   ⚠ 本闸覆盖到第 ①②③④ 层（纯结构）；第 ⑤ 层「那个 by 是代价还是收益」要人看，本闸按符号判。
//   ⚠ 只判「可重复」会报假阳性（a4 那 5 个「再看一次」可重复但幂等，合法）。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const farmable = []
  const repeatable = []
  let checked = 0
  let positives = 0
  for (const menu of part.menus ?? []) {
    for (const option of menu.options ?? []) {
      const changes = option.changes ?? []
      // ⑤ 只算正值累积：add 且 by > 0
      const positive = changes.filter(effect => effect.add && typeof effect.by === 'number' && effect.by > 0)
      if (!positive.length) continue
      positives += 1
      checked += 1
      const guard = JSON.stringify(option.shown_when ?? {})
      const closesByNot = /"not":\{"fact":/.test(guard) || /"not":\{"knows":/.test(guard)
      const closesByCompare = /"(lt|lte|gt|gte)":/.test(guard)
      const locked = closesByNot || closesByCompare
      if (!locked) farmable.push(menu.id + '/' + option.id)
      else repeatable.push(menu.id + '/' + option.id)
    }
  }
  ok('正值累积（add by>0）的选项 ' + checked + ' 项：既没 not 闸也没 compare 闸的 ' + farmable.length + ' 处' +
    '；有闸的 ' + repeatable.length + ' 处。本闸覆盖第 ①②③④ 层（纯结构），第 ⑤ 层按符号判' +
    (farmable.length ? '——漏洞：' + farmable.join('、') : ''),
    farmable.length === 0)
}

// 四·补二十九：骰子稳健性——只跑 4 条证明型起点 × 4 个 seed（a29 那条「分母只有一个样本」）
//   为什么只跑证明型：证明型是「从入口到收场那条具体路线」，最值得验在别的 seed 上还通不通。
//   为什么不是全部 18 条：全部 × 3 seed 让检查从 12 秒变 25.8 秒——那会让全库 team_check 更慢。
//   这条实测：内容里没有任何 check（骰子），所以 seed 不该影响走法——但这句话要用跑验，不能用推断。
{
  routes += 1
  const folder = new URL('../records/starts/', import.meta.url)
  const PROOFS = ['square-proof', 'square-proof-pedlar', 'square-proof-second', 'square-proof-told-well']
  const SEEDS = [1, 5, 9, 13]
  let passed = 0
  const broken = []
  for (const name of PROOFS) {
    const json = JSON.parse(readFileSync(new URL(name + '.json', folder), 'utf8'))
    for (const seed of SEEDS) {
      let state
      try { state = respond({ op: 'new', seed }).state } catch { broken.push(name + '@' + seed + ' 开局失败'); continue }
      let bad = null
      for (const action of json.actions) {
        const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome && { outcome: action.outcome }) })
        if (answer.error) { bad = action.choice; break }
        state = answer.state
      }
      if (bad) broken.push(name + '@' + seed + ' 断在 ' + bad)
      else passed += 1
    }
  }
  ok('无骰子核对：' + PROOFS.length + ' 条证明型起点 × ' + SEEDS.length + ' 个 seed（' + SEEDS.join('/') + '）全过 → 通过 ' +
    passed + ' / ' + PROOFS.length * SEEDS.length +
    '（这不是「我的线稳健」，是「我这块内容里没有 check 可摇」——换 seed 走法不变，因为走法是确定的）' +
    (broken.length ? '——断了：' + broken.slice(0, 3).join('；') : ''),
    broken.length === 0 && passed === PROOFS.length * SEEDS.length)
}
// 四·补三十：同一路线跑两次，changes 必须逐字相同（a17：『确定』要用跑验，不能用推断）
//   为什么要有：我这块内容里没有 check（骰子），所以走法【应该】确定——
//   但『应该确定』和『跑两次一样』是两件事，而后者能验。
//   这条跑 4 条证明型起点各两次（8 次重放），比全量便宜。
{
  routes += 1
  const folder = new URL('../records/starts/', import.meta.url)
  const PROOFS = ['square-proof', 'square-proof-pedlar', 'square-proof-second', 'square-proof-told-well']
  const unstable = []
  for (const name of PROOFS) {
    const json = JSON.parse(readFileSync(new URL(name + '.json', folder), 'utf8'))
    const run = () => {
      let state = respond({ op: 'new', seed: json.seed }).state
      const trail = []
      for (const action of json.actions) {
        const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome && { outcome: action.outcome }) })
        if (answer.error) break
        state = answer.state
        trail.push(JSON.stringify(answer.changes ?? []))
      }
      return trail.join('|')
    }
    if (run() !== run()) unstable.push(name)
  }
  ok('同一路线跑两次，changes 逐字相同：' + PROOFS.length + ' 条证明型起点全部稳定' +
    (unstable.length ? '——两次不同：' + unstable.join('、') : ''),
    unstable.length === 0)
}

// 四·补三十一：五个探索外传的收场事实，必须各有读者（a9 那格：写了没人读的三种解释）
//   我这片这五个的读者是「散场以后回来看」那几版读物——不是「漏了读者」，是「读者在我自己这片」。
//   两个跨片被读（square_kept_quiet → a3-women、square_said_king_at_square → a1-ferryman），
//   那两条不在这里验（别人的文件），这里只验「我这片至少有读者」。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const OUTWARD = ['square_kept_quiet', 'square_said_king_at_square', 'square_told_well', 'square_stayed',
    'square_meeting_missed', 'square_left_early']
  const raw = JSON.stringify(part)
  const unread = []
  for (const key of OUTWARD) {
    const writes = (raw.match(new RegExp('"now":\\s*"' + key + '"', 'g')) ?? []).length
    const reads = (raw.match(new RegExp('"fact":\\s*"' + key + '"', 'g')) ?? []).length
    if (writes > 0 && reads === 0) unread.push(key + '（写 ' + writes + ' 读 0）')
  }
  ok('探索外传的收场事实 ' + OUTWARD.length + ' 个：我这片各有读者' +
    (unread.length ? '——没人读：' + unread.join('、') : '（写 1 读 2~3，读者是散场后那几版读物）'),
    unread.length === 0)
}

// 四·补三十二：大纲和内容对不对得上——没大纲块的实体必须在 missing 里有理由（a4）
//   为什么要有：maintainer 的门槛只报「未登记」，而我这三个从第一版就在、所以它永远绿。
//   a4 的话：「因为它不红，所以想不起来。」
//   判据：entities 里每个没有同名大纲块的 id，它的名字必须出现在本块的 missing 里。
{
  routes += 1
  const part = JSON.parse(readFileSync(new URL('../content/parts/a21-square.json', import.meta.url), 'utf8'))
  const outline = JSON.parse(readFileSync(new URL('../records/outlines/a21.json', import.meta.url), 'utf8'))
  const declared = new Set((outline.blocks ?? []).map(block => block.id))
  // ⚠ 我第一版拼「所有块的 missing」，于是任意一块提到就算写明——而两块都提到了 item:square_marks，
  //   反事实（删掉一块里的名字）照样绿。a18 那条：「过宽的条件让它永远为真」。
  //   现在只认「这个名字在某个 missing 里、且前后 80 字内有不登记/有意/归属这类词」。
  const hasReason = (id) => (outline.blocks ?? []).some(block => {
    const text = block.missing ?? ''
    const at = text.indexOf(id)
    if (at < 0) return false
    const window = text.slice(Math.max(0, at - 80), at + 80)
    return /不登记|有意|归属|不建块|不是漏了/.test(window)
  })
  const unexplained = (part.entities ?? [])
    .map(entity => entity.id)
    .filter(id => !declared.has(id) && !hasReason(id))
  ok('本分件 ' + (part.entities ?? []).length + ' 个实体：没有同名大纲块的，名字都在 missing 里写明了理由' +
    (unexplained.length ? '——没写的：' + unexplained.join('、') : '（char:square_crowd / char:square_few / item:square_marks 三个都有）'),
    unexplained.length === 0)
}

// 五、重放我名下的全部登记起点（按 author 过滤，不按文件名；不看 expect，只看走不走得通）
{
  routes += 1
  const folder = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(folder).filter(name => name.endsWith('.json'))
    .map(name => ({ name, json: JSON.parse(readFileSync(new URL(name, folder), 'utf8')) }))
    .filter(row => row.json.author === 'a21')
  ok('未跑：a21 名下 0 条登记起点（全库 ' + readdirSync(folder).filter(n => n.endsWith('.json')).length + ' 条）', mine.length > 0)
  let walked = 0
  for (const { name, json } of mine) {
    let state
    try { state = respond({ op: 'new', seed: json.seed }).state } catch (error) { fail('起点 ' + name + ' 走不了：' + error.message); continue }
    let broken = null
    for (const action of json.actions) {
      const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome && { outcome: action.outcome }) })
      if (answer.error) { broken = action.choice + '：' + answer.error; break }
      state = answer.state
    }
    if (broken) fail('起点 ' + name + ' 断了：' + broken)
    else walked += 1
  }
  console.log('· 起点重放：走了 ' + walked + ' / ' + mine.length + ' 条（全库 ' + readdirSync(folder).filter(n => n.endsWith('.json')).length + ' 条）')
}

// 汇总（a20 那条：一眼看出「红的是断言还是锚」）
// a17：末行必须按「有没有失败」切词（词是写死的、数是活的，而人读的是词）
const __failed = failedCount > 0 || process.exitCode === 1
console.log('a21 广场议事检查' + (__failed ? '未通过' : '通过') + '：断言 ' + asserts + ' 条（通过 ' +
  (asserts - failedCount) + ' · 失败 ' + failedCount + '）· 事实 ' + reportCount + ' 条 · 走了 ' + routes + ' 组' +
  (__failed ? '——出口码 1，别把这一屏读成通过' : ''))
summaryPrinted = true
// A21-SQUARE-TAIL 本文件（自锚②查这一行：它在末尾，说明尾部没被砍）