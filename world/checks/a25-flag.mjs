/*
 * 村口那根空旗杆（branch:flag）：两道绳痕 → 法衣裹着的那卷旗 → 布兰认了 → 那一夜 / 挂回去 / 说给村里 / 不管。
 * 只断言结构：哪一屏有哪一项、写了哪个键、阶段推没推、背包里有没有旗。
 * 不做词表、不扫正文（按 a9 定版：扫一片正文找词不下结论）。
 */
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { openGame, openRegistered, openPosition, choose } from './kit/index.mjs'

const api = await openGame()
const view = position => position.menu.audit.view
const ids = position => position.menu.choices.map(row => row.id)
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, '找不到选项 ' + id + '：' + ids(position).join('、'))
  assert.ok(!option.disabled, '选项 ' + id + ' 不可选：' + option.reason)
  return option
}
const go = async (position, list) => {
  for (const id of list) position = await choose(api, position, pick(position, id))
  return position
}
const walk = async position => {
  while (ids(position).includes('back')) position = await choose(api, position, pick(position, 'back'))
  return position
}
let checked = 0
const ok = (condition, message) => { assert.ok(condition, message); checked++ }

// 一、开局：村口看得见那根空旗杆；打开时至少两件事（a9-89）
{
  let position = await openPosition(api, 1)
  ok(view(position).places.player === 'loc:liudu_gate', '开局应在柳渡村口')
  ok(ids(position).includes('open:item:flagpole'), '村口应有那根空旗杆')
  position = await go(position, ['open:item:flagpole'])
  const inside = ids(position).filter(id => id !== 'back')
  ok(inside.length >= 2, '旗杆打开时至少两件事，实际 ' + inside.length + ' 件：' + inside.join('、'))
  button: {
    const before = view(position).facts
    ok(!before.includes('flag_confessed') && !before.includes('flag_hoisted') && !before.includes('flag_rumor'), '开局不应已经有任何收场')
  }
}

// 二、两道痕：读到 flag_rope，蜡与站一会儿都在
{
  let position = await openPosition(api, 1)
  position = await go(position, ['open:item:flagpole', 'a25_pole_look', 'a25_pole_rope'])
  ok(view(position).knownThings.includes('flag_rope'), '看过两道痕应学到 flag_rope')
  ok(ids(position).includes('a25_pole_base'), '蜡那一项应还在')
  ok(ids(position).includes('a25_pole_stand'), '在杆子底下站一会儿应还在（不是一次就收）')
  const before = view(position).knownThings.includes('flag_wax')
  ok(!before, '没看石头缝之前不应知道蜡')
  position = await go(position, ['a25_pole_base'])
  ok(view(position).knownThings.includes('flag_wax'), '看过石头缝应学到 flag_wax')
}

// 三、礼拜堂那卷东西：看过两道痕之前不出现，之后出现
{
  let position = await openPosition(api, 1)
  position = await walk(await go(position, ['go:loc:liudu_chapel']))
  ok(!ids(position).includes('open:item:royal_banner'), '没见过两道痕时，礼拜堂不应出现那卷东西')
  const marked = await openRegistered(api, 'flag-marks')
  let after = await walk(await go(marked.position, ['go:loc:liudu_chapel']))
  ok(ids(after).includes('open:item:royal_banner'), '看过两道痕后，礼拜堂应出现那卷东西')
}

// 四、说破（flag-confess）：菜单上两条路同时在；说的只是摘旗那一晚，不接主线
{
  const { position } = await openRegistered(api, 'flag-confess')
  ok(view(position).facts.includes('flag_confessed'), '站起来时 flag_confessed 应已写')
  ok(ids(position).includes('a25_flag_night'), '认了以后应能问摘旗那一晚')
  ok(ids(position).includes('a25_flag_tell_village'), '认了以后应能把事说给村里')
  const night = await go(position, ['a25_flag_night'])
  ok(view(night).knownThings.includes('bran_flag_night'), '应学到他自己那一晚（bran_flag_night）')
  ok(!view(night).knownThings.includes('kings_sleep'), '这条路不交出主线的 kings_sleep（a9：不接结局）')
  ok(!view(night).knownThings.includes('covenant'), '这条路不交出主线的 covenant')
  ok(night.menu.position.stage.id === 'rumor', '阶段不应被推到 ending，仍是 rumor（实际 ' + night.menu.position.stage.id + '）')
  // 写与读分开：按公开 cards 的 changes 字符串判「写了什么」，不按整段 JSON 判（前置条件里读 kings_sleep 不算写）
  const wrote = night.record.changes ?? []
  ok(wrote.some(row => String(row).startsWith('thing:bran_flag_night')), '那一项应真的写 bran_flag_night')
  ok(!wrote.some(row => /kings_sleep|covenant/.test(String(row))), '那一项不应写 kings_sleep / covenant')
  ok(!wrote.some(row => String(row).startsWith('stage')), '那一项不应推阶段')
  ok(ids(night).includes('a25_flag_after_night'), '说完他自己那一晚，应有「那一夜我真的一句都不说」可问')
}

