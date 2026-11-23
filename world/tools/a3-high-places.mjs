import { readFileSync, writeFileSync } from 'node:fs'
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const byId = new Map(places.places.map(place => [place.id, place]))
for (const [id, trait] of [['loc:city_fountain', 'coin_pool'], ['loc:city_wall_west', 'city_wall']]) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  place.traits = Array.from(new Set([...(place.traits ?? []), trait]))
}
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

const behavior = {
  about: '城的两个高处：池底和城墙，都是"看下去"的地方。',
  traits: {
    coin_pool: {
      meaning: '沉了铜板的水池：没有人捞',
      menu: [{ label: '看池底的铜板', does: 'look_at_the_coins' }]
    },
    city_wall: {
      meaning: '城墙：往城外看',
      menu: [{ label: '贴着墙垛往外看', does: 'look_out_from_the_wall' }]
    }
  },
  actions: {
    look_at_the_coins: {
      meaning: '看池底积着的铜板',
      needs: [],
      changes: [],
      text: '（池底的铜板一层压一层，新的发亮，旧的发黑。有几枚立着，卡在石缝里；有的一边被水冲出来半截。）'
    },
    look_out_from_the_wall: {
      meaning: '从城墙往城外看',
      needs: [],
      changes: [],
      text: '（你贴着墙垛往外看。）城外是一片田，田埂把田分成一条一条。风从外面过来，比城里冷。'
    }
  }
}
writeFileSync('behaviors/story_high_places.json', JSON.stringify(behavior, null, 2) + '\n', 'utf8')
console.log('喷泉和城墙各多了一个动作')
