/*
 * a13 柳渡村口：界石边那个披斗篷的人（branch:cloak_news）。
 * 四个收场（留下 / 走了 / 托付 / 自己站走）+ 一张没头的条子。
 * 第十段是留白守卫：不给名字、不说谁让他来的、不报封了几回。
 */
import { createApi } from '../api.mjs'
import { readFileSync } from 'node:fs'

// 自锚①（写在开头，正因为截断砍的是尾部）：本文件应 ≥426 行（= 上一次确认完整时的 441 行 − 15）。
// read 工具截断只砍尾部；若谁用 read 整份读再写回，末尾几节会消失，而语法依然合法、检查依然绿。
// 末尾那条「自锚②」数的是跑了多少路线/断言，它防的是「内容少了几节但仍能跑」。
{
  const own = readFileSync(new URL(import.meta.url), 'utf8').split('\n').length
  if (own < 426) {
    console.error('✗ 自锚①：本文件只剩 ' + own + ' 行（应 ≥426）——尾部被截断过，检查已不完整')
    process.exit(1)
  }
}

const { respond } = createApi()
const fail = m => { stats.fail++; console.error('✗ ' + m); process.exitCode = 1 }
const ok = m => { stats.ok++; console.log('✓ ' + m) }
const stats = { ok: 0, fail: 0, routes: 0 }

function play (route, seed = 1) {
  stats.routes++
  let answer = respond({ op: 'new', seed })
  const trail = []
  for (const spec of route) {
    const [choice, outcome] = spec.split('@')
    const screen = respond({ op: 'choices', state: answer.state })
    if (screen.error) return { trail, error: 'choices：' + screen.error }
    const found = (screen.choices ?? []).find(row => row.id === choice)
    if (!found) return { trail, error: '到不了「' + choice + '」，当时有：' + (screen.choices ?? []).map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice, ...(outcome && { outcome }) })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const ids = answer => (respond({ op: 'choices', state: answer.state }).choices ?? []).map(row => row.id)
// a9/a3 的「兜空的 ??」：x?.y?.z ?? [] 会把「路径写错」和「真的空」变成同一个结果。
// 所以这里先 assert 中间层存在，再取 facts——宁可断，也不静默返回空集合。
const factsOrFail = (answer) => {
  const screen = respond({ op: 'choices', state: answer.state })
  const view = screen.audit && screen.audit.view
  if (!view) { fail('读不到 audit.view——这是路径写错，不是「没有事实」'); return [] }
  if (!Array.isArray(view.facts)) { fail('audit.view.facts 不是数组——这是读错层，不是「没有事实」'); return [] }
  return view.facts
}
const facts = factsOrFail
const pack = answer => (respond({ op: 'inventory', state: answer.state }).items ?? []).map(row => row.id)
const words = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? ''), ...(a.voices ?? []).map(v => v.text ?? '')]).join(' ')
const changed = (trail, key) => trail.some(step => (step.changes ?? []).some(line => line.startsWith(key)))
// 收场选项在菜单里，等拍之前先把菜单退到走动
function toWalk (answer) {
  let cur = answer
  for (let i = 0; i < 4; i++) {
    const screen = respond({ op: 'choices', state: cur.state })
    if (!screen.choices) return cur
    if (screen.mode !== 'menu') return cur
    const next = respond({ op: 'choose', state: cur.state, choice: 'back' })
    if (next.error) return cur
    cur = next
  }
  return cur
}
function tickUntil (answer, until, limit = 80) {
  let cur = toWalk(answer)
  for (let i = 0; i < limit; i++) {
    const screen = respond({ op: 'choices', state: cur.state })
    if (!screen.choices) break
    if (screen.audit.view.facts.includes(until)) return cur
    const here = screen.audit.view.places.player
    const pick = here === 'loc:liudu_square' ? 'go:loc:liudu_gate' : 'go:loc:liudu_square'
    if (!screen.choices.some(row => row.id === pick)) break
    const next = respond({ op: 'choose', state: cur.state, choice: pick })
    if (next.error) break
    cur = next
  }
  return cur
}

// 先跟佩尔问过账，才有「一件村里的事」说给他听
// （不点告示：告示那一屏点开就把 notice_text 读掉了，再点一次只剩取消——a9-20）
const READ = ['open:char:peer', 'talk', 'ask_accounts', 'back', 'back']
const TALK = [...READ, 'open:char:cloaked', 'look_cloak', 'ask_wait', 'tell_one', 'ask_seal', 'ask_king_first']