// 五、说给村里（flag-rumor）：交情掉两点，那一夜的门关上，跪下那一项在
{
  const { position } = await openRegistered(api, 'flag-rumor')
  const confessed = await openRegistered(api, 'flag-confess')
  ok(view(position).facts.includes('flag_rumor'), '站起来时 flag_rumor 应已写')
  const before = view(confessed.position).numbers['trust(char:bran)']
  const after = view(position).numbers['trust(char:bran)']
  ok(after === before - 2, '说给村里应让交情正好掉两点（' + before + ' → ' + after + '）')
  ok(!ids(position).includes('a25_flag_night'), '说给村里以后不应还能问那一夜')
  ok(ids(position).includes('a25_flag_after_rumor'), '说给村里以后应有他自己那一屏')
}

// 六、挂回去（flag-banner → 旗杆）：旗进背包、挂上去以后背包里没有、选项收起
{
  const { position } = await openRegistered(api, 'flag-banner')
  let here = await walk(await go(position, ['open:item:royal_banner', 'a25_banner_take']))
  ok(view(here).holders['item:royal_banner'] === 'player', '拿走以后旗应在玩家手上')
  ok(!ids(here).includes('open:item:royal_banner'), '拿走以后礼拜堂不应还能打开那卷东西')
  here = await go(here, ['go:loc:liudu_gate', 'open:item:flagpole'])
  ok(ids(here).includes('a25_pole_hoist'), '拿着旗时杆子底下应有挂回去那一项')
  here = await go(here, ['a25_pole_hoist'])
  ok(view(here).facts.includes('flag_hoisted'), '挂回去应写 flag_hoisted')
  ok(view(here).holders['item:royal_banner'] == null, '挂回去以后旗不应还在玩家手上')
  ok(!ids(here).includes('a25_pole_hoist'), '挂回去以后不应还能再挂')
  ok(ids(here).includes('a25_pole_after_hoist'), '挂上去以后应能再看一眼')
}

// 七、不管：第 44 拍新痕被雨泡白，杆子上换成晚到的一版
{
  let position = await openPosition(api, 1)
  for (let i = 0; i < 50; i++) position = await go(position, [i % 2 ? 'go:loc:liudu_gate' : 'go:loc:liudu_ferry'])
  position = await walk(position)
  ok(view(position).facts.includes('flag_decayed'), '五十拍以后 flag_decayed 应落地')
  ok(!view(position).facts.includes('flag_confessed'), '没人碰它时不应写 flag_confessed')
  position = await go(position, ['open:item:flagpole'])
  ok(ids(position).includes('a25_pole_rope_late'), '晚到的人读到的那一道痕应是泡白的一版')
  ok(!ids(position).includes('a25_pole_rope'), '新痕泡白以后不应再给「木头还是白的」那一版')
}


// 八、与 a3 的接缝：小蒂那一问由 flag_rope 开，问完即收（她那半的键 tidy_flag_talked）
{
  const marked = await openRegistered(api, 'flag-marks')
  let here = await go(marked.position, ['open:char:tidy', 'talk'])
  ok(ids(here).includes('ask_flag'), '看过两道痕以后，小蒂那一屏应能问她旗是怎么不见的')
  here = await go(here, ['ask_flag'])
  ok(view(here).facts.includes('tidy_flag_talked'), '问过小蒂应写她的 tidy_flag_talked')
  const replies = (here.record.replies ?? []).map(row => row.text ?? '').join('')
  ok(replies.length > 0, '小蒂应真的开口（不是空一条）')
  let plain = await go(await openPosition(api, 1), ['open:char:tidy', 'talk'])
  ok(!ids(plain).includes('ask_flag'), '没看过两道痕时，小蒂不应能回答旗的事')
}


