/*
 * 扫「载入期台词」：分件里 then.say 的语法。
 *
 * 一处语法错会让「所有起点都断在第 1 步」，于是每个人都在怀疑自己的起点，
 * 根因却在别人的静态内容里（a15 实测）。
 *
 * 关键：**规则和事件的解析方式不同**——
 *   - 规则的 say 走 rules/match.mjs 的 read()，传 { variables: true }，所以 $self / $speaker 合法；
 *   - 事件的 say 走 engine 的 speech()，不传 variables，所以里面不能出现 $ 变量。
 * 第一版我把两者都按「不许变量」解析，报了 15 条假阳性（全是规则的 $self）。别重蹈。
 *
 * 用法：
 *   node records/audits/say-parse.mjs            列出坏的，没有就说干净
 *   node records/audits/say-parse.mjs --json
 */
import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { parse, parseContent } from '../../grammar/parse.mjs'

const wantJson = process.argv.includes('--json')
const root = process.cwd()
const grammar = JSON.parse(readFileSync(join(root, 'grammar/base.json'), 'utf8'))
const dir = join(root, 'content/parts')

const isLine = text => text.trimStart().startsWith('{')
const read = (text, variables) => isLine(text)
  ? parse(text, grammar, { variables })
  : parseContent(text, grammar, { variables })

const bad = []
const counts = { rule: 0, event: 0 }
for (const file of readdirSync(dir).filter(name => name.endsWith('.json')).sort()) {
  const json = JSON.parse(readFileSync(join(dir, file), 'utf8'))
  for (const collection of ['rules', 'events']) for (const row of (json[collection] ?? [])) {
    for (const effect of (row.then ?? [])) {
      if (!effect.say) continue
      counts[collection === 'rules' ? 'rule' : 'event']++
      try { read(effect.say, collection === 'rules') } catch (error) {
        bad.push({ file: 'content/parts/' + file, kind: collection, id: row.id, say: effect.say, error: error.message })
      }
    }
  }
}

if (wantJson) { console.log(JSON.stringify({ counts, bad }, null, 1)); process.exit(0) }
console.log('规则的 say ' + counts.rule + ' 句（允许 $ 变量）、事件的 say ' + counts.event + ' 句（不许 $ 变量），坏 ' + bad.length + (bad.length ? '：' : '（干净）'))
for (const row of bad) console.log('  ' + row.file + ' · ' + row.kind + ' · ' + row.id + ' | ' + row.say + ' | ' + row.error)
console.log('')
console.log('提醒：then 里的 say 在载入／命中时解析，一处错会让「所有起点都断在第 1 步」——先查载入期，别查起点。')
/*
 * 正式自查只有两条（a9-40）：
 *   node rules/match.mjs --check content/parts/<分件>.json
 *   node checks/authored-speech.mjs
 * 这支和 a8-say-parse.mjs 都只是**抽查**，不是正式关口：
 *   - 两支都只扫常规菜单项与 then.say，没扫 outcomes 里的 said/event，也没扫 then.do；
 *   - a8-say-parse 没开规则变量，会有误报；这支按位置区分（规则的 say 允许 $self/$speaker，事件的 say 不允许）。
 * 这支的用途：一次扫全库——改完共用文件、或怀疑别人的静态内容把全队带红的时候。
 *
 * 踩过的坑：第一版把规则与事件都按「不许变量」解析，报了 15 条假阳性，全是规则的 $self。
 *
 * 判据（a9，2026-11-29）：grammar/parse.mjs:72 的『这里不能用变量』只在调用方没开 variables 时才出现。
 * 看到这条报错，先去看调用方，不要照着改正文。
 */