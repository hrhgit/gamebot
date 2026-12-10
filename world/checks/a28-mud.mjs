
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

// 兜底装在文件顶部（a29 的第十种：装在末尾附近 = 「它还没来得及说话」）。
// 红要能看出红在哪儿，所以脚本本身抛错时也要打一句人话。
// 兜底读到的每一个变量都必须声明在它之前（a21 的 TDZ 坑：正着跑看不出来，只在负控里抛）。
const crashLog = []
globalThis.__a28Crash = crashLog
process.on('uncaughtException', error => {
  const why = error && error.message ? error.message : String(error)
  crashLog.push('检查中途抛错（不是断言失败，是脚本本身坏了）：' + why)
  process.exitCode = 1
  // 模块求值失败以后，正文后面的 finish() 永远不会被执行——所以兜底必须自己收口，
  // 否则它只打一句栈、不出现「检查【未通过】」，等于什么都没说（a18 的条件④）。
  try { finish() }
  catch (inner) {
    // 兜底自己也坏了——这时屏幕上只剩一串 ✓ 和 exit=1，没有一句解释。
    // 所以这一层必须自己打一句最小的话（不依赖 finish、不依赖 problems）。
    console.error('✗ a28 检查收口时又抛了一次（兜底自己也坏了）：' + (inner && inner.message ? inner.message : inner))
    console.error('✗ 上面那些 ✓ 只到抛错那一处为止；此后各节未执行。exit=1 是可信的，红在哪里不可信。')
    process.exitCode = 1
  }
})
process.on('unhandledRejection', error => {
  const why = error && error.message ? error.message : String(error)
  crashLog.push('检查有未处理的异步拒绝：' + why)
  process.exitCode = 1
})

// 自锚：行数在运行时算，注释里不复述。
{
  const self = readFileSync(new URL(import.meta.url), 'utf8')
  console.log('自锚：本文件 ' + self.split('\n').length + ' 行')
}

const problems = []
let checked = 0
const check = (ok, msg) => { checked++; if (!ok) problems.push(msg); console.log((ok ? '✓' : '✗') + ' ' + msg) }

const api = createApi()
const respond = typeof api === 'function' ? api : api.respond.bind(api)
const readStart = id => JSON.parse(readFileSync('records/starts/' + id + '.json', 'utf8'))
// 「读到了结果」和「内容是那样」是两条断言（a15 的写法）：走不通时先红第一条，不再往下碰 null。
const present = (v, label) => { check(v !== null && v !== undefined, label); return v !== null && v !== undefined }
class StopCheck extends Error {}
const finishAndStop = () => { finish(); throw new StopCheck('停止') }

let reachedEnd = false
let reported = false
function finish() {
  if (reported) return null
  for (const c of crashLog) if (!problems.includes(c)) problems.push(c)
  reported = true
  const verdict = problems.length ? '未通过' : '通过'
  console.log('a28 沼泽深处那道印子检查【' + verdict + '】：' + checked + ' 条断言（通过 ' + (checked - problems.length) + ' · 失败 ' + problems.length + '）')
  // 退出码要在这里就定：提前结束那条 return 会把下面那行跳过，于是坏世界 exit=0（我自己刚踩到）
  if (problems.length) process.exitCode = 1
  // 三栏是写死的文案：提前结束时不能照打，否则它会声称验过一件根本没走到的事。
  if (!reachedEnd) {
    // 第⑤件：控制流不会回到原处（a21 的实测），所以读者容易把「没有输出」读成「那些节通过了」。
    // 必须明说：此后各节【没有执行】——不是它们通过了。
    console.log('  ⚠ 本次没走到最后：此后各节【未执行】——不是它们通过了。')
    console.log('  本段做到的：走到 ' + checked + ' 条断言为止（共 ' + problems.length + ' 条失败）；后面没跑到的节，一条都没验')
    console.log('  未走到（一律不算通过）：收场互斥、判定三档、回看幂等、世界自走——原因见下面列的失败')
    // 真因必须在 return 之前打出来，否则本次跑失败却看不到为什么失败（a18 条件④）
    for (const p of problems) console.log('  · ' + p)
    return null
  }
  console.log('  验过了：入口三向、三条收场互斥、判定三档 changes 两两不同、收场后不空门、世界自己走一拍、回看项可重复但幂等')
  console.log('  只布了防线：正文不出现解释性词（扫的是词表，不是读语义）、选项标签全中文（扫的是字符集，不是读语气）')
  console.log('  没验的：读起来顺不顺、那道印子玩家能不能看懂——这三条要人读，我没有独立盲测样本')
  for (const p of problems) console.log('  · ' + p)
  if (problems.length) process.exitCode = 1
  return null
}
const ENTRY_OPT = 'open:item:a28_mud_words'   // 走到跟前以后它是 open（走动的最后一步是 go:item，选完这一屏就换成 open:）