// 九、我读别人的键：a3 的 priest_heard_village 一改名，我这条入口会静默消失——用一条断言看着它
{
  let here = await openPosition(api, 1)
  here = await go(here, ['open:item:notice', 'read'])
  here = await walk(here)
  here = await go(here, ['open:item:flagpole', 'a25_pole_rope'])
  here = await walk(here)
  here = await go(here, ['go:loc:liudu_chapel', 'open:char:bran', 'talk'])
  ok(!ids(here).includes('a25_flag_talk'), '只读过两道痕、没跟他说过村里的事时，入口不应出现（a3 的门槛在起作用）')
  here = await go(here, ['tell_village'])
  ok(ids(here).includes('a25_flag_talk'), '他说过村里的事（priest_heard_village）以后，入口应出现——这条同时看住 a3 的键名')
}


// 把「两向 + 桥」的判法抽出来：真库与三档副本共用同一个函数（否则正控证的不是同一个器）
function alwaysTrueGates(part) {
  const nowWrites = new Set(), learnWrites = new Set(), notKnows = new Set(), notFacts = new Set()
  const walk = node => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(walk)
    if (typeof node.now === 'string') nowWrites.add(node.now.replace(/^not /, '').trim())
    if (typeof node.learn === 'string') learnWrites.add(node.learn)
    if (node.not && node.not.knows) notKnows.add(node.not.knows)
    if (node.not && node.not.fact) notFacts.add(String(node.not.fact).replace(/^not /, '').trim())
    Object.values(node).forEach(walk)
  }
  walk(part)
  const bridges = [...nowWrites].filter(key => learnWrites.has(key))
  const forward = [...notKnows].filter(key => nowWrites.has(key) && !learnWrites.has(key))
  const backward = [...notFacts].filter(key => learnWrites.has(key) && !nowWrites.has(key))
  return { nowWrites, learnWrites, notKnows, notFacts, bridges, forward, backward }
}

// 十、永真的闸（两向，排掉「桥」）：扫自己的分件，不碰别人的
// 判据（a9/a16/a17/a20）：① now 写过 ∧ learn 从没写过 ∧ 有人 not knows 守它
//                        ② learn 写过 ∧ now 从没写过 ∧ 有人 not fact 守它
// 同时写 now 和 learn 的键是「桥」，闸会正常闭合。这里用的是「求差」写法（written 且非 learned），
// 桥天然不在集合里，不需要额外一步减桥——只有「求交」写法才必须显式排桥（a17）。
// bridges 只用于打印，不参与判定。
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a25-flag.json', import.meta.url), 'utf8'))
  const { notKnows, notFacts, bridges, forward, backward } = alwaysTrueGates(part)
  // 先判「可判对象在不在」：两栏都没有对象时，下面两条会永远为真（a17 第三格）
  ok(notKnows.size > 0, '永真的闸·正向有可判对象（not knows 守了 ' + notKnows.size + ' 个键）')
  ok(notFacts.size > 0, '永真的闸·反向有可判对象（not fact 守了 ' + notFacts.size + ' 个键）')
  ok(forward.length === 0, '没有「now 写过、learn 没写过、却用 not knows 守」的闸：' + (forward.join('、') || '0'))
  ok(backward.length === 0, '没有「learn 写过、now 没写过、却用 not fact 守」的闸：' + (backward.join('、') || '0'))
  console.log('  · 永真的闸：not knows ' + notKnows.size + ' 个键 / not fact ' + notFacts.size + ' 个键 / 桥 ' + bridges.length + ' 个 / 两向命中 0')
}


