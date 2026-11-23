import { readFileSync, writeFileSync } from 'node:fs'
const file = 'rules/story_flag.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const rule of data.rules) {
  if (rule.id === 'flag_ti_saw_who_took_it_down') {
    rule.when = { heard: '{ask: knows($self, ?)}' }
    rule.then[0].text = '（她把声音压得很低。）谁摘的？恩德。天没亮，他扛着梯子往岔口走——我看见了。（她往箍桶铺那边瞟了一眼。）你别说是听我说的。'
  }
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
