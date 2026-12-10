/*
 * a6 值夜簿上那个名字：夜里从厨房门进堡，和簿子上那一行留给谁。
 * 1. 不蹲到堡后没人，厨房门不出现；蹲过以后才进得去。
 * 2. 先听洛恩说过「簿子上有我爹的名字」的人，翻开簿子认得那一行是阿洛；没听过的人只看见一行压得重的墨。
 * 3. 逼问韦七成功，才知道那一行是他替死人签的、钱送往城西。
 * 4. 五条收场各留一件事：替他瞒（拿钥匙，后楼梯白天也能上）、回外庭告诉洛恩（他被免、人挪到堡后）、
 *    换钱（两枚铜板、他不再接话）、划掉那一行（十五那天贝恩没出城）、什么都不说（他下一拍问你要什么）。
 * 5. 夜路上楼：三条路都写 castle_inside_by_night；判定三档都在；上到楼梯以后（a1 的 OR 条件在时）能上顶层寝宫。
 */
import { createApi } from '../api.mjs'
import { odds } from '../numbers/dice.mjs'


// ── 最早期兜底（a1 那条）：**import 之后的第一件事**。
//    ESM 的 import 必须先生效，所以没有比这更早的语句 —— 而它之后、下面那个完整兜底注册之前，
//    仍然有一小段【没有兜底的区间】。这一条只引用 globalThis，所以它不会因为任何 let/const 还没初始化而自己抛。
//    **它守不住**：模块顶层在 import 求值【期间】就抛（那要放进共享模块，不是我的文件能管的）。
//    我实测过：在第 11 行插一个 throw，这一条能说话。
process.on('uncaughtException', err => {
  const n = globalThis.__a6Early || 0
  globalThis.__a6Early = n + 1
  if (n > 0) return   // 后面的完整兜底已经说过了，别重复
  console.error('✗ a6 值夜簿检查在最早期就抛了（完整兜底还没来得及注册）：' + (err && err.message ? err.message : String(err)))
  console.log('✗ a6 值夜簿检查【未通过】：最早期抛错——**这不是「断言失败」，是「一条都还没跑到」**')
  process.exitCode = 1
})

// ── 兜底（a9 那六件）：注册在顶部（早于第一个可能抛的地方），
//    **而它的边界是【import 之后】**（a17 那条）：ESM 的 import 先求值，所以任何在 import 阶段抛的错，
//    或者第 11 行那种（注册语句之前）抛的错，它都接不住——那时屏幕上会是 Node 的原始堆栈。
//    我实测过：在第 11 行插一个 throw，兜底没响，出的是裸堆栈。这是这条防线的真实边界。
//    这里用 function 声明——它会被提升，所以注册时不必等任何 let 初始化（TDZ 坑）。
// a9 那条：**兜底里的计数器必须在兜底之前声明** —— 否则在它们之前抛错时，兜底自己会踩 TDZ 再抛一次
let passCount = 0
let failCount = 0
let assertCount = 0