// 十·正控：三档副本（a1 的做法）。证明上面那条器「判得动」，不是恒真或只走一栏
{
  // 副本用同一个构造器写，避免手数括号（我这版第一稿就是括号数错了）
  const fixture = (shown_when, changes) => ({ menus: [{ options: [{ shown_when, changes }] }] })
  const fwd = alwaysTrueGates(fixture({ not: { knows: 'fwd_key', kind: 'thing' } }, [{ now: 'fwd_key' }]))
  ok(fwd.forward.includes('fwd_key'), '正控·正向：写 now、没写 learn、又用 not knows 守 → 应报')
  const rev = alwaysTrueGates(fixture({ not: { fact: 'rev_key' } }, [{ learn: 'rev_key', kind: 'thing' }]))
  ok(rev.backward.includes('rev_key'), '正控·反向：写 learn、没写 now、又用 not fact 守 → 应报')
  const bridge = alwaysTrueGates(fixture({ and: [{ not: { knows: 'bridge_key', kind: 'thing' } }, { not: { fact: 'bridge_key' } }] }, [{ now: 'bridge_key' }, { learn: 'bridge_key', kind: 'thing' }]))
  ok(bridge.forward.length === 0 && bridge.backward.length === 0, '正控·桥：now 与 learn 都写 → 两向都不该报')
  ok(fwd.forward.length === 1 && fwd.backward.length === 0 && rev.backward.length === 1 && rev.forward.length === 0, '正控·分得开：正向副本只报正向、反向副本只报反向')
}


// 十一、a25-5 的声明：我这块只有 flag_decayed 与另外三条互斥，互斥写在事件的 if 里（不是靠 closures）
{
  let here = await walk((await openRegistered(api, 'flag-confess')).position)
  for (let i = 0; i < 50; i++) here = await go(here, [i % 2 ? 'go:loc:liudu_gate' : 'go:loc:liudu_ferry'])
  ok(!view(here).facts.includes('flag_decayed'), '已经认了以后，第 44 拍那条「没人碰它」不应落下（事件 if 里的互斥在起作用）')
  ok(view(here).facts.includes('flag_confessed'), '跑五十拍以后 flag_confessed 应还在（不被事件抹掉）')
}


// 十二、边界：走到平石那屏时，我这片也没有替玩家交出主线的钥匙（决定 a25-3）
{
  const { position } = await openRegistered(api, 'flag-flat-echo')
  ok(!view(position).knownThings.includes('kings_sleep'), '走到平石那屏时，玩家仍不知道国王为什么睡（kings_sleep 不在）')
  ok(!view(position).knownThings.includes('covenant'), '也还没有 covenant')
  ok(view(position).facts.includes('flag_hoisted'), '旗挂回去这条仍在')
  ok(position.menu.position.stage.id === 'road', '阶段仍是 road——这条支线不推主线（实际 ' + position.menu.position.stage.id + '）')
}


// 十三、证明的末步（maintainer 的三问）：① 在 closures 里 ② 末步 changes 直接写了它 ③ 末步之前不成立
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a25-flag.json', import.meta.url), 'utf8'))
  const closures = (part.blocks.find(b => b.id === 'branch:flag')?.closures ?? []).map(row => row.fact)
  ok(closures.includes('flag_confessed'), '① flag_confessed 在 branch:flag 的 closures 里')
  const start = JSON.parse(readFileSync(new URL('../records/starts/flag-confess.json', import.meta.url), 'utf8'))
  let here = await openPosition(api, start.seed)
  const step = async action => {
    const option = here.menu.choices.find(row => row.id === action.choice)
    assert.ok(option, '起点里的选项不见了：' + action.choice)
    here = await choose(api, here, option, action.outcome)
  }
  for (const action of start.actions.slice(0, -1)) await step(action)
  ok(!view(here).facts.includes('flag_confessed'), '③ 末步之前 flag_confessed 不成立')
  const last = start.actions.at(-1)
  await step(last)
  ok(view(here).facts.includes('flag_confessed'), '③ 末步之后 flag_confessed 成立')
  const wrote = (here.record.changes ?? []).map(String)
  ok(wrote.some(row => row.startsWith('fact:flag_confessed')), '② 末步的 changes 直接写了它（不是末态恰好有、也不是别处写的）：' + wrote.join(' / '))
}


