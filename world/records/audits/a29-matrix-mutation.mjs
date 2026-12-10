export const label = '让铁匠那一步拿不到铁箍（船线箍不了桨）'
export const watch = 'content/parts/a29-east.json'
export async function mutate(root) {
  const { readFileSync, writeFileSync } = await import('node:fs')
  const file = root + '/content/parts/a29-east.json'
  const part = JSON.parse(readFileSync(file, 'utf8'))
  // 让我的火堆菜单在「船线」上不可达的替代：把 look_fire 的门槛收紧到需要 a29_never
  const fire = part.menus.find(m => m.id === 'menu:a29_reed_smoke')
  const look = fire.options.find(o => o.id === 'look_fire')
  look.shown_when = { and: [{ not: { knows: 'a29_fire_seen', kind: 'thing' } }, { not: { fact: 'a29_hag_checked_water' } }, { fact: 'never_true' }] }
  writeFileSync(file, JSON.stringify(part, null, 2))
}