/*
 * a8 共用实现（被 checks/a8-relay.mjs 与 checks/a8-starts.mjs 各自 import）
 *
 * **为什么存在**：a8-relay.mjs 拆成两份顶层入口时，基座（计数/兜底/自锚）和零节辅助（ids/step/run/
 *   fromStart/view/sit/sitUntil/backOut 等）必须只有一份 —— 复制基座会带来它自己的兜底和自锚，
 *   而那是「整份检查」的性质，不是「子集」的。（我 21:00 试过复制，5 秒就崩在自锚上。）
 *
 * **maintainer 的两条硬约束**（2026-12-05 21:19）：
 *   ① 共用模块导出初始化函数和纯辅助逻辑 —— 所以这里导出 `createRelayContext()`，由入口传入自己的
 *      `url`；**源码读取、异常行定位都指向入口那块 url**，不指向本文件。
 *   ② 世界载入失败要保留非零退出 —— 所以这里**不吞** warmWhy，交给入口各自决定（两份都该非零退出）。
 *
 * **本文件不做任何断言、不写任何文件、不计数** —— 计数器和 fail/ok 由入口自己造好再传进来。
 */
import { readFileSync } from 'node:fs'

export function createRelayContext ({ respond, url, route }) {
  // url = 入口文件的 url（源码读取、异常行定位都用它，不用本文件的）
  const realLeaf = o => {
    const all = (o.changes ?? []).concat(...Object.values(o.outcomes ?? {}).map(v => (v && v.changes) || []))
    return all.some(c => c.give || c.move || c.learn || c.add !== undefined || c.set !== undefined)
  }

  const choices = id => (respond({ op: 'choices', state: id }).choices ?? [])
  const ids = id => choices(id).map(row => row.id)
  // ⚠ **加了一层按 state 对象的缓存**：`view(id)` 在同一 state 上是纯函数（同样的 state 出同样的 view）——
  //   而第 156 节每步都要取一次 view，51 条起点 × 1558 步 = 1558 次；缓存之后同一 state 只算一次。
  //   **而这不改变任何判据**：它只是把「算第二遍」变成「拿第一遍的结果」。
  const viewCache = new WeakMap()
  const view = id => { const k = id && typeof id === 'object' ? id : null; if (k && viewCache.has(k)) return viewCache.get(k); const v = respond({ op: 'choices', state: id }).audit.view; if (k) viewCache.set(k, v); return v }
  const facts = id => view(id).facts
  const has = (id, fact) => facts(id).includes(fact)
  const knows = (id, thing) => (view(id).knownThings ?? []).includes(thing)
  const label = (id, choice) => (choices(id).find(row => row.id === choice) ?? {}).label

  // ⚠ **没有第 4 参**（maintainer 2026-12-05 22:5x：「既然 recorded 无消费者，也无需为这一节留透传字段」）。
  //   我这一夜加过一次 `actualOutcome` 的透传，而没有任何断言读它 —— **那不是「留个口子」，「留个口子」和「已经接上」在屏幕上一样。**
  //   而基础重放那边**已经按各文件的登记 seed 逐条和 actualOutcome 对照过了**，所以这里不必重复。
  function step (id, choice, outcome) {
    if (!ids(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + ids(id).join(', ') }
    const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
    return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
  }
  function run (id, route) {
    let current = id
    for (const spec of route) {
      const [choice, outcome] = Array.isArray(spec) ? spec : [spec, undefined]
      const next = step(current, choice, outcome)
      if (next.error) return next
      current = next.id
    }
    return { id: current }
  }
  // ⚠ **加缓存（这一轮）：团队检查因为这份脚本跑太久而超时（74 秒）。**
  //   而 54 次 `fromStart` 每次都要从开局重放整条起点 —— **同一份起点被反复重放十几遍。**
  //   **缓存的是「重放到哪一屏」，而 `route()` 计数单独照加** —— 因为那个数记的是「我跳了几次」，
  //   不是「我算了几次」。**而 `route()` 的语义不能因为加缓存而变**（自锚② 用它判「跑得够不够多」）。
  const startCache = new Map()
  // 第 107 节收、第 156 节用（省一次重放 —— 团队检查有超时线）
  const startStates = []
  const onRoute = typeof route === 'function' ? route : () => {}
  function fromStart (startId) {
    onRoute()
    if (startCache.has(startId)) return startCache.get(startId)
    const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', url), 'utf8'))
    const at = run(respond({ op: 'new', seed: file.seed }).state, file.actions.map(a => [a.choice, a.outcome]))
    startCache.set(startId, at)
    return at
  }
  // a1 那条：**生产路径的每一份拷贝都要共享同一段代码**——
  // 原来这里有 3 份逐字相同的 nowsOf（只有参数名不同），改一份另两份不会跟着改。
  const nowsOf = (node, out = []) => {
    if (!node || typeof node !== 'object') return out
    if (Array.isArray(node)) { for (const x of node) nowsOf(x, out); return out }
    if (typeof node.now === 'string') out.push(node.now)
    for (const k of Object.keys(node)) nowsOf(node[k], out)
    return out
  }
  // 读别人分件时的安全解析：坏文件不让整轮崩，但必须如实报「哪个文件坏了、这一条因此没验成」。
  const badParts = []
  const safePart = (f) => {
    try { return JSON.parse(readFileSync(new URL('../content/parts/' + f, url), 'utf8')) }
    catch (e) { if (!badParts.includes(f)) badParts.push(f); return null }
  }
  function sit (id, times) {
    let current = id
    if (!ids(current).includes('sit_by_the_trough')) {
      if (!ids(current).includes('open:loc:post_halt')) return { error: '这一屏打不开亭子：' + ids(current).join(', ') }
      const opened = step(current, 'open:loc:post_halt')
      if (opened.error) return opened
      current = opened.id
    }
    for (let i = 0; i < times; i++) {
      if (!ids(current).includes('sit_by_the_trough')) return { error: '坐下这一项不在了：' + ids(current).join(', ') }
      const next = step(current, 'sit_by_the_trough')
      if (next.error) return next
      current = next.id
    }
    return { id: current }
  }
  function sitUntil (id, fact, limit = 40) {
    let current = id
    if (!ids(current).includes('sit_by_the_trough')) {
      const opened = step(current, 'open:loc:post_halt')
      if (opened.error) return opened
      current = opened.id
    }
    for (let i = 0; i < limit; i++) {
      if (has(current, fact)) return { id: current }
      const next = step(current, 'sit_by_the_trough')
      if (next.error) return next
      current = next.id
    }
    return { error: '坐了 ' + limit + ' 拍，' + fact + ' 还不成立' }
  }
  const backOut = id => (ids(id).includes('back') ? step(id, 'back').id : id)

  return { realLeaf, choices, ids, view, facts, has, knows, label, step, run, fromStart, startStates, nowsOf, safePart, badParts, sit, sitUntil, backOut }
}