// 十四、起点的分类从内容里算，不靠 why 里自填的标记（a20/a8）
// A：末步的 changes 直接写 closure 且此前不成立（要求 ①②③）
// B：末步不是收场，但这条路自己写过 closure（收场后的回响，a6 那格）
// C：全程没有选项写 closure（结构上就是前缀/过程型）
{
  const startIds = ['flag-marks', 'flag-banner', 'flag-confess', 'flag-night', 'flag-rumor', 'flag-flat-echo']
  const closures = ['flag_confessed', 'flag_hoisted', 'flag_rumor', 'flag_decayed']
  const letters = { A: [], B: [], C: [] }
  for (const id of startIds) {
    const { position, actions } = await openRegistered(api, id)
    const last = (position.record?.changes ?? []).map(String)
    const lastHit = closures.filter(fact => last.some(row => row === 'fact:' + fact + ' = true'))
    const anyHit = closures.filter(fact => (actions ?? []).some(action =>
      (action.record?.changes ?? []).map(String).some(row => row === 'fact:' + fact + ' = true')))
    if (lastHit.length) letters.A.push(id)
    else if (anyHit.length) letters.B.push(id)
    else letters.C.push(id)
  }
  // b40 提交给审读者时填的 proofId。它是记录里的常量，不是我自填的开关（a9/a14：内容算类别会静默降级）
  const PINNED_PROOF = 'flag-confess'
  ok(letters.A.includes(PINNED_PROOF),
    '钉住的 proofId（' + PINNED_PROOF + '）仍是 A 类——它若被改成末步不写收场，这条与下一条一起红，不会静默降级成「过程型」')
  ok(letters.A.length === 2 && letters.A.includes('flag-confess') && letters.A.includes('flag-rumor'),
    'A（末步直接写收场）：' + letters.A.join('、'))
  // 第二个来源：共用证明索引（records/branch-proofs.json）。两边必须一致——重交换了 proofId 而常量没跟着改，就会红。
  const index = JSON.parse(readFileSync(new URL('../records/branch-proofs.json', import.meta.url), 'utf8'))
  const entry = index.b40
  ok(entry !== undefined, '共用证明索引里有 b40（没有就说明索引过期，需要 node checks/kit/export-branch-proofs.mjs）')
  // 注意：这一段**不放在 if (entry) 里**。a22 那条：写在一个可能不执行的块里的非空闸，和它要防的空集合一样空。
  ok(entry !== undefined && entry.proofId === PINNED_PROOF,
    '索引里有 b40，且 proofId（' + entry?.proofId + '）与钉住的常量（' + PINNED_PROOF + '）一致')
  ok(entry !== undefined && entry.startId === 'flag-marks' && entry.blockId === 'branch:flag',
    '索引里的 startId/blockId 与我登记的一致：' + entry?.startId + ' / ' + entry?.blockId)
  // 索引里的 closures 是「正式通过时冻结的末步证据」，不是整块的收场清单；且存的是 closures[].id，不是 fact（a18）
  // 所以对账要先做 id → fact 映射，再拿 fact 去和末步写的比；子集关系，不要求相等
  const partTwo = JSON.parse(readFileSync(new URL('../content/parts/a25-flag.json', import.meta.url), 'utf8'))
  const closureRows = partTwo.blocks.find(row => row.id === 'branch:flag')?.closures ?? []
  const blockIds = closureRows.map(row => row.id)
  const factById = new Map(closureRows.map(row => [row.id, row.fact]))
  const idxClosures = entry?.closures
  ok(Array.isArray(idxClosures) && idxClosures.length > 0,
    '索引里 b40 有冻结的末步证据（不是 null、不是空数组）：' + JSON.stringify(idxClosures))
  ok(Array.isArray(idxClosures) && idxClosures.length > 0 && idxClosures.every(id => blockIds.includes(id)),
    '索引记录的收场 id 每一个都是 branch:flag 声明过的（' + (idxClosures ?? []).join('、') + ' ⊂ ' + blockIds.join('、') + '）')
  const idxFacts = (idxClosures ?? []).map(id => factById.get(id))
  ok(idxFacts.length > 0 && idxFacts.every(f => typeof f === 'string' && f.length > 0),
    '索引里的 closures[].id 都能映射到块内的 fact：' + JSON.stringify(idxFacts))
  const pinnedLast = (await openRegistered(api, PINNED_PROOF)).position.record?.changes ?? []
  ok(idxFacts.some(f => pinnedLast.map(String).some(row => row === 'fact:' + f + ' = true')),
    '索引冻结的收场（映射成 fact 以后）与钉住那条证明末步直接写的收场重合：' + idxFacts.join('、'))
  ok(letters.B.length === 2 && letters.B.includes('flag-night') && letters.B.includes('flag-flat-echo'),
    'B（收场在之前成立、末步是回响）：' + (letters.B.join('、') || '0'))
  ok(letters.C.length === 2 && letters.C.includes('flag-marks') && letters.C.includes('flag-banner'),
    'C（全程没有选项写收场，结构上就是前缀/过程型）：' + letters.C.join('、'))
  // 标记与内容算出来的类别必须对得上，而且一条都不许「未标」（a9：放宽之后要留一栏「未标」）
  const labelOf = why => /^入口型/.test(why) ? '入口' : /^过程型/.test(why) ? '过程' : /^回声型/.test(why) ? '回声' : /^证明型/.test(why) ? '证明' : '未标'
  const unmarked = []
  const mismatched = []
  for (const id of startIds) {
    const why = JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')).why ?? ''
    const label = labelOf(why)
    if (label === '未标') { unmarked.push(id); continue }
    const cls = letters.A.includes(id) ? 'A' : letters.B.includes(id) ? 'B' : 'C'
    const wanted = { A: ['证明'], B: ['回声'], C: ['入口', '过程'] }[cls]
    if (!wanted.includes(label)) mismatched.push(id + '（内容 ' + cls + '、标 ' + label + '）')
  }
  ok(unmarked.length === 0, '扫了 ' + startIds.length + ' 条起点：都写了定版标记，没有「未标」：' + (unmarked.join('、') || '0'))
  ok(mismatched.length === 0, '扫了 ' + startIds.length + ' 条起点：标记与内容算出的类别一致：' + (mismatched.join('、') || '0'))
}


