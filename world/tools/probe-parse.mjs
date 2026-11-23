import { readFileSync } from 'node:fs'
import { parse } from '../grammar/parse.mjs'
const g = JSON.parse(readFileSync('grammar/base.json', 'utf8'))
for (const s of ['{tell: feels($self, mood:confused)}', '{tell nod: feels($self, mood:confused)}', '{tell: feels($self, $mood)}']) {
  try { console.log('OK  ', s, '=>', JSON.stringify(parse(s, g)).slice(0, 90)) } catch (e) { console.log('FAIL', s, '::', e.message) }
}
