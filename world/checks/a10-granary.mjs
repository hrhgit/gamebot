/*
 * 核实「空仓」：肉铺的送货条子、箍桶铺的空桶、马厩那块写着「有」的木牌，
 * 三处对不上；任两处拿去问外庭的总管，他摊开那卷三年都画押「满」的纸。
 * 之后三条收场——揭发（大厅当众说穿）、替他遮（纸卷推进你怀里）、
 * 不管（听过恩德的话，第四十八拍箍桶铺从外面钉上）。
 */
import assert from 'node:assert/strict'
import { openGame, openRegistered, choose } from './kit/index.mjs'

const api = await openGame()
const view = position => position.menu.audit.view
const pick = (position, id) => {
  const option = position.menu.choices.find(row => row.id === id)
  assert.ok(option, `找不到选项 ${id}：${position.menu.choices.map(row => row.id).join('、')}`)
  return option
}
const go = async (position, ids) => {
  for (const id of ids) position = await choose(api, position, pick(position, id))
  return position
}
const has = (position, id) => position.menu.choices.some(row => row.id === id)
var toWalk = async position => {
  while (position.menu.mode !== 'walk' && has(position, 'back'))
    position = await choose(api, position, pick(position, 'back'))
  return position
}

const clues = async () => {
  let position = (await openRegistered(api, 'granary-market')).position
  position = await go(position, ['go:loc:market_butcher', 'open:loc:market_butcher', 'a10_slip', 'back', 'go:loc:cooper', 'open:loc:cooper', 'a10_barrels', 'back'])
  assert.ok(view(position).knownThings.includes('granary_butcher'), '肉铺的送货条子应学到 granary_butcher')
  assert.ok(view(position).knownThings.includes('granary_cooper'), '箍桶铺的新箍应学到 granary_cooper')
  assert.ok(!view(position).facts.includes('granary_slip_seen'), '看条子只留知识，不再另写一个没人读的事实')
  return position
}
// 一处不够：只看过肉铺一处时，总管那一项不该出现
{
  let position = (await openRegistered(api, 'granary-market')).position
  position = await go(position, ['go:loc:market_butcher', 'open:loc:market_butcher', 'a10_slip', 'back'])
  position = await toWalk(position)
  position = await go(position, ['go:loc:market_west', 'go:loc:silver_gate', 'go:loc:castle_gate', 'open:char:seville'])
  assert.ok(!has(position, 'a10_ask_ledger'), '只看过一处，总管不该被问得出来')
  console.log('空仓·门槛：一处对不上时问不出来。')
}
const askSeville = ['open:char:seville', 'a10_ask_ledger', 'see_roll']
const readRoll = ['a10_ask_ledger', 'see_roll']

// 一、两处对不上 → 问总管 → 摊开纸卷 → 替他把这卷拿着
{
  let position = await clues()
  position = await go(position, ['go:loc:market_west', 'go:loc:silver_gate', 'go:loc:castle_gate', 'open:char:seville'])
  assert.ok(has(position, 'a10_ask_ledger'), '任两处对不上以后，总管菜单应多出「问他这些数对不上」')
  position = await go(position, readRoll)
  assert.ok(view(position).knownThings.includes('granary_roll'), '他应摊开那卷纸，学到 granary_roll')
  position = await go(position, ['promise_hold'])
  assert.ok(view(position).facts.includes('granary_hidden'), '应一句「这卷我替你拿着」应写入 granary_hidden')
  position = await toWalk(position)
  assert.strictEqual(view(position).holders['item:a10_ledger_roll'], 'player', '应下来的纸卷应真的在玩家身上')
  position = await go(position, ['open:char:seville'])
  assert.ok(!has(position, 'a10_ask_ledger'), '遮过以后，总管不该还能被问第二遍')
  console.log('空仓·遮：两处对不上 → 纸卷 → granary_hidden，问话收起。')
}