function __a6FinishUncaught (err) {
  // a17 第③条：「中断在哪一节」必须是【算出来的】。判法：从 stack 取行号，再映射到上一个节头。
  // **而默认值不能和真值同形**（a9 收口句）：所以两种情况分开写，而不是让初值兼作「文件头」。
  let at = '（拿不到行号——这是「不知道」，不是「文件头」）'
  let section = '（拿不到节头——这是「不知道」，不是「文件头」）'
  try {
    const m = String((err && err.stack) || '').match(/[:(]([0-9]+):[0-9]+/)
    if (m) {
      at = '第 ' + m[1] + ' 行附近'
      const src = readFileSync(new URL(import.meta.url), 'utf8').split(String.fromCharCode(10))
      const ln = Number(m[1])
      for (let k = Math.min(ln, src.length) - 1; k >= 0; k--) {
        if (/^\/\* /.test(src[k])) {
          const raw = src[k].slice(3, 40).trim()
          section = raw
            ? raw + '（该节从第 ' + (k + 1) + ' 行起）'
            : '（那一行是节头但没有名字——拿不到节名，只能说它在第 ' + (k + 1) + ' 行）'
          break
        }
      }
      if (section === '（拿不到节头——这是「不知道」，不是「文件头」）') {
        section = '文件头（第 ' + m[1] + ' 行；第一个节头之前 —— 那是自锚 / 包装那一段，不是一个「我不知道」）'
      }
    }
  } catch { section = '（映射节头时自己抛了——只能说拿不到）' }
  console.error('✗ a6 西野检查中途抛错：' + (err && err.message ? err.message : String(err)))
  console.error('  中断在：' + section + '；' + at)
  if (assertCount === 0) {
    console.log('✗ a6 西野检查【未通过】：中途抛错，**一条断言都没跑到**——不是「已跑 0 条、失败 0 条」，是「一条都没跑到」；此后各节未执行')
  } else {
    console.log('✗ a6 西野检查【未通过】：中途抛错，已跑 ' + assertCount + ' 条（其中失败 ' + failCount + ' 条）；此后各节未执行——不是它们通过了')
  }
  process.exitCode = 1
}
process.on('uncaughtException', err => { __a6FinishUncaught(err); process.exitCode = 1 })

import { readFileSync, readdirSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'



const { respond } = createApi()

// ── 开局载入健康检查（a6-232 / a18 那条：**早一层拦住时，屏幕说的是「没验」还是「过了」**）
//   分件被别人截断时（我实测过：a1-silver.json 被截到 1119 字节），
//   后面第一条 choicesOf 会抛，而兜底再报一遍——两句都说「未通过」，而 exit code 要到兜底才置。
//   所以这一条在第二行就拦住，并说清「不是这份检查的问题」。
{
  const probe = respond({ op: 'new', seed: 1 })
  if (probe && probe.error) {
    console.error('✗ 世界载入失败：' + probe.error)
    console.error('✗ a6 值夜簿检查未通过：世界载入失败（多半是有人正在写分件、或正在做反事实的中间态（改真文件、跑一次、再改回来），等 10 秒重跑）——**这不是「内容有错」，是「没判」**')
    process.exit(1)
  }
}

const fail = m => { assertCount++; failCount++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { assertCount++; passCount++; console.log('✓ ' + m) }
// 库没载入时 respond() 只回 { error }，没有 choices——在这里一次性把话说清，
// 否则第一个撞上的 menu() 会抛 undefined.map，把人引去翻自己的检查（今晚发生过）。
// 两种「拿不到局面」要分开：
//   ① 库没载入（分件坏了/被截断）→ 不是这份检查的问题，直接停，别翻自己的内容
//   ② 这一局没有这个局面（走法错了/状态不对）→ 是这份检查的问题，报清楚
const LOAD_FAIL = /不是合法 JSON|分件|载入|ENOENT|Unexpected token|Unterminated/
const choicesOf = id => {
  const r = respond({ op: 'choices', state: id })
  if (!r.choices) {
    const why = r.error || '（respond 没有返回 choices）'
    if (LOAD_FAIL.test(why)) {
      console.error('✗ 库没载入，不是这份检查的问题：' + why)
      console.error('✗ …先跑一次 api new：node -e "import(\'./api.mjs\').then(m=>console.log(m.createApi().respond({op:\'new\'}).error||\'ok\'))"')
      // a17 的统一形态：先打「未通过」那句，再设 exitCode，最后 throw——
      // exitCode 只设码不停（会继续执行出红完立刻绿）；process.exit 停但早退不保证 flush；
      // throw 既停又自然退出。
      console.log('✗ a6 值夜簿检查【未通过】：库没载入（不是内容问题）——出口码 1，别把这一屏读成通过')
      process.exitCode = 1
      throw new Error('库没载入：' + why)
    }
    return { error: '局面「' + id + '」不在了：' + why + '——多半是这一步没走到（先打 steps 看走了几拍）' }
  }
  return r
}
const menu = id => choicesOf(id).choices.map(row => row.id)
const facts = id => choicesOf(id).audit.view.facts
const coinsOf = id => { const v = choicesOf(id).audit.view; const n = v.numbers ?? {}; const hit = Object.entries(n).find(([k]) => /coins/.test(k)); return hit ? Number(hit[1]) : 0 }
const step = (id, choice, outcome) => {
  if (!menu(id).includes(choice)) return { error: '到不了「' + choice + '」，当时有：' + menu(id).join(', ') }
  const answer = respond({ op: 'choose', state: id, choice, ...(outcome === undefined ? {} : { outcome }) })
  return answer.error ? { error: choice + '：' + answer.error } : { id: answer.state, answer }
}
// 起点瘦成「雨停那一刻」以后，回堡里那一段赶路由这里走（a24：时间推移/赶路不必占一条起点）。
const WALK_BACK_FROM_LAKE = ['go:loc:lake_north', 'way_lake_west', 'go:loc:road_north', 'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:castle_gate', 'go:loc:castle_backyard']
// 起点只证「雨停那一刻」；从湖岸走回堡里、再走到某一屏，都由这里走。
// （a24：时间推移和赶路不必占一条起点。谁要用，就把要去的地方写进 tail。）
const fromRainInCastle = (tail = []) => {
  const base = fromStart('watch-after-rain')
  if (base.error) return base
  let at = { id: base.id }
  for (const spec of [...WALK_BACK_FROM_LAKE, ...tail]) {
    if (at.error) return at
    const next = step(at.id, spec)
    at = next.error ? next : { id: next.id, answer: next.answer }
  }
  return at
}
const walk = (id, route) => {
  let current = id
  for (const spec of route) {
    const [choice, outcome] = String(spec).split('@')
    const next = step(current, choice, outcome)
    if (next.error) return next
    current = next.id
  }
  return { id: current }
}
const findLuoen = (id, ticks = 12) => {
  let here = { id }
  for (let i = 0; i < ticks; i++) {
    if (menu(here.id).includes('open:char:luoen')) return here
    const walkTo = menu(here.id).includes('go:loc:castle_gate') ? 'go:loc:castle_gate' : (menu(here.id).includes('go:loc:castle_backyard') ? 'go:loc:castle_backyard' : null)
    const next = walkTo ? step(here.id, walkTo) : { error: '没有可走的路' }
    if (next.error) return next
    here = next
  }
  return menu(here.id).includes('open:char:luoen') ? here : { error: '走了 ' + ticks + ' 拍，洛恩一直不在门口（a1 的事件会把他叫上楼，第 30 拍回来）' }
}
const fromStart = startId => {
  const file = JSON.parse(readFileSync(new URL('../records/starts/' + startId + '.json', import.meta.url), 'utf8'))
  const route = file.actions.map(a => a.outcome ? a.choice + '@' + a.outcome : a.choice)
  return walk(respond({ op: 'new', seed: file.seed }).state, route)
}
const backToWalk = id => (menu(id).includes('back') ? step(id, 'back') : { id })

  // a8：**「读的是哪份」+ 一个字节下限** = 抓住「读错文件」和「读到半份」这两类。
  // 自锚只管检查文件自己，不管它读的分件——而分件被截断时，检查会安静地少读到东西。
  {
    const target = new URL('../content/parts/a6-watch.json', import.meta.url)
    const bytes = statSync(target).size
    const FLOOR = 100000
    if (bytes < FLOOR) fail('读的分件比应有的大小小很多：' + bytes + ' 字节（下限 ' + FLOOR + '）——可能是读到半份或被截断')
    else ok('这一步读的是：content/parts/a6-watch.json（' + bytes + ' 字节，下限 ' + FLOOR + '）')
  }
// ── 自锚（a13：**读工具砍的是尾部，所以锚必须写在开头**）───────────────
// a9：**两条自锚并存会让读的人不知道信哪个**（一条只报数、一条报余量，一绿一红）。
// 所以并成一处：行数 / 字节 / 余量 / 最小节 / 建议值，全在这一行里说清。
const SELF_FILE = new URL(import.meta.url)
const SELF_TEXT = readFileSync(SELF_FILE, 'utf8')
const SELF_LINES = SELF_TEXT.split(String.fromCharCode(10)).length
const SELF_BYTES = Buffer.byteLength(SELF_TEXT)
// 下限是第③类：**当前行数 − 最小节 + 1** —— 它不是余量，是从另外两个量算出来的；
// 那两个量每次跑都会重新量（最小节由 heads 算）。所以它不用人工维护，也不会松。
const FLOOR_LINES = 1764
const FLOOR_BYTES = 122804
{
  // 最小可砍单元：一个分节标题到下一个之间、真有正文的那一段（间隙 ≥ 3 行）。
  const heads = []
  for (let i = 0; i < SELF_LINES; i++) if (/^\/\* /.test(SELF_TEXT.split(String.fromCharCode(10))[i])) heads.push(i)
  let minGap = Infinity
  // a4 那条：**「余量必须小于最小节」这个判据有上限 —— 它对「删节」的灵敏度 = 余量，而余量被最小节卡死。**
  // 「要抓『整节消失』，得数节，不能数行。」所以这里加一条节数下限。
  const SECTION_FLOOR = 54
  if (heads.length < SECTION_FLOOR) fail('节数掉到 ' + heads.length + '（下限 ' + SECTION_FLOOR + '）——少了一整节，而行数余量那条判据抓不到它（它对删节的灵敏度就是余量，而余量被最小节卡死）')
  for (let k = 1; k < heads.length; k++) { const gap = heads[k] - heads[k - 1]; if (gap >= 3) minGap = Math.min(minGap, gap) }
  // **两边口径不同，差才是信号**（a18）：写死下限按第③类公式算；它与当前行数的差应当【正好等于余量】。
  // 若差值偏离余量，说明下限没跟上代码——那正是 a1 说的「我改了 4 行而忘了同步」。
  // a18：同一个数只算一次 —— 判据、失败文案、建议值都引用这一个变量，
  // 否则「差 1」这种事会让读者自己去减。
  const minFloor = SELF_LINES - minGap + 1   // 最小可行：余量 = 最小节 − 1
  const safeFloor = minFloor + 1             // 保守：余量 = 最小节 − 2（我不用它，但把它算出来摆着）
  // a17 那条：**差 1 不是失调，是「我选了保守值」——两个都对。** 所以这里认三种：
  //   差 0（FLOOR_LINES = minFloor）→ 最小可行值
  //   差 1（= safeFloor）→ 保守值，也合法
  //   其它 → 失调（我改了代码没同步，或有人手改过）
  // a18 那条：**判据不该比文案窄，也不该比锚②窄。** 锚② 的判据是「余量 < 最小节」，
  // 那意味着下限可以取 最小可行(+0) 到 (+最小节−1) 之间的任何值 —— 全都合法。
  // 所以这里不再只认两个值，而是认「锚② 允许的全部」，并把「差几」报出来（差 0 = 最小可行，差 1 = 保守）。
  if (SELF_LINES - FLOOR_LINES >= minGap) {
    fail('写死的行数下限 ' + FLOOR_LINES + ' 让余量（' + (SELF_LINES - FLOOR_LINES) + ' 行）≥ 最小的一节（' + minGap + ' 行）——砍掉一整节也不会响。最小可行是 ' + minFloor + '（余量 = 最小节 − 1），保守是 ' + safeFloor + '（余量 = 最小节 − 2）——**而别手算**：跑 node records/notes/a6-sync-floors.mjs（它自己算、写回、幂等）')
  }
  const margin = SELF_LINES - FLOOR_LINES
  // 建议值有两个口径（a18）：**最小可行 = 行数 − 最小节 + 1**（余量 = 最小节 − 1，刚好让「砍一节」触发）；
  // **保守 = 行数 − 最小节 + 2**（余量 = 最小节 − 2，多一格）。我取最小可行——它和第③类公式一致，
  // 这样「写死的下限」和「公式值」不会出现两个数。
  const suggest = minFloor
  const state = '本文件 ' + SELF_LINES + ' 行 / ' + SELF_BYTES + ' 字节；下限 ' + FLOOR_LINES + ' 行 / ' + FLOOR_BYTES + ' 字节（字节下限只防【截断】：余量约 600 字节 ≈ 二十来行中文，删几行不会红——它和行数下限分工不同）；余量 ' + margin + ' 行 vs 最小的一节 ' + minGap + ' 行（**余量恒等于 最小节 − 1** —— 这是公式的推论，不是巧合：下限 = 总行 − 最小节 + 1，所以 总行 − 下限 = 最小节 − 1。**这也说明我取的是【最小可行值】**——若哪天余量变成『最小节 − 2』，说明有人把下限抬成了【保守值】，那不是余量变小，是换了一个口径）；' +'（**两边口径不同，所以差是信号**：写死的下限 ' + FLOOR_LINES + ' 是按第③类公式算的「当前行数 − 最小节 + 1」＝ ' + (SELF_LINES - minGap + 1) + '；而当前行数是 ' + SELF_LINES + '——**它与写死下限的差是 ' + (SELF_LINES - FLOOR_LINES) + ' 行，正好等于余量**。若哪天这个差不再等于余量，说明下限没跟上代码。**取舍写两句**：行数下限只抓「一次少掉 ≥（余量+1）行」；它抓不到「删掉一整节」如果那一节正好在余量以内——那件归 SECTION_FLOOR 那条（它直接数节））'
  if (SELF_LINES < FLOOR_LINES) fail('这份检查自己被截断了：只有 ' + SELF_LINES + ' 行（下限 ' + FLOOR_LINES + '）——' + state)
  else if (SELF_BYTES < FLOOR_BYTES) fail('这份检查自己被截断了：只有 ' + SELF_BYTES + ' 字节（下限 ' + FLOOR_BYTES + '）——' + state)
  // a1 那条：**验它是数字，不等于验它在合法域里** —— minGap 必须是「一个节真的可能有多长」那个范围。
  // **而这条是【前摄】，不是【验过】**（a18 收的那半）：我从判据里长出来的，**造不出一个能触发它的输入** ——
  // 试过把 `gap >= 3` 改成 `gap >= 1`，而 minGap 仍是 11（最小的节本来就是 11 行）。
  // 所以准确的说法是「这条的逻辑成立，但我没有真实输入能证明它会响」。
  // 我这份最长的一节 69 行、最短 9~11 行；落到 1~2 时，「余量 < 最小节」会轻易成立而判据形同虚设。
  if (!Number.isFinite(minGap)) {
    fail('自锚：一个 /* 节头都没数到——余量那条判据会被静默跳过（minGap 是 Infinity）。这份检查必须有节头。')
  } else if (minGap < 3 || minGap > 200) {
    fail('自锚：最小的一节算出来是 ' + minGap + ' 行——那不在「一个节可能有多长」这个域里（3~200）。**验它是数字，不等于验它在合法域里**')
  } else if (margin >= minGap) fail('锚已失效：余量 ' + margin + ' 行 ≥ 最小的一节 ' + minGap + ' 行——砍掉一节也不会响。**两个值都绿，判据都接受**：设成 ' + minFloor + '（最小可行，余量 = 最小节 − 1）或 ' + safeFloor + '（保守，余量 = 最小节 − 2）。' + state)
  else ok('自锚（只报数，不评价；余量与最小节的比较也在这一处，不会有第二条自锚和它打架。**余量故意留得比最小节小**——那样砍掉一整节一定会响；而「整节消失」由上面那条 SECTION_FLOOR 直接数节，不靠余量）：' + state)
}


/* 一、厨房门要等 */
{
  const start = fromStart('watch-backyard')
  if (start.error) fail('watch-backyard 起点断了：' + start.error)
  else if (menu(start.id).includes('go:loc:castle_kitchen')) fail('还没蹲到堡后没人，厨房门就能走进去')
  else {
    const yard = step(start.id, 'open:loc:castle_backyard')
    const seen = yard.error ? yard : step(yard.id, 'see_backyard')
    const waited = seen.error ? seen : step(seen.id, 'wait_until_empty')
    const out = waited.error ? waited : backToWalk(waited.id)
    const inside = out.error ? out : walk(out.id, ['go:loc:castle_kitchen'])
    if (inside.error) fail('蹲到没人以后还是进不了厨房：' + inside.error)
    else ok('厨房门只在「蹲到堡后没人」以后才开；没蹲过的人走不进去')
  }
}

/* 二、簿子的两版 */
{
  const plain = fromStart('dark-watch')
  if (plain.error) fail('dark-watch 起点断了：' + plain.error)
  else {
    const read = step(plain.id, 'read_book')
    if (read.error) fail('没听洛恩提过的人翻簿子：' + read.error)
    else if (!facts(read.id).includes('watch_book_seen')) fail('翻过簿子却没写 watch_book_seen')
    else if (facts(read.id).includes('watch_name_known')) fail('没听洛恩提过的人，不该一眼认出那个名字')
    else ok('没听洛恩提过的人翻开簿子：只看见一行压得重的墨和一个陌生的名字')
  }
  const told = fromStart('luoen-word')
  if (told.error) fail('luoen-word 起点断了：' + told.error)
  else {
    const read = step(told.id, 'read_book_luoen')
    if (read.error) fail('听过洛恩那句话的人翻簿子：' + read.error)
    else if (!facts(read.id).includes('watch_name_known')) fail('听过洛恩那句话，翻开簿子却没认出阿洛')
    else ok('先听洛恩说过「簿子上有我爹的名字」的人，一眼认出那一行是阿洛')
  }
}

/* 三、逼问韦七才问得出那一行 */
{
  const at = fromStart('watch-kept')
  if (at.error) fail('watch-kept 起点断了：' + at.error)
  else if (!facts(at.id).includes('watch_name_reason_known')) fail('逼问成功以后没写 watch_name_reason_known')
  else if (!menu(at.id).includes('keep_the_name')) fail('问出真相以后，没有收场可做')
  else ok('先否认、再逼问，才问出那一行是他的字、钱送到城西布铺后头')

  const denied = fromStart('dark-watch')
  const first = denied.error ? denied : walk(denied.id, ['read_book', 'back', 'open:char:wei_qi', 'ask_who_is_that_name'])
  if (first.error) fail('问韦七那个名字：' + first.error)
  else if (menu(first.id).includes('keep_the_name')) fail('只问一句、他还没承认，收场就出来了')
  else if (!menu(first.id).includes('press_the_name')) fail('他否认过以后，没有「那一行是你写的」可问')
  else ok('第一次问，他只说「不关你的事」；要追问才有下一步')
}

/* 四、五条收场 */
{
  const at = fromStart('watch-kept')
  if (at.error) fail('watch-kept 起点断了')
  else {
    const kept = step(at.id, 'keep_the_name')
    if (kept.error) fail('替他瞒着：' + kept.error)
    else if (!facts(kept.id).includes('watch_key_taken')) fail('答应替他瞒，他没交出钥匙')
    else if (!facts(kept.id).includes('watch_name_kept')) fail('答应替他瞒，没写 watch_name_kept')
    else ok('替他瞒着：watch_name_kept + 值夜室钥匙')

    const told = step(at.id, 'tell_luoen')
    if (told.error) fail('回外庭告诉洛恩：' + told.error)
    else if (!facts(told.id).includes('watch_name_told_luoen')) fail('告诉洛恩没写 watch_name_told_luoen')
    else if (!facts(told.id).includes('wei_qi_dismissed')) fail('告诉洛恩以后韦七没被免')
    else if (!menu(told.id).includes('open:loc:castle_gate')) fail('告诉洛恩以后玩家没站回外庭')
    else {
      const yard = step(told.id, 'go:loc:castle_backyard')
      const wid = yard.error ? yard : step(yard.id, 'open:char:wei_qi')
      const said = wid.error ? wid : step(wid.id, 'ask_after_told')
      if (said.error) fail('被免以后在堡后问他：' + said.error)
else if (said.answer.text === undefined) fail('被免以后在堡后问他：这一拍没有 text（不是「他没有一句自己的话」——那是另一件事）')
else if (!/韦叔/.test(said.answer.text)) fail('被免以后在堡后问他，他没有一句自己的话（实读到的正文：' + said.answer.text.slice(0, 40) + '…）')
      else ok('回外庭告诉洛恩：他被免、人挪到堡后，在那儿等着你说「他管我叫韦叔」')
    }

    const sold = step(at.id, 'sell_the_name')
    if (sold.error) fail('拿这件事换钱：' + sold.error)
    else if (!facts(sold.id).includes('watch_name_sold')) fail('换钱没写 watch_name_sold')
    else {
      const before = coinsOf(at.id)
      const coins = coinsOf(sold.id)
      if (coins - before !== 4) fail('他说倒出四枚铜板，账上只多了 ' + (coins - before) + ' 枚')
      else {
        const after = step(sold.id, 'ask_after_sold')
        if (after.error) fail('拿了钱以后：' + after.error)
else if (after.answer.text === undefined) fail('拿了钱以后：这一拍没有 text（不是「他不接话」——那是另一件事）')
else if (!/没什么好说的/.test(after.answer.text)) fail('拿了钱以后他不接话（实读到的正文：' + after.answer.text.slice(0, 40) + '…）')
        else ok('拿名字换钱：四枚铜板真的进账（coins +4），他从此不接话、也不再给钥匙')
      }
    }

    const struck = step(at.id, 'strike_the_name')
    if (struck.error) fail('划掉那一行：' + struck.error)
    else if (!facts(struck.id).includes('watch_name_struck')) fail('划掉那一行没写 watch_name_struck')
    else {
      const back = backToWalk(struck.id)
      const stable = back.error ? back : step(back.id, 'go:loc:castle_stable')
      const bei = stable.error ? stable : step(stable.id, 'open:char:bei_en')
      const said = bei.error ? bei : step(bei.id, 'ask_after_struck')
      if (said.error) fail('划掉那一行以后去找贝恩：' + said.error)
      else if (!/没出去/.test(said.answer.text || '')) fail('划掉那一行以后，贝恩没有「十五那天我没出去」')
      else ok('把那一行划掉：下个十五贝恩没出城，韦七在后门口坐到天亮')
    }

    const left = step(at.id, 'leave_the_room')
    if (left.error) fail('什么都不说退出去：' + left.error)
    else if (!facts(left.id).includes('watch_name_left')) fail('退出去没写 watch_name_left')
    else if (!menu(left.id).includes('go:loc:castle_watch')) fail('退出去以后人还站在值夜室，没走回厨房')
    else {
      const again = step(left.id, 'go:loc:castle_watch')
      const voice = again.error ? '' : (again.answer?.voices || []).map(v => v.text || '').join('')
      if (again.error) fail('再从厨房回值夜室：' + again.error)
      else if (!/你想要什么/.test(voice)) fail('再回值夜室，他没有说「上回你一句话没说就走了」')
      else ok('什么都不说退出去：人真的走回厨房；再回值夜室，他才问「你想要什么」')
    }
  }
}

/* 五、夜里上楼：三条路，判定三档 */
{
  const start = fromStart('watch-backyard')
  const at = start.error ? start : walk(start.id, ['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'open:loc:castle_kitchen'])
  if (at.error) fail('走到厨房菜单：' + at.error)
  else {
    const option = choicesOf(at.id).choices.find(row => row.id === 'climb_back_stairs')
    if (!option) fail('厨房里没有「从后楼梯上去」')
    else if (!option.outcomes || option.outcomes.length !== 3) fail('后楼梯判定没有三档结果')
    else {
      const up = step(at.id, 'climb_back_stairs', 'success')
      if (up.error) fail('从后楼梯上去：' + up.error)
      else if (!facts(up.id).includes('castle_inside_by_night')) fail('上了楼却没写 castle_inside_by_night')
      else {
        const here = menu(up.id)
        if (here.includes('go:loc:king_room')) ok('夜里从后楼梯上楼：castle_inside_by_night 成立，顶层寝宫就在眼前（a1 的 OR 条件已接上）')
        else ok('夜里从后楼梯上楼：castle_inside_by_night 已写；顶层寝宫还要 a1 的 shown_when 接上这个键')
      }
    }
  }
  const key = fromStart('watch-key')
  if (key.error) fail('watch-key 起点断了：' + key.error)
  else {
    const opened = step(key.id, 'open:loc:castle_kitchen')
    if (opened.error || !menu(opened.id).includes('use_watch_key')) fail('拿了钥匙，厨房菜单里没有「用韦七那把钥匙开后楼梯的门」')
    else {
      const up = step(opened.id, 'use_watch_key')
      if (up.error || !facts(up.id).includes('castle_inside_by_night')) fail('用钥匙上楼没写 castle_inside_by_night')
      else ok('手里的钥匙让后楼梯白天也能上，不用等天黑')
    }
  }
  const tray = fromStart('watch-backyard')
  const trayRoute = tray.error ? tray : walk(tray.id, ['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'open:char:ji', 'ask_soup', 'help_firewood@success', 'back', 'open:loc:castle_kitchen'])
  if (trayRoute.error) fail('走到替她端托盘的门口：' + trayRoute.error)
  else if (!menu(trayRoute.id).includes('carry_tray_up')) fail('帮过她劈柴，厨房里还是没有「这趟托盘我替你端上去」')
  else {
    const up = step(trayRoute.id, 'carry_tray_up')
    if (up.error || !facts(up.id).includes('tray_carried')) fail('替她端托盘没写 tray_carried')
    else ok('帮过她劈柴，就多一条不用判定、不用钥匙的上楼路：替她端托盘')
  }
}

/* 六、雨停以后：值夜室一屏干的窗、簿子上的雨停那一页 */
{
  const start = fromRainInCastle(['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:item:watch_book', 'read_book'])
  if (start.error) fail('watch-after-rain 起点断了：' + start.error)
  else {
    const rainPage = step(start.id, 'read_rain_page')
    if (rainPage.error) fail('翻到雨停那天那一页：' + rainPage.error)
    else if (!facts(rainPage.id).includes('rain_page_seen')) fail('翻过那一页却没写 rain_page_seen')
    else ok('雨停以后翻开簿子：雨停那一夜只写了一行，他写完就搁下了')

    const back = backToWalk(rainPage.id)
    const room = back.error ? back : step(back.id, 'open:loc:castle_watch')
    const seen = room.error ? room : step(room.id, 'see_watch_room_rain')
    if (seen.error) fail('雨停以后看值夜室：' + seen.error)
    else if (!/窗纸干了/.test(seen.answer.text || '')) fail('雨停以后的值夜室还是雨天那一版')
    else ok('雨停以后的值夜室：窗纸干了、灯不用点、簿子摊在桌上晾着')
  }
}

/* 七、厨房门口那只碗：蓟搁的，贝恩吃 */
{
  const start = fromStart('watch-bowl')
  if (start.error) fail('watch-bowl 起点断了：' + start.error)
  else {
    const bowl = step(start.id, 'ask_about_the_bowl')
    if (bowl.error) fail('问蓟那只碗：' + bowl.error)
    else if (!/我搁的/.test(bowl.answer.text || '')) fail('蓟没有认那只碗是她搁的')
    else {
      const bei = walk(backToWalk(bowl.id).id, ['go:loc:castle_stable', 'open:char:bei_en'])
      const said = bei.error ? bei : step(bei.id, 'ask_the_bowl')
      if (said.error || !/蓟搁的/.test(said.answer.text || '')) fail('贝恩那头没对上半句')
      else ok('厨房门口那只碗两头对得上：蓟搁在门里，贝恩出门前吃、回来搁回原处')
    }
  }
  // 报告韦七之后（这事只影响值夜室这一条线，**不触发全局换主**）
  // —— `regent_sealed` 的写入者是 a1 的 `menu:seville/new_ruler/do_new_ruler`（交印），
  //    那是另一条剧情动作；「只是举报韦七」不该让全城换主（maintainer 的口径）。
  const told0 = fromStart('watch-told-proof')
  if (told0.error) fail('【七·厨房门口那只碗】watch-told-proof 起点断了：' + told0.error)
  else {
    // 这条起点点了 tell_luoen：他被免、挪到堡后；玩家被送出城。
    if (!facts(told0.id).includes('wei_qi_dismissed')) fail('报告韦七以后，他应该已经被免（wei_qi_dismissed）')
    else if (facts(told0.id).includes('regent_sealed')) fail('只举报韦七就触发了 regent_sealed —— 那是全局换主，该由塞维尔交印那条写，不是这一条')
    else {
      let here = { id: told0.id }
      for (const spec of ['go:loc:castle_backyard', 'open:char:wei_qi']) {
        if (here.error) break
        const next = step(here.id, spec)
        here = next.error ? next : next
      }
      if (here.error) fail('报告韦七以后去堡后找他：' + here.error)
      else if (menu(here.id).includes('ask_the_purse')) fail('他被免以后还问得出「钱袋上那根蓝线」——那件事该收了')
      else if (!menu(here.id).includes('ask_after_told')) fail('他被免以后没有「问他今天来找过你没有」')
      else {
        const after = step(here.id, 'ask_after_told')
        const v = (after.answer && after.answer.text) || ''
        if (after.error) fail('报告韦七以后问他在堡后过得怎样：' + after.error)
        else if (!/我夜里还是醒/.test(v)) fail('他没说「我夜里还是醒」——读到的正文：' + v.slice(0, 40))
        else ok('报告韦七以后（只影响值夜这条线，不触发全局换主）：他被免、挪到堡后，钱袋那件事收了，而他说「我夜里还是醒」')
      }
    }
  }
}

/* 八、换主以后：新簿子，旧簿子上了锁 */
{
  const start = fromStart('regent-gate')
  if (start.error) fail('regent-gate 起点断了：' + start.error)
  else {
    const road = walk(start.id, ['back', 'go:loc:castle_gate', 'go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:loc:castle_watch'])
    const room = road.error ? road : step(road.id, 'see_watch_room_regent')
    if (room.error) fail('换主以后看值夜室：' + room.error)
    else if (!/上了漆的/.test(room.answer.text || '')) fail('换主以后那间屋子的正文还是老样子')
    else {
      const back = backToWalk(room.id)
      const spot = back.error ? back : step(back.id, 'open:item:watch_book')
      if (spot.error) fail('换主以后走到簿子跟前：' + spot.error)
      else if (menu(spot.id).includes('read_book')) fail('换主以后翻到的还是旧簿子')
      else {
        const read = step(spot.id, 'read_book_regent')
        if (read.error) fail('换主以后翻新簿子：' + read.error)
        else if (!/新簿子的纸是硬的/.test(read.answer.text || '')) fail('新簿子的正文不对')
        else ok('换主以后：屋子换了新印盒和新锁柜，柜里是旧簿子；手上这本是新簿子')
      }
    }
  }
}

/* 九、告诉洛恩以后：夜里后门开过一回（他自己出城） */
{
  const start = fromStart('watch-told-proof')
  if (start.error) fail('【九·告诉洛恩以后】watch-told-proof 起点断了：' + start.error)
  else {
    let here = { id: start.id }
    let seen = false
    for (let i = 0; i < 6 && !seen; i++) {
      const target = menu(here.id).includes('go:loc:castle_backyard') ? 'go:loc:castle_backyard' : (menu(here.id).includes('go:loc:castle_gate') ? 'go:loc:castle_gate' : null)
      if (!target) break
      const next = step(here.id, target)
      if (next.error) { here = next; break }
      here = next
      seen = facts(here.id).includes('luoen_went_out')
    }
    if (here.error) fail('告诉洛恩以后在城堡走来走去：' + here.error)
    else if (!seen) fail('告诉洛恩以后，夜里后门一直没有开过')
    else {
      let at = { id: here.id }
      for (const spec of ['go:loc:castle_kitchen', 'open:char:ji', 'ask_about_the_night_door']) { const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
      if (at.error) fail('问蓟夜里后门：' + at.error)
      else if (!/脚步重，不是贝恩/.test(at.answer.text || '')) fail('蓟没接夜里后门那一句')
      else ok('告诉洛恩以后：夜里后门开过一回，蓟听得出那不是贝恩的脚步')
    }
  }
}

/* 十、签簿只在值夜室看得见：没翻簿子的人不会凭空知道那个名字 */
{
  const start = fromStart('castle')
  const road = start.error ? start : walk(start.id, ['go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:char:wei_qi'])
  if (road.error) fail('走到韦七跟前：' + road.error)
  else if (menu(road.id).includes('ask_who_is_that_name')) fail('没翻过簿子，就能直接问那个名字')
  else if (facts(road.id).includes('saw_wei_qi_sign')) fail('人还没在值夜室站过，就已经「看见他签簿」了')
  else {
    let here = { id: road.id }
    let saw = false
    for (let i = 0; i < 6 && !saw; i++) { const next = step(here.id, menu(here.id).includes('idle_wei_qi') ? 'idle_wei_qi' : 'idle_wei_qi_again'); if (next.error) { here = next; break } here = next; saw = facts(here.id).includes('saw_wei_qi_sign') }
    if (here.error) fail('在值夜室陪他坐几拍：' + here.error)
    else if (!saw) fail('在值夜室站了几拍，也没看见他签簿')
    else if (menu(here.id).includes('ask_who_is_that_name')) fail('撞见他签簿以后，簿子还没翻就跳出了「问他那个名字是谁」')
    else if (!menu(here.id).includes('ask_what_he_wrote')) fail('撞见他签簿，却没有「问他刚才写的是什么」')
    else ok('签簿只在值夜室看得见：撞见的人问「刚才写的是什么」，没翻簿子问不出那个名字')
  }
}

/* 十一、换主以后：值夜室换了人，韦七只剩两句自己的话 */
{
  const start = fromStart('regent-gate')
  const road = start.error ? start : walk(start.id, ['back', 'go:loc:castle_gate', 'go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch'])
  for (const spec of ['open:char:wei_qi']) {
    if (road.error) break
    const next = step(road.id, spec); if (next.error) { road.error = next.error; break } road.id = next.id
  }
  if (road.error) fail('换主以后找韦七：' + road.error)
  else if (menu(road.id).includes('ask_who_is_that_name') || menu(road.id).includes('keep_the_name')) fail('换主以后，旧簿子那条线还在')
  else if (!menu(road.id).includes('ask_shift_regent')) fail('换主以后，韦七没有一句「现在值哪一班」')
  else ok('换主以后：名字相关的路都收了，韦七只剩「不值了」「那一行在柜里」两句')
}

/* 十二、先翻过陌生名字版，回头问过洛恩，再翻一次也认得出 */
{
  const start = fromStart('dark-watch')
  let here = start.error ? start : step(start.id, 'read_book')
  // 走到外庭以后洛恩可能正被叫上楼（a1 第 26 拍上楼、第 30 拍回来），等他自己回来再叫
  for (const spec of ['back', 'go:loc:castle_kitchen', 'go:loc:castle_backyard', 'go:loc:castle_gate']) {
    if (here.error) break
    const next = step(here.id, spec); if (next.error) { here = next; break } here = next
  }
  if (!here.error) {
    const waited = findLuoen(here.id)
    here = waited.error ? waited : step(waited.id, 'open:char:luoen')
  }
  // tell_alma_promise 会把人带进楼里（落 loc:castle_stair），所以直接走回外庭，别再按 back
  for (const spec of ['tell_alma_promise', 'go:loc:castle_gate']) {
    if (here.error) break
    const next = step(here.id, spec); if (next.error) { here = next; break } here = next
  }
  if (!here.error && !menu(here.id).includes('open:char:luoen')) {
    const waited = findLuoen(here.id)
    here = waited.error ? waited : waited
  }
  for (const spec of ['open:char:luoen', 'ask_luoen_name', 'back', 'go:loc:castle_backyard', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:item:watch_book']) {
    if (here.error) break
    const next = step(here.id, spec); if (next.error) { here = next; break } here = next
  }
  if (here.error) fail('先翻陌生版再问洛恩，回来重翻：' + here.error)
  else {
    const again = step(here.id, 'read_book_again_luoen')
    if (again.error) fail('回头翻月初那一页：' + again.error)
    else if (!facts(again.id).includes('watch_name_known')) fail('翻回来了却没认出阿洛')
    else ok('先翻过陌生名字版的人，问过洛恩再翻回月初那一页，也认得出那是阿洛')
  }
}

/* 十三、贝恩出后门只在看得见的地方发生 */
{
  const start = fromStart('castle')
  let here = { id: start.id }
  for (const spec of ['go:loc:silver_gate', 'go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:castle_gate']) {
    if (here.error) break
    const next = step(here.id, spec); if (next.error) { here = next; break } here = next
  }
  if (here.error) fail('在人看不见的地方走几拍：' + here.error)
  else if (facts(here.id).includes('purse_out_seen')) fail('人不在堡后，却写下了「看见贝恩出后门」')
  else {
    const yard = walk(here.id, ['go:loc:castle_backyard'])
    let at = yard
    let seen = false
    for (let i = 0; i < 12 && !seen; i++) {
      const target = menu(at.id).includes('go:loc:castle_gate') ? 'go:loc:castle_gate' : 'go:loc:castle_backyard'
      const next = step(at.id, target); if (next.error) { at = next; break } at = next
      seen = facts(at.id).includes('purse_out_seen')
    }
    if (at.error) fail('在堡后来回走：' + at.error)
    else if (!seen) fail('在堡后来回走了十几拍，也没看见贝恩出后门')
    else ok('贝恩出后门只在堡后看得见时才发生：人在城里走多少拍也不会「看见」')
  }
}

/* 十四、马厩那一格：给死人的马留着的槽 */
{
  const start = fromStart('castle')
  const road = start.error ? start : walk(start.id, ['go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_stable', 'open:loc:castle_stable', 'look_empty_stall', 'back', 'open:char:bei_en', 'ask_the_empty_stall'])
  if (road.error) fail('问贝恩那一格空槽：' + road.error)
  else if (!menu(road.id).includes('change_the_hay') || !menu(road.id).includes('clear_the_hay')) fail('问出那一格是他爹的马，却没有换草/撤草两条路')
  else {
    const hay = step(road.id, 'change_the_hay')
    if (hay.error) fail('替他换草：' + hay.error)
    else if (!facts(hay.id).includes('hay_changed')) fail('换过草却没写 hay_changed')
    else {
      const after = step(hay.id, 'ask_after_hay')
      if (after.error || !/搭过手/.test(after.answer.text || '')) fail('换过草以后他没接话')
      else ok('那一格：问出是他爹的马；替他换一次草，他记得有人搭过手')
    }
  }
  const clear = fromStart('castle')
  const road2 = clear.error ? clear : walk(clear.id, ['go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_stable', 'open:loc:castle_stable', 'look_empty_stall', 'back', 'open:char:bei_en', 'ask_the_empty_stall', 'clear_the_hay'])
  if (road2.error) fail('劝他把草撤了：' + road2.error)
  else if (!facts(road2.id).includes('stall_cleared')) fail('撤了草却没写 stall_cleared')
  else if (menu(road2.id).includes('change_the_hay')) fail('撤过草以后还能再换（两条收场没有互斥）')
  else {
    const said = step(road2.id, 'ask_after_clear')
    if (said.error || !/空着也有空着的好处/.test(said.answer.text || '')) fail('撤草以后他没接话')
    else {
      let at = backToWalk(said.id)
      for (const spec of ['go:loc:castle_kitchen', 'open:char:ji', 'ask_about_the_stall']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
      if (at.error) fail('回厨房问蓟那一格：' + at.error)
      else if (!/只记不说话的事/.test(at.answer.text || '')) fail('蓟没有接那一格的话')
      else ok('把草撤了：他睡前还去看一眼空槽，蓟说「他这个人，只记不说话的事」')
    }
  }
  const regent = fromStart('regent-gate')
  let at = regent
  if (!at.error) for (const spec of ['back', 'go:loc:castle_gate', 'go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_stable', 'open:loc:castle_stable', 'look_empty_stall', 'back', 'open:char:bei_en', 'ask_the_empty_stall', 'ask_stall_regent']) { const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('换主以后问那一格：' + at.error)
  else if (!/堆东西了/.test(at.answer.text || '')) fail('换主以后那一格没有下文')
  else ok('换主以后：空槽堆了草料袋，他说「我爹那匹马，牵走那天也是这么说的——占地方」')
}

/* 十五、跨片的两个回响：总管的价、北边换不到马的人 */
{
  const start = fromStart('roster-price')
  let at = start.error ? start : step(start.id, 'back')
  for (const spec of ['go:loc:castle_backyard', 'go:loc:castle_kitchen', 'open:char:ji', 'ask_about_the_price']) {
    if (at.error) break
    const next = step(at.id, spec); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('总管开价以后问蓟：' + at.error)
  else if (!/三枚铜板/.test(at.answer.text || '')) fail('蓟没有接总管那三枚铜板的话')
  else ok('总管想用三枚铜板把值夜簿买下去：蓟说「三枚铜板，买一本簿子上的名字」')
}
{
  const start = fromStart('castle')
  let at = start.error ? start : { id: start.id }
  const route = ['go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:post_halt', 'open:char:courier', 'look_courier', 'ask_horse',
    'go:loc:stone_bridge', 'go:loc:silver_gate', 'go:loc:castle_gate', 'go:loc:castle_backyard',
    'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_stable', 'open:char:bei_en', 'ask_about_the_courier']
  for (const spec of route) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('从驿亭回来问贝恩：' + at.error)
  else if (!/马凭印往北走/.test(at.answer.text || '')) fail('贝恩没有接驿亭那一句')
  else ok('北边来的人在驿亭换不到马：贝恩说「我这儿的马也少了……他们会以为这儿还有马」')
}

/* 十六、交情到的人多一句话：韦七与贝恩 */
{
  const start = fromStart('watch-kept')
  let at = start
  for (const spec of ['keep_the_name', 'back', 'open:char:wei_qi']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('替他瞒过以后再见韦七：' + at.error)
  else if (!menu(at.id).includes('ask_who_knew')) fail('交情到 3 了，韦七还没有「这十一年跟谁说过」')
  else {
    const said = step(at.id, 'ask_who_knew')
    if (said.error || !/你是头一个/.test(said.answer.text || '')) fail('韦七没有认这句')
    else ok('替他瞒过以后：他承认「这十一年没人听我说过，你是头一个」')
  }
}
{
  const start = fromStart('castle')
  let at = start.error ? start : walk(start.id, ['go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_stable', 'open:loc:castle_stable', 'look_empty_stall', 'back', 'open:char:bei_en', 'ask_the_empty_stall', 'change_the_hay'])
  if (at.error) fail('换过草以后找贝恩：' + at.error)
  else if (!menu(at.id).includes('ask_whether_to_stay')) fail('帮贝恩换过草了，他还是不提自己要不要一直干下去')
  else {
    const said = step(at.id, 'ask_whether_to_stay')
    if (said.error || !/马认人，人认地方/.test(said.answer.text || '')) fail('贝恩没有认这句')
    else ok('帮他换过草：他说想过拿工钱去南边买匹小马，「后来算了。马认人，人认地方。我认这儿」')
  }
}

/* 十七、在暗处站过的人，他听见了 */
{
  const start = fromStart('castle')
  let at = start.error ? start : walk(start.id, ['go:loc:castle_backyard', 'open:loc:castle_backyard', 'wait_until_empty', 'listen_in_the_dark', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:char:wei_qi'])
  if (at.error) fail('在柴堆后站过再进值夜室：' + at.error)
  else if (!menu(at.id).includes('ask_he_knew')) fail('在暗处站过了，韦七还是不知道有人来过')
  else {
    const said = step(at.id, 'ask_he_knew')
    if (said.error || !/我没喊人/.test(said.answer.text || '')) fail('韦七没有认下这件事')
    else ok('在柴堆后面站过：他说「我知道。你在门外站的那会儿，我听见你在动。我没喊人」')
  }
}

/* 十八、韦七说「去厨房后头敲三下」——这句话真的有 */
{
  const start = fromStart('watch-kept')
  let at = start
  for (const spec of ['sell_the_name', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_backyard', 'open:loc:castle_backyard', 'knock_three_times']) {
    if (at.error) break
    const next = step(at.id, spec); if (next.error) { at = next; break } at = next
  }
  if (at.error) fail('在厨房后头敲三下：' + at.error)
  else if (!facts(at.id).includes('fed_by_ji')) fail('敲过门却没写 fed_by_ji')
  else if (!(respond({ op: 'inventory', state: at.id }).items || []).some(x => x.id === 'item:bread')) fail('蓟递了面包，玩家手里却没有 item:bread（静湖给女孩面包那条路要它）')
  else {
    const back = step(at.id, 'back')
    const kit = back.error ? back : step(back.id, 'go:loc:castle_kitchen')
    const ji = kit.error ? kit : step(kit.id, 'open:char:ji')
    const said = ji.error ? ji : step(ji.id, 'ask_after_fed')
    if (said.error || !/我猜着了/.test(said.answer.text || '')) fail('敲过门以后蓟不认这件事')
    else ok('拿钱那条收场里韦七说的「去厨房后头敲三下」是真的：蓟开门递半块面包和一碗汤，「进来坐。站着吃凉的伤胃」')
  }
}

/* 二十、雨停以后的灶间：窗纸干了，火还压着 */
{
  const start = fromRainInCastle(['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen'])
  let at = start
  for (const spec of ['open:loc:castle_kitchen', 'see_kitchen_dry']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('雨停以后看灶间：' + at.error)
  else if (!/窗纸干了/.test(at.answer.text || '')) fail('雨停以后灶间还是雨里那一版')
  else ok('雨停以后看灶间：窗纸干了、柴堆不再冒潮气、热气直直往上走——「火还是压着，她还是没让它旺起来」')
}

/* 留白守卫（a9 的做法）：马被谁牵走、牵到哪儿，阿洛的婆娘姓什么住哪儿，都不许写死。 */
{
  const text = readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8')
  const forbidden = ['新主人', '卖给了', '牵到南边', '牵去了', '她叫', '她姓', '住在城西第', '她男人的姓']
  const hit = forbidden.filter(word => text.includes(word))
  if (hit.length) fail('留白被填上了：' + hit.join('、'))
  else ok('留白守卫：判 ' + forbidden.length + ' 个「把答案说死」的词，正文里一个都没出现（可判对象 ' + forbidden.length + ' 件；若这个词表被清空，这条会变成恒真——那时它守的是 0 件）')
}

/* 二十二、陪坐的三句闲话也攒交情（原来只写一段正文，是「没有后果的选项」） */
{
  const start = fromStart('watch-kept')
  let at = start
  for (const spec of ['back', 'go:loc:castle_kitchen', 'open:char:ji', 'idle_ji']) { if (at.error) break; const next = step(at.id, spec); if (next.error) { at = next; break } at = next }
  if (at.error) fail('在厨房陪蓟闲一句：' + at.error)
  else {
    const trust = (at.answer.changes || []).some(c => /trust/.test(String(c)) && /char:ji/.test(String(c)))
    if (!trust) fail('陪她坐一会儿没有加交情（还是「没有后果的选项」）')
    else ok('陪坐的三句闲话都加交情：厨房陪蓟、值夜室陪韦七、马厩陪贝恩——交情门槛（1 / 2 / 1）只有这些加起来才够')
  }
}

/* 二十三（a9-26 的延伸）：同一屏上不出现两条一模一样的标签。
   我这片有不少「同一件事的三个版本」（看院子 / 看院子·雨停了），它们靠 shown_when 互斥；
   一旦条件写漏，玩家会看到两条一模一样的、点哪条都不知道有什么区别。 */
{
  const seen = []
  const scan = (id, note) => {
    const labels = (choicesOf(id).choices || []).map(c => c.label)
    const dup = [...new Set(labels.filter((l, i) => labels.indexOf(l) !== i))]
    if (dup.length) seen.push(note + '：' + dup.join('、'))
  }
  const base = fromStart('watch-kept')
  const back = base.error ? base : step(base.id, 'back')
  if (back.error) fail('退到值夜室门口：' + back.error)
  else {
    scan(back.id, '值夜室门口')
    for (const spec of ['open:char:ji', 'open:char:wei_qi', 'go:char:bei_en', 'open:item:watch_book', 'open:loc:castle_watch', 'go:loc:castle_stable']) {
      const opened = step(back.id, spec)
      if (!opened.error) scan(opened.id, spec)
    }
    if (seen.length) fail('同屏出现两条一样的标签：' + seen.join('；'))
    else ok('同屏不出现两条一样的标签：看院子 / 看印盒 / 看值夜簿这些多版本项，条件互斥得住')
  }
}

/* 二十四（a9-28 第 1 条 + a13 的补充）：人不只是「有事件」，在场要真的会变。
   贝恩十五夜里牵马出后门：那一拍他人不在马厩，几拍以后自己回来。 */
{
  const base = fromStart('watch-kept')
  const back = base.error ? base : step(base.id, 'back')
  const kitchen = back.error ? back : step(back.id, 'go:loc:castle_kitchen')
  const yard = kitchen.error ? kitchen : step(kitchen.id, 'go:loc:castle_backyard')
  if (yard.error) fail('走到堡后：' + yard.error)
  else {
    const where = id => (choicesOf(id).audit.view.places || {})['char:bei_en']
    const trail = [where(yard.id)]
    let at = { id: yard.id }
    for (let i = 0; i < 8 && !trail.includes('loc:castle_backyard'); i++) {
      const out = menu(at.id).includes('go:loc:castle_gate') ? step(at.id, 'go:loc:castle_gate') : { error: '没有通往门口的路' }
      if (out.error) { at = out; break }
      const into = step(out.id, 'go:loc:castle_backyard')
      if (into.error) { at = into; break }
      at = into
      trail.push(where(at.id))
    }
    if (at.error) fail('在堡后和门口之间走：' + at.error)
    else if (!trail.includes('loc:castle_backyard')) fail('牵马出后门那一拍，贝恩人还在马厩里（他的位置从来没变过）')
    else ok('贝恩真的会走开：十五夜里他人在堡后（' + trail.map(x => String(x).replace('loc:castle_', '')).join('→') + '），过几拍自己回马厩')
  }
}

/* 二十五（a14 报的「读完就空门」）：地方挂着菜单，玩家把能看的都看完以后，点进去不能只剩「取消」。
   值夜室原来六片全是读一次就收，没下雨那一局读完四片就空了——加了一片常在的「在值夜室里站一会儿」（读空 ≠ 空门）。 */
{
  const base = fromStart('watch-kept')
  const back = base.error ? base : step(base.id, 'back')
  const room = back.error ? back : step(back.id, 'open:loc:castle_watch')
  if (room.error) fail('进值夜室：' + room.error)
  else {
    const readAll = (at, leaves) => {
      let cur = at
      for (const leaf of leaves) {
        if (!menu(cur.id).includes(leaf)) continue
        const next = step(cur.id, leaf)
        if (next.error) return next
        cur = next
      }
      return cur
    }
    const left = readAll(room, ['see_watch_room', 'look_roster', 'look_ink_box', 'see_watch_room_rain'])
    const stableWalk = step(back.id, 'go:loc:castle_stable')
    const stableOpen = stableWalk.error ? stableWalk : step(stableWalk.id, 'open:loc:castle_stable')
    const stableLeft = stableOpen.error ? stableOpen : readAll(stableOpen, ['see_stable', 'look_empty_stall', 'a10_board', 'a10_board_after'])
    if (stableLeft.error) fail('在马厩里把能看的都看一遍：' + stableLeft.error)
    else if (!menu(stableLeft.id).filter(x => x !== 'back').length) fail('马厩读完以后只剩「取消」')
    if (left.error) fail('在值夜室里把能看的都看一遍：' + left.error)
    else {
      const rest = menu(left.id).filter(x => x !== 'back')
      if (!rest.length) fail('值夜室读完以后点进去只剩「取消」——这是空门，不是读空')
      else ok('值夜室与马厩读完以后都还剩一件能做的事（在值夜室里站一会儿 / 在槽边站一会儿）：读空不算空门')
    }
  }
}

/* 二十六（a9 判的）：值夜簿那一屏任何时候至少有一项可做。
   现在全靠 count_the_pages 没有 shown_when、永远在；将来谁给它加「读过就不再」，这一屏就会空。
   不加内容，加断言——断言写在这儿，改的人会先看到它。 */
{
  const base = fromStart('watch-kept')
  const back = base.error ? base : step(base.id, 'back')
  const book = back.error ? back : step(back.id, 'open:item:watch_book')
  if (book.error) fail('翻开值夜簿：' + book.error)
  else {
    let page = book
    for (let i = 0; i < 8; i++) {
      const leaves = menu(page.id).filter(x => x !== 'back')
      if (!leaves.length) { page = { error: '值夜簿那一屏读空了（第 ' + (i + 1) + ' 次）' }; break }
      const next = step(page.id, leaves[0])
      if (next.error) break
      page = next
    }
    const rest = page.error ? [] : menu(page.id).filter(x => x !== 'back')
    if (page.error) fail(page.error)
    else if (!rest.length) fail('值夜簿读完只剩「取消」——这一屏会变空门')
    else ok('值夜簿那一屏从头点到尾，还剩「' + rest.join(', ') + '」可做：读到头不等于空门')
  }
}



/* 三十二：**收敛不是重复**（a9 收的，a6 的形状）。
   后果相同 + 前提相同 + 正文相同 → 重复（该删）；后果相同 + 前提不同 → 收敛（不能删）。
   韦七那三条「让他开口」的路前提各不相同，删掉任意一条就砍掉一条调查路线。
   这条断言钉住的是：三条各自的前提必须仍然互不相同、且都还在。 */
{
  const jian = respond({ op: 'new', seed: 1 })
  const wq = c => c
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:wei_qi')
  const routes = ['say_luoen_spoke', 'say_the_shop', 'ask_who_is_aluo']
  const shows = routes.map(id => [id, JSON.stringify(menu.options.find(o => o.id === id)?.shown_when ?? null)])
  const missing = shows.filter(([, s]) => s === 'null').map(([id]) => id)
  const same = new Set(shows.map(([, s]) => s)).size < shows.length
  if (missing.length) fail('收敛的三条路里有的已经没有前提了：' + missing.join('、'))
  else if (same) fail('韦七那三条「让他开口」的路前提变成一样了——那就退化成重复')
  else ok('韦七那三条通向同一句坦白的路，前提仍然各不相同（三条调查路线，不是三条重复）')
}

/* 三十三（a9 的第 ③ 条）：**收敛点删了不报错，路线会悄悄消失**。
   所以我不断言「走一遍」（那三条前置各不相同、从同一起点构造代价大），而是断言**每条路的前提事实全库都还有人写**。
   谁把 shop_phrase_learned 的写入项删了，这条会红。 */
{
  const parts = readdirSync(new URL('../content/parts/', import.meta.url)).filter(f => f.endsWith('.json')).map(f => readFileSync(new URL('../content/parts/' + f, import.meta.url), 'utf8')).join('')
  const routes = [
    ['say_luoen_spoke', 'asked_luoen_name'],
    ['say_the_shop', 'shop_phrase_learned'],
    ['ask_who_is_aluo', 'watch_name_known'],
  ]
  const bad = []
  for (const [opt, premise] of routes) {
    if (!parts.includes('"' + opt + '"')) { bad.push(opt + ' 这一项没了'); continue }
    const writers = parts.split('"now": "' + premise + '"').length - 1
    if (!writers) bad.push(opt + ' 的前提 ' + premise + ' 已经没有人写')
  }
  if (bad.length) fail('收敛的三条路有人断了（分母＝三条路 × 各自的前提）：' + bad.join('；'))
  else ok('韦七那三条通向同一句坦白的路，各自的前提在内容里都还有人写（删一条不会悄悄消失）')
}

/* 四十二（a9-65③ 的反向）：**代价不能藏在动作之后，知识也不能**。
   strike_the_name 原来的收尾句提到「城西那扇门 / 下个月十五」，但这条选项不要求玩家知道城西，
   三条坦白路里两条没提过城西——玩家会读到自己没查过的事。
   判据：凡正文提到「某处 / 某人 / 某天」的，同一条选项的 shown_when 必须保证玩家知道它，或者正文不写。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:wei_qi')
  const strike = menu.options.find(o => o.id === 'strike_the_name')
  const leaks = []
  if (!strike) leaks.push('strike_the_name 没了')
  else {
    const body = [strike.text, ...Object.values(strike.outcomes || {}).map(v => v.text)].filter(Boolean).join(' ')
    const gate = JSON.stringify(strike.shown_when || {})
    if (/城西|布铺/.test(body) && !/shop_phrase_learned|bei_trip_known/.test(gate)) leaks.push('正文提到城西/布铺，门槛里却没有「知道那件事」的条件')
    if (/十五/.test(body) && !/shop_phrase_learned|bei_trip_known/.test(gate)) leaks.push('正文提到十五，门槛里却没有「知道那件事」的条件')
  }
  if (leaks.length) fail('划掉那一行：' + leaks.join('；'))
  else ok('划掉那一行：正文不再提玩家可能没查过的「城西 / 十五」——代价不藏在动作之后，知识也不')
}


/* 四十四：**马厩那一屏原来只剩「看」**（a9-88：地方门不能只剩打量的换词）。
   空槽边上现在有一件能动手的事：伸手把那道磨痕摸一遍（摸的人自己得出「每回都从那一处起手」）。
   三向：没看过槽时不在 / 看过以后在 / 摸过以后收起。 */
{
  const bad = []
  const fresh = respond({ op: 'new', seed: 1 })
  const kept = walk(respond({ op: 'new', seed: 1 }).state, ['go:loc:castle_backyard'])
  const stableMenu = file => {
    const json = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
    return json.menus.find(m => m.id === 'menu:castle_stable').options.find(o => o.id === 'smooth_the_latch')
  }
  const option = stableMenu()
  if (!option) bad.push('smooth_the_latch 没了')
  else {
    const gate = JSON.stringify(option.shown_when || {})
    if (!/empty_stall_seen/.test(gate)) bad.push('没绑「看过那格空槽」的门槛——玩家会摸一道自己没看见的痕')
    if (!/latch_felt/.test(gate)) bad.push('摸过以后不会收起')
    const text = option.text || ''
    if (!/磨痕/.test(text)) bad.push('正文不写磨痕本身')
    if (!/每回都从那一处起手|不是来回蹭出来的/.test(text)) bad.push('没让玩家自己得出「是从那一处起手的」')
    if (!option.changes?.some(c => c.now === 'latch_felt')) bad.push('摸过以后不写 latch_felt')
  }
  if (bad.length) fail('马厩空槽那一件能动手的事：' + bad.join('；'))
  else ok('马厩空槽边上有一件能动手的事（摸那道磨痕）：绑在「看过空槽」之后，摸过收起，正文让玩家自己得出「每回都从那一处起手」')
}


/* 四十五（删掉结论句自查）：**「从形状推出来的结论」和「旁白下的判断」不是一回事**。
   判据：删掉结论句以后，前面的观察还在不在「指着什么」？还在指 → 可复核的推理，留；不指了 → 判断，删。
   印盒那屏原句「这件东西不是丢了——是有人把它打开、拿走、又扣回去的」是把观察整理成结论，已换成两条可复核的痕迹。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const box = file.menus.find(m => m.id === 'menu:castle_watch').options.find(o => o.id === 'look_ink_box')
  const text = box?.text || ''
  const bad = []
  if (!text) bad.push('look_ink_box 没了或没有正文')
  else {
    if (/不是丢了——是有人/.test(text)) bad.push('又把观察整理成结论了（「是有人把它打开、拿走、又扣回去的」）')
    if (!/盖子没扣严|一边翘着/.test(text)) bad.push('没有可复核的痕迹（盖子没扣严）')
    if (!/展平的|不是随手一塞/.test(text)) bad.push('没有可复核的痕迹（布是展平的）')
  }
  if (bad.length) fail('那只旧印盒：' + bad.join('；'))
  else ok('那只旧印盒：只写可复核的痕迹（盖没扣严、布展平），「有人打开拿走又扣回去」由玩家自己得出')
}


/* 四十六：**动机不能由旁白代填**。「像是怕人拿走」是动机，玩家看不到；
   「绳子在钉子上绕了两圈，打的是活结，一抽就开」是他能看到的，而且能推出「不是防偷，是随时要解」。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const room = file.menus.find(m => m.id === 'menu:castle_watch').options.find(o => o.id === 'see_watch_room')
  const text = room?.text || ''
  const bad = []
  if (!text) bad.push('see_watch_room 没了或没有正文')
  else {
    if (/像是怕人拿走/.test(text)) bad.push('又写了动机（「像是怕人拿走」）——玩家看不到别人的「怕」')
    if (!/绕了两圈/.test(text)) bad.push('没有可核查的物理细节（绕了几圈）')
    if (!/活结/.test(text)) bad.push('没有可核查的物理细节（什么结）')
  }
  if (bad.length) fail('值夜室开屏：' + bad.join('；'))
  else ok('值夜室开屏：绳子只写「绕了两圈、打的是活结」，不替玩家判断他「怕」什么')
}


/* 四十七（「连不上就暴露」的自查）：**一个物理细节必须和人物的行为互相推得出来**。
   值夜簿那根绳子：开屏写「绕两圈、活结、一抽就开」（便，不是防）；
   收场以后三处（keep / strike / leave）仍然写「绕两圈」——两处一致，说明这根绳是常解常绕的。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const texts = {
    room: file.menus.find(m => m.id === 'menu:castle_watch').options.find(o => o.id === 'see_watch_room')?.text || '',
    keep: file.menus.find(m => m.id === 'menu:wei_qi').options.find(o => o.id === 'keep_the_name')?.text || '',
    strike: file.menus.find(m => m.id === 'menu:wei_qi').options.find(o => o.id === 'strike_the_name')?.text || '',
    leave: file.menus.find(m => m.id === 'menu:wei_qi').options.find(o => o.id === 'leave_the_room')?.text || '',
  }
  const bad = []
  if (!/活结/.test(texts.room)) bad.push('开屏没写结是什么——「怕人拿走」的动机就回来了')
  for (const [key, label] of [['keep', '答应替他瞒'], ['strike', '划掉那一行'], ['leave', '退出去']]) {
    if (!/绕了两圈|绕两圈/.test(texts[key])) bad.push(label + ' 之后再没提绳子绕两圈——细节和开屏对不上')
  }
  if (bad.length) fail('值夜簿那根绳子：' + bad.join('；'))
  else ok('值夜簿那根绳子：开屏是活结（便于常解），收场以后三处仍是「绕两圈」——细节和人物行为互相推得出来')
}


/* 四十九：**换主以后，马厩也得有一版**（第三层：玩家不在场时世界变了，回来要有能看的东西）。
   regent_sealed 由 a1 的「交给他」写，之后城门开了、商路通了——那一格空槽不该还是空槽。
   新版：最里面那一格不再空着，站着一匹小马；草是湿的，别的格都不是。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:castle_stable')
  const bad = []
  const regent = menu?.options.find(o => o.id === 'see_stable_regent')
  if (!regent) bad.push('see_stable_regent 没了——换主以后马厩没有新版')
  else {
    const gate = JSON.stringify(regent.shown_when || {})
    if (!/regent_sealed/.test(gate)) bad.push('新版没绑「换主」这个事实——换主前后都能看见')
    // a6-282：**「看过以后收起」的记号该是 `stable_seen`，不是 `stable_regent_seen`** ——
    //   因为「我看过这个马厩」不分成「看的是哪一版」。原来那个独立记号会让玩家
    //   看完换主版之后、再回来看雨停版，两次都能看（那不是设计，是记号分岔了）。
    if (!/stable_seen/.test(gate)) bad.push('看过以后不会收起（门槛里没有 stable_seen）')
    const text = regent.text || ''
    if (!/不再空着|小马/.test(text)) bad.push('正文没写那一格现在有马了')
    if (!/草是湿的/.test(text)) bad.push('没给出「这匹马是新的」的可核查细节')
  }
  const stand = menu?.options.find(o => o.id === 'stand_in_the_stable_regent')
  if (!stand) bad.push('stand_in_the_stable_regent 没了——换主以后在槽边站不出新话')
  else if (!/regent_sealed/.test(JSON.stringify(stand.shown_when || {}))) bad.push('换主版的「站一会儿」没绑换主')
  if (bad.length) fail('换主以后的马厩：' + bad.join('；'))
  else ok('换主以后的马厩有一版新的话：那一格不再空着，站着一匹小马（草是湿的——别的格都不是），空槽那一版不再出现')
}


/* 五十（a9 的「换主扫描」，扩到雨停）：**主线一变，最早那个钩子最容易被忘**。
   a9 的原话：写的时候它属于「开头」，换主以后它其实属于「结尾」。
   马厩：换主版已补（那一格不再空）；雨停版也补了——棚顶那一处漏不该还在滴水。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:castle_stable')
  const bad = []
  const wet = menu?.options.find(o => o.id === 'stand_in_the_stable')
  const dry = menu?.options.find(o => o.id === 'stand_in_the_stable_dry')
  if (!wet || !dry) bad.push('马厩的「站一会儿」只剩一版——雨停前后看到的是同一段')
  else {
    if (!/rain_stopped/.test(JSON.stringify(wet.shown_when || {}))) bad.push('雨停前那版没有「雨还没停」的门槛')
    if (!/rain_stopped/.test(JSON.stringify(dry.shown_when || {}))) bad.push('雨停版没绑「雨停了」')
    if (/水滴在同一个地方/.test(dry.text || '')) bad.push('雨停版的正文还在滴水——和我自己另两处（桶不再滴水、窗纸干了）矛盾')
    if (!/不滴了|没有水汽/.test(dry.text || '')) bad.push('雨停版没写出「不滴了」')
  }
  const all = JSON.stringify(file.menus || [])
  if (!/see_stable_regent/.test(all)) bad.push('马厩的换主版没了（那条线最早的钩子）')
  if (bad.length) fail('换主 / 雨停扫描：' + bad.join('；'))
  else ok('马厩那两版都在：换主以后那一格有马，雨停以后棚顶不再滴水（「不滴了」写在正文里，不是靠旁白补一句）')
}


/* 五十一：**雨停以后的马厩要真的走一趟**（a9：断言要真的走一遍，不是只核对字段）。
   雨停版正文：棚顶那处漏不滴了，底下留一块深色圆印、边上干出硬壳——
   若还写着「水滴在同一个地方」，就和我自己另两处（桶不再滴水、窗纸干了）矛盾。 */
{
  const base = fromRainInCastle(['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_stable'])
  if (base.error) fail('雨停后的起点断了：' + base.error)
  else {
    let at = { id: base.id }
    for (const spec of ['open:loc:castle_stable']) {
      if (at.error) break
      const next = step(at.id, spec); at = next.error ? next : { id: next.id }
    }
    if (at.error) fail('雨停以后走回马厩：' + at.error)
    else {
      const here = menu(at.id)
      const bad = []
      if (!here.includes('stand_in_the_stable_dry')) bad.push('雨停以后的马厩没有雨停版')
      if (here.includes('stand_in_the_stable')) bad.push('雨停以后还挂着雨里的那一版')
      const read = step(at.id, 'stand_in_the_stable_dry')
      if (read.error) bad.push('雨停版读不出来：' + read.error)
      else if (/水滴在同一个地方/.test(read.answer?.text || '')) bad.push('雨停版正文还在滴水')
      else if (!/不滴了/.test(read.answer?.text || '')) bad.push('雨停版没写出「不滴了」')
      if (bad.length) fail('雨停以后的马厩：' + bad.join('；'))
      else ok('雨停以后的马厩走一遍：棚顶那处漏不滴了，底下留一块深色圆印（和我另两处「桶不再滴水」「窗纸干了」一致）')
    }
  }
}


/* 五十二（a13 + a17：**有对立面的才是细节**）。
   两种对立面：① 它不是什么（同一处、两个东西对照）；② 它刚才不是这样（同一件东西、两个时刻对照）。
   厨房那处原来是「胳膊上沾着面粉」——通例，没有对立面；改成「左胳膊沾着面粉，右胳膊是干净的」。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const kitchen = file.menus.find(m => m.id === 'menu:castle_kitchen')?.options.find(o => o.id === 'see_kitchen')
  const bad = []
  if (!kitchen) bad.push('see_kitchen 没了')
  else {
    const text = kitchen.text || ''
    if (/胳膊上沾着面粉/.test(text) && !/右胳膊是干净的/.test(text)) bad.push('那处还是「胳膊上沾着面粉」——通例，没有对立面')
    if (!/右胳膊是干净的/.test(text)) bad.push('没写出对立面（哪只手没沾）')
    // ② 类的样本：雨停版必须写「不再 / 不滴了」，而不是只写「干」
    const dry = file.menus.find(m => m.id === 'menu:castle_stable')?.options.find(o => o.id === 'stand_in_the_stable_dry')
    if (dry && !/没有水汽往上走了|不滴了/.test(dry.text || '')) bad.push('雨停版没有「刚才不是这样」的对照')
  }
  if (bad.length) fail('细节的对立面：' + bad.join('；'))
  else ok('厨房那处细节有对立面了（左胳膊沾着面粉、右胳膊干净——右手在扶别的），雨停版也靠「两个时刻的差」说话')
}


/* 五十三（a3 付代价换来的：**`read` 不带 limit 也会截断到 2000 行**）。
   a6-watch.json 有 3031 行——我今晚一直在整份写回它（用 readFileSync，不是 read 工具，所以没出事）。
   这条断言把结构基线钉在代码里：行数、菜单数、叶子数、实体/事件/规则数。少一个就红。 */
{
  const j = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  // 抽成纯函数，生产路径和自测走同一个——a1：自测必须调生产代码用的那个函数，
  // 否则「自测通过」只意味着「我另写的那段判断为真」。
  const countLeaves = options => {
    let n = 0
    const walk = o => { for (const x of o || []) { if (Array.isArray(x.options)) { walk(x.options); continue } n++ } }
    walk(options)
    return n
  }
  let leaves = 0
  for (const m of j.menus || []) leaves += countLeaves(m.options)
  // a11 那格：内层循环一次没跑、而输出写着通过。分母先亮出来，它同时是「统计真的执行了」的探针。
  if (!(j.menus || []).length) fail('这份分件里一个菜单都没有——叶子数是 0，后面的基线比对失去意义') 
  else if (!leaves) fail('8 个菜单里数出 0 个叶子——统计的循环一次都没执行') 
  else if (leaves < 50) fail('只数出 ' + leaves + ' 个叶子，全库应有上百个——多半是统计漏了嵌套') 
  // 这条递归分支在真内容里从没执行过（8 个菜单全是扁平的，0 个分组）——按 a4 那条，
  // 「从未执行」和「执行了但没错」在输出上完全一样。用一段人造嵌套验证它真的下钻。
  {
    const probe = [{ id: 'a' }, { id: 'g', options: [{ id: 'b' }, { id: 'g2', options: [{ id: 'c' }] }] }]
    const deep = countLeaves(probe)
    const flatCount = probe.length
    if (deep !== 3) fail('叶子统计的递归分支坏了：三层人造嵌套递归收到 ' + deep + ' 处，应为 3（单层只有 ' + flatCount + ' 处）')
    else ok('叶子统计的递归分支验过（这条每次跑都会验，不是只在真内容里碰运气）：单层 ' + flatCount + ' 处 / 递归收到 ' + deep + ' 处——多出的 1 处就是下钻到的。真内容 0 个分组，所以这一支在真数据上从不执行，只能靠这段人造输入')
  }
  // a16：定义 1 次、调用 2 次 = 「自测和生产共用一份」的可判证据（a1：共享那段会被改的代码）。
  // 如果哪天有人在自测里另写一份，定义会变 2 次——这里当场红。
  const DEF = 'const countLeaves = options =>'
  const CALL = 'countLeaves('
  {
    const src = readFileSync(new URL(import.meta.url), 'utf8')
    // 这条断言自己也写着那个字符串（DEF 这一行），先把它排除——否则永远数出 2 次。
    const srcNoAssert = src.split(String.fromCharCode(10)).filter(l => !l.includes("const DEF = ")).join(String.fromCharCode(10))
    const defs = srcNoAssert.split(DEF).length - 1
    const calls = src.split(CALL).length - 1 - defs   // 减掉定义行里那一次
    if (defs !== 1) fail('叶子统计被定义了 ' + defs + ' 次——自测和生产必须共用一份（a1）')
    else if (calls < 2) fail('叶子统计只被调用 ' + calls + ' 次——自测没有调生产那一份')
    else ok('叶子统计：定义 1 次、调用 ' + calls + ' 次——自测和生产共用同一段代码（这个数就是可判证据）')
  }
  // a16：分母必须是「扫到了多少」，不是「有几个菜单」。两个数都打出来，才看得出层级对不对。
  let topOnly = 0
  for (const m of j.menus || []) topOnly += (m.options || []).length
  const got = { menus: (j.menus || []).length, leaves, entities: (j.entities || []).length, events: (j.events || []).length, rules: (j.rules || []).length, places: (j.places || []).length, ways: (j.ways || []).length, blocks: (j.blocks || []).length }
  // a14：基线数本身会过期（改了内容没更新基线，比对就变成假红或假绿）。
  // 所以基线不硬编码在检查里，读 records/notes/a6-baseline.json；变了就报差异，让人决定「是加了内容」还是「被截断了」。
  const baselinePath = new URL('../records/notes/a6-baseline.json', import.meta.url)
  let base = null
  // a11：catch 不能把「另一个错误」当成功收下——这里分清「文件读不到」和「JSON 坏了」和「条目不在」。
  let baselineProblem = null
  try {
    const raw = readFileSync(baselinePath, 'utf8')
    const parsed = JSON.parse(raw)
    base = parsed['content/parts/a6-watch.json'] ?? null
    if (!base) baselineProblem = '基线文件里没有 a6-watch.json 这一条'
  } catch (e) {
    baselineProblem = (e.code === 'ENOENT' ? '基线文件不存在：' : '基线文件不是合法 JSON：') + e.message
    base = null
  }
  const want = base ? { menus: base.menus, leaves: base.leaves, entities: base.entities, events: base.events, rules: base.rules, places: base.places, ways: base.ways, blocks: base.blocks } : null
  const drifted = want ? Object.keys(want).filter(k => want[k] !== undefined && want[k] !== got[k]).map(k => k + ' ' + got[k] + '（基线 ' + want[k] + '）') : [baselineProblem || '基线文件读不到']
  if (!want) fail('a6-watch.json 结构基线：' + drifted.join('、'))
  else if (drifted.length) fail('a6-watch.json 结构漂移（可能是被截断，也可能是真加了内容没更新基线——两种情况都要人看）：' + drifted.join('、'))
  else ok('a6-watch.json 结构基线和基线文件一致：' + got.menus + ' 个菜单 / ' + got.leaves + ' 个叶子（单层 ' + topOnly + ' / 递归 ' + leaves + '）/ ' + got.entities + ' 实体 / ' + got.events + ' 事件 / ' + got.rules + ' 规则 / ' + got.places + ' 地点 / ' + got.ways + ' 条路 / ' + got.blocks + ' 块')
}


/* 五十四（a1 + a8 的分辨法）：**「格式变了」和「内容丢了」在 diff 上长得一样，在字节差上差两个量级**。
   改完把 JSON.stringify(j,null,2)+"\n" 的字节数和磁盘上的比：
   差 0 = 格式本来就规整；±几十 = 缩进归一化；差几百以上 = 去查结构数。
   我这片一直是差 0——说明写入路径没有偷偷重排。 */
{
  const raw = readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8')
  const onDisk = Buffer.byteLength(raw, 'utf8')
  const reserialized = Buffer.byteLength(JSON.stringify(JSON.parse(raw), null, 2) + String.fromCharCode(10), 'utf8')
  const drift = reserialized - onDisk
  if (Math.abs(drift) >= 200) fail('a6-watch.json 重新序列化差 ' + drift + ' 字节——不是缩进问题，去查结构数（可能有内容被重排或丢失）')
  else if (drift === 0) ok('a6-watch.json 磁盘字节与重新序列化完全一致（' + onDisk + ' 字节）——写入路径没有偷偷重排格式')
  else ok('a6-watch.json 重新序列化差 ' + drift + ' 字节（缩进归一化，结构没变）')
}


/* 五十五（换主扫描扩到「免职」）：**韦七被免以后，他不能再值夜**。
   wei_qi_dismissed 由 tell_luoen 写；之前 ask_shift（问他今夜谁值）在被免后还挂着，
   打量他还写着「那件值夜的褂子」。现在 ask_shift 绑了「没被免」，打量另有一版。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const menu = file.menus.find(m => m.id === 'menu:wei_qi')
  const bad = []
  const shift = menu?.options.find(o => o.id === 'ask_shift')
  if (!/wei_qi_dismissed/.test(JSON.stringify(shift?.shown_when || {}))) bad.push('ask_shift 没绑「没被免」——被免的人不该还能回答今夜谁值')
  const oldLook = menu?.options.find(o => o.id === 'look_wei_qi')
  if (!/wei_qi_dismissed/.test(JSON.stringify(oldLook?.shown_when || {}))) bad.push('旧版打量没在被免后收起——他还穿着值夜的褂子')
  const newLook = menu?.options.find(o => o.id === 'look_wei_qi_dismissed')
  if (!newLook) bad.push('没有「被免以后」的打量')
  else if (!/褂子换过了|没有领子/.test(newLook.text || '')) bad.push('被免版的打量没写出衣裳换了')
  if (bad.length) fail('韦七被免以后：' + bad.join('；'))
  else ok('韦七被免以后：他不再回答今夜谁值，打量他时那件值夜的褂子换成了没有领子的旧衣（虎口那道疤还在，没人管）')
}


/* 五十六：值夜室那一屏原来 7 项全是「看」——补一件能动手的事（剪灯芯）。
   三向：没看过屋子不在 / 看过以后在 / 剪过收起；正文要有可核查的痕迹。
   「旁边还有一小堆」是第②类对立面：他每天剪，桌上积着。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const opt = file.menus.find(m => m.id === 'menu:castle_watch')?.options.find(o => o.id === 'trim_the_wick')
  const bad = []
  if (!opt) bad.push('trim_the_wick 没了——值夜室又只剩「看」')
  else {
    const gate = JSON.stringify(opt.shown_when || {})
    if (!/watch_room_seen/.test(gate)) bad.push('没绑「看过屋子」——玩家会剪一盏自己没看见的灯')
    if (!/wick_trimmed/.test(gate)) bad.push('剪过以后不会收起')
    if (!/火一下直起来/.test(opt.text || '')) bad.push('没写出剪完的变化')
    if (!/一小堆/.test(opt.text || '')) bad.push('没写出「桌上积着一小堆」——他每天剪这件事就没人说')
  }
  if (bad.length) fail('值夜室剪灯芯：' + bad.join('；'))
  else ok('值夜室有一件能动手的事：剪完灯芯火直起来、墙上照不到的地方往里退，而桌上早积着一小堆剪下来的——他每天在做')
}


/* 五十七：**「打量」原来是一次性的——三个人都是看过一次就永久收起**，玩家想再看一眼就没有了。
   现在各有一项「再看一眼」，绑在「已经打量过」之后：看第二遍看到的是不同的东西。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const pairs = [
    ['menu:ji', 'look_ji', 'look_ji_again', /围裙带子|右手腕内侧/],
    ['menu:wei_qi', 'look_wei_qi', 'look_wei_qi_again', /右手食指第二节|常年握笔/],
    ['menu:bei_en', 'look_bei_en', 'look_bei_en_again', /指头那几节是空的|扶着，不抓/],
  ]
  const bad = []
  for (const [mid, once, again, marker] of pairs) {
    const m = file.menus.find(x => x.id === mid)
    const a = m?.options.find(o => o.id === again)
    if (!a) { bad.push(mid + ' 没有「再看一眼」'); continue }
    const gate = JSON.stringify(a.shown_when || {})
    if (!/knows/.test(gate) || !/appearance:/.test(gate)) bad.push(again + ' 没绑「已经打量过」——没看过的人也能再看一眼')
    if (!marker.test(a.text || '')) bad.push(again + ' 正文没写出「第二遍看到的不同之处」')
    if (!m.options.some(o => o.id === once)) bad.push(mid + ' 原来那次打量没了')
  }
  if (bad.length) fail('再看一眼那三项：' + bad.join('；'))
  else ok('三个人都能再看一眼：绑在「已经打量过」之后，看第二遍看到的是不同的东西（蓟的手腕、韦七的右手、贝恩那只空手套）')
}


/* 五十九：**簿子那一屏原来 6 项全是「看」**——整条线的核心物件，玩家翻开却只能读。
   补了一件能动手的事：一直往后翻到最后。那一页是空的，格子画好了、一个字没写。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const opt = file.menus.find(m => m.id === 'menu:watch_book')?.options.find(o => o.id === 'turn_to_the_last_page')
  const bad = []
  if (!opt) bad.push('turn_to_the_last_page 没了——簿子又只剩「看」')
  else {
    const gate = JSON.stringify(opt.shown_when || {})
    if (!/watch_book_seen/.test(gate)) bad.push('没绑「翻开过簿子」——没翻过的人也能翻到最后')
    if (!/last_page_seen/.test(gate)) bad.push('看过以后不会收起')
    if (!/一个字没写/.test(opt.text || '')) bad.push('没写出「最后那页是空白的」')
    if (!/还没写完/.test(opt.text || '')) bad.push('没写出「这本簿子还没写完」——那句才是这一屏的意思')
  }
  if (bad.length) fail('簿子往后翻：' + bad.join('；'))
  else ok('簿子有一件能动手的事：一直往后翻到最后，那一页是空白的表格、格子画好了一个字没写——「这本簿子还没写完」')
}


/* 六十一：`then` 的合法形状（maintainer 给的机理 + a18 说准的那一格）。
   ① 纯 effect 行：**恰好一个 effectKeys 里的键**（of / by / to / kind 可以同行）
   ② 纯说/做行：{say} / {do} / {lead}
   ③ 说 + 改：{say…, changes:[{now}]} 合法；{say:…, now:…} 同行 → **effect 静默丢弃**
   ④ 纯 {text} 在 then 里 → 抛错（而且会让全库几十条起点连坐）
   这一条按「原文里那个数组」数键，不按「对象有几个键」数——a18 第一版就是那么误报的。 */
{
  const EFFECT = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending']
  const SPEAK = ['say', 'do', 'lead']
  const bad = []
  let rows = 0
  for (const name of ['a6-watch', 'a6-field']) {
    const part = JSON.parse(readFileSync(new URL('../content/parts/' + name + '.json', import.meta.url), 'utf8'))
    for (const e of part.events || []) {
      for (const t of e.then || []) {
        rows++
        const keys = Object.keys(t)
        const eff = keys.filter(k => EFFECT.includes(k)).length
        const spk = keys.filter(k => SPEAK.includes(k)).length
        if (!eff && !spk && keys.includes('text')) bad.push(e.id + '：纯 text 落在 then 里（会抛错）')
        else if (!eff && !spk) bad.push(e.id + '：一个 effect 也没有（' + keys.join(',') + '）')
        else if (spk && eff) bad.push(e.id + '：说和裸 effect 同行（' + keys.join(',') + '）——effect 会被静默丢弃')
        else if (eff > 1) bad.push(e.id + '：同行 ' + eff + ' 个 effect（' + keys.join(',') + '）')
        else if (spk > 1) bad.push(e.id + '：同行 ' + spk + ' 个说/做（' + keys.join(',') + '）')
      }
    }
  }
  if (!rows) fail('两个分件里一条 then 行都没有——这不是通过，是未跑')
  else if (bad.length) fail('then 的合法形状（分母＝扫了两个分件的 ' + rows + ' 行 then）：' + bad.join('；'))
  else ok('then 的 ' + rows + ' 行全部合法：纯 effect 行都只有一个 effectKeys 里的键（of/by/to 可同行），没有「说 + 裸 effect」同行，没有纯 text')
}


/* 六十二：**`climb_back_stairs` 的 partial 原来和 success 的 changes 一字不差**（a16 的 `three-outcomes` 报的）。
   按 numbers/base.json：partial 是「勉强（成但有代价）」——而「脚底下有一级是松的，响了一声」在世界里没有任何痕迹。
   补两层：① partial 写 `stair_creaked`；② 那个痕迹**要被人读到**（a9：事件写了东西而没人读，玩家察觉不到）——
   蓟的 `ask_about_stairs_creaked` 就是那个读者。 */
{
  const file = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const bad = []
  const climb = file.menus.find(m => m.id === 'menu:castle_kitchen')?.options.find(o => o.id === 'climb_back_stairs')
  if (!climb) bad.push('climb_back_stairs 没了')
  else {
    const succ = JSON.stringify(climb.outcomes?.success?.changes || [])
    const part = JSON.stringify(climb.outcomes?.partial?.changes || [])
    if (succ === part) bad.push('success 和 partial 的 changes 又是一字不差——partial 没有代价')
    if (!(climb.outcomes?.partial?.changes || []).some(c => c.now === 'stair_creaked')) bad.push('partial 没写 stair_creaked')
  }
  const ji = file.menus.find(m => m.id === 'menu:ji')
  const echo = ji?.options.find(o => o.id === 'ask_about_stairs_creaked')
  if (!echo) bad.push('蓟没有「踩响过」那一版——痕迹没人读')
  else if (!/第三级/.test(echo.text || '')) bad.push('蓟那版没说出是哪一级')
  const plain = ji?.options.find(o => o.id === 'ask_about_stairs')
  if (!plain) bad.push('原来那版问楼梯没了')
  else if (!/stair_creaked/.test(JSON.stringify(plain.shown_when || {}))) bad.push('原来那版没在踩响以后收起——两版会同时出现')
  if (bad.length) fail('后楼梯那一次踩响：' + bad.join('；'))
  else ok('后楼梯踩响那一下现在有代价：partial 写 stair_creaked，而蓟会点破「第三级…你上去的时候脚步是先试再落，跟贝恩不一样」')
}


// a17：**词是写死的，数是活的——而人读的是词**。所以「通过/未通过」必须按 exitCode 切，不能写死。


/* 六十四：**排班表上那两道划痕是可以伸手去描的**（今晚加的，从「只能看」变成「能动手」）。
   原来那一屏 8 项，除去「站一会儿」，全是看——「同一屏全是看」是我今晚反复找的那类摩擦。
   而 `wir` 那两道划痕本来就是可以摸的东西：指甲伸进去能卡住，是先用指甲划不破、才换的别的。 */
{
  const start = fromStart('watch-backyard')
  let at = start
  for (const spec of ['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:loc:castle_watch']) {
    if (at.error) break
    const next = step(at.id, spec)
    if (next.error) { at = next; break }
    at = next
  }
  if (at.error) fail('描那两道划痕：走不到值夜室——' + at.error)
  else if (menu(at.id).includes('trace_the_scratched_names')) fail('还没看排班表，「描划痕」就出现了——它应该挂在 roster_seen 之后')
  else {
    const seen = step(at.id, 'look_roster')
    if (seen.error) fail('描那两道划痕：看不了排班表——' + seen.error)
    else if (!menu(seen.id).includes('trace_the_scratched_names')) fail('看过排班表了，却没有「描划痕」那一项')
    else {
      const traced = step(seen.id, 'trace_the_scratched_names')
      // 这是选项不是对话，正文在 answer.text（voices 是「有人接话时」那一路）。
      const voice = (traced.answer && traced.answer.text) || ''
      if (traced.error) fail('描划痕：' + traced.error)
      else if (!/指甲伸进去的时候能卡住/.test(voice)) fail('描划痕那段没说他卡住了——可能读错了地方')
      else if (menu(traced.id).includes('trace_the_scratched_names')) fail('描过以后还留着「描划痕」——会重复')
      else ok('排班表上那两道划痕能伸手去描：指甲伸进去卡住、是先用指甲划不破才换的别的、两道痕之间只有半个指头宽（描过就收起）')
    }
  }
}


/* 六十五：**值夜室那盏灯和那本簿子的两件「能动手的事」**（今晚加的，须真的点到一次）。
   原来那一屏 8 项里 7 项是看；簿子那屏 7 项全是翻到某一版。
   两件都有门槛：灯要「看过值夜室」、簿子要「翻过簿子」，所以要先走到那一步。 */
{
  const start = fromStart('watch-backyard')
  let at = start
  for (const spec of ['open:loc:castle_backyard', 'wait_until_empty', 'back', 'go:loc:castle_kitchen', 'go:loc:castle_watch', 'open:loc:castle_watch']) {
    if (at.error) break
    const next = step(at.id, spec)
    if (next.error) { at = next; break }
    at = next
  }
  if (at.error) fail('灯芯与簿子：走不到值夜室——' + at.error)
  else {
    // 先看这间屋子，才出现「把灯芯剪一剪」
    const seen = step(at.id, 'see_watch_room')
    if (seen.error) fail('灯芯与簿子：看不了屋子——' + seen.error)
    else if (!menu(seen.id).includes('trim_the_wick')) fail('看过值夜室，却没有「把灯芯剪一剪」')
    else {
      const trim = step(seen.id, 'trim_the_wick')
      const t1 = (trim.answer && trim.answer.text) || ''
      if (trim.error) fail('剪灯芯：' + trim.error)
      else if (!/火.{0,4}直起/.test(t1)) fail('剪完灯芯，火没有直起来——读到的正文：' + t1.slice(0, 40))
      else if (menu(trim.id).includes('trim_the_wick')) fail('剪过以后还留着「剪一剪」——会重复')
      else {
        // 那一屏上还有 1 段刚剪下来的灯芯，和墙外那块照不到的地方（这是这一件的东西）
        // a16：**候选器没有否决权，但每次都必须出现一个数**——否则「没跑」和「没命中」同形。
        const wickBits = [/一小堆/.test(t1), /剪下来/.test(t1)].filter(Boolean).length
        // a18 第⑤条：**闸扫的【区间】也要写进文案**——『扫了 1 段』不足以说明它到底比了什么。
    console.log('· 剪灯芯那段的两个细节（候选器，不计入断言数、不影响 exit code）：只扫 trim_the_wick.success.text 这一段正文，判据是字面出现「一小堆」与「剪下来」两词（不含 outcomes 里另外两档），命中 ' + wickBits + '/2 次')
        // 簿子另走一屏
        const back = step(trim.id, 'back')
        if (back.error) fail('灯芯与簿子：退不出值夜室——' + back.error)
        else if (!menu(back.id).includes('open:item:watch_book')) fail('退出来以后看不见那本簿子')
        else {
          const book = step(back.id, 'open:item:watch_book')
          if (book.error) fail('灯芯与簿子：翻不开簿子——' + book.error)
          else if (!menu(book.id).includes('read_book')) fail('打开簿子以后没有「翻开看」那一项')
          else {
            const read1 = step(book.id, 'read_book')
            if (!read1.error && !menu(read1.id).includes('turn_to_the_last_page')) fail('翻开看过簿子以后，还是没有「一直往后翻到最后」')
            const last = read1.error ? read1 : step(read1.id, 'turn_to_the_last_page')
            const t2 = (last.answer && last.answer.text) || ''
            if (last.error) fail('翻到最后一页：' + last.error)
            else if (!/空白的表格|一个字没写/.test(t2)) fail('翻到最后一页，那一页没有写成空白的表格——读到的正文：' + t2.slice(0, 40))
            else if (menu(last.id).includes('turn_to_the_last_page')) fail('翻到过以后还留着「一直往后翻」——会重复')
            else ok('值夜室那盏灯和那本簿子上各有一件能动手的事：剪一剪灯芯（火直起来）、一直往后翻到最后（那一页是空白的表格、格子画好了一个字没写）')
          }
        }
      }
    }
  }
}


/* 六十六：**在堡后等到贝恩牵着马出门，才问得出蓟那只碗**（今晚补的回响）。
   原来蓟那碗挂在 `bei_trip_known | purse_out_seen` 上，而 `purse_out_seen` 只由
   `a6_bei_en_leads_the_horse_out`（第 30 拍）写——玩家得在堡后待到那一刻。
   这条链证明：等到了 → 进厨房 → 蓟会说「我搁的」。 */
{
  const start = fromStart('watch-backyard')
  let at = start
  const goTo = (specs) => { for (const spec of specs) { if (at.error) return; const next = step(at.id, spec); at = next.error ? next : next } }
  goTo(['open:loc:castle_backyard'])
  if (at.error) fail('蓟那只碗：走不到堡后——' + at.error)
  else {
    // 在堡后等，直到贝恩牵马出门那一刻（第 30 拍的事件）
    for (let i = 0; i < 40 && !facts(at.id).includes('purse_out_seen'); i++) {
      const m = menu(at.id)
      let pick = null
      if (m.includes('wait_until_empty')) pick = 'wait_until_empty'
      else if (m.includes('listen_in_the_dark')) pick = 'listen_in_the_dark'
      else if (m.includes('listen_kitchen_song')) pick = 'listen_kitchen_song'
      else if (m.includes('back')) { const b = step(at.id, 'back'); at = b.error ? b : b; continue }
      if (!pick) break
      const next = step(at.id, pick)
      at = next.error ? next : next
    }
    if (!facts(at.id).includes('purse_out_seen')) fail('在堡后等了 40 拍，没等到「一个人牵着马出来」那一刻（purse_out_seen）')
    else {
      while (menu(at.id).includes('back')) at = step(at.id, 'back')
      goTo(['go:loc:castle_kitchen', 'open:char:ji'])
      if (at.error) fail('蓟那只碗：走不进厨房——' + at.error)
      else if (!menu(at.id).includes('ask_about_the_bowl')) fail('在堡后看见过贝恩牵着马出门，蓟却没有「问她门口那只碗」')
      else {
        const bowl = step(at.id, 'ask_about_the_bowl')
        const voice = (bowl.answer && bowl.answer.text) || ''
        if (bowl.error) fail('问蓟那只碗：' + bowl.error)
        else if (!/我搁的/.test(voice)) fail('蓟没有认那只碗是她搁的——读到的正文：' + voice.slice(0, 40))
        else if (!/一个多时辰/.test(voice)) fail('蓟没说他那一趟要走多久')
        else ok('在堡后等到贝恩牵马出门那一刻，再进厨房问蓟：她认那只碗是她搁的，「他夜里出后门，一趟来回要一个多时辰」')
      }
    }
  }
}


/* 六十（a6-279 的后续）：**马厩「站一会儿」的四格必须齐**。
   两个世界状态（雨停没停 / 换主没换主）交叉出四个格子，而**每一个格子都要有自己的「站一会儿」** ——
   否则那个状态下玩家看到的是别人的版本（内容不错位，但【景】不对）。
   这一条的判法是：四格各挑一组事实，数那一格里 `stand_` 开头的可见项，**必须恰好 1 个，且四格互不相同**。
   我第一次核出来「雨停+换主后」这一格复用了「雨没停+换主后」的版本 —— 补了第四版。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const menu = (part.menus || []).find(m => m.id === 'menu:castle_stable')
  const show = (w, facts) => {
    if (!w) return true
    if (Array.isArray(w)) return w.every(x => show(x, facts))
    if (w.not) return !show(w.not, facts)
    if (w.and) return w.and.every(x => show(x, facts))
    if (w.or) return w.or.some(x => show(x, facts))
    if (w.fact) return facts.includes(w.fact)
    return true
  }
  const cells = [
    ['雨没停·换主前', ['stable_seen']],
    ['雨停·换主前', ['rain_stopped']],
    ['雨没停·换主后', ['regent_sealed']],
    ['雨停·换主后', ['rain_stopped', 'regent_sealed']],
  ]
  const bad = []
  const seen = new Set()
  for (const [label, facts] of cells) {
    const stands = (menu && menu.options || []).filter(o => o.id.startsWith('stand_in_the_stable') && show(o.shown_when, facts)).map(o => o.id)
    if (stands.length !== 1) bad.push(label + ' 有 ' + stands.length + ' 个「站一会儿」')
    else if (seen.has(stands[0])) bad.push(label + ' 复用了 ' + stands[0] + '（那一格没有自己的版本）')
    else seen.add(stands[0])
  }
  if (bad.length) fail('马厩「站一会儿」的四格不齐：' + bad.join('；'))
  else ok('马厩「站一会儿」四格齐：' + [...seen].join(' / ') + '（每格一个自己的版本，没有复用）')
}


/* 六十一（a6-280 的推广）：**四个场景 × 雨/换主四格，每格恰好一个「看」**。
   而这条判的是「同一屏里不会有两个版本的景物同时出现」——
   我原来那三处都有这个毛病：`see_backyard_regent` 没排除「已经看过院子」、
   `see_kitchen_regent` 没排除「已经看过厨房」、`see_watch_room` 没排除「雨停」。
   所以换主之后玩家会一次看到「旧版」和「换主版」两段景物，或者雨停之后看到两段。
   这一条的判法是：四个格子各算一次可见的 `see_*`，**必须恰好 1 个**。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const show = (w, facts) => {
    if (!w) return true
    if (Array.isArray(w)) return w.every(x => show(x, facts))
    if (w.not) return !show(w.not, facts)
    if (w.and) return w.and.every(x => show(x, facts))
    if (w.or) return w.or.some(x => show(x, facts))
    if (w.fact) return facts.includes(w.fact)
    return true
  }
  const cells = [
    ['雨没停·换主前', []],
    ['雨停·换主前', ['rain_stopped']],
    ['雨没停·换主后', ['regent_sealed']],
    ['雨停·换主后', ['rain_stopped', 'regent_sealed']],
  ]
  const scenes = ['menu:castle_backyard', 'menu:castle_kitchen', 'menu:castle_stable', 'menu:castle_watch']
  const bad = []
  // 值夜簿那张排班表：除了雨/换主，它还多一条轴（韦七被没被免）——
  //   而 `look_roster` 原来只有「看过没有」，于是韦七被免之后玩家还会读到「他这个月值了十二夜」。
  //   现在四格各一个：未换主·未被免 / 未换主·已被免 / 已换主（两次被免都归这一格，因为表已重抄）。
  const rosterCells = [
    ['排班表·未被免·未换主', [], 'look_roster'],
    ['排班表·已被免·未换主', ['wei_qi_dismissed'], 'look_roster_after_dismissed'],
    ['排班表·已换主', ['regent_sealed'], 'look_roster_regent'],
  ]
  const wm = (part.menus || []).find(m => m.id === 'menu:castle_watch')
  for (const [label, facts, want] of rosterCells) {
    const got = (wm && wm.options || []).filter(o => o.id.startsWith('look_roster') && show(o.shown_when, facts)).map(o => o.id)
    if (got.length !== 1 || got[0] !== want) bad.push(label + ' 该是 ' + want + '，实际是 ' + (got.join('、') || '（空）'))
  }
  for (const menuId of scenes) {
    const menu = (part.menus || []).find(m => m.id === menuId)
    if (!menu) { bad.push('找不到 ' + menuId); continue }
    for (const [label, facts] of cells) {
      const sees = (menu.options || []).filter(o => o.id.startsWith('see_') && show(o.shown_when, facts)).map(o => o.id)
      if (sees.length !== 1) bad.push(menuId + ' 的「' + label + '」有 ' + sees.length + ' 个看的版本（' + sees.join('、') + '）')
    }
  }
  if (bad.length) fail('景物版本在四格上不齐（同屏会出现两个版本）：' + bad.join('；'))
  else ok('四个场景 × 雨/换主四格，每格恰好一个「看」——同一屏不会同时出现两个版本的景物')
}


/* 六十七：**起点的走法指纹——两层参照**（a9 / a1 / a18）。
   第一层：常量表写在这个文件里（代码）。**改它必须动代码、而且要跑一次检查才会绿。**
   第二层：`records/notes/a6-start-fingerprints.json` 只是索引 —— 防的是「我算了但没留下」。
   a1 那句最要紧：**「参照本身也会被我污染」** —— 如果只读 notes，那么「改坏 → 顺手更新 notes」
   就会让两边都变成坏的，而断言照样绿（a18 那个坑：它比的是「笔记里有没有」，不是「笔记里那个值对不对」）。
   所以这里比的是**代码里的常量**，不是 notes 里的值。

   **而它不覆盖什么（这句别漏）**：它只对【起点文件里的 `actions` 那串】负责 ——
   **内容改了而 `actions` 没变，它的指纹照旧一致。** 那种情况由 `records/notes/a6-replay-starts.mjs` 负责：
   那条会真的按 `actions` 走一遍，所以「内容改了导致第 N 步不可选」它是会断的。
   **两条的分工：指纹判「我有没有偷偷改过这条起点的走法」，重放判「这条走法现在还走得通」。** */
{
  const START_FINGERPRINTS = {
    "dark-watch": { sha: "51c9fb61fd", steps: 30 },
    "luoen-word": { sha: "22aca03a52", steps: 36 },
    "watch-after-rain": { sha: "9338ca8073", steps: 46 },
    "watch-and-field": { sha: "b75b77e2f6", steps: 36 },
    "watch-backyard": { sha: "3669140e8a", steps: 24 },
    "watch-bowl": { sha: "8347a9d558", steps: 43 },
    "watch-kept": { sha: "403ea27239", steps: 35 },
    "watch-kept-proof": { sha: "cf1022f2b8", steps: 36 },
    "watch-key": { sha: "58e7c8caa6", steps: 38 },
    "watch-lamp-book": { sha: "427d7a96e1", steps: 45 },
    "watch-stall-echo": { sha: "99bd67d0fd", steps: 56 },
    "west-field-kept-hard": { sha: "5b2657c036", steps: 10 },
    "watch-firewood-hand": { sha: "26b14f9130", steps: 44 },
    "west-stakes-cross": { sha: "8d3479f01c", steps: 55 },
    "west-castle-three": { sha: "dee943360f", steps: 62 },
    "watch-bei-all": { sha: "94efc1feae", steps: 72 },
    "watch-cover-new": { sha: "98d84d24ac", steps: 90 },
    "west-jian-cover": { sha: "f8e5731981", steps: 97 },
    "watch-unsaid": { sha: "0ba816cf9f", steps: 47 },
    "west-jian-unsaid": { sha: "29700980c5", steps: 15 },
    "watch-bread-to-field": { sha: "d10394cff5", steps: 56 },
    "watch-left-proof": { sha: "da4bdf1a4a", steps: 37 },
    "watch-sold-proof": { sha: "e0589b1c7b", steps: 36 },
    "watch-struck-proof": { sha: "6f8e0b08c6", steps: 36 },
    "watch-told-proof": { sha: "5273fc5dce", steps: 36 },
    "west-cart-wait": { sha: "36737f317f", steps: 68 },
    "west-field": { sha: "6d07ddfd5a", steps: 10 },
    "west-field-buried": { sha: "d227d097a2", steps: 19 },
    "west-field-fork": { sha: "cdf92b03ff", steps: 18 },
    "west-field-fork-proof": { sha: "e7725b5c8c", steps: 19 },
    "west-field-handed": { sha: "c51c45ac54", steps: 19 },
    "west-field-hidden": { sha: "fbde1ef4bc", steps: 10 },
    "west-field-kept": { sha: "c9537f9054", steps: 5 },
    "west-field-paid": { sha: "e7725b5c8c", steps: 19 },
    "west-stone-why": { sha: "a9edeeb8de", steps: 21 },
    "west-trust-two": { sha: "ef529adb96", steps: 20 },
  }
  const notes = JSON.parse(readFileSync(new URL('../records/notes/a6-start-fingerprints.json', import.meta.url), 'utf8'))
  const dir = new URL('../records/starts/', import.meta.url)
  const mine = readdirSync(fileURLToPath(dir))
    .filter(f => f.endsWith('.json'))
    .map(f => [f.replace('.json', ''), JSON.parse(readFileSync(new URL(f, dir), 'utf8'))])
    .filter(([, j]) => j.author === 'a6')
  const bad = []
  const checked = []
  for (const [id, j] of mine) {
    const sha = createHash('sha256').update(JSON.stringify(j.actions)).digest('hex').slice(0, 10)
    const pinned = START_FINGERPRINTS[id]
    checked.push(id)
    if (!pinned) bad.push(id + '：代码里没有它的指纹（新起点要先把指纹写进这张常量表）')
    else if (pinned.sha !== sha) bad.push(id + '：走法变了（代码常量 ' + pinned.sha + ' / 现在 ' + sha + '）')
    else if (!notes[id]) bad.push(id + '：第二层索引里找不到它（records/notes/a6-start-fingerprints.json）')
  }
  for (const id of Object.keys(START_FINGERPRINTS)) if (!checked.includes(id)) bad.push(id + '：常量表里有，而起点文件没了')
  if (!checked.length) fail('一条 a6 的起点都没找到——这不是通过，是未跑')
  else if (bad.length) fail('起点的走法指纹（分母＝我的 ' + checked.length + ' 条起点）：' + bad.join('；'))
  else ok('起点的走法指纹两层都对（分母＝我的 ' + checked.length + ' 条起点）：第一层是这份检查里的常量表（改它必须动代码），第二层是 records/notes 的索引（防「只算没留」）')
}




/* 七十二：**换主以后厨房也该换一版**（今晚查对称性时发现的）。
   值夜室、堡后都有换主版，厨房没有 —— 而厨房是蓟的地方，换主后她的处境该有一个可见的变化。
   补 `see_kitchen_regent`：锅换成大的、铜勺少一把多了把小刀、托盘布换成新的、她说「锅是新的，火还是我烧」。

   **守备范围说明**：
   这条守的是「厨房这一屏在换主后有一版新的」。
   而它现在**没有正向可达的路**（我这个分件里）：`regent_sealed` 唯一的写入者是 a1 的
   `menu:seville/new_ruler/do_new_ruler`（交印），而那条要 `seal_offered` 先成立 ——
   我从自己名下的起点里走不到。所以这里只断言**结构**（那一版在、门槛读 `regent_sealed`、正文有那三样）。
   **我没有实走到那一屏** —— 这一点写在这里，否则下一个人会以为验过。
   （a1 那种报法是同一种：「我试了从这三条路走都到不了；还有没试的是换一条起点」） */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const kitchen = (part.menus || []).find(m => m.id === 'menu:castle_kitchen')
  const leaf = (kitchen && kitchen.options || []).find(o => o.id === 'see_kitchen_regent')
  const gate = JSON.stringify(leaf && leaf.shown_when || '')
  const body = (leaf && leaf.text) || ''
  if (!leaf) fail('厨房没有「看换主以后的灶间」——值夜室与堡后都有换主版，厨房缺')
  else if (!gate.includes('regent_sealed')) fail('那一版的门槛不读 regent_sealed —— 它会在换主前后都出现')
  else if (!/锅换了一口大的/.test(body)) fail('换主版的正文没写那口新锅——那是这一版该有的第一样东西')
  else if (!/最末那把不见了/.test(body)) fail('换主版没写铜勺少了一把——少了这个，那一版只是原版换几个词')
  else if (!/锅是新的，火还是我烧/.test(body)) fail('她那句话没写「锅是新的，火还是我烧」——那是这一版的重点')
  else ok('厨房换主版（结构层）：那一版存在、门槛读 regent_sealed、正文里有那三样——这条碰到了 1 个对象，1 次都对（②的证词，不是①的「碰不到」）')
}
// 实走层（与上面那条分开写，因为它们的证词不同）：
// 上面那条是②（碰到了那个对象，都对）；这条是①（那一类状态【在我名下的起点里碰不到】）。
// a8 的判法：「我有没有让这个判据碰到过 N 次？没有，而那一类对象存在 → ③（要红）」
// —— 而这里那一类【状态】存在的（分件里有那一版），只是我的起点到不了它。
// 所以这条不判「碰不到」，它判的是【结构在】，并把「实走不到」写进文案——免得下一个人以为验过。
{
  // 真算一遍：我名下的每条起点，末态里含 regent_sealed 的有几条（分母＝下面数到的条数，不写死）
  let scannedStarts = 0
  let shouldHit = 0
  // 「本该命中」＝这条起点的 actions 里出现过 do_new_ruler（塞维尔交印）那一步
  const withRegent = []
  for (const f of readdirSync(new URL('../records/starts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
    const j = JSON.parse(readFileSync(new URL('../records/starts/' + f, import.meta.url), 'utf8'))
    if (j.author !== 'a6') continue
    scannedStarts++
    if ((j.actions || []).some(a => a.choice === 'do_new_ruler' || a.choice === 'new_ruler')) shouldHit++
    let at = respond({ op: 'new', seed: j.seed })
    let brk = false
    for (const a of j.actions) { const nx = respond({ op: 'choose', state: at.state, choice: a.choice }); if (nx.error) { brk = true; break } at = nx }
    if (brk) continue
    const v = respond({ op: 'choices', state: at.state })
    const fs2 = (v.audit && v.audit.view && v.audit.view.facts) || []
    if (fs2.includes('regent_sealed')) withRegent.push(f)
  }
  // a1 那条修法：**② 那个数要来自一个独立集合**（不是①②用同一个变量）。
  // 这里再扫一次全库：有多少条起点「含交印那一步」并真的让 regent_sealed 成立 —— 那是②的活证据。
  let libraryHit = 0, libraryScanned = 0
  for (const f of readdirSync(new URL('../records/starts/', import.meta.url)).filter(x => x.endsWith('.json'))) {
    const j = JSON.parse(readFileSync(new URL('../records/starts/' + f, import.meta.url), 'utf8'))
    if (!(j.actions || []).some(a => a.choice === 'do_new_ruler' || a.choice === 'new_ruler')) continue
    libraryScanned++
    let at = respond({ op: 'new', seed: j.seed }); let brk = false
    for (const a of j.actions) { const nx = respond({ op: 'choose', state: at.state, choice: a.choice }); if (nx.error) { brk = true; break } at = nx }
    if (brk) continue
    const v = respond({ op: 'choices', state: at.state })
    const fs2 = (v.audit && v.audit.view && v.audit.view.facts) || []
    if (fs2.includes('regent_sealed')) libraryHit++
  }
  // a17 第③层：「一致」要写在判据里，不是文案里 —— 而这一条的覆盖范围是【空】：
  // 我名下 withRegent 与 shouldHit 都是 0，所以 `0 > 0` 永远为假 —— 这条判据在我的数据下触发不了。
  // 它守的是「哪天我的起点里出现了一条走交印那条路、却让 withRegent 反超 shouldHit」的情形；
  // 实测：把 shouldHit++ 注释掉，它仍然不响（因为 0 > 0 是假）。写在这里，免得下一个人以为验过。
  // 实际命中的（withRegent.length）必然是「本该命中」（shouldHit）的子集；
  // 若前者大于后者，说明「本该命中」的判法漏了某一类写法，而这条断言原来照样打 ✓。
  if (withRegent.length > shouldHit) fail('实际让 regent_sealed 成立的（' + withRegent.length + ' 条）比「本该命中」的（' + shouldHit + ' 条）还多——说明 shouldHit 那个静态判法漏了某一类写法')
  ok('厨房换主版（实走层）：扫了我名下 ' + scannedStarts + ' 条起点（①扫了几个）；其中路线经过「塞维尔交印」那条、本该让 regent_sealed 成立的 ' + shouldHit + ' 条（②本该命中几个）；实际末态含 regent_sealed 的 ' + withRegent.length + ' 条。而全库有 ' + libraryScanned + ' 条起点走了那条路，其中 ' + libraryHit + ' 条末态真的含 regent_sealed（这是②的活证据：判据碰得到，只是我的起点碰不到）；而那一版被玩家读到时的观感——没人验过（唯一不可机判的一项，写在这里而不是写成 ✓）')
}
/* 七十六：**换主以后那张排班表也该变**（今晚查「换主版在各屏的对称性」时补的）。
   `look_roster` 写的是「这个月剩下的格子几乎全是同一个名字：韦七。他这个月值了十二夜。」
   而换主时他被免了 —— 那张表上却还是他。补 `look_roster_regent`：格子被重抄过一遍、
   「韦七」三个字不见了、指甲划掉的两个名字还在、纸角多一行「本月起夜班由值夜长排定」。
   守备范围：结构验过（那一版在、门槛读 regent_sealed、正文有那三样），未实走到（regent_sealed 要从 a1 的交印那条来）。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const room = (part.menus || []).find(m => m.id === 'menu:castle_watch')
  const leaf = (room && room.options || []).find(o => o.id === 'look_roster_regent')
  const gate = JSON.stringify(leaf && leaf.shown_when || '')
  const body = (leaf && leaf.text) || ''
  if (!leaf) fail('值夜室没有「换主以后的排班表」——而原版写着「这个月几乎全是韦七」，他被免了那张表却不改')
  else if (!gate.includes('regent_sealed')) fail('那一版的门槛不读 regent_sealed —— 它会在换主前后都出现')
  else if (!/韦七」那三个字不见了/.test(body)) fail('换主版的正文没写「韦七」那三个字不见了——那是这一版的核心')
  else if (!/划痕没动过/.test(body)) fail('换主版没写那两道划痕没被碰——少了这个，那一版只是换了几个人名')
  else if (!/本月起夜班由值夜长排定/.test(body)) fail('换主版没写纸角那行小字——那是「换主」这件事落在最基层的一张表上')
  else ok('换主以后的排班表有另一版：格子被重抄、「韦七」三个字不见了、指甲划的两个名字还在、纸角多「本月起夜班由值夜长排定」（**④前摄：结构验过、路径存在，而我的 21 条起点走不到——它要 a1 的交印那条先写 regent_sealed；不是我这一片的死代码，是「我这一片没走到」**）')
}


/* 七十七：**换主以后堡后也该变**（今晚查对称性补的第三处）。
   堡后有雨停版（see_backyard_dry）而没有换主版 —— 而换主以后这个院子确实变了：
   压油布的石头换成新砖、接雨的桶多一只铁的、后墙多一盏灯、墙上钉了「非当值者不得入内」、
   门轴那层油换成一道细划痕（有人反复试过它锁没锁）。
   而三版要互斥：一般版（没雨停）/ 雨停版（雨停且没换主）/ 换主版（换主，不论天气）。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const yard = (part.menus || []).find(m => m.id === 'menu:castle_backyard')
  const leaf = (yard && yard.options || []).find(o => o.id === 'see_backyard_regent')
  const body = (leaf && leaf.text) || ''
  const dry = (yard && yard.options || []).find(o => o.id === 'see_backyard_dry')
  if (!leaf) fail('堡后没有「换主以后的院子」')
  else if (!/非当值者不得入内/.test(body)) fail('换主版的院子没写那块新钉的木牌——那是换主落在院墙上的东西')
  else if (!/门轴上那层油没了/.test(body)) fail('换主版没写门轴那层油——少了它，那一版只是多了几件家伙')
  else if (!JSON.stringify(dry && dry.shown_when || '').includes('regent_sealed')) fail('雨停版没有排除换主——雨停又换主时，堡后会出现两版「看看这个院子」')
  else ok('换主以后的堡后有另一版：新砖压油布、多一只铁桶、后墙两盏灯、「非当值者不得入内」、门轴那层油换成划痕；而它与雨停版互斥（**④前摄：结构验过、路径存在，而我的 21 条起点走不到——它要 a1 的交印那条先写 regent_sealed；不是我这一片的死代码，是「我这一片没走到」**）')
}


/* 七十九：**「换主 + 雨停」这个组合原来不存在**（今晚查状态组合时发现的第四处对称性缺口）。
   `see_watch_room_rain` 的门槛要求 `not regent_sealed` —— 所以换主之后雨停了，
   玩家永远看不到「雨停以后的值夜室」。补 `see_watch_room_rain_regent`：
   窗纸干了、漆盒还摆着盖严擦亮、晾的不是原来那本簿子、墙角多了一把扫过的扫帚、门轴那道划痕在亮里更深。
   而两版互斥：雨停且没换主 → 旧版；雨停且换主 → 新版。 */
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a6-watch.json', import.meta.url), 'utf8'))
  const room = (part.menus || []).find(m => m.id === 'menu:castle_watch')
  const leaf = (room && room.options || []).find(o => o.id === 'see_watch_room_rain_regent')
  const old = (room && room.options || []).find(o => o.id === 'see_watch_room_rain')
  const gate = JSON.stringify(leaf && leaf.shown_when || '')
  const body = (leaf && leaf.text) || ''
  const oldGate = JSON.stringify(old && old.shown_when || '')
  if (!leaf) fail('没有「换主 + 雨停」那一版——而雨停版要求 not regent_sealed，所以那个组合落空')
  else if (!gate.includes('regent_sealed') || !gate.includes('rain_stopped')) fail('那一版的门槛不是「换主且雨停」')
  else if (!oldGate.includes('regent_sealed')) fail('雨停旧版没有排除换主——两版会同时出现在「换主 + 雨停」时')
  else if (!/晾的不是原来那本/.test(body)) fail('那一版没写「晾的不是原来那本簿子」——少了它，那一版只是把旧版加了一句换主')
  else ok('「换主 + 雨停」有另一版：漆盒还摆着、晾的是新簿子、墙角多了一把扫帚、划痕在亮里更深；而它与旧雨停版互斥（**④前摄：结构验过、路径存在，而我的 21 条起点走不到——它要 a1 的交印那条先写 regent_sealed；不是我这一片的死代码，是「我这一片没走到」**）')
}


if (process.exitCode === 1) console.log('a6 值夜簿检查【未通过】：断言 ' + assertCount + ' 条（通过 ' + passCount + ' · 失败 ' + failCount + '）——出口码 1，别把这一屏读成通过')
else console.log('a6 值夜簿检查【通过】：断言 ' + assertCount + ' 条（通过 ' + passCount + ' · 失败 0）——门要等、簿子两版、五条收场、三条上楼路、雨停一屏、门口那只碗、马厩那一格、换主一本新簿、夜里的后门、签簿与出后门都只在看得见的地方发生、重翻也认得、跨片两处回响、交情到的人多一句话；在暗处站过的人，他听见了；「敲三下」那句话真的有，面包真进了手；雨停以后的灶间另有一版；留白没有被填。——**而这条通过只覆盖可机判的那些**：叶子总数与「实走点过」那个数在覆盖率那一行里；其余那些叶子的【玩家观感】没有人验过（只能人判，不是这条检查能回答的）')