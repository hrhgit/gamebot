/*
 * 反事实：把 ferry_mark 的 shown_when 弄成永不成立。
 * ⑤b2 的四组回程不必经过它，所以这一条**不会**红——用它验「不该红的别红」。
 */
export const label = '让桩子刻痕永不出现（应当不影响四种组合）'
export const watch = 'content/parts/a29-east.json'

export async function mutate(root) {
  const { readFileSync, writeFileSync } = await import('node:fs')
  const file = root + '/content/parts/a29-east.json'
  const part = JSON.parse(readFileSync(file, 'utf8'))
  const mark = part.entities.find(row => row.id === 'item:ferry_mark')
  mark.shown_when = { and: [{ fact: 'never_true_fact' }] }
  writeFileSync(file, JSON.stringify(part, null, 2))
}
