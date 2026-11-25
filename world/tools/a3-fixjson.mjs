
import fs from 'node:fs'
const p = 'rules/story_sealed_door.json'
let t = fs.readFileSync(p, 'utf8')
const before = t
t = t.replace(/）""/g, '）"')
if (t !== before) fs.writeFileSync(p, t)
try { JSON.parse(t); console.log('json ok') } catch (e) { console.log('still bad:', e.message) }
