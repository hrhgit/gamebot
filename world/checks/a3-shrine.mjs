/*
 * a16 雨神庙的两个知识键，在我的两处各有半句回响（a9 派的那条）：
 *   shrine_old_saying  → 布兰「你也听庙里那句话说过了？」说完就停
 *   shrine_lamp_rule   → 老鸦「守夜的事，我懂。」
 * 两句都必须由玩家先开口，且只说一句、不展开（不许提「刻的／抄的」，不许说他守了多久）。
 */
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { openGame, openRegistered, choose } from './kit/index.mjs'
import { writeSync } from 'node:fs'

// a9 ①：失败时也要有一句总结——否则读者看到的是「这一行没出现」，而不是「他失败了」。
// 用 exit 事件保证任何退出路径（含 assert 抛出的未捕获异常）都打这一句。
process.on('exit', code => { if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / AssertionError 是真的，别把这一屏读成通过') })
// 兜底之外的兜底：exit 事件在未捕获异常时会跑（实测三条路都跑），但如果哪天默认行为变了，uncaughtException 是更早的一站。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 置失败 + 退出。否则崩溃会变成 exit 0。
// 接管了默认行为就必须自己把默认行为做完：打栈 + 退出。
// 而栈要用 fs.writeSync 同步写——console.error 后紧跟 process.exit 会把缓冲丢掉（实测）。
process.on('uncaughtException', error => {
  // a9 ⑦：两句话合成一次写入——stderr 和 stdout 是两条流，各自的顺序有保证、它们之间的顺序没有。
  // 一次 writeSync 内部不会被打断，所以读者看到的顺序就是这里写的顺序。
  try {
    const stack = error && error.stack ? String(error.stack) : String(error)
    // a21 ③：栈是线索，位置是现状——把第一处 at …:行:列 单独拎出来放在最前。
    const where = (stack.match(/\(?([^()\s]+:\d+:\d+)\)?/) ?? [])[1]
    writeSync(2, '✗ 抛错位置：' + (where ?? '（栈里取不到行号）') + '\n'
      + stack + '\n'
      + '✗ 上面这一处抛错之后的节全部没有执行——不是它们通过了，是这一支在抛错处就结束了。\n')
  } catch {}
  process.exitCode = 1  // 让进程自然退出：没有「早退」这个状态
})


// 自锚：写在开头（截断砍的是尾部）。它自己盯着自己——余量涨到最小节那么大时报出建议值，不用人调。
// 【职责只有一条】护「本检查文件自己」的行数形状：低于下限 = 被截断；余量 >= 最小节 = 阈值过期。
// 【它不护内容文件】分件被截断的闸是引擎载入那一刻的 JSON.parse。2026-12-02 抽验：把 a3-bank.json
// 截掉 30% -> 先响的是「公开接口拒绝 new · 不是合法 JSON」，我这 15 支自锚一支都没响。
{
  const source = readFileSync(new URL(import.meta.url), 'utf8')
  const rows = source.split('\n')
  const own = rows.length
  const floor = 162
  // 最小的一节有多少行（按 // 一、二、三… 分节标题的间距自己算）
  const marks = []
  rows.forEach((row, i) => { if (/^\/\/ [一二三四五六七八九十]/.test(row.trim())) marks.push(i) })
  const gaps = marks.slice(1).map((row, i) => row - marks[i])
  // a11：标题紧挨标题的是排版，不是节——只算「真的有正文」的那一段（间隙 ≥ 3 行）
  const real = gaps.filter(n => n >= 3)
  // a8：真删掉一整节只少 (间距 − 1) 行（切片边界落在下一个标题上），所以最小可删行数要减 1
  const minGap = real.length ? Math.min(...real) - 1 : 0
  // a18：行数 < 下限有两种真因（真截断 / 下限被调高），按差得多少分开说。
  if (own < floor) {
    const shortfall = floor - own
    const why = (minGap > 0 && shortfall <= minGap)
      ? '更可能是下限过期（差得比最小的一节还少）——把下限调到 ' + own + ' 附近'
      : '文件可能被截断（差得超过最小的一节）——先恢复内容，再谈下限'
    throw new Error('自锚：本文件只剩 ' + own + ' 行（下限 ' + floor + '）——' + why)
  }
  const margin = own - floor
  if (minGap && margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' ≥ 最小的一节 ' + minGap + '。说明文件比阈值长了 ' + margin + ' 行以上，而判据要求余量小于 ' + minGap + '。')
    console.error('  解一（默认）：把下限提到 ' + (own - minGap + 1) + ' 行；')
    console.error('  解二：若刚删过一节、或本次就是要缩短文件，那下限保持不动，但必须写明「为什么余量可以 ≥ 最小节」。')
    throw new Error('自锚失效')  // 抛而不早退：stdout 不会丢，且这一支真的停住
  }
}

const api = await openGame()
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const walk = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}
const view = position => position.menu.audit.view
let assertions = 0