// 二、两处对不上 → 纸卷 → 大教堂对年志 → 大厅当众说穿
{
  let position = await clues()
  position = await go(position, ['go:loc:market_west', 'go:loc:silver_gate', 'go:loc:castle_gate'])
  position = await go(position, askSeville)
  position = await toWalk(position)
  position = await go(position, ['go:loc:silver_gate', 'go:loc:big_chapel', 'open:loc:big_chapel', 'a10_read_years', 'read_years'])
  assert.ok(view(position).knownThings.includes('granary_hand'), '对年志应学到 granary_hand')
  position = await toWalk(position)
  position = await go(position, ['go:loc:silver_gate', 'go:loc:castle_gate', 'hall_in_open', 'open:loc:castle_hall', 'a10_hall_public'])
  assert.ok(view(position).facts.includes('granary_exposed'), '当众说穿应写入 granary_exposed')
  position = await toWalk(position)
  const seville = await go(position, ['go:loc:castle_gate', 'open:char:seville'])
  assert.ok(!has(seville, 'a10_ask_ledger'), '揭发以后，总管那边的话收起')
  assert.ok(!has(seville, 'new_ruler'), '揭发以后，不该还能让他接着往下盖印')
  const afterRoll = await toWalk(seville)
  const seal = afterRoll.menu.choices.map(row => row.id)
  console.log('空仓·揭发：年志上同一只手 → 大厅说穿 → granary_exposed；新条目 ' + seal.filter(id => /seal/.test(id)).join('、'))
  console.log('空仓·揭发：new_ruler 已收起。')
}

// 三、听过恩德的话，什么都不做：第四十八拍，箍桶铺从外面钉上
{
  let position = await clues()
  position = await toWalk(position)
  for (let index = 0; index < 15; index++) position = await go(position, ['go:loc:market_west', 'go:loc:silver_gate'])
  assert.ok(view(position).facts.includes('granary_abandoned'), '听过恩德的话不管，第四十八拍应收 granary_abandoned')
  assert.ok(view(position).facts.includes('ende_nailed'), '同一拍应写入 ende_nailed')
  position = await go(position, ['go:loc:market_west', 'go:loc:cooper', 'open:loc:cooper'])
  assert.ok(has(position, 'a10_cooper_nailed'), '钉死的门应有一条读物')
  assert.ok(!position.menu.choices.some(row => row.id === 'open:char:ende'), '钉上以后恩德不该还在铺子里')
  console.log('空仓·不管：第四十八拍钉门 → granary_abandoned，恩德收起。')
}

// 三之二、正在查的人不该被钉门挡在门外：看过纸卷以后，即使过了第四十八拍，铺子也不钉
{
  let position = await clues()
  position = await toWalk(position)
  position = await go(position, ['go:loc:market_west', 'go:loc:silver_gate', 'go:loc:castle_gate', 'open:char:seville', 'a10_ask_ledger', 'see_roll', 'back', 'back'])
  for (let index = 0; index < 15; index++) position = await go(position, ['go:loc:silver_gate', 'go:loc:castle_gate'])
  assert.ok(!view(position).facts.includes('granary_abandoned'), '已经摊开过纸卷的人，第四十八拍不该被钉门断了去路')
  position = await go(position, ['go:loc:silver_gate', 'go:loc:market_west', 'go:loc:cooper', 'open:loc:cooper'])
  assert.ok(!has(position, 'a10_cooper_nailed'), '铺子不该被钉')
  console.log('空仓·公平：看过纸卷的人过了第四十八拍，铺子也还开着。')
}

// 四、第二道揭发入口：告诉王后；她下楼以后大厅里看得见她
{
  let position = (await openRegistered(api, 'granary-queen')).position
  position = await go(position, ['a10_tell_queen'])
  assert.ok(view(position).facts.includes('granary_exposed'), '告诉王后应写 granary_exposed')
  assert.ok(view(position).facts.includes('queen_goes_hall'), '她应当自己下楼')
  position = await toWalk(position)
  position = await go(position, ['go:loc:castle_gate', 'hall_in_open', 'open:loc:castle_hall'])
  assert.ok(has(position, 'a10_queen_in_hall'), '她下楼以后，大厅里应有一项看见她站在门边')
  position = await go(position, ['a10_queen_in_hall'])
  assert.ok(view(position).knownThings.includes('queen_in_hall_seen'), '看她应学到 queen_in_hall_seen')
  console.log('空仓·王后：寝宫揭发 → 她下楼 → 大厅门边看见她。')
}

