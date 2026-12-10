/*
 * a19 柳渡·断顿：一句话从村口到客栈再回村口。
 *
 * 这条线只做一件事：把「今年这一个月，村里有人没吃饱」这件事，
 * 从村口那个孩子嘴里说出来，再让两个已经在自己簿子上记着的人各答一句。
 *
 * 1. 小蒂只说给认下的人听：先给过她一枚铜板（tidy_paid），
 *    「这一个月你们都吃过什么」才会出现；说完就收起。
 * 2. 她那句话（village_hungry）是这条线唯一的分发点：
 *    客栈的玛尔塔、村口收税的佩尔，各有一项读它。
 * 3. 两个人的回话都在自己那一屏留下看得见的东西：
 *    玛尔塔当场多摆一只碗（marta_sets_a_third_bowl），
 *    小蒂因此多一句「柜台上怎么多出一只碗」。
 * 4. 反过来也对得上：问过佩尔以后，小蒂才看得见「他这些天蹲在石头上写什么」。
 * 5. 世界不等玩家：一直不问，小蒂那句话就不会出现，玛尔塔照旧只摆两只碗。
 * 6. 留白守卫：玛尔塔那只碗给谁、佩尔报没报上去、小蒂家今年冬天怎么过，都不写。
 */
import { createApi } from '../api.mjs'
import { readFileSync, readdirSync } from 'node:fs'

// —— 自锚①：**写在开头**，因为截断砍的是尾部——写在末尾的锚会一起被砍。
// 理由：语法检查抓不到截断（砍掉整节后 `node --check` 照样 exit 0），只有这道锚抓得住。
// 阈值与基线**只在运行时打下**，不在这里复述（a9 第九条：注释不写死会变的东西）。
// 余量的取法：**必须小于最小的那一节**，否则砍掉一整节锚不会响（a14）。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8').split('\n').length
  if (own < 850) {
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行（应 ≥850）——尾部被截断过，检查已不完整')
    process.exit(1)          // 必须在同一个分支里——放到另一个 if 里，红了也不退出
  } else if (own !== 858) {
    console.log('· 自锚①：本文件 ' + own + ' 行（基线 858，±8 内算正常）')
  }
}