// 一、老鸦：shrine-lamp-out 起点本身就带着 shrine_lamp_rule
let lamp = (await openRegistered(api, 'shrine-lamp-out')).position
assertions++, assert.ok(view(lamp).knownThings.includes('shrine_lamp_rule'), '吹灭过灯的人应知道那条规矩')
lamp = await walk(lamp, ['way_shrine_out', 'way_lake_east', 'go:char:laoya', 'open:char:laoya', 'talk'])
assertions++, assert.ok(lamp.menu.choices.some(row => row.id === 'ask_lamp_rule'), '知道守夜规矩以后，老鸦那里应能说这一句')
const lampReply = await choose(api, lamp, pick(lamp, 'ask_lamp_rule'))
const lampText = (lampReply.record?.replies ?? []).map(row => row.text).join('')
assertions++, assert.match(lampText, /守夜的事，我懂/, '老鸦应只说这一句')
assertions++, assert.ok(!/九年|守了|湖那边/.test(lampText), '老鸦不许说自己守了多久')
assertions++, assert.ok(!lampReply.menu.choices.some(row => row.id === 'ask_lamp_rule'), '这一句只该说一次')

// 二、布兰：从雨神庙读过碑文、听庙祝记下那句话，再回柳渡
let bran = (await openRegistered(api, 'shrine-entry')).position
bran = await walk(bran, ['open:item:shrine_slab', 'look_slab_words'])
while (bran.menu.mode !== 'walk' && bran.menu.choices.some(row => row.id === 'back')) bran = await choose(api, bran, pick(bran, 'back'))
bran = await walk(bran, ['open:char:shrine_keeper', 'carry_words'])
while (bran.menu.mode !== 'walk' && bran.menu.choices.some(row => row.id === 'back')) bran = await choose(api, bran, pick(bran, 'back'))
bran = await walk(bran, ['way_shrine_out', 'open:loc:east_landing'])
bran = await choose(api, bran, pick(bran, 'wade_back'), 'success')
if (bran.menu.mode !== 'walk') bran = await choose(api, bran, pick(bran, 'back'))
bran = await walk(bran, ['go:loc:liudu_chapel', 'open:char:bran', 'talk'])
assertions++, assert.ok(view(bran).knownThings.includes('shrine_old_saying'), '听过庙祝那句话的人应带着 shrine_old_saying')
assertions++, assert.ok(bran.menu.choices.some(row => row.id === 'ask_shrine_saying'), '布兰那里应能提这件事')
const branReply = await choose(api, bran, pick(bran, 'ask_shrine_saying'))
const branText = (branReply.record?.replies ?? []).map(row => row.text).join('')
assertions++, assert.match(branText, /你也听庙里那句话说过了/, '布兰应只说这一句')
assertions++, assert.match(branText, /说完就停了/, '说完就停，不解释')
assertions++, assert.ok(!/刻的|抄的|同一条|二十一年/.test(branText), '布兰不许替玩家把来路说破')

