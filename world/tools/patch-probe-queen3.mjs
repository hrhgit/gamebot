import { readFileSync, writeFileSync } from 'node:fs'
let raw = readFileSync('tools/a3-probe-queen.mjs', 'utf8')
raw = raw.replace(`put('queen_will_hear_you_again(player)')`, `// 点一下新动词，确认它真能出手
{
  const open = menu().find(choice => choice.id === 'open:char:queen')
  const opened = game.handle({ op: 'choose', state, choice: open.id })
  if (opened.state) state = opened.state
  const item = menu().find(choice => choice.label === '再敲一次这道门')
  if (!item) { console.log('点不到：菜单里没有这一项'); process.exit(1) }
  const out = game.handle({ op: 'choose', state, choice: item.id })
  if (out.state) state = out.state
  console.log('点过之后：' + String(out.text ?? '').split('\\n').join(' / '))
  const cancel = menu().find(choice => choice.id === 'cancel')
  if (cancel) { const c = game.handle({ op: 'choose', state, choice: cancel.id }); if (c.state) state = c.state }
}
put('queen_will_hear_you_again(player)')`)
writeFileSync('tools/a3-probe-queen.mjs', raw, 'utf8')
