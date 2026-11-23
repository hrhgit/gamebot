import { readFileSync, writeFileSync } from 'node:fs'
let raw = readFileSync('tools/a3-probe-queen.mjs', 'utf8')
raw = raw.replace(`const listMenu = label => {
  const menu = game.handle({ op: 'choices', state })
  console.log(\`\${label}：\${(menu.choices ?? []).map(c => c.label).join(' / ')}\`)
}`, `const listMenu = label => {
  const menu = game.handle({ op: 'choices', state })
  const open = (menu.choices ?? []).find(c => c.id === 'open:char:queen')
  const inner2 = open ? game.handle({ op: 'choose', state, choice: open.id }) : null
  if (inner2?.state) state = inner2.state
  const next = game.handle({ op: 'choices', state })
  console.log(\`\${label}：\${(next.choices ?? []).map(c => c.label).join(' / ')}\`)
  const cancel = (next.choices ?? []).find(c => c.id === 'cancel')
  if (cancel) {
    const out = game.handle({ op: 'choose', state, choice: cancel.id })
    if (out.state) state = out.state
  }
}`)
writeFileSync('tools/a3-probe-queen.mjs', raw, 'utf8')
console.log('改好探针')
