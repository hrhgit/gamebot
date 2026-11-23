import { readFileSync, writeFileSync } from 'node:fs'
const itemsPath = 'content/items.json'
const items = JSON.parse(readFileSync(itemsPath, 'utf8'))
const door = items.items.find(item => item.id === 'item:sealed_door')
if (!door) throw new Error('找不到那扇钉死的门')
door.traits = Array.from(new Set([...(door.traits ?? []), 'nailed_door']))
writeFileSync(itemsPath, JSON.stringify(items, null, 2) + '\n', 'utf8')

const behavior = {
  about: '钉死的门：敲一敲，看看这条街上还有没有愿意应声的人。',
  traits: {
    nailed_door: {
      meaning: '从外面钉死的门：钉得很急，钉子还亮',
      menu: [{ label: '敲一敲那扇门', does: 'knock_on_the_nailed_door' }]
    }
  },
  actions: {
    knock_on_the_nailed_door: {
      meaning: '敲三下那扇钉死的门（里面没有人应）',
      needs: [],
      changes: [],
      text: '（你屈起指节敲了三下。门板很实，声音闷，像敲在一口箱子上。）里面没有回声。（隔了两户人家，有一扇窗推开一条缝，又关上。）'
    }
  }
}
writeFileSync('behaviors/story_nailed_door.json', JSON.stringify(behavior, null, 2) + '\n', 'utf8')
console.log('钉死的门多了「敲一敲那扇门」')