// 三、两句都不许出现在「没人问过」的时候；而且两处读法必须是「知识」形状，不是 grep 到词就算
// （a23 那条：只 grep 词的静态断言，会把 learn+fact 混用这一类最常犯的错正好放过）
// a1 那条：抽成纯函数——生产代码与自测调用同一个函数，这样「自测通过」意味着
// 「生产路径用的那个函数是对的」，而不是「我另写了一段判断，那段判断为真」。
const shapesIn = (node, key) => {
  const found = []
  const visit = current => {
    if (Array.isArray(current)) return current.forEach(visit)
    if (!current || typeof current !== 'object') return
    if (current.fact === key) found.push('fact')
    if (current.knows === key) found.push('knows:' + (current.kind ?? '(无 kind)'))
    for (const value of Object.values(current)) if (value && typeof value === 'object') visit(value)
  }
  visit(node)
  return found
}
const readShape = (file, key) => shapesIn(JSON.parse(readFileSync(file, 'utf8')), key)
// a22 那条：每个分母都写出来，并且逐个断言它非零——这条总闸同时是「下面那块执行了没有」的探针。
const shrineKeys = [['content/parts/a3-priest.json', 'shrine_old_saying'], ['content/parts/a3-lake.json', 'shrine_lamp_rule']]
assertions++, assert.equal(shrineKeys.length, 2, '这一节应核对 2 个外部键（a16 的雨神庙两条）——分母写死，不靠循环自己数')
for (const [file, key] of shrineKeys) {
  const shapes = readShape(file, key)
  // a16 那条：分母要写「扫到了多少」（会变），不是「有几个容器」（永远对）。两个数都进断言文案。
  assertions++, assert.ok(shapes.length > 0, `${key} 应至少有一处读取（形状核对，不是 grep 词）——扫了 2 个容器里的 ${shapes.length} 处`)
  assertions++, assert.deepEqual(shapes.filter(shape => shape !== 'knows:thing'), [], `${key} 必须按知识读（knows + kind:"thing"），不能写成 fact：${shapes.join(' / ')}`)
}
// a2 的开关式自测：外部键「没了」这件事没法用真内容造（那些键是别人的），
// 所以只在 A3_SELFTEST=1 时追加一个必然不存在的键。它必须只在我显式打开时存在，否则就是平时也在跑的假数据。
// a8 那条：自测过了这件事本身也是不可见的——所以要写进输出。
if (process.env.A3_SELFTEST === '1') {
  const ghostKey = 'a3_selftest_missing_key'
  // a1 那条：自测必须调用「生产代码用的那个函数」，而且先看数量、再看内容。
  const ghostShapes = readShape('content/parts/a3-priest.json', ghostKey)
  assert.equal(ghostShapes.length, 0, `自测：${ghostKey} 应当 0 处读取（现在没人写它）——不为 0 说明形状核对会凭空找到东西`)
  // 反向：同一个函数对真键必须找得到，而且形状必须是 knows:thing（不是 fact）。
  // 两条合起来才排除「readShape 恒返回 []」这个可能——只测幽灵键的话，返回 [] 也能过。
  const realShapes = readShape('content/parts/a3-priest.json', 'shrine_old_saying')
  assert.equal(realShapes.length, 1, `自测：shrine_old_saying 应恰好 1 处读取，实际 ${realShapes.length} 处`)
  assert.equal(realShapes[0], 'knows:thing', `自测：它必须按知识读（knows:thing），实际 ${realShapes[0]}`)
  // a6 那格（「从未执行」和「执行了但没错」输出一样）：人造输入，专测「真键 + 错形状」这条分支。
  // 生产路径里这条分支只有别人写错才走到，所以真内容永远走不到它。
  const wrongShape = shapesIn({ a: { fact: 'k' }, b: { knows: 'k', kind: 'thing' } }, 'k')
  assert.equal(wrongShape.length, 2, `自测：人造输入应找到 2 处读取，实际 ${wrongShape.length} 处`)
  assert.deepEqual(wrongShape, ['fact', 'knows:thing'], '自测：人造输入应认出 fact 与 knows:thing 各一处')
  assert.deepEqual(wrongShape.filter(shape => shape !== 'knows:thing'), ['fact'],
    '自测：「真键 + 错形状」这条分支必须真的把 fact 挑出来——生产路径里它只有别人写错才走到')
  console.log(`自测已跑：幽灵键 0 处 / 真键 1 处且形状 knows:thing（这一条只在 A3_SELFTEST=1 时存在）`)
}
// a11 ⑦：断言数是运行时累加的，不是用正则数的。源码里 assertions++ 13 处、运行时 15 次
// （雨神庙那两个键在循环里各跑一遍）——两个数本来就不该相等，别拿一个去怀疑另一个。
const source = readFileSync('content/parts/a3-priest.json', 'utf8') + readFileSync('content/parts/a3-lake.json', 'utf8')
// a9/a16：容器是「两份整份文本」——按三格这是最不可靠的一格，所以定位是提示不是结论。
// 已知最近的一处：布兰说「是同一件事又回来了」，离「同一个来源」差一个字而不触发。
let guardHits = 0
for (const word of ['庙里刻的', '教堂抄的', '同一个来源']) {
  if (source.includes(word)) { guardHits++; console.log(`提示：这两份里出现了「${word}」——绊线响了，人看一眼是不是来路被写破了`) }
}
// 覆盖声明（a14）：不报这个数，「0 命中」和「根本没读到」长得一样
assert.ok(assertions >= 14, `断言只跑了 ${assertions} 次（应 >= 14）——少了就是某一段没执行`)
console.log(`留白守卫：读了 a3-priest.json + a3-lake.json（${source.length} 字符），命中 ${guardHits} 处；这是绊线，不是结论`)

console.log(`雨神庙的两句话：老鸦与布兰各半句、只说一次、不解释来路（走了 2 条路线 / 断言 ${assertions} 次）。`)