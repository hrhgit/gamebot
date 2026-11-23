import { readFileSync, writeFileSync } from 'node:fs'

// 1) 「进城堡」这一阶段的推进入口原来只认"打量国王"。玩家更自然的动作是叫名字、试脉搏、
//    听、把手放上去——这些都算"亲眼看过他"，一并认。
const basePath = 'story/base.json'
const base = JSON.parse(readFileSync(basePath, 'utf8'))
const castle = base.stages.find(stage => stage.id === 'castle')
castle.next_when = [
  { saw: 'player: look(on=char:king)', meaning: '玩家亲眼打量了睡着的国王' },
  { saw: 'player: check_pulse(on=char:king)', meaning: '玩家试过他的脉搏' },
  { saw: 'player: call_name(on=char:king)', meaning: '玩家低声叫过他的名字' },
  { saw: 'player: listen(on=char:king)', meaning: '玩家安静下来听过他' },
  { saw: 'player: hold_hand(on=char:king)', meaning: '玩家把手放在他手上' }
]
writeFileSync(basePath, JSON.stringify(base, null, 2) + '\n', 'utf8')

// 2) 南门描述承诺了"三张告示"，却没有东西可点：补一张能读的纸。
const itemsPath = 'content/items.json'
const items = JSON.parse(readFileSync(itemsPath, 'utf8'))
if (!items.items.some(item => item.id === 'item:south_gate_notices')) {
  items.items.push({
    id: 'item:south_gate_notices',
    name: '城门上的告示',
    traits: ['readable', 'fixed'],
    at: 'loc:city_gate_south',
    desc: '三张告示贴在门洞里，一张压着一张。最上面那张的边角还是湿的，浆糊没干透。',
    text: '最上面那张写着城里宵禁的时辰，字是新写的，墨浮在纸上。压着的那两张只看得见半边：一张是招工的，一张是去年冬天寻人的——寻人的那张底下被人用炭补了一个字，补的字被雨冲过，认不出了。'
  })
}
writeFileSync(itemsPath, JSON.stringify(items, null, 2) + '\n', 'utf8')
console.log('主线 stage 与南门告示都改了')