// 一：界石边站着人，村口原来的东西一个没少
const gate = play([])
if (gate.error) fail('开局就断了：' + gate.error)
else {
  const here = ids(gate.answer)
  if (!here.includes('open:char:cloaked')) fail('柳渡村口没有披斗篷的人')
  else if (!here.includes('open:char:tidy') || !here.includes('open:char:peer')) fail('加了他以后，村口原来的小蒂或佩尔不见了')
  else ok('村口：披斗篷的人站在界石边，小蒂和佩尔都还在')
}

// 二：先打量，再问等什么；问完才有得说
const ask = play([...READ, 'open:char:cloaked', 'look_cloak', 'ask_wait'])
if (ask.error) fail('问他等什么这条路断了：' + ask.error)
else {
  if (!changed(ask.trail, 'fact:cloak_asked')) fail('问过了却没有记下 cloak_asked')
  else if (!ids(ask.answer).includes('tell_one')) fail('问完等什么，没有出现「跟他说一件村里这几天的事」')
  else ok('他先问你村口有没有人从北边下来；问完才轮到你说话')
}

// 三：没读过告示之前，那一项是灰的（needs 说明差什么）
const blind = play(['open:char:cloaked', 'look_cloak', 'ask_wait'])
if (blind.error) fail('空口那条断了：' + blind.error)
else {
  const rows = respond({ op: 'choices', state: blind.answer.state }).choices ?? []
  const row = rows.find(x => x.id === 'tell_one')
  if (!row) fail('什么都没见过时，那一项不是灰的而是藏起来了（应当可点、并说明差什么）')
  else if (!row.disabled || !row.reason) fail('灰项没有给出理由')
  else ok('什么都没见过时，「跟他说一件村里这几天的事」是灰的，并说清差什么：' + row.reason)
}

// 四：说一件村里的事，他才认自己是从城里下来的
const opened = play([...TALK])
if (opened.error) fail('开口那条断了：' + opened.error)
else {
  if (!changed(opened.trail, 'thing:cloak_from_city')) fail('他说了「从城里下来」却没有记下')
  const w = words(opened.trail)
  if (!/走了两天/.test(w)) fail('没有写他走了多久')
  if (!/又封上了/.test(w)) fail('没有说封楼')
  else ok('他认了：两天前从城里下来；「又封上了，连总管自己的人也不许上」')
}

// 五：收场一——留他等到天黑，第六十四拍自己走，纸留缝里
const stays = play([...TALK, 'grp_after', 'ask_stay'])
if (stays.error) fail('留他那条断了：' + stays.error)
else {
  if (!facts(stays.answer).includes('cloak_stays')) fail('留下了却没记下 cloak_stays')
  else {
    const cur = tickUntil(stays.answer, 'cloak_stays_left')
    const f = respond({ op: 'choices', state: cur.state }).audit.view.facts
    if (!f.includes('cloak_stays_left')) fail('留下了，第六十四拍他没有自己走')
    else if (!f.includes('cloak_note_dropped')) fail('他走了，纸没有落进缝里')
    else if ((respond({ op: 'choices', state: cur.state }).choices ?? []).some(row => row.id === 'open:char:cloaked')) fail('他已经走了，村口还站着一个人')
    else ok('收场一：留他，他靠界石坐到第六十四拍，自己走；纸留在缝里，人从村口收起')
  }
}

// 六：收场二——把话交给你，站到第四十拍才走
const pledged = play([...TALK, 'grp_after', 'say_will_tell'])
if (pledged.error) fail('托付那条断了：' + pledged.error)
else {
  if (!facts(pledged.answer).includes('cloak_pledged')) fail('托付了却没记下 cloak_pledged')
  else {
    const cur = tickUntil(pledged.answer, 'cloak_pledged_left', 50)
    const f = respond({ op: 'choices', state: cur.state }).audit.view.facts
    if (!f.includes('cloak_pledged_left')) fail('托付以后他一直没有走')
    else if (!f.includes('cloak_note_dropped')) fail('他走了，纸没有落进缝里')
    else if (f.includes('cloak_left_alone')) fail('托付过的这一档被「没人管」那一档顶掉了')
    else ok('收场二：把话交给你，他站到第四十拍才走；纸照样留在缝里')
  }
}