// 五、第三条揭发入口：告诉王后的侍女莉
{
  let position = (await openRegistered(api, 'granary-li')).position
  position = await go(position, ['tell_li_granary'])
  assert.ok(view(position).facts.includes('granary_exposed'), '告诉莉应写 granary_exposed')
  assert.ok(view(position).facts.includes('queen_goes_hall'), '她应把王后请下楼')
  position = await toWalk(position)
  position = await go(position, ['go:loc:castle_gate', 'hall_in_open', 'open:loc:castle_hall'])
  assert.ok(has(position, 'a10_queen_in_hall'), '王后下楼以后，大厅门边应看得见她')
  console.log('空仓·莉：寝宫告诉莉 → granary_exposed，王后下楼。')
}
// 六、揭发以后走回柳渡：a3 的一页账「卖田」确实关了
//     （回程要「对岸渡口 → 涉水回去」，不是走动屏里直出的 go）
//     核法要先把凭据谈齐：没学过 peer_paper 时 sell_ledger 本来就藏着，那时的「不出现」不算证明。
const talkLedger = async () => {
  let position = (await openRegistered(api, 'granary-exposed')).position
  position = await toWalk(position)
  position = await go(position, ['go:loc:castle_gate', 'go:loc:silver_gate', 'go:loc:stone_bridge',
    'go:loc:caravan_camp', 'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back'])
  position = await toWalk(position)
  const toLiudu = position.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
  assert.ok(toLiudu, '涉水回来应能走到柳渡：' + position.menu.choices.map(row => row.id).join('、'))
  return go(position, [toLiudu.id])
}
{
  let position = await talkLedger()
  position = await go(position, ['open:char:peer', 'talk', 'ask_accounts', 'flip_ledger', 'ask_torn', 'ask_paper'])
  assert.ok(view(position).knownThings.includes('peer_paper'), '应已经把那一页谈到手上')
  const ids = position.menu.choices.map(row => row.id)
  assert.ok(ids.includes('keep_fields'), '保田那条应还在：' + ids.join('、'))
  assert.ok(!ids.includes('sell_ledger'), '揭发以后，卖田应不在备选里：' + ids.join('、'))
  console.log('空仓·咬合：揭发以后涉水走回柳渡，谈到 peer_paper 之后，保田在、卖田不在。')
}

// 对照：同一份凭据、没揭发的人，卖田应该出现——否则上面那条不能算数
{
  let position = (await openRegistered(api, 'granary-yearbook')).position
  position = await toWalk(position)
  position = await go(position, ['go:loc:silver_gate', 'go:loc:stone_bridge', 'go:loc:caravan_camp',
    'go:loc:road_north', 'go:loc:east_landing', 'open:loc:east_landing', 'wade_back'])
  position = await toWalk(position)
  const toLiudu = position.menu.choices.find(row => row.id === 'go:loc:liudu_gate')
  assert.ok(toLiudu, '涉水回来应能走到柳渡（对照局面）')
  position = await go(position, [toLiudu.id, 'open:char:peer', 'talk', 'ask_accounts', 'flip_ledger', 'ask_torn', 'ask_paper'])
  assert.ok(view(position).knownThings.includes('peer_paper'), '对照局面也应谈到 peer_paper')
  const ids = position.menu.choices.map(row => row.id)
  assert.ok(!view(position).facts.includes('granary_exposed'), '对照局面不应已揭发')
  assert.ok(ids.includes('sell_ledger'), '没揭发的人谈到同一份凭据，卖田应出现：' + ids.join('、'))
  console.log('空仓·对照：没揭发的同一份凭据下，卖田在备选里。')
}

