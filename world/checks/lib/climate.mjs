/*
 * 共用的一致性扫描：判断「这句话在什么条件下才可能出现」，据此检查天气词和年份写法。
 * 各作者自己传分件列表和文字例外，不要各抄一套。
 *
 * 用法：
 *   import { scanPart } from './lib/climate.mjs'
 *   const problems = scanPart(part, 'a1-silver', { exceptions: ['没晒到太阳'] })
 */
export const DRY_WORDS = /日头|放晴|晴天|天晴|阳光|结霜|霜|太阳/
export const YEAR_WORDS = /二十年(?!来)/

function conditionValue(condition, stopped) {
  if (condition === undefined) return true
  if (!condition || typeof condition !== 'object') return undefined
  if (condition.fact === 'rain_stopped') return stopped

  // 条件数组与 and 都按「每项成立」计算。其他事实的值在扫描时未知。
  const all = Array.isArray(condition) ? condition : condition.and
  if (Array.isArray(all)) {
    const values = all.map(row => conditionValue(row, stopped))
    if (values.includes(false)) return false
    if (values.every(value => value === true)) return true
  } else if (Array.isArray(condition.or)) {
    const values = condition.or.map(row => conditionValue(row, stopped))
    if (values.includes(true)) return true
    if (values.every(value => value === false)) return false
  } else if (Object.hasOwn(condition, 'not')) {
    const value = conditionValue(condition.not, stopped)
    if (value !== undefined) return !value
  }
  return undefined
}

export function requiresRain(condition) {
  const inRain = conditionValue(condition, false)
  const afterRain = conditionValue(condition, true)
  if (inRain === false && afterRain !== false) return 'yes'
  if (afterRain === false && inRain !== false) return 'no'
  return 'maybe'
}

const merge = (parent, child) => {
  if (parent === 'yes' || child === 'yes') return parent === 'no' || child === 'no' ? 'no' : 'yes'
  if (parent === 'no' || child === 'no') return 'no'
  return 'maybe'
}

export function scanPart(json, file, options = {}) {
  const words = options.words ?? DRY_WORDS
  const years = options.years ?? YEAR_WORDS
  const exceptions = options.exceptions ?? []
  const withoutExceptions = text => exceptions.reduce((remaining, phrase) => {
    if (typeof phrase === 'string') return remaining.replaceAll(phrase, ' ')
    const pattern = phrase.global ? phrase : new RegExp(phrase.source, phrase.flags + 'g')
    return remaining.replaceAll(pattern, ' ')
  }, text)
  const problems = []
  const visit = (node, rain, path, menu) => {
    if (Array.isArray(node)) return node.forEach(row => visit(row, rain, path, menu))
    if (node === null || typeof node !== 'object') return
    const gate = menu ? [node.shown_when, node.needs] : node.if
    const here = merge(rain, requiresRain(gate))
    const id = node.id ?? path
    const label = file + ' 的 ' + id
    for (const key of ['text', 'saidText']) {
      const value = node[key]
      if (typeof value !== 'string') continue
      const checked = withoutExceptions(value)
      if (here !== 'yes' && checked.search(words) !== -1) problems.push(label + '：雨还在下，却写了晴天的词——' + value.slice(0, 44))
      if (checked.search(years) !== -1) problems.push(label + '：写了「二十年」，契约是二十一年前——' + value.slice(0, 44))
    }
    for (const [key, value] of Object.entries(node)) {
      if (key === 'shown_when' || key === 'needs' || key === 'if' || key === 'changes') continue
      visit(value, here, id, menu)
    }
  }
  for (const key of ['menus', 'rules', 'events']) visit(json[key] ?? [], 'maybe', file, key === 'menus')
  return problems
}
// --- 判据自检：用内存样例钉住这套判断 ---
export function selfTest() {
  const sun = text => ({ id: 'sample', text })
  const cases = [
    { name: '裸的晴天句子要报', json: { menus: [{ options: [sun('日头偏西')] }] }, expect: 1 },
    { name: '太阳出来了也要报', json: { menus: [{ options: [sun('太阳出来了')] }] }, expect: 1 },
    { name: '例外短语放过', json: { menus: [{ options: [sun('指根留着一圈没晒到太阳的白')] }] }, expect: 0, exceptions: ['没晒到太阳'] },
    { name: '例外短语不豁免正文其他部分', json: { menus: [{ options: [sun('指根那圈没晒到太阳。忽然天晴了。')] }] }, expect: 1, exceptions: ['没晒到太阳'] },
    { name: 'needs 要求雨停才有执行后的正文', json: { menus: [{ options: [{ needs: { fact: 'rain_stopped' }, text: '天晴了' }] }] }, expect: 0 },
    { name: '复合否定可能在下雨时仍成立', json: { menus: [{ options: [{ shown_when: { not: { and: [{ not: { fact: 'rain_stopped' } }, { fact: 'has_ticket' }] } }, text: '天晴了' }] }] }, expect: 1 },
    { name: 'and 里带 rain_stopped 放行', json: { menus: [{ options: [{ id: 'a', shown_when: { and: [{ fact: 'rain_stopped' }, { fact: 'x' }] }, text: '日头偏西' }] }] }, expect: 0 },
    { name: 'not rain_stopped 不放行', json: { menus: [{ options: [{ id: 'a', shown_when: { not: { fact: 'rain_stopped' } }, text: '日头偏西' }] }] }, expect: 1 },
    { name: 'or 里只有一支要求雨停不放行', json: { menus: [{ options: [{ id: 'a', shown_when: { or: [{ fact: 'rain_stopped' }, { fact: 'has_ticket' }] }, text: '日头偏西' }] }] }, expect: 1 },
    { name: 'or 里每一支都要求雨停才放行', json: { menus: [{ options: [{ id: 'a', shown_when: { or: [{ fact: 'rain_stopped' }, { and: [{ fact: 'rain_stopped' }, { fact: 'x' }] }] }, text: '日头偏西' }] }] }, expect: 0 },
    { name: 'rules[].then 里的台词要查', json: { rules: [{ id: 'r', if: {}, then: [{ text: '天晴了' }] }] }, expect: 1 },
    { name: 'then 带 rain_stopped 放行', json: { rules: [{ id: 'r', if: { fact: 'rain_stopped' }, then: [{ text: '天晴了' }] }] }, expect: 0 },
    { name: 'saidText 也要查', json: { menus: [{ options: [{ id: 'a', saidText: '日头偏西', text: '好' }] }] }, expect: 1 },
    { name: '二十年要报、二十来年不报', json: { menus: [{ options: [{ id: 'a', text: '二十年了' }, { id: 'b', text: '二十来年了' }] }] }, expect: 1 }
  ]
  const failed = []
  for (const item of cases) {
    const found = scanPart(item.json, 'sample', { exceptions: item.exceptions ?? [] }).length
    if (found !== item.expect) failed.push(item.name + '：期望 ' + item.expect + ' 处，实际 ' + found + ' 处')
  }
  return { total: cases.length, failed }
}