// 七：收场三——让他现在回去；收场四——什么都不做
const gone = play([...TALK, 'grp_after', 'tell_go'])
if (gone.error) fail('赶他走那条断了：' + gone.error)
else if (!facts(gone.answer).includes('cloak_gone')) fail('让他走了却没记下 cloak_gone')
else if (!facts(gone.answer).includes('cloak_note_dropped')) fail('他走了，纸没有落进缝里')
else if (ids(gone.answer).includes('open:char:cloaked')) fail('他走了还站着')
else ok('收场三：让他回去，人当场走，缝里多一张纸')

const alone = play([...TALK])
if (alone.error) fail('不管那条断了：' + alone.error)
else {
  const cur = tickUntil(alone.answer, 'cloak_left_alone', 50)
  const f = respond({ op: 'choices', state: cur.state }).audit.view.facts
  if (!f.includes('cloak_left_alone')) fail('没人管的时候，第四十拍他没有自己走')
  else ok('收场四：什么都不做，第四十拍他自己走，村口回到原来的样子（世界自己在动）')
}

// 八：四个收场互斥
// 收场选项落定后会关菜单（menuAfter:"close"），所以这里不再补 'back'
const stayThenGo = play([...TALK, 'grp_after', 'ask_stay'])
if (stayThenGo.error) fail('留他那条断了：' + stayThenGo.error)
else if (ids(stayThenGo.answer).includes('grp_after')) fail('留下以后还能再选一次去向（收场被改写）')
const goneThenStay = play([...TALK, 'grp_after', 'tell_go'])
if (goneThenStay.error) fail('赶他走那条断了：' + goneThenStay.error)
else if (ids(goneThenStay.answer).includes('open:char:cloaked')) fail('赶走以后还能再跟他说话')
if (!stayThenGo.error && !goneThenStay.error) ok('四个收场互斥：选了一个，另一个组入口就不再出现（收场后直接退回走动）')

// 九：那张纸——从袖口要到，或者从缝里捡
const paper = play([...TALK, 'ask_paper'])
if (paper.error) fail('要纸那条断了：' + paper.error)
else {
  if (!pack(paper.answer).includes('item:cloak_note')) fail('他没有把纸递过来')
  if (!ids(paper.answer).includes('ask_halves')) fail('拿到纸以后没有「下半张在哪儿」可问')
  const line = play([...TALK, 'ask_paper', 'ask_the_line'])
  if (line.error) fail('问他纸上那句是谁写的，这条路断了：' + line.error)
  else if (!/不是我写的/.test(words(line.trail.slice(-1)))) fail('他没说那句不是他写的')
  else ok('接着能问纸上那句是谁写的：「不是我写的。我看过。」')
  const w = words(paper.trail)
  if (!/门房里/.test(words(play([...TALK, 'ask_paper', 'ask_halves']).trail))) fail('下半张在哪儿没有下文')
  else ok('纸：从袖口里要到手，进背包；下半张留在门房，上头有名字和日子')
}
const pick = play([...TALK, 'grp_after', 'tell_go'])
if (pick.error) fail('捡纸那条断了：' + pick.error)
else {
  const here = ids(pick.answer)
  if (!here.includes('open:item:cloak_crack')) fail('他走了，界石底下那道缝没有出现')
  else {
    const got = play([...TALK, 'grp_after', 'tell_go', 'open:item:cloak_crack', 'look_crack', 'take_note'])
    if (got.error) fail('从缝里抽纸断了：' + got.error)
    else if (!pack(got.answer).includes('item:cloak_note')) fail('抽出来了，包里没有那张纸')
    else if (!ids(got.answer).includes('open:item:cloak_print')) fail('纸取走以后，界石上那个灰印没有出现')
    else ok('第二条来路：他走了 → 缝里抽纸入包 → 缝收起，界石上剩一个指印')
  }
}