// 七、不许有「空门」（a9-19）：组入口跟内容走，点进去不能只剩取消
{
  // 书柜那一屏：两样都读过以后，大教堂的组入口应收起，而不是点进去只剩取消
  let position = (await openRegistered(api, 'granary-yearbook')).position
  position = await go(position, ['read_years', 'look_gap'])
  assert.deepEqual(position.menu.choices.map(row => row.id), ['back'], '两样都读过以后，书柜那一屏应只剩取消')
  position = await toWalk(position)
  position = await go(position, ['go:loc:silver_gate', 'go:loc:big_chapel', 'open:loc:big_chapel'])
  assert.ok(!has(position, 'a10_read_years'), '书都读完了，大教堂里那个组入口该收起（否则是空门）')
  console.log('空仓·空门：书读完后，书柜屏与它的入口一起收起。')
}

// 八、每一个入口点进去都不能只有取消（a9-19）：每个入口都用同一个干净局面单独试，
//    不能顺着扫——顺着扫会把邻居读掉，报出来的「空门」是扫法自己造出来的。
{
  const holes = []
  for (const id of ['granary-seville', 'granary-yearbook', 'granary-queen', 'granary-li']) {
    const fresh = await openRegistered(api, id)
    const base = await toWalk(fresh.position)
    for (const option of base.menu.choices) {
      if (option.kind === 'cancel') continue
      // 每个入口都从同一个干净局面走一次（只走这一次选择）
      let position = await toWalk((await openRegistered(api, id)).position)
      const target = position.menu.choices.find(row => row.id === option.id)
      if (!target) continue
      const next = await choose(api, position, target)
      if (next.menu.mode === 'menu' && next.menu.choices.every(row => row.kind === 'cancel')) {
        holes.push(id + ' · ' + option.id + '（' + option.label + '）点进去只有取消')
      }
    }
  }
  assert.deepEqual(holes, [], '这些入口点进去是空门：' + holes.join('；'))
  console.log('空仓·空门：四条登记起点的第一层入口逐个单独试过，没有点进去只剩取消的。')
}

// 留白守卫（a9 的做法）：空仓这几屏不许点破主线有意留白的那几样
{
  const forbidden = ['埃德', '戒指', '静湖', '平石', '湖底', '契约', '睡一夜', '小禾', '守湖人', '王印在谁', '沉船']
  const screens = []
  const sweep = async (label, position, depth = 1) => {
    screens.push({ where: label, text: position.menu.choices.map(row => row.label).join('') })
    if (depth === 0) return
    for (const option of position.menu.choices) {
      if (option.kind === 'cancel') continue
      let next
      try { next = await choose(api, position, option) } catch { continue }
      screens.push({ where: label + '·' + option.label, text: (next.text ?? '') + next.menu.choices.map(row => row.label).join('') })
      if (next.menu.mode === 'menu') await sweep(label + '·' + option.label, next, depth - 1)
    }
  }
  // 三处读物
  let market = (await openRegistered(api, 'granary-market')).position
  for (const [place, open, option] of [['肉铺', 'open:loc:market_butcher', 'a10_slip'], ['箍桶铺', 'open:loc:cooper', 'a10_barrels']]) {
    let position = await go(market, ['go:' + place.replace('肉铺', 'loc:market_butcher').replace('箍桶铺', 'loc:cooper'), open])
    await sweep(place, position, 0)
  }
  // 总管、年志两屏
  let seville = (await openRegistered(api, 'granary-seville')).position
  await sweep('外庭·总管', seville, 2)
  let yearbook = (await openRegistered(api, 'granary-yearbook')).position
  await sweep('大教堂·年志', yearbook, 2)
  // 三档收场现场 + 两条第二入口
  for (const [id, label] of [['granary-exposed', '大厅·揭发'], ['granary-queen', '寝宫·王后'], ['granary-li', '寝宫·莉']]) {
    const position = (await openRegistered(api, id)).position
    await sweep(label, position, 1)
  }
  const hits = screens.flatMap(({ where, text }) => forbidden.filter(word => text.includes(word)).map(word => where + ' 出现「' + word + '」'))
  assert.deepEqual(hits, [], '空仓的屏不该点破留白：' + hits.join('；'))
  console.log('空仓·留白：' + screens.length + ' 屏（含每条读数与下一层）里没有出现主线留白的那几样。')
}