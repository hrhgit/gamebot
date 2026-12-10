import { readFileSync } from 'node:fs'
import { parse, parseContent } from '../grammar/parse.mjs'
import { openGame } from './kit/index.mjs'

const grammar = JSON.parse(readFileSync(new URL('../grammar/base.json', import.meta.url), 'utf8'))
const game = await openGame()
const content = await game.content()
const problems = []
let count = 0

function validate(id, statement, parser) {
  if (statement === undefined) return
  count++
  try { parser(statement) } catch (error) { problems.push(id + '：' + error.message) }
}

function action(id, event) {
  validate(id, event, value => {
    const source = value.replaceAll('$actor', 'player').replaceAll('$target', 'item:target')
      .replaceAll('$outcome', 'outcome:success')
    const parsed = parseContent(source, grammar)
    if (parsed.negated || parsed.content.kind !== 'event') throw new Error('应填写一件结构化行为')
  })
}

function menu(id, rows) {
  for (const row of rows) {
    const key = id + '/' + row.id
    validate(key, row.said, value => parse(value, grammar, { speaker: 'player', listener: row.to }))
    action(key, row.event)
    if (row.options) menu(row.menu, row.options)
    for (const [outcome, variant] of Object.entries(row.outcomes ?? {})) {
      validate(key + '/' + outcome, variant.said, value => parse(value, grammar, { speaker: 'player', listener: variant.to ?? row.to }))
      action(key + '/' + outcome, variant.event)
    }
  }
}

for (const { id, options } of content.menus) menu(id, options)
for (const row of content.events) for (const effect of row.then ?? []) {
  validate(row.id, effect.say, value => parse(value, grammar, { variables: true }))
  validate(row.id, effect.do, value => {
    const parsed = parseContent(value, grammar, { variables: true })
    if (parsed.negated || parsed.content.kind !== 'event') throw new Error('应填写一件结构化行为')
  })
}
for (const problem of problems) console.error(problem)
console.log('菜单和定时事件中的 ' + count + ' 条结构化行为与台词，' + problems.length + ' 条格式错误。')
if (problems.length) process.exitCode = 1