// 十：留白守卫——不给名字、不说谁让他来的、不报封了几回
const mine = (respond({ op: 'content' }).menus ?? []).filter(row => row.id.startsWith('menu:cloak'))
const screens = [
  ...(play([...TALK, 'grp_after', 'ask_stay']).trail ?? []),
  ...(play([...TALK, 'ask_paper', 'ask_halves']).trail ?? []),
  ...(play([...TALK, 'press_him@success'], {}).trail ?? []),
  ...mine.flatMap(row => row.options ?? []).flatMap(row => [row.label ?? '', row.text ?? '', row.reason ?? '']),
]
const text = screens.map(row => typeof row === 'string' ? row : [row.text ?? '', row.label ?? ''].join(' ')).join(' ')
const leaks = ['第四回', '第三回', '封了几回', '埃德', '戒指', '静湖', '平石', '契约', '睡一夜', '王后', '摄政王', '他叫']
const hit = leaks.filter(word => text.includes(word))
if (hit.length) fail('斗篷人这屏漏出了本来不答的东西：' + hit.join('、'))
else ok('留白守卫：不报封了几回、不给名字、不说谁让他来的——正文和标签里一个字都没有')

// 十一：玩家不在村口，世界照样走——他第 40 拍自己走，纸照样落地，旁白不串到别处
const away = (() => {
  let cur = respond({ op: 'new', seed: 1 })
  const trail = []
  const step = choice => {
    const next = respond({ op: 'choose', state: cur.state, choice })
    if (next.error) return false
    trail.push(next)
    cur = next
    return true
  }
  if (!step('go:loc:liudu_inn')) return { trail, error: '走不到客栈' }
  for (let i = 0; i < 50; i++) {
    const screen = respond({ op: 'choices', state: cur.state })
    if (!screen.choices) break
    if (screen.audit.view.facts.includes('cloak_left_alone')) break
    const here = screen.audit.view.places.player
    const pick = here === 'loc:liudu_inn' ? 'go:loc:liudu_chapel' : 'go:loc:liudu_inn'
    if (!screen.choices.some(row => row.id === pick)) break
    if (!step(pick)) break
  }
  return { answer: cur, trail }
})()
if (away.error) fail('离开村口那条断了：' + away.error)
else {
  const f = facts(away.answer)
  if (!f.includes('cloak_left_alone')) fail('玩家不在村口，第 40 拍他就没有自己走（世界只在玩家眼前走，不算世界在动）')
  else if (!f.includes('cloak_note_dropped')) fail('玩家不在场时他走了，纸却没有落地')
  else if (/披斗篷/.test(words(away.trail))) fail('玩家不在村口，他的旁白串到了别处')
  else {
    const home = respond({ op: 'choose', state: away.answer.state, choice: 'go:loc:liudu_gate' })
    const here = home.error ? away.answer : home
    const ids2 = (respond({ op: 'choices', state: here.state }).choices ?? []).map(row => row.id)
    if (!ids2.includes('open:item:cloak_crack')) fail('他走了以后回村口，界石缝里没有那张纸')
    else ok('玩家不在村口：世界照样走——他第 40 拍走了、纸落地、旁白没串到别处；回到村口能捡到那张纸')
  }
}

// 十二：托付之后再逼问失败——话说完了人也走了，但不许走两回（r1-a1 / r1-a2）
const pledgeThenPress = play([...TALK, 'grp_after', 'say_will_tell', 'open:char:cloaked', 'press_him_after_pledge@failure'])
if (pledgeThenPress.error) fail('托付之后再逼问这条路断了：' + pledgeThenPress.error)
else {
  const f = facts(pledgeThenPress.answer)
  if (!f.includes('cloak_gone')) fail('逼崩了却没有写 cloak_gone')
  else if (!ids(pledgeThenPress.answer).includes('open:char:cloaked') === false) fail('他走了，村口还站着人')
  else {
    const after = tickUntil(pledgeThenPress.answer, 'cloak_pledged_left', 50)
    const f2 = respond({ op: 'choices', state: after.state }).audit.view.facts
    if (f2.includes('cloak_pledged_left')) fail('先托付再逼走，第 40 拍又播了一次离场（同一个人走了两回）')
    else ok('托付之后再逼崩：话说完了人也走了，第 40 拍不再重演一次离场')
  }
}

