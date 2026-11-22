import { readFileSync, writeFileSync } from 'node:fs'

// a2 的读数：新 DIRECTION 列的四种关口条件里，**交情是唯一一个关口上没出现的**。
// 而交情本身是活的（88 处、55 条规则在读它），只是从来没决定过"让不让你过"。
//
// 落点选渡口，因为它已经在用"人情"（问格里姆能不能带我过去）：
//   **让他愿意不收钱带你过河** —— 而那该是"他记着你"，不是"你掷赢了"。
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const jetty = places.places.find((p) => p.id === 'loc:wharf_jetty')
const gate = jetty.exits.east.gate ?? jetty.exits.east
const any = gate.any ?? [gate]
if (!any.some((c) => String(c.fact ?? '').includes('likes('))) {
  any.push({ fact: 'likes(char:ferryman, player)' })
}
if (gate.any) gate.any = any
else jetty.exits.east.gate = { any }
const ptext = JSON.stringify(places, null, 2)
JSON.parse(ptext)
writeFileSync(placesPath, ptext + '\n', 'utf8')
console.log('栈桥东口现在多一条：likes(char:ferryman, player)')

// 而"他记着你"得有人设——他收下你的桨、你替他说过话、你划过来又还回去。
// 这几件事都已经有动作了，给它们加一个"他记得"。
const propsPath = 'behaviors/world_props.json'
const props = JSON.parse(readFileSync(propsPath, 'utf8'))

const addLike = (actionName) => {
  const a = props.actions[actionName]
  if (!a) return console.log('  没有动作', actionName)
  for (const [kind, out] of Object.entries(a.outcomes ?? {})) {
    const changes = out.changes ?? (out.changes = [])
    const already = changes.some((c) => String(c.now ?? '').includes('likes('))
    if (!already && kind !== 'failure') changes.push({ now: 'likes(char:ferryman, player)' })
  }
}
addLike('ask_ferry')
addLike('row_boat')
addLike('talk_way_in')

const btext = JSON.stringify(props, null, 2)
JSON.parse(btext)
writeFileSync(propsPath, btext + '\n', 'utf8')
console.log('问渡、划船、说服：成了之后他记得你')
