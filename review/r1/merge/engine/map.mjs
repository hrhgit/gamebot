// 一小块字符地图：只看玩家周围几格。
// 地方上的 x / y 是数据里给的（按 area 分片）。每格一个字（中文占两格宽，正好对齐）：
//   玩家自己  @
//   有人      名字里最后一个字（“小蒂” -> 蒂）
//   有东西    东西名字里最后一个字（“银币” -> 币）
//   空地方    ·
//   不通      空白
//
// 用名字而不是“人/物”，是因为实测里玩家会问“地图上这一堆物到底是什么”。

const mark = text => [...String(text ?? '')].at(-1) ?? '?'

export function drawMap(state, world, { radius = 2 } = {}) {
  const playerAt = state.facts.find(fact => fact.startsWith('at(player, '))
  if (!playerAt) return []
  const here = playerAt.slice('at(player, '.length, -1)
  const place = world.things.get(here)
  if (!place || typeof place.x !== 'number' || typeof place.y !== 'number') return []

  const area = place.area
  const dark = state.facts.includes('night(world)')
  const cells = new Map()
  for (const where of world.places) {
    if (where.area !== area) continue
    if (typeof where.x !== 'number' || typeof where.y !== 'number') continue
    cells.set(`${where.x},${where.y}`, where)
  }

  // 谁在哪里：只在画得到的那几格里找
  const occupants = new Map()
  for (const fact of state.facts) {
    if (!fact.startsWith('at(')) continue
    const inner = fact.slice(3, -1)
    const comma = inner.indexOf(', ')
    if (comma < 0) continue
    const id = inner.slice(0, comma)
    const location = inner.slice(comma + 2)
    if (id === 'player') continue
    if (!occupants.has(location)) occupants.set(location, [])
    occupants.get(location).push(id)
  }

  const lines = []
  for (let y = place.y - radius; y <= place.y + radius; y++) {
    const row = []
    for (let x = place.x - radius; x <= place.x + radius; x++) {
      const where = cells.get(`${x},${y}`)
      if (!where) { row.push(' '); continue }
      if (where.id === here) { row.push('@'); continue }
      const who = occupants.get(where.id) ?? []
      const person = dark ? undefined : who.find(id => world.isCharacter(id))
      if (person) row.push(mark(world.name(person)))
      else row.push('·')
    }
    lines.push(row.join(' '))
  }
  lines.push(dark ? '@ 你　· 地方' : '@ 你　· 空地方　其他是人的名字')
  return lines
}
