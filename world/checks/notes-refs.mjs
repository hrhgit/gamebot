/*
 * 速查页体检（成员检查，只读）：把 records/notes/*.md 里提到的编号，拿到内容里对一遍名字。
 *
 * 只做名字匹配：编号有没有出处、反引号里的键名有没有人写。
 * 读写归属以共用内容记录为准（auditContent 的依赖图）；「能不能走、是不是终局、
 * 语义有没有变」这类判断不归这里管，需要自己重核。
 *
 * 取法：
 * 1) 带前缀的裸 token（不依赖反引号）：loc: / char: / item: / menu: / branch: / event: / rule: /
 *    name: / place: / thing: / fact:，名字里可以有连字符和下划线（branch:ferry-oar 这种）。
 * 2) 反引号里的 token：像编号的（带前缀，或带连字符），以及像键名的（小写 + 下划线）。
 *    menu:lake* 这种通配按「编号前缀」或「文件名」对；通配本身没有匹配也算未知。
 *
 * 未知编号和缺少来源的键只报候选。共用内容记录重读后仍不可用时，报告读写未覆盖，只核对可读编号。
 */
import { readdirSync, readFileSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { pathToFileURL } from 'node:url'
import { createApi } from '../api.mjs'
import { auditContent } from './lib/content.mjs'

const PREFIX = /(?:loc|char|item|menu|branch|event|rule|name|place|thing|fact):[A-Za-z0-9_.-]+\*?/g
const QUOTED = /`([^`\n]{2,120})`/g
const looksLikeId = token => /^(?:loc|char|item|menu|branch|event|rule|name|place|thing|fact):/.test(token) || /^[a-z]+(?:-[a-z0-9]+)+$/.test(token)
const looksLikeKey = token => /^[a-z][a-z0-9_]*$/.test(token) && token.includes('_')
const normalize = token => token.replace(/^(?:go|open|pick):/, '')
// 引擎字段名会出现在反引号里（text_at、shown_when 这类），它们不是内容编号，不参与核对
const ENGINE = new Set(['text_at', 'text', 'shown_when', 'needs', 'changes', 'then', 'outcomes', 'success', 'partial', 'failure',
  'label', 'dir', 'kind', 'every', 'present', 'options', 'rows', 'actions', 'now', 'set', 'learn', 'give', 'move', 'stage',
  'ending', 'fact', 'knows', 'thing', 'traits', 'length', 'how', 'from', 'to', 'id', 'owner', 'block', 'menu', 'event'])

const TYPE_PREFIX = /^(fact|thing|name):/
const splitKey = token => {
  const hit = token.match(TYPE_PREFIX)
  return hit ? { type: hit[1], bare: token.slice(hit[1].length + 1) } : { type: null, bare: token }
}

export function inspect(text, context) {
  const tokens = new Set([...text.matchAll(PREFIX)].map(m => normalize(m[0])))
  for (const m of text.matchAll(QUOTED)) {
    const token = m[1].trim()
    if (ENGINE.has(token)) continue
    if (looksLikeId(token) || looksLikeKey(token) || TYPE_PREFIX.test(token)) tokens.add(normalize(token))
  }
  const wildcards = [...tokens].filter(token => token.endsWith('*'))
  const trimmed = [...tokens].filter(token => !token.endsWith('*') && !wildcards.some(w => w.startsWith(token)))
  const TOOL_NAMES = new Set(['team_check', 'team_playtest', 'team_review', 'team_wait', 'player_reaction', 'team_submit_branch', 'node', 'api.mjs'])
  // 只跳「类别 + 三个同字母」这种显然的格式示例（branch:xxx / loc:yyy），以及工具名。
  // 不用「看起来像示例」这种模糊判断——真有人写 item:temp 也会被误跳过。
  // 编号按规则只能是小写 + 数字 + 下划线（blockId 的正则就是 /^[a-z][a-z0-9_:-]{0,95}$/）。
  // 所以「含大写字母」的一律不是编号——那多半是 a16 那类 `item:X` 的格式示例，不该报成过时。
  const notAnId = token => { const bare = token.includes(':') ? token.slice(token.indexOf(':') + 1) : token; return /[^a-z0-9_]/.test(bare) }
  // 另外把「类别:xxx / yyy / zzz」这类格式示例，以及冒号后面空的名字，一并跳过。
  const example = token => /^[a-z]+:[xXyYzZ]{2,}$/.test(token)
  const placeholder = token => TOOL_NAMES.has(token) || notAnId(token) || example(token)
  const knownToken = token => {
    if (placeholder(token)) return true
    if (!token.endsWith('*')) {
      if (context.known.has(token)) return true
      const { type, bare } = splitKey(token)
      return type ? context.known.has(bare) : false
    }
    const prefix = token.slice(0, -1)
    if ([...context.known].some(id => id.startsWith(prefix))) return true
    const tail = prefix.split(':').pop()
    return [...context.byFile].some(([stem, ids]) => stem.includes(tail) && ids.length > 0)
  }
  // a16 的建议：代码块（``` 之间）里的内容是示例/语法，不当成编号来查。
  const inFence = new Set()
  {
    let inBlock = false
    for (const line of text.split(String.fromCharCode(10))) {
      if (/^\s*```/.test(line)) { inBlock = !inBlock; continue }
      if (inBlock) for (const token of (line.match(/[a-z][a-z0-9_]*:[a-z0-9_]+/g) || [])) inFence.add(token)
    }
  }
  const unknown = [...trimmed, ...wildcards].filter(token => !knownToken(token) && !inFence.has(token))
  // 「只被读、没人写」：先用裸键跟写入比，再按依赖图给出的类型（fact / thing / name）对
  const unbacked = trimmed.filter(token => {
    const { type, bare } = splitKey(token)
    if (context.written.has(bare) || context.written.has(token)) return false
    const missing = [token, bare].some(reference => context.missingByReference?.has(reference))
    const types = context.readOnly.get(bare)
    if (missing) return true
    if (!types) return false
    return type ? types.has(type) : true
  }).map(token => {
    const { type, bare } = splitKey(token)
    const types = [...(context.readOnly.get(bare) ?? [])].join('/') || '未知类型'
    return type ? token : `${bare}（依赖图里是 ${types}）`
  })
  return { tokens: trimmed.length + wildcards.length, unknown, unbacked }
}

async function readDependencies() {
  for (let attempt = 1; ; attempt++) {
    try {
      const content = createApi().respond({ op: 'content' })
      if (content.error) throw new Error(content.error)
      const dependencies = auditContent(content, () => {}, process.cwd()).graph?.dependencies
      if (!Array.isArray(dependencies)) throw new Error('内容记录没有依赖图')
      return dependencies
    } catch (error) {
      if (attempt === 2) throw error
      await delay(200)
    }
  }
}

async function main() {
  const parts = readdirSync('content/parts').filter(f => f.endsWith('.json'))
  const known = new Set(), written = new Set(), readOnly = new Map(), byFile = new Map(), missingByReference = new Map()
  const noteRead = (key, type) => {
    if (typeof key !== 'string') return
    known.add(key)
    const { bare } = splitKey(key)
    known.add(bare)
    if (written.has(bare)) return
    if (!readOnly.has(bare)) readOnly.set(bare, new Set())
    readOnly.get(bare).add(type)
  }
  const collect = value => {
    if (Array.isArray(value)) return value.forEach(collect)
    if (!value || typeof value !== 'object') return
    for (const key of ['now', 'set', 'learn', 'give']) if (typeof value[key] === 'string') {
      known.add(value[key]); written.add(splitKey(value[key]).bare)
    }
    if (typeof value.fact === 'string') noteRead(value.fact, 'fact')
    if (typeof value.knows === 'string') noteRead(value.knows, value.kind === 'thing' ? 'thing' : 'name')
    if (typeof value.id === 'string') known.add(value.id)
    for (const v of Object.values(value)) collect(v)
  }
  for (const file of parts) {
    try {
      const json = JSON.parse(readFileSync('content/parts/' + file, 'utf8'))
      collect(json)
      const stem = file.replace(/\.json$/, '')
      byFile.set(stem, [...(json.menus ?? []), ...(json.places ?? [])].map(row => row?.id).filter(Boolean))
    } catch {}
  }
  try { collect(JSON.parse(readFileSync('content/world.json', 'utf8'))) } catch {}
  try {
    for (const file of readdirSync('records/outlines')) {
      if (!file.endsWith('.json')) continue
      for (const block of JSON.parse(readFileSync('records/outlines/' + file, 'utf8')).blocks ?? []) if (block?.id) known.add(block.id)
    }
  } catch {}
  try { for (const file of readdirSync('records/starts')) if (file.endsWith('.json')) known.add(file.slice(0, -5)) } catch {}

  // 读写归属以共用内容记录为准：它给出「读了却没有来源」的键。
  let dependencies
  try { dependencies = await readDependencies() }
  catch (error) {
    console.log('未覆盖读写：共用内容记录重读后仍不可用（' + error.message + '）。本次只核对能读到的编号。')
  }
  if (dependencies) {
    for (const { key, missing } of dependencies) {
      const bare = /^(?:fact|thing|name):([a-z][a-z0-9_]*)$/.exec(key)?.[1]
      if (!bare) continue
      known.add(key)
      known.add(bare)
      if (!missing) continue
      for (const reference of [key, bare]) {
        if (!missingByReference.has(reference)) missingByReference.set(reference, [])
        missingByReference.get(reference).push(key)
      }
    }
  }

  const context = { known, written, readOnly: dependencies ? readOnly : new Map(), byFile, missingByReference }
  const notes = readdirSync('records/notes').filter(f => f.endsWith('.md')).sort()
  let problems = 0
  for (const file of notes) {
    const { tokens, unknown, unbacked } = inspect(readFileSync('records/notes/' + file, 'utf8'), context)
    // a13 的建议：报错文字决定人往哪儿改。
    // 带冒号的才可能是编号（item:x / char:y / fact:z）；不带冒号的裸标识符是「疑似源码标识符」，
    // 它们多半是键名/函数名/示例串，按「编号没出处」报会让人以为是编号写错了。
    const connector = unknown.filter(x => x.includes(':'))
    const bare = unknown.filter(x => !x.includes(':'))
    if (connector.length) {
      problems += connector.length
      console.log('候选（需要人看）：' + file + ' 提到 ' + connector.length + ' 个内容里没有的编号：' + connector.slice(0, 8).join('、'))
    }
    if (bare.length) {
      problems += bare.length
      console.log('候选（需要人看）：' + file + ' 提到 ' + bare.length + ' 个疑似源码标识符（不是编号，多半是键名/示例串）：' + bare.slice(0, 8).join('、'))
    }
    if (unbacked.length) {
      problems += unbacked.length
      console.log('提醒：' + file + ' 提到 ' + unbacked.length + ' 个缺少来源的读取：' + unbacked.slice(0, 8).join('、'))
    }
    if (!unknown.length && !unbacked.length) console.log('✓ ' + file + '：' + tokens + ' 个编号全部有出处')
  }
  // a9 的硬操作：任何扫描输出以「扫了 N 个」开头；N = 0 不算通过，要显式报「未跑」。
  if (!notes.length) {
    console.log('速查页体检：扫了 0 个（records/notes 是空的）——这不算通过，是未跑。')
    process.exitCode = 1
    return
  }
  console.log('速查页体检：扫了 ' + notes.length + ' 页。')
  const scope = dependencies ? '编号与读写' : '仅编号，读写未覆盖'
  console.log(`速查页体检（${scope}）：${problems} 处候选（需要人看一遍；本检查 exit 0）。`)
  console.log('注：本检查只对名字——编号有没有出处、键有没有人写。它不判断「能不能走、是不是终局、语义变了没有」；那三件事绿了也要自己重核。')
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main()