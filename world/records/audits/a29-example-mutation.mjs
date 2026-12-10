/*
 * 示例变更：把「添柴」与「踩灭」的互斥守卫去掉一个，看检查会不会红。
 * 这是 a29 第一次做反事实时真正改坏的那一处。
 *
 * watch：本变更改的是哪个文件（相对于世界根）。工具会拿副本里的这份和正式世界的比，
 *        证明「变更真的落下去了」——否则「改后还是绿」可能只是因为它根本没改到。
 */
export const label = '去掉 a29_fire_out 的互斥守卫（添柴以后踩灭还在选）'
export const watch = 'content/parts/a29-east.json'

export async function mutate(root) {
  const { readFileSync, writeFileSync } = await import('node:fs')
  const file = root + '/content/parts/a29-east.json'
  const part = JSON.parse(readFileSync(file, 'utf8'))
  const fire = part.menus.find(menu => menu.id === 'menu:a29_reed_smoke')
  const option = fire.options.find(row => row.id === 'a29_fire_out')
  option.shown_when = { knows: 'a29_fire_seen', kind: 'thing' }
  writeFileSync(file, JSON.stringify(part, null, 2))
}
