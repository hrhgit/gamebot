import { readFileSync, writeFileSync } from 'node:fs'
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const stack = places.places.find(place => place.id === 'loc:south_field_n5')
if (!stack) throw new Error('找不到草垛')
stack.traits = Array.from(new Set([...(stack.traits ?? []), 'haystack']))
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

const behavior = {
  about: '南野那个被掏出洞的草垛：弯下腰能看见里面。',
  traits: {
    haystack: {
      meaning: '被掏过一个洞的草垛',
      menu: [{ label: '弯下腰往里看', does: 'look_inside_the_haystack' }]
    }
  },
  actions: {
    look_inside_the_haystack: {
      meaning: '往草垛的洞里看',
      needs: [],
      changes: [],
      text: '（你弯下腰，把洞口扒开一点。）草是干的，底下一层压得很实，压出一个身子的形状，还没弹回来。旁边有几根草被指甲掐断过。'
    }
  }
}
writeFileSync('behaviors/story_haystack.json', JSON.stringify(behavior, null, 2) + '\n', 'utf8')
console.log('草垛多了一个动作')