// 十五、我读的共用键：rain_stopped 有人在写吗（结构闸；它一改名，我这两屏雨停版会静默消失）
{
  const dir = new URL('../content/parts/', import.meta.url)
  const files = readdirSync(dir).filter(name => name.endsWith('.json'))
  let writers = 0
  for (const name of files) {
    const text = readFileSync(new URL(name, dir), 'utf8')
    if (/"now":\s*"rain_stopped"/.test(text) || /"learn":\s*"rain_stopped"/.test(text)) writers++
  }
  // 正控（a3 的负控同法）：同一个扫法对一个不存在的键必须报 0——否则这条闸恒真
  const phantom = files.filter(name => /"now":\s*"rain_stopped_typo"/.test(readFileSync(new URL(name, dir), 'utf8')))
  ok(phantom.length === 0, '正控：同一扫法对不存在的键 rain_stopped_typo 报 0（扫了 ' + files.length + ' 个分件）')
  ok(files.length > 0, '分件目录不是空的（扫到 ' + files.length + ' 个；0 说明我的扫描对象本身是空集合）')
  ok(writers > 0, 'rain_stopped 有写入者（扫了 ' + files.length + ' 个分件，命中 ' + writers + ' 个；0 说明这个键被改名了，我的雨停两屏会静默不出现）')
}


// 十六、自测（只在 A25_SELFTEST=1 时跑）：验「失败分支真的会抛」，不是验内容
// a2 的判据：有些分支没法用真内容造（比如索引缺 b40——索引是共用文件，不能改它去删条目）
if (process.env.A25_SELFTEST === '1') {
  // 只认 AssertionError：a11 那格——catch 把「别的错」当成功收下，等于自测在验别的事
  const caught = fn => { try { fn(); return null } catch (error) { return error } }
  const e1 = caught(() => ok(false, '自测用：这条必然为假'))
  ok(e1 !== null && e1.code === 'ERR_ASSERTION', '自测：ok(false) 抛的是 AssertionError，不是别的错（实际 ' + (e1?.code ?? '没抛') + '）')
  const e2 = caught(() => ok({}.b40 !== undefined, '自测用：索引缺条目'))
  ok(e2 !== null && e2.code === 'ERR_ASSERTION', '自测：索引缺条目那条抛的是 AssertionError（实际 ' + (e2?.code ?? '没抛') + '）')
  console.log('  · 自测已开：2 条（验的是失败路径；不验内容本身）')
} else {
  console.log('  · 自测未开（A25_SELFTEST=1 才跑）——这一支今天没验，不记作验过')
}