function snapshot(st) {
  const m = respond({ op: 'choices', state: st })
  const v = m.audit?.view ?? {}
  return { st, mode: m.mode, choices: m.choices.map(c => c.id), facts: v.facts ?? [], numbers: v.numbers ?? {}, known: v.knownThings ?? [], place: v.places?.player }
}
// 走不通时不要 throw——throw 会让后面所有断言一条都不跑、末行的三栏也不打，
// 负控里那看起来就像「崩在第一条」而不是「红在预期那条上」（a9 ②b：要证明红的是预期那一条）。
// 所以把它记成一条失败断言，返回 null，让其余断言继续跑。
function replay(id) {
  const reg = readStart(id)
  let st = respond({ op: 'new', seed: reg.seed }).state
  for (const [index, act] of reg.actions.entries()) {
    const r = respond({ op: 'choose', state: st, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) })
    if (r.error) {
      check(false, id + ' 第 ' + (index + 1) + '/' + reg.actions.length + ' 步 ' + act.choice + ' 走到了：' + r.error)
      return null
    }
    st = r.state
  }
  return snapshot(st)
}
function take(st, id, outcome) {
  const r = respond({ op: 'choose', state: st, choice: id, ...(outcome ? { outcome } : {}) })
  if (r.error) return null
  return { ...snapshot(r.state), changes: r.changes ?? [], text: r.text ?? '' }
}

try {
// ── 1. 入口三向：早（还没到台阶尽头）/ 当时（这一屏有它）/ 晚（收场以后还能回看） ──
{
  const reg = readStart('a28-mud-entry')
  const before = reg.actions.slice(0, 6)
  let st = respond({ op: 'new', seed: reg.seed }).state
  let early = null
  for (const [i, act] of before.entries()) {
    st = respond({ op: 'choose', state: st, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) }).state
    if (i === before.length - 1) early = snapshot(st)
  }
  check(early && !early.choices.includes(ENTRY_OPT), '还没走到石阶尽头，这一屏没有那道印子的入口（' + (early ? early.choices.length : 0) + ' 项里没有）')

  const at = replay('a28-mud-entry')
  if (!present(at, '入口那一屏读到了')) finishAndStop()
  check(at.choices.includes(ENTRY_OPT), '走到石阶尽头再往回一站，走动状态里出现 ' + ENTRY_OPT)
  check(at.mode === 'walk', '这一屏是走动状态，不是卡在菜单里')
  const opened = take(at.st, ENTRY_OPT)
  check(opened && opened.mode === 'menu', '点它是打开菜单，不是直接做成事')
  const first = opened ? opened.choices.filter(c => c !== 'back') : []
  check(first.length >= 1 && first.includes('look_words'), '开屏第一项是「先看清那是什么」（' + first.join(' / ') + '）')
  const seen = opened && take(opened.st, 'look_words')
  const after = seen ? seen.choices.filter(c => c !== 'back') : []
  check(after.length >= 4, '看完以后才算得上有四件事可做（' + after.join(' / ') + '）')
  check(opened && !opened.facts.some(f => f.startsWith('a28_')), '刚打开这一步什么都没写（这一屏还只是看）')
}

