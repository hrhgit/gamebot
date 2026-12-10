/*
 * 反事实：把 a29_grimm_notices_smoke_hooped 的 oar_hooped 守卫拿掉。
 * 预期红：⑤d「提到桨/铁箍的事件都被 oar_hooped 担保」——这正是 b47 第 1 轮审读者报的原文。
 */
export const label = '拿掉「箍过的那道铁」那条事件的 oar_hooped 守卫'
export const watch = 'content/parts/a29-east.json'

export async function mutate(root) {
  const { readFileSync, writeFileSync } = await import('node:fs')
  const file = root + '/content/parts/a29-east.json'
  const part = JSON.parse(readFileSync(file, 'utf8'))
  const event = part.events.find(row => row.id === 'a29_grimm_notices_smoke_hooped')
  event.if = { and: [{ fact: 'a29_smoke_kept' }, { present: 'player', at: 'loc:liudu_ferry' }] }
  writeFileSync(file, JSON.stringify(part, null, 2))
}
