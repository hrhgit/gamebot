/*
 * 反事实：把「看滩上那堆火」的门槛去掉（让它无条件出现）。
 * 预期红：第 1 条「没看过 look_shore 之前，两扇门都不出现」。
 */
export const label = '去掉 item:reed_smoke 的 looked_east_shore 门槛'
export const watch = 'content/parts/a29-east.json'

export async function mutate(root) {
  const { readFileSync, writeFileSync } = await import('node:fs')
  const file = root + '/content/parts/a29-east.json'
  const part = JSON.parse(readFileSync(file, 'utf8'))
  const entity = part.entities.find(row => row.id === 'item:reed_smoke')
  delete entity.shown_when
  writeFileSync(file, JSON.stringify(part, null, 2))
}
