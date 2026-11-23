import { readFileSync, writeFileSync } from 'node:fs'
let raw = readFileSync('tools/a3-probe-queen.mjs', 'utf8')
raw = raw.replace("inner.facts.push('queen_had_you_watched(player)')", "inner.facts.push('queen_had_you_watched(player)')\nconsole.log('塞了事实之后：' + game.get(state).facts.filter(f => f.includes('queen_')).join(' | '))")
writeFileSync('tools/a3-probe-queen.mjs', raw, 'utf8')
