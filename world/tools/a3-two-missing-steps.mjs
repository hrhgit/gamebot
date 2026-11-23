import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
const file = JSON.parse(readFileSync(path, 'utf8'))

// 1) 布兰说「坐下说」之后，真的能坐下。
const altar = file.traits.chapel_altar
if (!altar.menu.some(item => item.does === 'sit_where_he_sat')) {
  altar.menu.push({
    label: '在长凳上坐下',
    does: 'sit_where_he_sat',
    shown_when: {
      all: [
        { fact: 'priest_hesitates($actor)' },
        { fact: 'not sat_with_the_priest($actor)' }
      ]
    }
  })
}
file.actions.sit_where_he_sat = {
  meaning: '在他旁边的长凳上坐下（他要的不是你再问一遍，是你坐下来）',
  needs: [],
  changes: [{ now: 'sat_with_the_priest(player)' }],
  text: '（你在长凳上坐下，离他不远不近。）他把念珠放在膝盖上，看着前面那面墙，很久没有动。（然后他转过脸来。）「你问吧。我能说的，不比你看见的多。」'
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')

// 2) 漩涡里那片袖子：第一次只是探到，第二次能挑上来。
const bankPath = 'behaviors/story_riverbank_down.json'
const bank = JSON.parse(readFileSync(bankPath, 'utf8'))
bank.actions.reach_into_the_whirlpool.changes = [{ now: 'tried_the_whirlpool_cloth(player)' }]
bank.traits.whirlpool_cloth.menu.push({
  label: '把袖子挑上来',
  does: 'pull_the_sleeve_free',
  shown_when: {
    all: [
      { fact: 'tried_the_whirlpool_cloth($actor)' },
      { fact: 'not holder(item:torn_sleeve, $actor)' }
    ]
  }
})
bank.actions.pull_the_sleeve_free = {
  meaning: '把树枝伸到袖子底下，把它挑上来',
  needs: [],
  changes: [{ set: 'holder', of: 'item:torn_sleeve', to: 'player' }],
  text: '（你把树枝伸到袖子底下，慢慢往回勾。）布从水底的什么东西上滑脱了，你把它挑上来——只剩半截袖子。粗麻的，袖口磨破过，用黑线缝过；缝的人下手很重，针脚一个压一个。（树枝一松，那股旋又转回原来的地方。）'
}
writeFileSync(bankPath, JSON.stringify(bank, null, 2) + '\n', 'utf8')

// 3) 那半截袖子本身。
const itemsPath = 'content/items.json'
const items = JSON.parse(readFileSync(itemsPath, 'utf8'))
if (!items.items.some(item => item.id === 'item:torn_sleeve')) {
  items.items.push({
    id: 'item:torn_sleeve',
    name: '半截湿袖子',
    traits: ['portable', 'cloth'],
    at: 'loc:riverbank_down',
    desc: '半截粗麻袖子，湿的，拧得出水。袖口磨破过，用黑线缝过，缝的人下手很重。',
    text: '断口不是撕的，是磨断的——纤维一根一根起毛，像在什么东西上来回蹭过很久。缝袖口那根黑线不是麻线，比麻线硬，是船上用的那种。'
  })
}
writeFileSync(itemsPath, JSON.stringify(items, null, 2) + '\n', 'utf8')
console.log('坐下 + 袖子 都接上了')