// ── 2. 三个收场各写自己的键，且互斥 ──
{
  const traced = replay('a28-mud-traced')
  if (!present(traced, '描一遍那条读到了')) finishAndStop()
  check(traced.facts.includes('a28_words_traced'), '描一遍 → a28_words_traced')
  check(traced.known.includes('a28_mud_comes_back'), '描一遍学到「泥会回过来」（学到的事，不是只记一个事实）')
  check(!traced.facts.includes('a28_words_lifted') && !traced.facts.includes('a28_words_left'), '描过以后另外两个收场的事实不成立（三条互斥）')

  const lifted = replay('a28-mud-lifted')
  if (!present(lifted, '挪石头那条读到了')) finishAndStop()
  check(lifted.facts.includes('a28_words_lifted'), '挪开石头 → a28_words_lifted')
  check(lifted.known.includes('a28_words_underneath'), '挪开石头学到「底下还有一层」')

  const left = replay('a28-mud-left')
  if (!present(left, '什么都没碰那条读到了')) finishAndStop()
  check(left.facts.includes('a28_words_left'), '什么也没碰 → a28_words_left')
}

// ── 3. 判定三档：changes 两两不同，失败不写收场、失败还能再来（a9-23 / a16 的可判判据） ──
{
  const entry = replay('a28-mud-entry')
  if (!present(entry, '判定那一段入口读到了')) finishAndStop()
  const plain = take(entry.st, ENTRY_OPT)
  const seen = plain && take(plain.st, 'look_words')
  const rows = {}
  for (const outcome of ['success', 'partial', 'failure']) rows[outcome] = take(seen.st, 'lift_the_stone', outcome)
  const sig = r => JSON.stringify((r?.changes ?? []).slice().sort())
  check(sig(rows.success) !== sig(rows.partial), 'success 与 partial 的 changes 不同')
  check(sig(rows.partial) !== sig(rows.failure), 'partial 与 failure 的 changes 不同')
  check(sig(rows.success) !== sig(rows.failure), 'success 与 failure 的 changes 不同')
  check(rows.failure && !rows.failure.facts.includes('a28_words_lifted'), 'failure 不写收场事实')
  check(rows.partial && rows.partial.facts.includes('a28_words_shifted'), 'partial 也留了痕（石头偏了半指），但不写收场事实')
  check(rows.partial && !rows.partial.facts.includes('a28_words_lifted'), 'partial 不算挪开（底下那一层还是没看见）')
  check(rows.partial && !rows.partial.choices.includes('lift_the_stone'), 'partial 以后不能再抬（石头已经坐实——这是这一档的代价）')
  check(rows.failure && rows.failure.numbers['health(player)'] < 10, 'failure 有代价（掉血），不是空手而归')
  check(rows.failure && rows.failure.choices.includes('lift_the_stone'), 'failure 以后还能再试（不是一次性耗尽）')
  check(rows.success && rows.success.known.includes('a28_words_underneath') && !(rows.partial.known ?? []).includes('a28_words_underneath'),
    '只有 success 看得到底下那一层（partial 只是把眼睛凑到缝上）')
}

// ── 4. 收场以后再打开：不许空门，只剩那一句回看 ──
{
  for (const [id, wanted] of [['a28-mud-traced', 'look_after_traced'], ['a28-mud-lifted', 'look_after_lifted'], ['a28-mud-left', 'look_after_left']]) {
    const done = replay(id)
    check(done.choices.includes(ENTRY_OPT), id + '：收场以后那件东西还在（能回看）')
    const again = take(done.st, ENTRY_OPT)
    check(again && again.choices.filter(c => c !== 'back').length >= 1, id + '：再点进去至少还有一项（不是空门）')
    check(again && again.choices.includes(wanted), id + '：再点进去是 ' + wanted + ' 那一句')
  }
}

