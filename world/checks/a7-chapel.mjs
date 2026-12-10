/*
 * 钟楼与地窖：钟绳拉不响、塔上看得到城、地窖钉子上那角纸边能取下来。
 */
import { createApi } from '../api.mjs'
import { fail, ok, summary } from './a7-common.mjs'

// 用 exit 事件兜底：任何退出路径（含 assert 抛错、未捕获异常）都打这一句（a3 的做法）
process.on('exit', code => {
  if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 报错是真的，别把这一屏读成通过')
})


const { respond } = createApi()

function play(route) {
  let answer = respond({ op: 'new', seed: 1 })
  const trail = []
  for (const choice of route) {
    const screen = respond({ op: 'choices', state: answer.state })
    if (!screen.choices) return { trail, error: '读不到选项：' + (screen.error ?? '') }
    if (!screen.choices.some(row => row.id === choice)) return { trail, error: '到不了「' + choice + '」，当时有：' + screen.choices.map(row => row.id).join(', ') }
    const next = respond({ op: 'choose', state: answer.state, choice })
    if (next.error) return { trail, error: choice + '：' + next.error }
    trail.push(next)
    answer = next
  }
  return { answer, trail }
}
const said = trail => trail.flatMap(a => [a.text ?? '', ...(a.replies ?? []).map(r => r.text ?? '')]).join(' ')
const view = answer => {
  const screen = respond({ op: 'choices', state: answer.state })
  return { facts: screen.audit.view.facts, holders: screen.audit.view.holders, choices: screen.choices }
}
const WALK = ['go:loc:liudu_shallow', 'open:loc:liudu_shallow', 'sound_the_ford', 'wade', 'go:loc:road_north',
  'go:loc:caravan_camp', 'go:loc:stone_bridge', 'go:loc:silver_gate']

const bell = play([...WALK, 'go:loc:big_chapel', 'go:loc:chapel_bell', 'open:loc:chapel_bell', 'look_bell', 'look_rope', 'look_city'])
if (bell.error) fail('钟楼那条断了：' + bell.error)
else {
  const text = said(bell.trail)
  if (!/钟舌用麻绳吊着/.test(text)) fail('钟楼里没有那口钟')
  if (!/一声闷响都没有/.test(text)) fail('钟绳拉出了声音（不该响）')
  if (!/水门那边一道湿亮的光/.test(text)) fail('塔上看不到水门')
  if (/静湖/.test(text)) fail('塔上看到了静湖（不该看见）')
  else ok('钟楼：钟绳僵着拉不响，塔上看得到市集、水门、城堡和西关的路，看不见静湖')
}

const cellar = play([...WALK, 'go:loc:big_chapel', 'go:loc:chapel_cellar', 'open:loc:chapel_cellar', 'look_cellar'])
if (cellar.error) fail('地窖那条断了：' + cellar.error)
else {
  const before = view(cellar.answer)
  if (before.choices.some(row => row.id === 'take_edge')) fail('还没看过钉子就能取下纸边')
  const taken = play([...WALK, 'go:loc:big_chapel', 'go:loc:chapel_cellar', 'open:loc:chapel_cellar', 'look_cellar', 'look_nail', 'take_edge'])
  if (taken.error) fail('取纸边断了：' + taken.error)
  else {
    const state = view(taken.answer)
    if (!state.facts.includes('edge_taken')) fail('取下纸边没有写 edge_taken')
    if (state.holders['item:torn_paper_edge'] !== 'player') fail('纸边没有到玩家手上')
    if (!/半个字/.test(said(taken.trail))) fail('纸边没有写那半个字')
    if (state.choices.some(row => row.id === 'take_edge')) fail('取过一次还能再取')
    else ok('地窖：空得更久的那格、钉子上挂着一角纸边；取下来只有半个字半个印，纸边到了手上')
  }
}


// 别动我写的那几项：别人往钟楼里加东西时，这几项必须还在
const bellMenu = respond({ op: 'content' })
const bellOptions = bellMenu.menus.find(row => row.id === 'menu:chapel_bell')
const mine = ['look_bell', 'look_rope', 'look_city']
if (!bellOptions) fail('钟楼菜单不见了')
else for (const id of mine) if (!bellOptions.options.some(row => row.id === id)) fail('钟楼原有的 ' + id + ' 不见了')
if (!process.exitCode) ok('钟楼原有的三项还在：看钟、试钟绳、从塔上看城')
summary('教堂', '钟不响、城看得见、纸边能取一次。', 3)