// 看一个角色身上说话菜单长什么样（不启动引擎、不起子进程），用来判断玩家的体验。
//
//   node tools/menu-snapshot.mjs             列出每个角色的第一级菜单
//   node tools/menu-snapshot.mjs char:smith  把一个角色的三级菜单都摊开

import { loadAll } from '../engine/load.mjs'
import { createState, heldBy, makeWorld, PLAYER, thingsAt, whereIs } from '../engine/model.mjs'
import { talkChoices } from '../grammar/talk.mjs'

const all = await loadAll()
const world = makeWorld(all)
const state = createState(world, 1)
const grammar = all.grammar
const traits = Object.fromEntries([...world.people, ...world.items, ...world.places].map(thing => [thing.id, thing.traits ?? []]))
const view = {
  persons: world.people.filter(person => person.id !== PLAYER).map(person => ({ id: person.id, name: person.name })),
  things: world.items.map(item => ({ id: item.id, name: item.name })),
  places: world.places.map(place => ({ id: place.id, name: place.name })),
  here: thingsAt(state, whereIs(state, PLAYER) ?? '').filter(id => id !== PLAYER),
  held: heldBy(state, PLAYER),
  player: { id: PLAYER, name: world.name(PLAYER) },
  traits,
}
const menu = (listener, draft) => talkChoices({ grammar, view, listener, draft })
const labels = answer => answer.choices.map(choice => choice.label)

const wanted = process.argv[2]
const people = wanted
  ? world.people.filter(person => person.id === wanted)
  : world.people.filter(person => person.id !== PLAYER && world.isPerson(person.id))

for (const person of people) {
  const first = menu(person.id, [])
  console.log(`\n=== ${person.name}（${person.id}）`)
  console.log(`句型（${first.choices.length}）：${labels(first).join('、')}`)
  if (!wanted) continue
  for (const type of first.choices) {
    const second = menu(person.id, [type.id])
    console.log(`\n  ${type.label} —— ${second.choices.length} 种说法`)
    for (const template of second.choices) {
      const third = menu(person.id, [type.id, template.id])
      const words = labels(third)
      console.log(`    ${template.label}：${words.slice(0, 5).join('、')}${words.length > 5 ? `……共 ${words.length} 个` : ''}`)
    }
  }
}