// ── 5. 世界自己走：玩家走开以后水也涨；回来那半截已经隔水看了 ──
{
  const reg = readStart('a28-mud-left')
  let st = respond({ op: 'new', seed: reg.seed }).state
  for (const act of reg.actions) st = respond({ op: 'choose', state: st, choice: act.choice, ...(act.outcome ? { outcome: act.outcome } : {}) }).state
  let rose = false
  for (let i = 0; i < 80 && !rose; i++) {
    const m = respond({ op: 'choices', state: st })
    const here = m.audit?.view?.places?.player
    const move = m.choices.find(c => c.kind === 'go' && c.id.startsWith('go:loc:') && c.id !== 'go:' + here)
    if (!move) break
    st = respond({ op: 'choose', state: st, choice: move.id }).state
    rose = (respond({ op: 'choices', state: st }).audit?.view?.facts ?? []).includes('a28_water_rose_once')
  }
  check(rose, '玩家走开以后水自己涨上来（a28_water_rose_once）——不等玩家')
  if (rose) {
    // 涨水那一刻玩家可能在别的屏上（来回走的时候落点不定），先走回沼泽·深处
    for (let i = 0; i < 8; i++) {
      const m = respond({ op: 'choices', state: st })
      if (m.audit?.view?.places?.player === 'loc:marsh_deep') break
      const back = m.choices.find(c => c.kind === 'go' && c.id === 'go:loc:marsh_deep')
      if (!back) break
      st = respond({ op: 'choose', state: st, choice: back.id }).state
    }
    const snap = snapshot(st)
    const openIt = snap.choices.find(c => c === ENTRY_OPT)
    check(Boolean(openIt), '水涨以后那件东西还在屏上')
    if (openIt) {
      const opened = take(st, openIt)
      const menu2 = opened && opened.choices.filter(c => c !== 'back') || []
      check(menu2.includes('look_after_water'), '水涨以后这一屏多出「看水面到哪儿了」（' + menu2.join(' / ') + '）')
      const back = opened && take(opened.st, 'look_after_water')
      check(back && back.known.includes('a28_water_half_seen'), '水涨以后回看，那半截已经隔水看了（a28_water_half_seen）')
    }
  }
}

// ── 6. 留白守卫：一个字都不解释「是谁写的」「写给谁」「台阶通向哪儿」 ──
{
  const part = JSON.parse(readFileSync('content/parts/a28-mud.json', 'utf8'))
  const flat = JSON.stringify(part)
  const forbidden = ['国王', '戒指', '湖', '布兰', '老鸦', '埃德', '王后', '魔法', '法术', '巫', '咒', '神父', '神灵', '他写的', '有人写', '写给']
  const hits = forbidden.filter(word => flat.includes(word))
  check(hits.length === 0, '正文里不出现解释性词（扫了 ' + forbidden.length + ' 个）：' + (hits.length ? hits.join('、') : '一个都没有'))
  const claims = ['台阶通向', '通到哪儿', '底下是水', '底下有人', '他在数', '同一个人']
  const got = claims.filter(word => flat.includes(word))
  check(got.length === 0, '不替玩家说出「台阶通向哪儿 / 底下是什么 / 是谁」：' + (got.length ? got.join('、') : '一句都没有'))
  const labels = (part.menus ?? []).flatMap(m => (m.options ?? []).map(o => o.label))
  const named = labels.filter(label => /[A-Za-z]/.test(label))
  check(named.length === 0, '选项标签里没有引擎词（' + labels.length + ' 条标签全中文）')
}


// ── 7. 「写了没人读」的四层判法（a9 · 第四层）：可重复 + 幂等 = 合法，不是缺陷 ──
//
// 我这片有九个 learn 键没有任何人读（a28_traced_trace_seen 等）。它们的用法是
// 「再看一眼」那一项：永远可点（闸里没有自锁），而 changes 只有 learn，没有 add/set/give。
// 所以反复点世界不会累积任何东西——按 a9 的定版，这一种是「再看一次」，合法。
// 这条断言把它钉成「测出来的」，而不是「我说它是合法的」。
{
  const pairs = [['a28-mud-traced', 'look_after_traced'], ['a28-mud-lifted', 'look_after_lifted'], ['a28-mud-left', 'look_after_left']]
  for (const [id, viewId] of pairs) {
    const done = replay(id)
    if (!present(done, id + ' 的回看屏读到了')) finishAndStop()
    const opened = take(done.st, ENTRY_OPT)
    const once = opened && take(opened.st, viewId)
    const twice = once && take(once.st, viewId)
    const side = r => (r?.changes ?? []).some(c => c.add !== undefined || c.set !== undefined || c.give !== undefined || c.move !== undefined)
    check(once !== null, id + '：' + viewId + ' 点得动')
    check(once && !side(once), id + '：' + viewId + ' 只有 learn，没有 add/set/give/move（幂等）')
    check(twice !== null && !side(twice), id + '：' + viewId + ' 再点一次世界不累积（可重复但幂等 = 合法，不是刷取漏洞）')
  }
}

  reachedEnd = true
} catch (error) {
  if (!(error instanceof StopCheck)) throw error
}
finish()