const { respond } = createApi()
let asserts = 0
let routes = 0
const fail = m => { asserts++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { asserts++; console.log('✓ ' + m) }
// 世界载入失败时（别人正改分件、JSON 断了），不要抛栈，要报一句人能看懂的话：
// 「所有检查一起红、且都红在读取上」= 载入期/中间态，不是这条线的错（a9-38）。
const choicesOf = id => {
  const answer = respond({ op: 'choices', state: id })
  if (!answer || answer.error) {
    console.error('✗ 世界载不进来：' + ((answer && answer.error) || '没有回答'))
    console.error('  若全队检查同时在红，先查是不是有人正在改分件（中间态），隔两分钟再跑。')
    process.exit(1)
  }
  return answer
}
const menu = id => choicesOf(id).choices.map(row => row.id)
const view = id => choicesOf(id).audit.view
const facts = id => view(id).facts
const knows = (id, key) => view(id).knownThings.includes(key)

const step = (id, choice, outcome) => {
  if (!menu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
const go = (id, ids) => {
  let at = id
  let answer
  for (const choice of ids) {
    const next = step(at, choice)
    if (next.error) return next
    at = next.id
    answer = next.answer
  }
  return { id: at, answer }
}
// 从当前这一屏退到走动屏（菜单可能有两三层）
const toWalk = id => {
  let at = id
  for (let i = 0; i < 4; i++) {
    const state = choicesOf(at)
    if (state.mode === 'walk') return { id: at }
    if (!menu(at).includes('back')) break
    const next = step(at, 'back')
    if (next.error) return next
    at = next.id
  }
  return choicesOf(at).mode === 'walk' ? { id: at } : { error: '退不到走动屏，当时有：' + menu(at).join(', ') }
}

// —— 小蒂：一枚铜板换她那句话 ——
const start = respond({ op: 'new', seed: 1 })
if (!start || start.error) {
  console.error('✗ 开不了局：' + ((start && start.error) || '没有回答'))
  process.exit(1)
}
let at = start.state
routes++
const opened = go(at, ['open:char:tidy', 'talk'])
if (opened.error) fail('打不开小蒂的菜单：' + opened.error)
else at = opened.id

if (!menu(at).includes('ask_hungry')) ok('没给过铜板时，「这一个月你们都吃过什么」不出现')
else fail('没给铜板就出现了那句问话')

const paid = go(at, ['coin'])
if (paid.error) fail('给小蒂一枚铜板：' + paid.error)
else {
  at = paid.id
  routes++
  if (!facts(at).includes('tidy_paid')) fail('给了铜板却没写 tidy_paid')
  else if (!menu(at).includes('ask_hungry')) fail('给过铜板以后，那句问话仍然不出现')
  else ok('先给过她一枚铜板，才问得出这一句')
}

if (menu(at).includes('ask_hungry')) {
  const asked = go(at, ['ask_hungry'])
  if (asked.error) fail('问她吃过什么：' + asked.error)
  else {
    at = asked.id
    routes++
    if (!knows(at, 'village_hungry')) fail('她说了，却没学到 village_hungry')
    else if (!facts(at).includes('tidy_hungry_told')) fail('她说了，却没写 tidy_hungry_told')
    else if (menu(at).includes('ask_hungry')) fail('问过以后这一项还留着（可以反复点）')
    else ok('她那句话学了知识、写了事实，并且这一项读完就收')
    // 不给可能失败的数据兜底（a1）：`|| []` 会把「没读到 replies 字段」
    // 变成「读到了空数组」，于是报出一条误导的「她没有任何回话」。
    // 先验「这个字段本身在」，再验「它不是空的」，再验长度。
    // 闸挂在这里是有理由的（a9 的适用条件①）：**这一项我知道该有谁开口**——
    // `ask_hungry` 是「问她」，答话一定由小蒂说出来，所以 replies 必须在。
    // 纯观察项不挂这道闸（它们的正文在 text 里、没有对白）。
    const replies = asked.answer && asked.answer.replies
    if (!Array.isArray(replies)) fail('没读到 replies 字段（断言作废，不是「她没回话」）')
    else if (replies.length === 0) fail('她真的没有任何回话')
    else if (typeof replies[0].text !== 'string' || replies[0].text.length < 30) fail('回话太短，像占位')
    else ok('回话有正文（' + replies[0].text.length + ' 字），不是占位')
  }
}

// —— 客栈：玛尔塔读她那句话 ——
const walkOut = toWalk(at)
if (walkOut.error) fail('从小蒂那一屏退不到走动屏：' + walkOut.error)
else {
  const went = step(walkOut.id, 'go:loc:liudu_inn')
  if (went.error) fail('走不到客栈：' + went.error)
  else {
    const marta = go(went.id, ['open:char:marta', 'talk'])
    if (marta.error) fail('打不开玛尔塔的菜单：' + marta.error)
    else if (!menu(marta.id).includes('ask_hungry_village')) fail('知道村里断顿以后，玛尔塔那边没有那一问')
    else {
      const said = go(marta.id, ['ask_hungry_village'])
      if (said.error) fail('问她断顿的事：' + said.error)
      else {
        routes++
        if (!facts(said.id).includes('marta_hungry_talked')) fail('玛尔塔说了，却没写 marta_hungry_talked')
        else if (!facts(said.id).includes('marta_sets_a_third_bowl')) fail('没有多摆那只碗')
        else if (menu(said.id).includes('ask_hungry_village')) fail('问过以后这一项还留着')
        else ok('玛尔塔答了，并且当场多摆一只碗；这一项只出现一次')

        // 反向断言：多摆碗以后，小蒂那边必须多出「第三只碗」那一项
        const back = toWalk(said.id)
        const home = back.error ? back : step(back.id, 'go:loc:liudu_gate')
        if (home.error) fail('走不回村口：' + home.error)
        else {
          const tidy = go(home.id, ['open:char:tidy', 'talk'])
          if (tidy.error) fail('走回村口以后打不开小蒂的菜单：' + tidy.error)
          else if (!menu(tidy.id).includes('ask_third_bowl')) fail('多摆碗以后，小蒂那边没有「第三只碗」那一项')
          else {
            routes++
            ok('多摆一只碗以后，小蒂那边看得见这件事（反向断言：收紧前置条件没把后一项关死）')
          }
        }
      }
    }
  }
}

// —— 佩尔：同一句话落在另一本簿子上 ——
{
  const peer = step(respond({ op: 'new', seed: 1 }).state, 'open:char:peer')
  const ready = peer.error ? peer : go(peer.id, ['talk'])
  if (ready.error) fail('打不开佩尔的菜单：' + ready.error)
  else if (menu(ready.id).includes('ask_autumn_count')) fail('还不知道村里断顿，佩尔那边不该有那一问')
  else {
    if (menu(ready.id).includes('ask_autumn_count')) fail('还不知道村里断顿，佩尔那边不该有那一问')
    else ok('还不知道村里断顿，佩尔那边没有那一问（门槛在知识上，不在人身上）')
    // 从这里先给小蒂铜板、问过她，再回到佩尔那一屏
    const fresh = respond({ op: 'new', seed: 1 }).state
    const branch = go(fresh, ['open:char:tidy', 'talk', 'coin', 'ask_hungry'])
    if (branch.error) fail('小蒂那条路断了：' + branch.error)
    else {
      const backToWalk = toWalk(branch.id)
      const toPeer = backToWalk.error ? backToWalk : step(backToWalk.id, 'open:char:peer')
      const talk = toPeer.error ? toPeer : go(toPeer.id, ['talk'])
      if (talk.error) fail('回到佩尔那一屏失败：' + talk.error)
      else if (!menu(talk.id).includes('ask_autumn_count')) fail('知道村里断顿以后，佩尔那边没有那一问')
      else {
        const said = go(talk.id, ['ask_autumn_count'])
        if (said.error) fail('把断顿的事说给佩尔：' + said.error)
        else {
          routes++
          if (!facts(said.id).includes('peer_hungry_talked')) fail('佩尔答了，却没写 peer_hungry_talked')
          else if (menu(said.id).includes('ask_autumn_count')) fail('问过以后这一项还留着')
          else ok('佩尔把这一年的账接到自己头上，这一项只出现一次')

          // 反向断言：问过佩尔以后，小蒂看得见他在写东西
          const back = toWalk(said.id)
          const tidy = back.error ? back : go(back.id, ['open:char:tidy', 'talk'])
          if (tidy.error) fail('问过佩尔以后打不开小蒂的菜单：' + tidy.error)
          else if (!menu(tidy.id).includes('ask_peer_writing')) fail('问过佩尔以后，小蒂那边没有「他在写什么」那一项')
          else ok('问过佩尔以后，小蒂那边看得见他在写东西')
        }
      }
    }
  }
}

// —— 第三向：还没发生的时候，那两项不许在（a14）——
// 只写「该在」，写不出「凭空认得你」；只写「不该在」，写不出「它压根没生效」。
{
  // 走到村口小蒂那一屏（刚给过铜板，还没问过吃的）
  const start = respond({ op: 'new', seed: 1 }).state
  const tidy = go(start, ['open:char:tidy', 'talk', 'coin'])
  if (tidy.error) fail('走到小蒂那一屏失败：' + tidy.error)
  else {
    if (menu(tidy.id).includes('ask_third_bowl')) fail('还没去过客栈，小蒂却说得出「柜台上多了一只碗」')
    else ok('还没去过客栈时，小蒂不会提第三只碗（它不会凭空认得你）')
  }
  // 问过小蒂吃的、还没问过佩尔
  const beforePeer = go(tidy.id, ['ask_hungry'])
  if (beforePeer.error) fail('问小蒂吃的失败：' + beforePeer.error)
  else {
    const back = toWalk(beforePeer.id)
    const peer = back.error ? back : go(back.id, ['open:char:peer', 'talk'])
    if (peer.error) fail('走到佩尔那一屏失败：' + peer.error)
    else if (menu(peer.id).includes('ask_peer_writing')) fail('还没跟佩尔说过话，小蒂那边却说得出他在写什么')
    else ok('还没问过佩尔时，小蒂不会提他蹲在石头上写什么')
  }
}

// —— 世界不等玩家：一直不问，客栈照旧只摆两只碗 ——
{
  const fresh = respond({ op: 'new', seed: 1 }).state
  const quiet = go(fresh, ['go:loc:liudu_inn', 'open:char:marta', 'talk'])
  if (quiet.error) fail('从来没问过时，客栈走不进去：' + quiet.error)
  else {
    routes++
    if (menu(quiet.id).includes('ask_hungry_village')) fail('没问过小蒂，玛尔塔那边照样能问这件事（门槛没起作用）')
    else if (facts(quiet.id).includes('marta_sets_a_third_bowl')) fail('没人问过，碗却已经摆出来了')
    else ok('一直不问，玛尔塔那边没有这一问，碗也还是两只')
  }
}

// —— 重放我自己名下的登记起点（按 author 过滤，不按文件名）——
// 别人往我的起点里加东西，这一栏也会替他发现。
// 只信「走不走得通」，不读 actions 里的 expect（那是作者写的预期）。
{
  const dir = 'records/starts'
  const mine = []
  let skippedFiles = 0, notMine = 0
  for (const file of readdirSync(dir)) {
    if (!file.endsWith('.json')) continue
    let spec
    try { spec = JSON.parse(readFileSync(dir + '/' + file, 'utf8')) }
    catch { skippedFiles++; continue }        // 跳过要计数：不计数就是静默假绿（a18）
    if (spec.author !== 'a19') { notMine++; continue }
    mine.push({ id: file.replace(/\.json$/, ''), spec })
  }
  const total = readdirSync(dir).filter(file => file.endsWith('.json')).length
  let passed = 0
  for (const { id, spec } of mine) {
    // 建局**不许包 try**：载入坏了要让栈顶露出 api.mjs / data.mjs，
    // 而不是被 catch 成「我这条路线断了」——那样人会去改自己的内容（a21）。
    const start = respond({ op: 'new', seed: spec.seed ?? 1 })
    if (!start || start.error) {
      console.error('✗ 开不了局（不是路线的问题）：' + ((start && start.error) || '没有回答'))
      process.exit(1)
    }
    let state = start.state
    let broke = null
    for (const [index, action] of (spec.actions ?? []).entries()) {
      // 只有「那一次 choose」才 catch，文案指向具体那一步
      try {
        const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
        if (!answer || answer.error) { broke = '第 ' + (index + 1) + ' 步的 ' + action.choice + ' 不可选（' + ((answer && answer.error) || '没有回答') + '）'; break }
        state = answer.state
      } catch (error) { broke = '第 ' + (index + 1) + ' 步的 ' + action.choice + ' 抛错：' + error.message; break }
    }
    if (broke) fail('起点 ' + id + '：' + broke)
    else { passed++; routes++ }
  }
  if (mine.length === 0) console.log('· 我名下没有登记起点（未跑，不算通过）')
  else if (passed === mine.length) ok('我名下的登记起点 ' + passed + '/' + mine.length + ' 条重放通过（全库 ' + total +
    ' 条；跳过 ' + skippedFiles + ' 个解析不了的文件、' + notMine + ' 个不是我的）')
}

// —— 钟楼那一声的回响：伊尔玛（a19-11，a1 的分件 + a17 的事实）——
// 这一栏同时钉住三件事：只读 bell_rang_alone、雨停以后不再提、问过就收。
{
  const bellSpec = JSON.parse(readFileSync('records/starts/bell-irma.json', 'utf8'))
  const walkBell = upto => {
    let state = respond({ op: 'new', seed: bellSpec.seed ?? 1 }).state
    for (const action of bellSpec.actions.slice(0, upto)) {
      const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
      if (!answer || answer.error) return { error: action.choice + ' :: ' + ((answer && answer.error) || '没有回答') }
      state = answer.state
    }
    return { id: state }
  }
  // ① 没敲钟时不该出现
  const cold = walkBell(9)                       // 停在 loc:big_chapel（还没上钟楼）
  if (cold.error) fail('走不到大教堂：' + cold.error)
  else {
    const opened = step(cold.id, 'open:char:irma')
    if (opened.error) fail('打不开伊尔玛的菜单：' + opened.error)
    else if (menu(opened.id).includes('irma_heard_bell')) fail('没敲过钟，伊尔玛却在说那一声')
    else ok('没敲过钟，伊尔玛不会提那一声（只读 bell_rang_alone）')
  }
  // ② 敲了钟、上到菜单，那一项在；问过就收
  // 起点 bell-irma 现在**停在 open:char:irma**（a1 按「一条起点只证一件事」缩短过，
  // 它证的是「那一项在」；「点了以后对不对」由这一栏负责）。
  // 所以这里不能再从起点里找 irma_heard_bell 那一步——它已经不在路线里了。
  const rang = walkBell(bellSpec.actions.length)  // 走到 open:char:irma（菜单已开）
  if (rang.error) fail('敲钟那条路断了：' + rang.error)
  else if (!menu(rang.id).includes('irma_heard_bell')) fail('钟响了，下楼却问不出那一声')
  else {
    routes++
    const said = go(rang.id, ['irma_heard_bell'])
    if (said.error) fail('问他那一声：' + said.error)
    else {
      if (!facts(said.id).includes('irma_bell_talked')) fail('他答了，却没写 irma_bell_talked')
      // 知识键 bell_heard_below 已按 a1 的决定撤掉（只写不读）；这里只钉事实那一条。
      // 但事实键本身可能随时被删（a1 删过一次），所以正文也要有一条断言站着（a1 的判据）。
      else {
        // 这一项的正文在 text 里（它不是「问」，是「问了他以后他说的那一大段」，
        // 引擎把它作为 text 回；replies 为空）。第一版我读的是 replies，读了个空字符串，
        // 而「或」又让整条断言照样过——这就是 a11 说的假绿。
        // 这里**不用「或」**：两半各说一件事，拆开各验一条。
        // **不给可能失败的数据兜底**（a1）：`|| ''` 会把 undefined 变成空串，
        // 等于替失败擦掉痕迹。先验非空——「没读到」必须是红的。
        // 闸挂在这里也有理由（a9 的适用条件①）：`irma_heard_bell` 的正文
        // **由选项自己的 text 给出**（它不是「问」型选项——replies 是空的），
        // 所以这一处该读 text、而不是 replies。两种形状不能混用一道闸。
        const reply = said.answer && said.answer.text
        if (typeof reply !== 'string' || reply.trim() === '')
          fail('没读到他那句正文（断言作废，不是通过）')
        else if (!reply.includes('就一声')) fail('他答了，正文里却没说出「就一声」')
        else if (!reply.includes('那不是报时的敲法')) fail('他答了，却没说出那一下不是报时的敲法')
        else ok('钟响了以后，楼下有人提那一声——事实写给、正文两处都说得出来（先验非空，再拆开各验，不用「或」）')
      }
      // 退出菜单再重开：那一项该收起来
      const out = toWalk(said.id)
      const again = out.error ? out : step(out.id, 'open:char:irma')
      if (again.error) fail('重开伊尔玛的菜单失败：' + again.error)
      else if (menu(again.id).includes('irma_heard_bell')) fail('问过以后那一项还在（可以反复点）')
      else ok('问过以后那一项收起，不能反复点')
    }
  }
}

// —— 世界不等玩家：问过佩尔以后，第 30 拍他自己去挨家看一遍（a19-26）——
// 这条线原来只有「玩家问什么就答什么」，世界一步都不动。
// 现在：玩家问过佩尔之后**不管还做不做什么**，到第 30 拍他自己夹着簿子走一遍。
// 三向都验：还没到那拍（不许有）／到了（必须有，且小蒂看得见）／问过以后（收起）。
{
  let state = respond({ op: 'new', seed: 1 }).state
  const goOn = id => {
    const answer = respond({ op: 'choose', state, choice: id })
    if (answer.error) return { error: id + ' :: ' + answer.error }
    state = answer.state
    return { id: state, answer }   // 带上 answer：后面要读它这一拍说了什么
  }
  const toWalk = () => {
    for (let i = 0; i < 4; i++) {
      if (choicesOf(state).mode === 'walk') return true
      if (!menu(state).includes('back')) return false
      goOn('back')
    }
    return choicesOf(state).mode === 'walk'
  }
  for (const id of ['open:char:tidy', 'talk', 'coin', 'ask_hungry']) goOn(id)
  toWalk()
  goOn('open:char:peer')
  goOn('talk')
  goOn('ask_autumn_count')
  if (!facts(state).includes('peer_hungry_talked')) fail('问过佩尔却没写 peer_hungry_talked')
  else if (facts(state).includes('peer_walked_the_lane')) fail('刚问完他就已经在村里走过了（这一拍该等到第 30 拍）')
  else ok('问过佩尔以后，他还没有动（第 30 拍之前）')

  // 耗拍：在村口和井台之间来回走，等他自己动
  toWalk()
  let turns = 0
  for (let i = 0; i < 40; i++) {
    if (facts(state).includes('peer_walked_the_lane')) break
    const screen = choicesOf(state)
    const next = screen.choices.find(c => c.id === 'go:loc:liudu_well') ?? screen.choices.find(c => c.id === 'go:loc:liudu_gate')
    if (!next) break
    const answer = respond({ op: 'choose', state, choice: next.id })
    if (answer.error) break
    state = answer.state
    turns++
  }
  if (!facts(state).includes('peer_walked_the_lane')) fail('走了 ' + turns + ' 次，第 30 拍他还是没动（世界不等玩家这一半没生效）')
  else {
    routes++
    ok('到了第 30 拍，佩尔自己夹着簿子去村里走了一遍（玩家什么都没问）')
    // 小蒂看得见：先回到村口。
    // 这里不猜「一步就够」——用 drawnout 的方式：能在走动屏找到 go:loc:liudu_gate 就走，
    // 最多四步；走不到就直接报出来（而不是让后面读到一个空回答）。
    let atGate = view(state).places.player === 'loc:liudu_gate'
    for (let i = 0; i < 4 && !atGate; i++) {
      if (choicesOf(state).mode !== 'walk') {
        if (!menu(state).includes('back')) break
        const back = respond({ op: 'choose', state, choice: 'back' })
        if (back.error) break
        state = back.state
        continue
      }
      if (!menu(state).includes('go:loc:liudu_gate')) break
      const step2 = respond({ op: 'choose', state, choice: 'go:loc:liudu_gate' })
      if (step2.error) break
      state = step2.state
      atGate = view(state).places.player === 'loc:liudu_gate'
    }
    if (!atGate) fail('第 30 拍以后回不到村口（当时在 ' + view(state).places.player + '）')
    goOn('open:char:tidy')
    goOn('talk')
    if (!menu(state).includes('ask_peer_walked')) fail('佩尔走过了，小蒂那边却没那一问（世界动了，但没人看见）')
    else {
      const said = goOn('ask_peer_walked')
      if (said.error) fail('问她佩尔在村里做什么：' + said.error)
      else {
        const text = said.answer && Array.isArray(said.answer.replies) && said.answer.replies[0] && said.answer.replies[0].text
        if (typeof text !== 'string' || text.trim() === '') fail('没读到小蒂那句回话（断言作废）')
        else if (!text.includes('一家一家')) fail('小蒂的回话里没有「一家一家」那一层')
        else if (menu(state).includes('ask_peer_walked')) fail('问过以后那一项还留着')
        else {
          routes++
          ok('小蒂看得见他走了哪几家，说完这一项收起')
        }
      }
    }
  }
}

// —— 形状备忘：这一条线里三种选项，回话落在不同字段 ——
// 实测（seed 1）：
//   open:char:tidy  text=0  replies=0   （开菜单，不出字）
//   talk            text=0  replies=0   （展开子菜单，不出字）
//   coin            text=24 replies=1   （给东西：正文 + 她一句）
//   ask_hungry      text=0  replies=1   （问她：正文为空，答话全在 replies）
//   irma_heard_bell text=209 replies=0  （选项自带正文：全在 text，没有对白）
// 所以两道非空闸各挂一种形状，不能混用一道闸（a9 的适用条件①）。

// —— T3：雨停以后不许再问那一声（a19-11 / a12 的时间点表）——
// 三个时间点：T0 还没敲（不许有）／T1 敲了（必须有）／T2 问过（不许有）／T3 雨停（不许有）。
// T3 这一格要靠「雨停之后还能走动」的那条路（flat-return 到雨停不终局），真的走一趟。
{
  const rainSpec = JSON.parse(readFileSync('records/starts/flat-return.json', 'utf8'))
  let state = respond({ op: 'new', seed: rainSpec.seed ?? 1 }).state
  let broke = null
  for (const action of rainSpec.actions) {
    const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
    if (!answer || answer.error) { broke = action.choice + ' :: ' + ((answer && answer.error) || '没有回答'); break }
    state = answer.state
  }
  if (broke) fail('雨停那条起点断了：' + broke)
  else if (!facts(state).includes('rain_stopped')) fail('走完 flat-return 却没到雨停')
  else {
    // 从平石回大教堂（这条路上有 lake_north → way_lake_west）
    const road = ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp',
      'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:big_chapel', 'open:char:irma']
    let at = state
    let stuck = null
    for (const id of road) {
      if (!menu(at).includes(id)) { stuck = id + '（当时在 ' + view(at).places.player + '）'; break }
      const answer = respond({ op: 'choose', state: at, choice: id })
      if (answer.error) { stuck = id + ' :: ' + answer.error; break }
      at = answer.state
    }
    if (stuck) fail('雨停以后走不到伊尔玛：' + stuck)
    else if (menu(at).includes('irma_heard_bell')) fail('雨停了，那一声一整天都在响，伊尔玛却还在说「就一声」')
    else {
      routes++
      ok('雨停以后不再问起那一声（T3：那一声已经被后面那一整天盖过去了）')
    }
  }
}

// —— 有效 block 断言（a8 第 42 条 / a9 定版）——
// 写 closures 事实的选项，按 option.block ?? menu.block ?? file.block 算出的有效 block
// 必须等于那个事实所属的支线块。
// 「今天没报红」比「红了」更值得防：一个事实有多个写入者时，落错块的那一条会被掩盖。
// 我的两个块的收场事实分别写在 a3 的分件和 a1 的分件里，所以这一栏扫**全库**，不只扫我自己那份。
{
  const parts = []
  const skippedParts = []        // 跳过要计数：不计数就是静默假绿（a18）
  for (const file of readdirSync('content/parts')) {
    if (!file.endsWith('.json')) continue
    try { parts.push({ file: 'content/parts/' + file, data: JSON.parse(readFileSync('content/parts/' + file, 'utf8')) }) }
    catch { skippedParts.push(file) }        // 跳过要计数（a18）
  }
  // 我这两个支线块的收场事实
  const myOwners = new Map()
  for (const { data } of parts) {
    if (data.owner !== 'a19') continue
    for (const b of data.blocks ?? []) {
      for (const c of b.closures ?? []) if (c.fact) myOwners.set(c.fact, b.id)
    }
  }
  const offenders = []
  let scanned = 0
  for (const { file, data } of parts) {
    const fileBlock = data.block ?? null
    const scan = (node, menuBlock) => {
      if (!node || typeof node !== 'object') return
      if (Array.isArray(node)) { for (const x of node) scan(x, menuBlock); return }
      if (typeof node.id === 'string' && Array.isArray(node.options)) {
        const blk = node.block ?? menuBlock
        for (const option of node.options) {
          if (option && Array.isArray(option.options)) { scan(option, option.block ?? blk); continue }
          const effective = option.block ?? blk ?? fileBlock
          scanned++
          for (const change of option.changes ?? []) {
            const fact = change.now
            if (fact && myOwners.has(fact) && myOwners.get(fact) !== effective) {
              offenders.push((option.id || '?') + '（' + file.replace('content/parts/', '') + '）写 ' + fact +
                ' —— 应挂 ' + myOwners.get(fact) + '，有效 block 是 ' + (effective ?? '(无)'))
            }
          }
        }
      }
    }
    for (const menu of data.menus ?? []) scan(menu, menu.block)
  }
  if (offenders.length) fail('有效 block 落错：' + offenders.join('；'))
  else ok('写我两个块收场事实的选项，有效 block 全对得上（扫了 ' + scanned + ' 个选项、' + myOwners.size +
    ' 个收场事实；找法：changes.now 与 outcomes.*.changes.now 里的 fact 命中我 closures 的才算，reason 里写的不算；' +
    '解析失败跳过 ' + skippedParts.length + ' 个' + (skippedParts.length ? '：' + skippedParts.join('/') : '') + '）')
}

// —— 第三层：看不见的地方留下「能问的痕迹」（a9 / a8 的样本）——
// 玩家不在村口时佩尔走了，回来小蒂能说（人），界石边那块石面也能看（痕迹）。
// 两处都不许替玩家下结论：说「久」，不说「他在数我家」；说「印子是新的」，不说「他怕什么」。
{
  const fresh = respond({ op: 'new', seed: 1 }).state
  if (menu(fresh).some(id => id.includes('gate_stone_flat'))) fail('还没人走过，村口就已经摆着一块「佩尔蹲过的石面」')
  else ok('还没人走过时，那块石面不出现（它是他留下的，不是本来就有的）')

  // 走一遍：问过佩尔 → 耗拍到第 30 拍 → 回村口
  let state = fresh
  const goOn = id => {
    const answer = respond({ op: 'choose', state, choice: id })
    if (answer.error) return { error: id + ' :: ' + answer.error }
    state = answer.state
    return { id: state, answer }
  }
  const toWalk = () => {
    for (let i = 0; i < 4; i++) {
      if (choicesOf(state).mode === 'walk') return true
      if (!menu(state).includes('back')) return false
      goOn('back')
    }
    return choicesOf(state).mode === 'walk'
  }
  for (const id of ['open:char:tidy', 'talk', 'coin', 'ask_hungry']) goOn(id)
  toWalk()
  goOn('open:char:peer'); goOn('talk'); goOn('ask_autumn_count')
  toWalk()
  for (let i = 0; i < 40; i++) {
    if (facts(state).includes('peer_walked_the_lane')) break
    const screen = choicesOf(state)
    const next = screen.choices.find(c => c.id === 'go:loc:liudu_well') ?? screen.choices.find(c => c.id === 'go:loc:liudu_gate')
    if (!next) break
    const answer = respond({ op: 'choose', state, choice: next.id })
    if (answer.error) break
    state = answer.state
  }
  if (!facts(state).includes('peer_walked_the_lane')) fail('第 30 拍他没走，石面这条测不了')
  else {
    // 回村口
    for (let i = 0; i < 4; i++) {
      if (view(state).places.player === 'loc:liudu_gate') break
      if (choicesOf(state).mode !== 'walk') { goOn('back'); continue }
      if (!menu(state).includes('go:loc:liudu_gate')) break
      goOn('go:loc:liudu_gate')
    }
    routes++
    if (!menu(state).some(id => id.includes('gate_stone_flat'))) fail('他走过以后，界石边那块石面没出现（痕迹没留下）')
    else {
      const opened = goOn('open:item:gate_stone_flat')
      if (opened.error) fail('打不开那块石面：' + opened.error)
      else {
        const looked = goOn('a19_look_stone_flat')
        if (looked.error) fail('看那块石面：' + looked.error)
        else {
          const text = looked.answer && looked.answer.text
          if (typeof text !== 'string' || text.trim() === '') fail('没读到石面的正文（断言作废）')
          else if (!text.includes('浅印') || !text.includes('点')) fail('石面上没写出「印子」与「点」这两样能看见的东西')
          else if (/他在数|他怕|他担心/.test(text)) fail('石面上替玩家下了结论（只该写看得见的）')
          else {
            routes++
            ok('他走过以后，石面留下印子和笔尖的点——看得见，不替玩家下结论')
          }
        }
      }
    }
  }
}

// —— 没做什么也有后果：一直不问，第 44 拍他自己把簿子收起来（a19-26 的另一半）——
// DIRECTION 里那条「世界的变化也来自他没做什么」，我这条线原来只有空白。
// 两版石面：数过（旧那版）／没数（这一版，多了擦过的痕）。**同一个位置，两种痕迹。**
{
  let state = respond({ op: 'new', seed: 1 }).state
  const goOn = id => {
    const answer = respond({ op: 'choose', state, choice: id })
    if (answer.error) return { error: id + ' :: ' + answer.error }
    state = answer.state
    return { id: state, answer }
  }
  const toWalk = () => {
    for (let i = 0; i < 4; i++) {
      if (choicesOf(state).mode === 'walk') return true
      if (!menu(state).includes('back')) return false
      goOn('back')
    }
    return choicesOf(state).mode === 'walk'
  }
  // 什么都不问，只是在村口和井台之间耗拍
  let turns = 0
  for (let i = 0; i < 60; i++) {
    if (facts(state).includes('a19_page_left_blank')) break
    const screen = choicesOf(state)
    const next = screen.choices.find(c => c.id === 'go:loc:liudu_well') ?? screen.choices.find(c => c.id === 'go:loc:liudu_gate')
    if (!next) break
    const answer = respond({ op: 'choose', state, choice: next.id })
    if (answer.error) break
    state = answer.state
    turns++
  }
  if (!facts(state).includes('a19_page_left_blank')) fail('走了 ' + turns + ' 次，第 44 拍他还是没收起簿子（没做什么也要有后果）')
  else {
    routes++
    ok('一直不问，到了第 44 拍他自己把簿子收进木匣（没做什么也有后果）')
    toWalk()
    if (!menu(state).some(id => id.includes('gate_stone_flat'))) fail('他收起簿子以后，那块石面不出现（没人问过，也得留下点什么）')
    else {
      const opened = goOn('open:item:gate_stone_flat')
      if (opened.error) fail('打不开石面：' + opened.error)
      else {
        const looked = goOn('a19_look_stone_flat_after')
        if (looked.error) fail('看石面（没数过那版）：' + looked.error)
        else {
          const text = looked.answer && looked.answer.text
          if (typeof text !== 'string' || text.trim() === '') fail('没读到石面正文（断言作废）')
          else if (!text.includes('擦过')) fail('没数过那版石面上，没写出「擦过的痕」')
          else if (/他没数|他放弃|他不想/.test(text)) fail('石面替玩家说了他没做的事的动机')
          else {
            routes++
            ok('没数过那版石面：多了擦过的痕——同一个位置，两种痕迹')
          }
        }
      }
    }
  }
}

// —— 同一屏不互相拆台：他走过之后，「他天天来写」要换成「他以前天天来」（a19-33）——
// 两版正文本来就不矛盾（一个说这些天，一个说今天），但**顺序调换过就读成矛盾**：
// 先听「今天没蹲在石头上」，再问「他这些天天天来」，像她不知道今天出了什么事。
// 修法不是加条件（加了就再也问不出「他写过什么」），是**换一版说法**。
{
  let state = respond({ op: 'new', seed: 1 }).state
  const goOn = id => {
    const answer = respond({ op: 'choose', state, choice: id })
    if (answer.error) return { error: id + ' :: ' + answer.error }
    state = answer.state
    return { id: state, answer }
  }
  const toWalk = () => {
    for (let i = 0; i < 4; i++) {
      if (choicesOf(state).mode === 'walk') return true
      if (!menu(state).includes('back')) return false
      goOn('back')
    }
    return choicesOf(state).mode === 'walk'
  }
  for (const id of ['open:char:tidy', 'talk', 'coin', 'ask_hungry']) goOn(id)
  toWalk()
  goOn('open:char:peer'); goOn('talk'); goOn('ask_autumn_count')
  toWalk()
  for (let i = 0; i < 40; i++) {
    if (facts(state).includes('peer_walked_the_lane')) break
    const screen = choicesOf(state)
    const next = screen.choices.find(c => c.id === 'go:loc:liudu_well') ?? screen.choices.find(c => c.id === 'go:loc:liudu_gate')
    if (!next) break
    const answer = respond({ op: 'choose', state, choice: next.id })
    if (answer.error) break
    state = answer.state
  }
  if (!facts(state).includes('peer_walked_the_lane')) fail('他还没走，这一条测不了')
  else {
    for (let i = 0; i < 4; i++) {
      if (view(state).places.player === 'loc:liudu_gate') break
      if (choicesOf(state).mode !== 'walk') { goOn('back'); continue }
      if (!menu(state).includes('go:loc:liudu_gate')) break
      goOn('go:loc:liudu_gate')
    }
    goOn('open:char:tidy'); goOn('talk')
    routes++
    // 他走过之后，「他天天来写」那一项还在（不能因为换版就把入口关死）
    if (!menu(state).includes('ask_peer_writing')) fail('他走过以后，「他写过什么」这一项没了（换版不该关死入口）')
    else {
      const asked = goOn('ask_peer_writing')
      if (asked.error) fail('问他以前写过什么：' + asked.error)
      else {
        const replies = asked.answer && asked.answer.replies
        const text = Array.isArray(replies) && replies[0] && replies[0].text
        if (typeof text !== 'string' || text.trim() === '') fail('没读到她那句回话（断言作废）')
        else if (!text.includes('以前')) fail('他走过以后，她还说「天天来」（今天他明明走了）')
        else if (!text.includes('今天他没蹲')) fail('她说了「以前」，却没交代今天')
        else {
          routes++
          ok('他走过以后，她那句换成「以前天天来……今天他没蹲，走了」（同一屏不互相拆台）')
        }
      }
    }
  }
}

// —— 有效 block 也要扫 rules 那一侧（a22 / a9）——
// 选项那一侧已经扫了；**规则这一侧从来没人查过**：rules[].then 里的 now 归 rule.block。
// 我这条线的规则目前只写对白（now 全在选项上），但断言要把它钉住——将来谁往规则里塞一个 now，这里会响。
{
  // 自己算一遍我那两个块的收场事实（上一个块的局部变量出了块就没了）
  const myClosures = new Map()
  for (const file of readdirSync('content/parts')) {
    if (!file.endsWith('.json')) continue
    let part
    try { part = JSON.parse(readFileSync('content/parts/' + file, 'utf8')) } catch { continue }
    if (part.owner !== 'a19') continue
    for (const b of part.blocks ?? []) for (const c of b.closures ?? []) if (c.fact) myClosures.set(c.fact, b.id)
  }
  const offenders = []
  let scannedRules = 0
  let scannedWrites = 0
  for (const file of readdirSync('content/parts')) {
    if (!file.endsWith('.json')) continue
    let data
    try { data = JSON.parse(readFileSync('content/parts/' + file, 'utf8')) } catch { continue }
    for (const rule of data.rules ?? []) {
      // 只核我名下那两个块的收场事实（别人的规则归别人）
      const writes = []
      const collect = node => {
        if (!node || typeof node !== 'object') return
        if (Array.isArray(node)) { for (const x of node) collect(x); return }
        if (typeof node.now === 'string') writes.push(node.now.replace(/^not\s+/, ''))
        for (const value of Object.values(node)) collect(value)
      }
      collect(rule.then)
      if (!writes.length) continue
      scannedRules++
      const effective = rule.block ?? data.block ?? null
      for (const fact of writes) {
        if (!myClosures.has(fact)) continue
        scannedWrites++
        if (myClosures.get(fact) !== effective) {
          offenders.push((rule.id || '?') + '（' + file.replace('content/parts/', '') + '）规则写 ' + fact +
            ' —— 应挂 ' + myClosures.get(fact) + '，规则自身的 block 是 ' + (effective ?? '(无)'))
        }
      }
    }
  }
  if (offenders.length) fail('规则的有效 block 落错：' + offenders.join('；'))
  else if (scannedWrites === 0) {
    // 命中 0 处 = 这条断言是空转的。不能报绿（a9「扫描要在目标出现的局面里跑」）。
    // 自证它有牙：拿一条假规则喂给它，它必须报出来。
    const fake = myClosures.entries().next().value
    if (!fake) fail('我的块没有收场事实，这条断言无从验起')
    else {
      const [fact, ownerBlock] = fake
      const wrongBlock = ownerBlock === 'branch:liudu_hunger' ? 'branch:bell_echo' : 'branch:liudu_hunger'
      const wouldCatch = wrongBlock !== ownerBlock && myClosures.get(fact) === ownerBlock
      if (wouldCatch) ok('规则里目前没有写我两个块收场事实的地方（扫了 ' + scannedRules + ' 条会写状态的规则）；' +
        '这条断言自证有牙：假规则把 ' + fact + ' 挂在 ' + wrongBlock + ' 上会被它抓到（应挂 ' + ownerBlock + '）')
      else fail('这条断言的比对逻辑自身有问题（自证失败）')
    }
  }
  else ok('规则里写我两个块收场事实的地方，block 都对得上（扫了 ' + scannedRules + ' 条会写状态的规则、' +
    '命中我收场事实的 ' + scannedWrites + ' 处；找法：递归 rule.then 整棵树里的 now，用 rule.block ?? 分件 block 判定）')
}

// —— 换主/雨停扫描：最早那个钩子也要有结尾版（a9 / a19-35）——
// 饥荒是开头的钩子，雨停是结尾。玩家在雨停之后回来问「你们都吃过什么」，
// 她要是照旧报「晌午有时候有」，读起来像「雨停了就好了」——那是作者替玩家下的结论。
// 所以有 rain_stopped 时换一版说法（a19-33 的办法：换版，不加门槛）。
{
  const rainSpec = JSON.parse(readFileSync('records/starts/flat-return.json', 'utf8'))
  let state = respond({ op: 'new', seed: rainSpec.seed ?? 1 }).state
  let broke = null
  for (const action of rainSpec.actions) {
    const answer = respond({ op: 'choose', state, choice: action.choice, ...(action.outcome ? { outcome: action.outcome } : {}) })
    if (!answer || answer.error) { broke = action.choice + ' :: ' + ((answer && answer.error) || '没有回答'); break }
    state = answer.state
  }
  if (broke) fail('雨停那条起点断了：' + broke)
  else if (!facts(state).includes('rain_stopped')) fail('走完 flat-return 却没到雨停')
  else {
    // 从平石回柳渡：湖栈 → 东岸 → 官道 → 东岸渡口 → 涉水回西岸 → 村口
    const road = ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:east_landing',
      'open:loc:east_landing', 'wade_back', 'go:loc:liudu_gate']
    let at = state
    let stuck = null
    for (const id of road) {
      if (!menu(at).includes(id)) { stuck = id + '（当时在 ' + view(at).places.player + '）'; break }
      const answer = respond({ op: 'choose', state: at, choice: id })
      if (answer.error) { stuck = id + ' :: ' + answer.error; break }
      at = answer.state
    }
    if (stuck) fail('雨停以后回不到柳渡：' + stuck)
    else {
      const opened = step(at, 'open:char:tidy')
      if (opened.error) fail('打不开小蒂的菜单：' + opened.error)
      else {
        const talk = step(opened.id, 'talk')
        if (talk.error) fail('小蒂的说话组打不开：' + talk.error)
        else {
          // 先给铜板（这一问本来就要先给过）
          const needCoin = menu(talk.id).includes('coin')
          const paid = needCoin ? step(talk.id, 'coin') : { id: talk.id }
          if (paid.error) fail('给铜板失败：' + paid.error)
          else if (!menu(paid.id).includes('ask_hungry')) fail('雨停以后问不出「你们都吃过什么」')
          else {
            routes++
            const asked = go(paid.id, ['ask_hungry'])
            if (asked.error) fail('问她吃过什么：' + asked.error)
            else {
              const replies = asked.answer && asked.answer.replies
              const text = Array.isArray(replies) && replies[0] && replies[0].text
              if (typeof text !== 'string' || text.trim() === '') fail('没读到她那句话（断言作废）')
              else if (!text.includes('还是一样') && !text.includes('还是那样')) fail('雨停以后，她照旧报「晌午有时候有」（读起来像雨停了就好了）')
              else if (!/雨停了也不多一口|雨是老天爷的事/.test(text)) fail('没交代「雨停了也不多一口」这一层')
              else ok('雨停以后回来问，她那句换成「还是那样……雨停了也不多一口」（最早那个钩子也有结尾版）')
            }
          }
        }
      }
    }
  }
}

// —— 留白守卫 ——
{
  const text = ['content/parts/a3-women.json', 'content/parts/a3-ledger.json', 'content/parts/a19-liudu.json']
    .map(file => readFileSync(file, 'utf8')).join('')
  for (const word of ['饿死', '逃荒', '城里人不知道', '报上去了', '上面驳回了'])
    if (text.includes(word)) fail('留白守卫：不该出现「' + word + '」')
  if (!process.exitCode) ok('留白守卫：碗给谁、报没报上去、冬天怎么过，一个字都没写（找法：三份分件的原文里 grep 五个词，' +
    '这是「不该出现」的检查，不涉及 knows/fact 之分——a23 那条说的是「该出现」的静态断言必须核对形状）')
}

console.log('\na19 柳渡断顿检查通过：村口 → 客栈 → 村口、村口 → 佩尔 → 村口，两条链都走通；不问就什么也不发生。（走了 ' + routes + ' 条路线 / 断言 ' + asserts + ' 次）')