// 十七、起点版本指纹（a1 的第④种）：只 hash 文件名 + actions，不 hash why/expect
// ——那两个字段改了不影响走不走得通；算进去的话，改一句说明就会红（假阳性消耗最认真的人）。
{
  const ids = ['flag-marks', 'flag-banner', 'flag-confess', 'flag-night', 'flag-rumor', 'flag-flat-echo'].sort()
  let steps = 0
  const rows = []
  for (const id of ids) {
    const raw = readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')
    const row = JSON.parse(raw)
    steps += (row.actions ?? []).length
    // 与 maintainer 报告同配方：JSON.stringify(JSON.parse(raw)) 后 sha256 前 12 位（对象层，不是文件字节）
    rows.push(id + ':' + createHash('sha256').update(JSON.stringify(row)).digest('hex').slice(0, 12))
  }
  console.log('  · 起点对象指纹（sha256 前 12；层=对象·范围=我的六条·字段=整份含 why/expect；与报告同配方，可逐条对）：' + rows.join(' / '))
  // 走法指纹：只含 actions（why/expect 改了不该红）——用途不同，所以两个都打
  const walkHash = createHash('sha1')
  for (const id of ids) {
    const row = JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8'))
    walkHash.update(id + ':' + JSON.stringify(row.actions ?? []) + ';')
  }
  console.log('  · 起点走法指纹（sha1 前 8；层=对象·范围=我的六条·字段=只含 actions）：' + walkHash.digest('hex').slice(0, 8))
  console.log('  · 分母：' + ids.length + ' 条 / ' + steps + ' 步（长度不同的版本靠这个排除，同长不同内容靠指纹）')
}


// 十八、起点之间的前缀关系（a8：两份相同/同路的东西会静默漂，而没有任何东西会响）
{
  const read = id => JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')).actions
  const prefixOf = (child, parent) => {
    const C = read(child), P = read(parent)
    return C.length > P.length && JSON.stringify(C.slice(0, P.length)) === JSON.stringify(P)
  }
  ok(prefixOf('flag-banner', 'flag-marks'), 'flag-banner 以 flag-marks 为前缀（8 步）')
  ok(prefixOf('flag-confess', 'flag-banner'), 'flag-confess 以 flag-banner 为前缀（13 步）')
  ok(prefixOf('flag-night', 'flag-confess'), 'flag-night 以 flag-confess 为前缀（19 步）')
  ok(prefixOf('flag-rumor', 'flag-marks'), 'flag-rumor 以 flag-marks 为前缀（8 步）')
}


// 十九、大纲里那几个「数」由这条断言现算核对（a18：把会过期的数变成能被重算的数——这里更进一步，直接重算）
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a25-flag.json', import.meta.url), 'utf8'))
  const outline = JSON.parse(readFileSync(new URL('../records/outlines/a25.json', import.meta.url), 'utf8'))
  const leaves = menuId => {
    const walk = opts => (opts ?? []).reduce((n, o) => n + (o.options ? 0 : 1) + walk(o.options), 0)
    return walk(part.menus.find(m => m.id === menuId)?.options)
  }
  const progress = String(outline.blocks.find(b => b.id === 'branch:flag')?.progress ?? '')
  const stated = {}
  for (const id of ['menu:a25_pole', 'menu:a25_banner', 'menu:a25_bran_flag']) {
    const m = progress.match(new RegExp(id + '\\s*(\\d+)\\s*条'))
    stated[id] = m ? Number(m[1]) : null
  }
  ok(stated['menu:a25_pole'] !== null && stated['menu:a25_banner'] !== null && stated['menu:a25_bran_flag'] !== null,
    '大纲 progress 里三个菜单条数都写了（没有就是「记录了但没记数」）：' + JSON.stringify(stated))
  ok(stated['menu:a25_pole'] === leaves('menu:a25_pole'), '大纲写的 menu:a25_pole 条数（' + stated['menu:a25_pole'] + '）等于分件现数（' + leaves('menu:a25_pole') + '）')
  ok(stated['menu:a25_banner'] === leaves('menu:a25_banner'), '大纲写的 menu:a25_banner 条数（' + stated['menu:a25_banner'] + '）等于分件现数（' + leaves('menu:a25_banner') + '）')
  ok(stated['menu:a25_bran_flag'] === leaves('menu:a25_bran_flag'), '大纲写的 menu:a25_bran_flag 条数（' + stated['menu:a25_bran_flag'] + '）等于分件现数（' + leaves('menu:a25_bran_flag') + '）')
}

console.log('✓ a25-flag：' + checked + ' 条断言通过（结构断言：选项在不在、键写没写、阶段推没推、背包持有谁）')