// 十三：托付过以后不能再连点「留他」；留下过以后不能再连点（r1-a2 / r1-a3）
const stayTwice = play([...TALK, 'grp_after', 'ask_stay'])
if (stayTwice.error) fail('留他那条断了：' + stayTwice.error)
else {
  const again = respond({ op: 'choices', state: stayTwice.answer.state })
  const rows = again.choices ?? []
  if (rows.length && rows.every(row => row.id === 'back')) fail('留下以后再进那个组，只剩取消（应当整组收起）')
  else if (rows.some(row => row.id === 'ask_stay')) fail('留下以后还能再点一次「劝他别急着走」，同一段「等到天黑」会连播')
  else ok('收场只能落一次：留下以后再进那一组，「劝他别急着走」不会再出现')
}

// ── 死闸扫描（a1：闸可以是「判得对但一次没被调用」）──
// 检查自己的源码，找出「定义了却 0 引用」的常量/函数——那种闸看起来有，实际守的是空集合。
{
  const src = readFileSync(new URL(import.meta.url), 'utf8').split('\n')
  const defs = []
  for (let i = 0; i < src.length; i++) {
    const m = src[i].match(/^(?:const|function)\s+([a-zA-Z_$][\w$]*)\s*(?:=|\(|\{)/)
    if (m) defs.push({ name: m[1], line: i + 1 })
  }
  const dead = defs.filter(({ name, line }) => src.filter((row, i) => i !== line - 1 && new RegExp('\\b' + name + '\\b').test(row)).length === 0)
  if (dead.length) fail('这些定义 0 引用（看起来是闸，实际守的是空集合）：' + dead.map(d => d.name + '(第' + d.line + '行)').join(', '))
  else ok('死闸扫描：' + defs.length + ' 个定义，0 个无引用（没有「看起来有闸」的代码）')
}
// ── 我名下每一条起点，字段必须齐（缺字段的起点会「读不出来」→ 不进分母 → 通过率反而好看）──
{
  const ids = ['cloak-gate', 'cloak-stays', 'cloak-pledged', 'cloak-gone', 'cloak-left-alone', 'cloak-note', 'cloak-press', 'cloak-questions']
  const need = ['seed', 'actions', 'author', 'name', 'why', 'expect']
  const broken = []
  for (const id of ids) {
    let start
    try { start = JSON.parse(readFileSync(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')) }
    catch { broken.push(id + '（读不出来）'); continue }
    const miss = need.filter(k => start[k] === undefined || start[k] === '')
    if (miss.length) broken.push(id + '（缺 ' + miss.join('/') + '）')
    else if (!/^[a-zA-Z0-9_-]{1,64}$/.test(String(start.author))) broken.push(id + '（author 格式不对）')
  }
  if (broken.length) fail('起点字段不齐（会静默不进分母，让通过率好看）：' + broken.join('；'))
  else ok('我名下 ' + ids.length + ' 条起点字段全齐：缺一条都会「读不出来」而不进分母')
}
// ── 六项「罕见选项」各有至少一条可达路径（a17 的缺口：没被点过 vs 条件凑不齐）──
// 每条路径都用公开接口实走；条件依赖的事实全在库里有写入者。
const reachPaths = {
  ask_halves: ['open:char:peer','talk','ask_accounts','back','back','open:char:cloaked','look_cloak','ask_wait','tell_one','ask_seal','ask_king_first','ask_paper'],
  ask_the_line: ['open:char:peer','talk','ask_accounts','back','back','open:char:cloaked','look_cloak','ask_wait','tell_one','ask_seal','ask_king_first','ask_paper'],
  ask_years: ['open:char:peer','talk','ask_accounts','back','back','open:char:cloaked','look_cloak','ask_wait','tell_one','ask_seal','ask_king_first','ask_paper','press_him'],
  ask_the_seal_on_note: ['open:char:peer','talk','ask_accounts','back','back','open:char:cloaked','look_cloak','ask_wait','tell_one','ask_seal','ask_king_first','ask_paper','press_him'],
  ask_king_known: ['open:item:notice','read','back','open:char:tidy','talk','ask_notice','back','back','open:char:peer','talk','ask_accounts','back','back','open:char:cloaked','look_cloak','ask_wait','tell_one','ask_seal'],
  press_him_after_pledge: ['open:char:peer','talk','ask_accounts','back','back','open:char:cloaked','look_cloak','ask_wait','tell_one','ask_seal','ask_king_first','grp_after','say_will_tell','open:char:cloaked']
};
const reachOutcome = { press_him: 'success' };
{
  const missing = [];
  for (const [opt, steps] of Object.entries(reachPaths)) {
    let cur = respond({ op: 'new', seed: 1 });
    let seen = false;
    for (const id of steps) {
      const screen = respond({ op: 'choices', state: cur.state });
      if ((screen.choices || []).some(c => c.id === opt)) seen = true;
      const r = respond({ op: 'choose', state: cur.state, choice: id, ...(reachOutcome[id] ? { outcome: reachOutcome[id] } : {}) });
      if (r.error) break;
      cur = r;
    }
    const last = respond({ op: 'choices', state: cur.state });
    if ((last.choices || []).some(c => c.id === opt)) seen = true;
    if (!seen) missing.push(opt);
  }
  if (missing.length) fail('这些选项没有任何一条实测可达路径：' + missing.join(', ') + '（条件可能永远凑不齐，不只是路线没覆盖）');
  else ok('六项罕见选项各有实测可达路径：' + Object.keys(reachPaths).length + ' 项全可到达（不是「条件凑不齐」）');
}
// 【归零条件】本节在「stand_by_8 被删」时会变成 0 个可判对象——那时它不该继续跑绿，
// 而该和 cloak_wait 合同那条一起删掉（档位没了，这两条守的对象也没了）。
// ── 起点里的陪站序列必须和真实档位一致（a9 指出的脆弱点：写死序列）──
// 若谁把档位从 8 改成 7/10 而不重跑起点，这条会立刻红，而不是等下一个人撞。
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a13-cloak.json', import.meta.url), 'utf8'))
  const menu = part.menus.find(m => m.id === 'menu:cloak')
  const walkCond = (o, negated = false, out = {}) => {
    if (!o || typeof o !== 'object') return out
    if (Array.isArray(o)) { o.forEach(x => walkCond(x, negated, out)); return out }
    if (o.not !== undefined) { walkCond(o.not, !negated, out); return out }
    if (o.compare === 'cloak_wait' && typeof o.to === 'number') {
      // 没被 not 包着 → 下界；被 not 包着 → 上界（「还没到 N」）
      if (!negated) out.lower = o.to
      else out.upper = o.to
    }
    for (const [k, v] of Object.entries(o)) if (k !== 'not') walkCond(v, negated, out)
    return out
  }
  const tierOpt = menu.options.find(o => o.id === 'stand_by_8')
  const baseOpt = menu.options.find(o => o.id === 'stand_by_knowing')
  const lower = walkCond(tierOpt?.shown_when).lower
  const upper = walkCond(baseOpt?.shown_when).upper
  if (lower === undefined) fail('stand_by_8 没有 >= 拍数条件——档位读不到')
  else if (upper !== lower) fail('档位不一致：stand_by_8 用 >= ' + lower + '，stand_by_knowing 上界是 ' + upper)
  else {
    const start = JSON.parse(readFileSync(new URL('../records/starts/cloak-left-alone.json', import.meta.url), 'utf8'))
    const oldCount = start.actions.filter(a => a.choice === 'stand_by_knowing').length
    const newCount = start.actions.filter(a => a.choice === 'stand_by_8').length
    if (oldCount !== lower) fail('起点写死 ' + oldCount + ' 次 stand_by_knowing，而档位是 ' + lower + '——改档了但没重跑起点')
    else ok('档位与起点一致：第 ' + lower + ' 次换版（起点 ' + oldCount + ' 旧版 → ' + newCount + ' 新版）')
  }
}
// 【归零条件】同上一节：cloak_wait 键被删时本节变 0 个可判对象，应与档位一致性那条一起删。
// ── cloak_wait 的合同（a9 批的边界）：只在 menu:cloak 的同屏写、同屏读 ──
// 它不是世界的时间，是「玩家陪站了几次」；加档时别处不许读它。
{
  const part = JSON.parse(readFileSync(new URL('../content/parts/a13-cloak.json', import.meta.url), 'utf8'))
  let writes = 0, reads = 0, outside = 0
  const walk = (o, inCloak) => {
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o)) { o.forEach(x => walk(x, inCloak)); return }
    if (typeof o.add === 'string' && o.add === 'cloak_wait') { writes++; if (!inCloak) outside++ }
    if (typeof o.compare === 'string' && o.compare === 'cloak_wait') { reads++; if (!inCloak) outside++ }
    for (const v of Object.values(o)) walk(v, inCloak)
  }
  for (const m of part.menus) walk(m, m.id === 'menu:cloak')
  for (const e of part.events) walk(e, false)
  if (outside) fail('cloak_wait 被 menu:cloak 之外的地方读写（' + outside + ' 处）——它只该是这一屏的局部计数')
  else ok('cloak_wait 的合同成立：' + writes + ' 处写 / ' + reads + ' 处读，全在 menu:cloak 内')
}
// ── 起点的 why 两型（a24 的规则）：自称证明型的，点名的事实必须在末态成立 ──
// 常驻，因为 a24 的对账抓到过我两条「why 声称的收场末态里没有」。
{
  const fsx = readFileSync
  const claim = { 'cloak-stays': 'cloak_stays_left', 'cloak-pledged': 'cloak_pledged', 'cloak-gone': 'cloak_gone', 'cloak-left-alone': 'cloak_left_alone' }
  const junctions = ['cloak-gate', 'cloak-note', 'cloak-press']
  const facts = ['cloak_stays', 'cloak_gone', 'cloak_pledged', 'cloak_left_alone']
  let bad = 0
  for (const [id, fact] of Object.entries(claim)) {
    const raw = fsx(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8')
    const start = JSON.parse(raw)
    if (!String(start.why).includes('证明型')) { fail('起点 ' + id + ' 的 why 没说自己是证明型（a24 的规则：要么证明型要么岔口型）'); bad++; continue }
    let cur = respond({ op: 'new', seed: start.seed })
    let broke = null
    for (const a of start.actions) { const r = respond({ op: 'choose', state: cur.state, choice: a.choice, ...(a.outcome ? { outcome: a.outcome } : {}) }); if (r.error) { broke = a.choice; break } cur = r }
    if (broke) { fail('起点 ' + id + ' 重放断在 ' + broke); bad++; continue }
    const v = respond({ op: 'choices', state: cur.state }).audit.view
    if (!(v.facts || []).includes(fact)) { fail('起点 ' + id + ' 自称证明型，但末态没有 ' + fact); bad++ }
  }
  for (const id of junctions) {
    const start = JSON.parse(fsx(new URL('../records/starts/' + id + '.json', import.meta.url), 'utf8'))
    if (!String(start.why).includes('岔口')) { fail('起点 ' + id + ' 的 why 没自称岔口型'); bad++ }
    const leaked = facts.filter(x => String(start.why).includes(x))
    if (leaked.length) { fail('岔口起点 ' + id + ' 的 why 里出现了收场事实名：' + leaked.join(',')); bad++ }
  }
  if (!bad) ok('七条起点的 why 两型分明：四条证明型末态都落在声称的收场，三条岔口型不点名收场')
}
const weight = '（走了 ' + stats.routes + ' 条路线 / 断言 ' + (stats.ok + stats.fail) + ' 次：通过 ' + stats.ok + '，失败 ' + stats.fail + '）'
// 自锚：给 .mjs 补上 JSON.parse 的功能——它保证「对象还在」，这里保证「检查还在」。
// 如果谁整份写回砍掉半截，断言数会掉到下限以下，检查自己先喊。
const ROUTES_FLOOR = 20
const ASSERTS_FLOOR = 16
let anchorBad = false
if (stats.routes < ROUTES_FLOOR) { console.error('✗ 自锚：只跑了 ' + stats.routes + ' 条路线，下限 ' + ROUTES_FLOOR + '——本文件可能被截断过'); anchorBad = true }
if (stats.ok + stats.fail < ASSERTS_FLOOR) { console.error('✗ 自锚：只有 ' + (stats.ok + stats.fail) + ' 次断言，下限 ' + ASSERTS_FLOOR + '——本文件可能被截断过'); anchorBad = true }
if (!anchorBad) console.log('✓ 自锚②：' + stats.routes + ' 条路线 / ' + (stats.ok + stats.fail) + ' 次断言（下限 ' + ROUTES_FLOOR + ' / ' + ASSERTS_FLOOR + '）')
if (process.exitCode !== 1) console.log('a13 斗篷人检查通过：留下 / 走了 / 托付 / 自己站走，四条路各有各的去向，纸从两条来路都能到手。' + weight)
else console.log('a13 斗篷人检查未通过' + weight)