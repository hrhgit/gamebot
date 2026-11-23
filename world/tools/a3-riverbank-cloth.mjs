import { readFileSync, writeFileSync } from 'node:fs'

// 1) 小礼拜堂夜景承诺了一个不存在的人：改成"有人把蜡烛留在最后一排"。
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const chapel = places.places.find(place => place.id === 'loc:chapel')
if (!chapel) throw new Error('找不到小礼拜堂')
chapel.desc.night = '礼拜堂的门开着一条缝，里面点着一根蜡烛。蜡烛搁在最后一排的凳子上，火苗一动不动。'
// 2) 河滩下游那片布：给一个动作，让"它一直没沉下去"有个说法。
const bank = places.places.find(place => place.id === 'loc:riverbank_down')
if (!bank) throw new Error('找不到河滩下游')
bank.traits = Array.from(new Set([...(bank.traits ?? []), 'whirlpool_cloth']))
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

const behavior = {
  about: '河滩下游的旋涡：水面上卷着一片布，一直不沉。',
  traits: {
    whirlpool_cloth: {
      meaning: '卷着东西的旋涡',
      menu: [{ label: '用树枝探进旋涡', does: 'reach_into_the_whirlpool' }]
    }
  },
  actions: {
    reach_into_the_whirlpool: {
      meaning: '用树枝去够那片布',
      needs: [],
      changes: [],
      text: '（你找了根树枝，探进旋涡里。）布很软，一挑就散开，底下连着一截——不是布头，是一整件衣服的袖子。水底下有什么东西绊着它。（树枝一松，那片布又转回原来的地方。）'
    }
  }
}
writeFileSync('behaviors/story_riverbank_down.json', JSON.stringify(behavior, null, 2) + '\n', 'utf8')
console.log('礼拜堂夜景改了；河滩下游多了「用树枝探进旋涡」')
