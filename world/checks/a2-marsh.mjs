/*
 * a2 南边沼泽：泥在唱的老呱、收了东西就不还的莫尔佳、舱口挂着灯的沉船。
 */
import { createApi } from '../api.mjs'

// a9 ①/a17：早退用 throw（进程自然退出、stdout 必 flush），但别让栈吵到读的人——
// 只吞我自己抛的哨兵，其他异常照常抛（那才是真 bug）。
let __summaryPrinted = false
const __a2stop = tag => Object.assign(new Error(tag), { __a2stop: true })
process.on('uncaughtException', e => {
  // a9 第十种：崩在文件中间时，兜底必须还打得出来。
  // 原来这里是 `throw e`（把非哨兵异常重新抛出），而重新抛出会绕过 exit 事件——
  // 结果是屏幕上只有 node 的栈，没有一句「本检查未通过」。
  const stop = e && e.__a2stop
  if (!stop) console.error('✗ 意外异常（不是断言失败，是程序自己的错）：' + (e && e.stack ? String(e.stack).split('\n').slice(0, 3).join(' / ') : e))
  if (!__summaryPrinted) { __summaryPrinted = true; console.error('✗ 本检查未通过（' + (stop ? '早退' : '中途崩了') + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过') }
  process.exit(process.exitCode ?? 1)
})

// a3 那条：崩栈（未捕获异常）也走不到末行——exit 事件是唯一「不管怎么退出都会跑」的地方
process.on('exit', code => {
  // 用 stderr：a21 实测 process.exit 会丢掉 stdout 缓冲里还没 flush 的那句
  if (code !== 0 && !__summaryPrinted) console.error('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 异常是真的，别把这一屏读成通过')
})
import { readFileSync } from 'node:fs'
// 自锚①：写在文件开头——截断砍的是尾部，写在末尾的锚会一起被砍掉。
// 阈值 = 当前行数 − 最小可整块删掉的单元 + 1；具体数字只在失败时打出来（不在注释里复述）。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8')
  const lineCount = own.split('\n').length
  if (lineCount < 239) {
  // 12 是粗界（真正的「最小可删块」在下面才算得出来，而自锚①在它之前就要给话）：差得少多半是下限过期，差得多才像真截断

    console.error('✗ 自锚①：本文件只剩 ' + lineCount + ' 行（应 ≥232）——' + (232 - lineCount < 12 ? '差得少，更可能是下限过期（改完代码行数变了），把下限调到 ' + lineCount + ' 附近' : '差得多（差 ' + (232 - lineCount) + ' 行），文件可能被截断，先恢复文件'))
__summaryPrinted = true; console.log('✗ 本检查未通过：自锚失效——出口码 1，别把这一屏读成通过')
process.exitCode = 1
throw __a2stop('a2-stop')
  }

// 锚自己也看着自己：余量必须小于「最小可整块删掉的单元」（两条路线之间最近的距离）。
{
  const selfLines = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const starts = selfLines.map((l, i) => (/^const \w+ = (play|playFrom)\(/.test(l) ? i : -1)).filter(i => i >= 0)
  const gaps = []
  for (let i = 1; i < starts.length; i++) { const g = starts[i] - starts[i - 1]; if (g >= 3) gaps.push(g) }
  const minGap = gaps.length ? Math.min(...gaps) : 5
  const margin = selfLines.length - 239
  if (margin < minGap && process.env.A2_ANCHOR) console.log('自锚：' + selfLines.length + ' 行；下限 ' + (selfLines.length - margin) + '；余量 ' + margin + ' < 最小可删块 ' + minGap)
  if (margin >= minGap) {
    console.error('✗ 锚已失效：余量 ' + margin + ' 行 ≥ 最小可删块 ' + minGap + ' 行——请把下限提到 ' + (selfLines.length - minGap + 1) + ' 行')
__summaryPrinted = true; console.log('✗ 本检查未通过：自锚失效——出口码 1，别把这一屏读成通过')
process.exitCode = 1
throw __a2stop('a2-stop')
  }
}

}

const { respond } = createApi()
const fail = m => { __n.bad += 1; console.error('✗ ' + m); process.exitCode = 1 }
const __n = { ok: 0, bad: 0 }
const ok = m => { __n.ok += 1; console.log('✓ ' + m) }
function play(route) {
  const firstOpen = respond({ op: 'new', seed: 1 })
  if (firstOpen.error) { console.error('✗ 开局就载入失败：' + firstOpen.error); (() => { __summaryPrinted = true; console.log('✗ 本检查未通过：世界载入失败——出口码 1') })(); process.exitCode = 1; throw __a2stop('a2-stop') }
  let answer = respond({ op: 'new', seed: 1 })
  const trail = []
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (screen.error) return { trail, error: 'choices：' + screen.error }
    const found = screen.choices.find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')

// 一：泥边上的老呱
const frog = play(['go:loc:marsh_edge', 'open:char:frog', 'look_frog', 'listen_frog'])
if (frog.error) fail('沼泽边缘这条路断了：' + frog.error)
else {
  if (!/泥在唱/.test(words(frog.trail))) fail('老呱没有说泥在唱')
  else if (!changed(frog.trail, 'thing:mud_sings')) fail('没有学到 mud_sings')
  else ok('沼泽边缘：老呱说「泥在唱，这些天泥一直在唱」')
}

// 二：巫婆屋的规矩
const hut = play(['go:loc:marsh_edge', 'go:loc:witch_hut', 'open:char:morga', 'look_morga', 'ask_rule'])
if (hut.error) fail('巫婆屋这条路断了：' + hut.error)
else if (!/收了东西，就不还/.test(words(hut.trail))) fail('莫尔佳没有说规矩')
else ok('莫尔佳：收了东西就不还，要还拿更贵的来')

// 三：没骨头的时候，那项不在；有骨头才递得出去
const noBone = play(['go:loc:marsh_edge', 'go:loc:witch_hut', 'open:char:morga'])
if (noBone.error) fail('到不了莫尔佳：' + noBone.error)
else {
  const ids = respond({ op: 'choices', state: noBone.answer.state }).choices.map(r => r.id)
  if (ids.includes('pay_bone')) fail('手里没骨头，也能把骨头给她')
  else ok('手里没有骨头的时候，递骨头那一项不在')
}

// 四：从丘上挖一截骨头，再去给她
const bone = play(['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade@success',
  'go:loc:road_north', 'go:loc:barrow', 'open:item:grave', 'dig_bone', 'back',
  'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back@success',
  'go:loc:liudu_gate', 'go:loc:marsh_edge', 'go:loc:witch_hut', 'open:char:morga', 'pay_bone'])
if (bone.error) fail('挖骨头再给她这条路断了：' + bone.error)
else {
  if (!changed(bone.trail, 'holder:item:bone')) fail('土堆里没有挖出骨头')
  else if (!changed(bone.trail, 'fact:morga_bone_taken')) fail('骨头没有交到她手里')
  else if (!/挖过的地方/.test(words(bone.trail))) fail('她没有说那句「挖过的地方，就别再去了」')
  else ok('从丘上挖的骨头递给她：她不道谢，只说挖过的地方别再去了')
}

// 五：沉船的灯
const wreck = play(['go:loc:marsh_edge', 'go:loc:wreck', 'open:loc:wreck', 'look_hull', 'listen_cabin', 'take_lamp'])
if (wreck.error) fail('沉船这条路断了：' + wreck.error)
else {
  if (!/水声/.test(words(wreck.trail))) fail('舱里的水声没有写')
  else if (!changed(wreck.trail, 'holder:item:lamp')) fail('灯没有拿下来')
  else ok('沉船：舱里有舀水的声音，提灯比看上去重')
}
// 六：深处的水面在数，数到二十一停一下
const deep = play(['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep', 'look_bubbles', 'listen_count'])
if (deep.error) fail('沼泽深处这条路断了：' + deep.error)
else {
  if (!/二十一/.test(words(deep.trail))) fail('气泡没有数到二十一')
  else if (!changed(deep.trail, 'thing:mud_counts')) fail('没有学到 mud_counts')
  else ok('沼泽深处：气泡数到二十一停一下，再从头——和荒丘那块石头数的一样')
}

// 七：往软泥里踩一步，代价是真的
const stepOk = play(['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep', 'look_bubbles', 'step_forward@success'])
if (stepOk.error) fail('踩硬东西这一档断了：' + stepOk.error)
else if (!changed(stepOk.trail, 'thing:mud_step')) fail('踩到了石头却没有记下 mud_step')
else ok('踩下去是石头，像台阶——再往前还有一块')

const stepBad = play(['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep', 'look_bubbles', 'step_forward@failure'])
if (stepBad.error) fail('陷下去这一档断了：' + stepBad.error)
else if (!changed(stepBad.trail, 'number:health(player)')) fail('整个人陷下去，却没有代价')
else ok('整个人陷下去：掉三点血，爬回来的时候气泡还在数')
// 八：「退回去」是真的退出去，不是原地站着
const back = play(['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep', 'look_bubbles', 'step_back'])
if (back.error) fail('退回去这条路断了：' + back.error)
else {
  const after = respond({ op: 'choices', state: back.answer.state })
  const where = after.position?.places?.player ?? after.audit?.view?.places?.player
  if (where !== 'loc:marsh_edge') fail('点了「退回去」，人还在深处')
  else ok('「退回去」把脚从软泥里拔出来，人回到沼泽边缘')
}
// 九：踩稳一块石头以后，不再重复「往前再踩一步」
const steps = play(['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep', 'look_bubbles', 'step_forward@success'])
if (steps.error) fail('踩石头这条路断了：' + steps.error)
else {
  const after = respond({ op: 'choices', state: steps.answer.state })
  const ids = after.choices.map(r => r.id)
  if (ids.includes('step_forward')) fail('踩稳以后还能再踩一次（原地打转）')
  else if (!ids.includes('look_steps')) fail('踩稳以后没有「看石头一直通到哪儿」')
  else ok('踩稳一块以后，选项换成「看那几块石头一直通到哪儿」，不再原地打转')
}
// 十：血掉到 0 会倒在最近的能到的地方，被人弄醒
const collapseRoute = ['go:loc:marsh_edge', 'go:loc:marsh_deep', 'open:loc:marsh_deep', 'look_bubbles']
for (let i = 0; i < 4; i++) collapseRoute.push('step_forward@failure')
const collapse = play(collapseRoute)
if (collapse.error) fail('掉到 0 这条路断了：' + collapse.error)
else {
  const after = respond({ op: 'choices', state: collapse.answer.state })
  const where = after.position?.places?.player ?? after.audit?.view?.places?.player
  const health = after.audit?.view?.numbers?.['health(player)']
  if (where !== 'loc:marsh_edge') fail('在深处倒下，人没有回到沼泽边缘')
  else if (health !== 5) fail('醒来以后生命不是 5（现在是 ' + health + '）')
  else if (!/泥刚才唱得很快/.test(words(collapse.trail))) fail('倒下时没有沼泽这边的恢复旁白')
  else ok('在深处倒下：老呱在旁边说泥唱得很快，人回到沼泽边缘，醒来 5 点')
}
// 十一：倒过一次以后，莫尔佳记得
const noticedRoute = [...collapseRoute, 'go:loc:witch_hut', 'open:char:morga', 'watch_beans', 'watch_beans']
const noticed = play(noticedRoute)
if (noticed.error) fail('倒下以后去巫婆屋这条路断了：' + noticed.error)
else if (!/不是第一回了/.test(words(noticed.trail))) fail('倒过一次，莫尔佳也不提')
else ok('倒过一次以后再来，莫尔佳说「不是第一回了……下回倒在我门口，我不拖」')
// 十二：浮岛——草皮会动，中间有一圈压平的痕
const arriveFloat = play(['go:loc:marsh_edge', 'go:loc:marsh_float'])
if (arriveFloat.error) fail('到浮岛这条路断了：' + arriveFloat.error)
else if (!/草皮浮在/.test(words(arriveFloat.trail))) fail('第一次到浮岛，到场正文没有写那片草皮')
else ok('第一次到浮岛：到场就看见一片草皮浮在黑水上（不用先点开菜单）')

const floaty = play(['go:loc:marsh_edge', 'go:loc:marsh_float', 'open:loc:marsh_float', 'step_on_sod', 'look_hollow'])
if (floaty.error) fail('浮岛这条路断了：' + floaty.error)
else if (!/睡过/.test(words(floaty.trail))) fail('浮岛那圈压平的痕没有交代')
else ok('浮岛：踩上去沉半寸再弹回来，中间一圈压平的痕——像有东西在这儿睡过')
// 十三：巫婆屋和沉船第一次到场就有外景，不是干巴巴一句「你到了」
const arriveHut = play(['go:loc:marsh_edge', 'go:loc:witch_hut'])
if (arriveHut.error) fail('到巫婆屋这条路断了：' + arriveHut.error)
else if (!/门梁上挂着\u4e00串骨头/.test(words(arriveHut.trail)) && !/骨头和铜片/.test(words(arriveHut.trail))) fail('巫婆屋到场没有外景')
else ok('巫婆屋第一次到场：门梁上的骨头和铜片、贴地走的绿烟、门口剥豆子的人')

const arriveWreck = play(['go:loc:marsh_edge', 'go:loc:wreck'])
if (arriveWreck.error) fail('到沉船这条路断了：' + arriveWreck.error)
else if (!/半条船/.test(words(arriveWreck.trail))) fail('沉船到场没有外景')
else ok('沉船第一次到场：泥里横着半条船，舱里的水声一直舀不完')
// 十四：有了面包，老呱那条路才走得通
const fed = play(['go:loc:marsh_edge', 'go:loc:liudu_gate', 'go:loc:liudu_forge', 'open:char:alma', 'ask_son', 'promise_son', 'back',
  'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:liudu_forge',
  'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:liudu_forge', 'go:loc:liudu_gate', 'go:loc:marsh_edge', 'open:char:frog', 'give_bread', 'back', 'go:loc:liudu_gate', 'go:loc:marsh_edge'])
if (fed.error) fail('喂老呱这条路断了：' + fed.error)
else if (!changed(fed.trail, 'fact:frog_fed')) fail('喂过了，frog_fed 没写上')
else if (!/面包/.test(words(fed.trail))) fail('阿尔玛没有把面包给出来（喂老呱那条就永远走不通）')
else if (!/挪了两步/.test(words(fed.trail))) fail('喂过以后老呱没有回响')
else ok('把面包掰一角给老呱：它抱着吃、眼睛一直睁着；过一拍它挪近两步')
// 十五（还不该在）：没喂过老呱，它不许先认得你
const unfed = play(['go:loc:marsh_edge', 'open:char:frog'])
if (unfed.error) fail('到沼泽边缘这条路断了：' + unfed.error)
else {
  const facts = respond({ op: 'choices', state: unfed.answer.state }).audit?.view?.facts ?? []
  if (facts.includes('frog_came_closer')) fail('还没喂过，它就已经挪近了（还不该在的出现了）')
  else ok('还没喂过 → frog_came_closer 没写（还不该在的断言）')
}
// 十六：枯树那屏——老妇人（补的「停留处该有个人」）
const lookShoe = play(['go:loc:marsh_edge', 'go:loc:marsh_tree', 'open:loc:marsh_tree', 'look_child_shoe'])
if (lookShoe.error) fail('看那只鞋这条路断了：' + lookShoe.error)
else {
  const before = respond({ op: 'choices', state: lookShoe.answer.state }).choices.map(r => r.id)
  if (before.includes('ask_woman_about_the_shoe')) fail('还没看见树根上那个人，就能问她鞋是谁的（还不该在的出现了）')
  const woman = play(['go:loc:marsh_edge', 'go:loc:marsh_tree', 'open:loc:marsh_tree', 'old_woman_at_the_root'])
  if (woman.error) fail('看树根上那个人这条路断了：' + woman.error)
  else {
    if (!/竹篮/.test(words(woman.trail))) fail('树根上那个人没有手上的事（篮子、布头、剪刀）')
    if (!changed(woman.trail, 'fact:tree_woman_seen')) fail('看过她，tree_woman_seen 没写上')
    const asked = play(['go:loc:marsh_edge', 'go:loc:marsh_tree', 'open:loc:marsh_tree', 'look_child_shoe', 'old_woman_at_the_root', 'ask_woman_about_the_shoe'])
    if (asked.error) fail('问她那条路断了：' + asked.error)
    else if (!/挂了好些年了/.test(words(asked.trail))) fail('问她鞋是谁的，她没有那句')
    else if (/是(我|他|她|孩子|儿子|女儿)/.test(words(asked.trail))) fail('她说了那是谁的（留白被填了）')
    else ok('枯树：树根上坐着个缝东西的老妇人，「挂了好些年了」——不说是谁的')
  }
}
if (__n.bad === 0 && process.exitCode !== 1) console.log('a2 沼泽检查【通过】：断言 ' + __n.ok + ' 条（通过 ' + __n.ok + ' · 失败 0）')
else console.log('a2 沼泽检查【未通过】：' + (__n.bad || 1) + ' 条红了（通过 ' + __n.ok + ' · 失败 ' + (__n.bad || 1) + '）——出口码 ' + (process.exitCode ?? 1) + '，别把这一屏读成通过')