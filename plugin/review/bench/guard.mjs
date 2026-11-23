// 在临时副本重新生成世界，报告文件范围与玩家可见文字的改动。
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { diff } from 'node:util'
import { join, relative, sep } from 'node:path'
import { builders, buildOutputs, prepareBuild } from './generation.mjs'
import { argsFor, cli, outputDirectory, requireOption, withLock, writeReports } from './files.mjs'

const roots = new Set(['content', 'story', 'rules', 'behaviors', 'grammar'])
const fields = new Set(['name', 'title', 'text', 'desc', 'intro', 'greeting', 'wait', 'blocked', 'label',
  'show', 'afterFirstNight', 'arrive_text', 'arrival_text', 'last_line', 'says', 'type_labels', 'pool_labels', 'emotes'])

function inventory(root) {
  const files = new Map()
  function visit(directory, prefix) {
    for (const entry of readdirSync(directory, { withFileTypes: true })) {
      const key = prefix + entry.name
      const path = join(directory, entry.name)
      if (entry.isDirectory()) visit(path, key + '/')
      else if (entry.isFile()) files.set(key, createHash('sha256').update(readFileSync(path)).digest('hex'))
      else throw new Error(`世界目录含符号链接或特殊文件「${key}」，请给 guard 一份普通的目录副本`)
    }
  }
  visit(root, '')
  return files
}

function changes(before, after) {
  return [...new Set([...before.keys(), ...after.keys()])].sort()
    .filter(key => before.get(key) !== after.get(key)).map(file => ({
      file, change: !before.has(file) ? '新增' : !after.has(file) ? '删除' : '修改',
    }))
}

function generatedValue(file, root) {
  const text = readFileSync(join(root, file), 'utf8')
  if (file.endsWith('.json')) return JSON.parse(text)
  const bundle = /^([\s\S]*?\bexport const parts\s*=\s*)([\s\S]*)$/.exec(text)
  if (bundle) return [bundle[1], JSON.parse(bundle[2].trim().replace(/;$/, ''))]
  throw new Error('没有结构化生成数据')
}

// Preserve the individual discrepancies inside a generated file. Correcting
// one old field or updating a different, consistent field must not reopen it.
function generationDiff(source, copy, original) {
  const built = inventory(copy)
  const differences = changes(original, built)
  const signatures = new Map()
  for (const { file, change } of differences) {
    const entries = new Set()
    if (file.endsWith('.json') || file === 'web/world-data.js') {
      try {
        compare(original.has(file) ? generatedValue(file, source) : undefined,
          built.has(file) ? generatedValue(file, copy) : undefined, [])
        if (!entries.size) entries.add('serialization')
      } catch { entries.clear() }
    }
    if (!entries.size) {
      // Compare the actual edits. Matching context can change on both sides
      // without introducing a discrepancy in the generated output.
      const tokens = (root, exists) => exists
        ? readFileSync(join(root, file), 'latin1').match(/[\w]+|\s+|[^\w\s]/g) ?? [] : []
      const edits = diff(tokens(source, original.has(file)), tokens(copy, built.has(file)))
      const counts = new Map()
      let hunk = []
      const finish = () => {
        if (!hunk.length) return
        const key = JSON.stringify([change, hunk])
        const count = (counts.get(key) ?? 0) + 1
        counts.set(key, count)
        entries.add(JSON.stringify([key, count]))
        hunk = []
      }
      for (const [op, token] of edits) {
        if (op === 0) finish()
        else hunk.push([op, token])
      }
      finish()
      if (!entries.size) entries.add(change)
    }
    signatures.set(file, entries)

    function compare(a, b, path) {
      if (a === b) return
      const object = value => value !== null && typeof value === 'object'
      const tag = value => object(value) ? [Array.isArray(value) ? 'array' : 'object']
        : value === undefined ? [] : ['value', value]
      if (!object(a) || !object(b) || Array.isArray(a) !== Array.isArray(b)) {
        entries.add(JSON.stringify([path, tag(a), tag(b)]))
      }
      const keys = new Set([...(object(a) ? Object.keys(a) : []), ...(object(b) ? Object.keys(b) : [])])
      for (const key of keys) compare(object(a) && Object.hasOwn(a, key) ? a[key] : undefined,
        object(b) && Object.hasOwn(b, key) ? b[key] : undefined, [...path, key])
    }
  }
  return { differences, signatures }
}

function regenerate(world, original, previous = []) {
  const temporary = mkdtempSync(join(tmpdir(), 'bench-guard-'))
  const copy = join(temporary, 'world')
  try {
    cpSync(world, copy, { recursive: true })
    prepareBuild(copy, original.keys())
    const runs = []
    const parts = []
    for (const file of builders) {
      const run = spawnSync(process.execPath, [file], { cwd: copy, encoding: 'utf8', timeout: 60000,
        maxBuffer: 4 * 1024 * 1024, windowsHide: true })
      runs.push({ file, exitCode: run.status, ok: run.status === 0 && !run.error, stdout: run.stdout?.split(copy).join('<临时世界>'),
        stderr: run.stderr?.split(copy).join('<临时世界>'), error: run.error?.message, signal: run.signal })
      if (run.status !== 0) break
      parts.push(...buildOutputs(file, copy, inventory(copy).keys(), previous))
    }
    return { runs, parts, ...generationDiff(world, copy, original) }
  } finally {
    // 临时根由本次 mkdtemp 创建，递归删除前核对实际路径。
    const root = realpathSync(tmpdir())
    const actual = realpathSync(temporary)
    const leaf = relative(root, actual)
    if (leaf.startsWith('bench-guard-') && !leaf.includes(sep)) rmSync(actual, { recursive: true, force: true })
  }
}

function prose(file, json) {
  const result = []
  const names = ['content/names.json', 'content/night_descs.json'].includes(file)
  function visit(value, path, visible) {
    if (typeof value === 'string') {
      if (visible && !/^\$\w+(?:\.\w+)*$/.test(value.trim()) && value.trim()) result.push([path, value])
      return
    }
    if (Array.isArray(value)) {
      const counts = new Map()
      for (const [index, item] of value.entries()) {
        const key = item?.id ?? item?.does ?? item?.then ?? item?.opens ?? item?.who ?? item?.say ?? index
        const count = counts.get(key) ?? 0
        counts.set(key, count + 1)
        visit(item, `${path}[${key}${count ? `#${count + 1}` : ''}]`, visible)
      }
      return
    }
    if (!value || typeof value !== 'object') return
    for (const [key, child] of Object.entries(value)) {
      // 格式说明和样例也在这些文件里，只进入运行时文字所处的字段。
      if (/(?:^|_)(?:example|examples|note)$/.test(key) || key === 'about' || (key === 'open' && typeof child === 'string')) continue
      const shownMeaning = key === 'meaning' && file.startsWith('behaviors/') && path.startsWith('actions.')
      visit(child, path ? `${path}.${key}` : key,
        visible || fields.has(key) || shownMeaning || (names && /^(?:[\w]+:|player$)/.test(key)))
    }
  }
  visit(json, '', false)
  return result
}

// Literal values are collected separately so factoring a line into a local
// variable or changing the order of conditional branches keeps its sentences.
function sourceProse(source, runtime, file) {
  const result = []
  const tokens = /\/\/[^\n]*|\/\*[\s\S]*?\*\/|'(?:\\[\s\S]|[^'\\])*'|"(?:\\[\s\S]|[^"\\])*"|`(?:\\[\s\S]|[^`\\])*`/g
  const fieldNames = [...fields].join('|')
  const visibleField = new RegExp(`\\b(?:${fieldNames})\\s*:\\s*[^,;{}]*$`)
  const code = source.replace(tokens, token => {
    const blank = token.replace(/[^\r\n]/g, ' ')
    return token.startsWith('/') ? blank : '~' + blank.slice(1)
  })
  const fieldRefs = new Set([...code.matchAll(new RegExp(`\\b(?:${fieldNames})\\s*:\\s*([\\w$]+)`, 'g'))].map(match => match[1]))
  const surface = `\\b(?:${fieldNames})\\s*:` + (runtime ? '|\\breturn\\b|\\blines\\.push\\(' : '')
  const references = new Set()
  for (const match of code.matchAll(new RegExp(`(?:${surface})\\s*([^;\\n}]+)`, 'g'))) {
    for (const name of match[1].match(/[\w$]+/g) ?? []) references.add(name)
  }
  // Browser labels often span arrays or multiline expressions. Masked strings
  // and comments keep brackets inside prose from affecting these boundaries.
  const display = []
  const browserOutput = /\.\s*(?:textContent|innerText|innerHTML|placeholder|title)\s*=|\b(?:createTextNode|insertAdjacentText|alert|confirm|prompt|line)(?=\s*\()/g
  const cliOutput = /\b(?:console\.(?:log|warn|error)|process\.std(?:out|err)\.write|readline\.question)(?=\s*\()/g
  const sinks = file.startsWith('web/') ? browserOutput : /^play\.m?js$/.test(file) ? cliOutput : undefined
  for (const sink of sinks ? code.matchAll(sinks) : []) {
    if (/\bfunction\s*$/.test(code.slice(Math.max(0, sink.index - 20), sink.index))) continue
    const start = sink.index + sink[0].length
    let end = start
    let depth = 0
    for (; end < code.length; end++) {
      const ch = code[end]
      if (!depth && (/[;})]/.test(ch) || (ch === '\n' && code.slice(start, end).trim() && !/^\s*[?:.]/.test(code.slice(end + 1))))) break
      if ('([{'.includes(ch)) depth++
      else if (')]}'.includes(ch)) depth--
    }
    display.push([start, end])
    for (const name of code.slice(start, end).match(/[\w$]+/g) ?? []) references.add(name)
  }
  const aliases = new Map()
  for (const match of code.matchAll(/\b(?:const|let|var)\s+([\w$]+)\s*=\s*([\w$]+)\b/g)) {
    const list = aliases.get(match[1]) ?? []
    list.push(match[2])
    aliases.set(match[1], list)
  }
  // Set iteration also visits newly inserted names, including in alias chains.
  for (const name of references) for (const alias of aliases.get(name) ?? []) references.add(alias)
  for (const name of fieldRefs) for (const alias of aliases.get(name) ?? []) fieldRefs.add(alias)
  for (const token of source.matchAll(tokens)) {
    const literal = token[0]
    if (literal.startsWith('/')) continue
    const line = source.lastIndexOf('\n', token.index - 1) + 1
    const inline = code.slice(line, token.index)
    const prefix = inline.trim() ? inline : code.slice(code.lastIndexOf('\n', line - 2) + 1, token.index)
    const displayed = display.some(([start, end]) => token.index >= start && token.index < end)
    if (!displayed && /\bthrow\b|\bconsole\.\w+\s*\(/.test(prefix)) continue
    const value = literal.slice(1, -1).replace(/\\([nrt'"`\\])/g,
      (_, char) => ({ n: '\n', r: '\r', t: '\t' })[char] ?? char)
    const visible = visibleField.test(prefix) || (runtime && /\breturn\b|\blines\.push\(|\bconst lines\s*=/.test(prefix))
    const local = /\b(?:const|let|var)\s+([\w$]+)\s*=[^;{}]*$/.exec(prefix)?.[1]
    const prose = /\p{Script=Han}/u.test(value) || /[A-Za-z][^/]*[.!?]\s*$|[A-Za-z]+\s+[A-Za-z]+/.test(value)
    const receiver = /\b([\w$]+)\.push\([^;]*$/.exec(prefix)?.[1]
    const shownLocal = local && references.has(local) && (prose || fieldRefs.has(local))
    if (visibleField.test(prefix) || shownLocal || (prose && (visible || displayed || references.has(receiver)))) {
      result.push([`源码 @${token.index}`, value])
    }
  }
  return result
}

function sentences(text = '') {
  return text.split(/\r?\n/).flatMap(line =>
    (line.match(/.+?(?:[。！？!?…]+[」』”’）】]*|\.[”’"']*(?=\s|$)|$)/gu) ?? []).map(part => part.trim()).filter(Boolean))
}

function sentenceIndex(fields) {
  const result = new Map()
  for (const [field, value] of fields) {
    for (const sentence of sentences(value)) if (!result.has(sentence)) result.set(sentence, field)
  }
  return result
}

function fieldChanges(before, after) {
  const a = sentenceIndex(before)
  const b = sentenceIndex(after)
  // A sentence is present anywhere in this file, independently of its count,
  // condition, rule ID or source position. Keep its field only for the report.
  return [
    ...[...a].filter(([value]) => !b.has(value)).map(([value, field]) => ({ field, change: '删除', before: value, after: null })),
    ...[...b].filter(([value]) => !a.has(value)).map(([value, field]) => ({ field, change: '新增', before: null, after: value })),
  ]
}

export function sentenceChanges(before = '', after = '') {
  return fieldChanges([['', before]], [['', after]]).map(({ field, ...row }) => row)
}

function textChanges(base, world, files) {
  const unavailable = new Map()
  const compared = new Set()
  const changes = files.flatMap(({ file, change }) => {
    const authored = roots.has(file.split('/')[0]) && file !== 'content/voice_examples.json'
    const runtime = /^(?:data\/world(?:\/.*)?\.json|(?:engine\/|web\/).+\.m?js|play\.m?js)$/.test(file) && file !== 'web/world-data.js'
    if ((!authored && !runtime) || !/\.(?:json|m?js)$/.test(file)) return []
    const read = (root, version) => {
      const text = readFileSync(join(root, file), 'utf8')
      if (!file.endsWith('.json')) return sourceProse(text, runtime, file)
      let data
      try { data = JSON.parse(text) } catch {
        const versions = unavailable.get(file) ?? []
        unavailable.set(file, [...versions, version])
        return undefined
      }
      return prose(file, data)
    }
    const before = change === '新增' ? [] : read(base, '原版')
    const after = change === '删除' ? [] : read(world, '修改版')
    if (!before || !after) return []
    if (before.length || after.length) compared.add(file)
    return fieldChanges(before, after).map(row => ({ file, ...row, runtime }))
  })
  const signature = row => JSON.stringify([row.before, row.after])
  const authored = new Set(changes.filter(row => !row.runtime).map(signature))
  return { rows: changes.filter(row => !row.file.startsWith('data/') || !authored.has(signature(row))), unavailable, compared }
}

export function guard(baseDir, worldDir, out, generated, generatedBase, builds = {}) {
  const base = realpathSync(baseDir)
  const world = realpathSync(worldDir)
  const output = outputDirectory(out, [base, world])
  const previous = inventory(base)
  const current = inventory(world)
  // The plugin can run the two builders in separately confined children.
  const from = generatedBase ? { ...generationDiff(base, generatedBase, previous), runs: builds.base ?? [] } : regenerate(base, previous)
  const to = generated ? { ...generationDiff(world, generated, current), runs: builds.world ?? [] } : regenerate(world, current, from.parts)
  const differences = to.differences.filter(({ file }) => {
    const inherited = from.signatures.get(file)
    if (!inherited) return true
    // If the rebuilt data now agrees in full, formatting left in a previously
    // divergent artifact cannot introduce a new content discrepancy.
    return [...to.signatures.get(file)].some(signature => signature !== 'serialization' && !inherited.has(signature))
  })
  const failures = to.runs.filter(run => !run.ok && !from.runs.some(old =>
    !old.ok && old.file === run.file && old.exitCode === run.exitCode && old.timedOut === run.timedOut &&
    old.truncated === run.truncated && old.signal === run.signal && old.stderr === run.stderr && old.stdout === run.stdout))
  const generation = { consistent: !differences.length && !failures.length, differences, failures,
    runs: to.runs, baseline: { differences: from.differences, runs: from.runs } }
  const files = changes(previous, current).map(row => ({
    ...row, outsideLogicScope: /^(?:direction\.md|records|setting|data\/light)(?:\/|$)/i.test(row.file) ||
      (row.file.startsWith('checks/') && row.file !== 'checks/base.mjs' && !row.file.startsWith('checks/kit/')),
  }))
  const { rows: text, unavailable, compared } = textChanges(base, world, files)
  const unpaired = files.filter(row => !compared.has(row.file)).map(row => unavailable.has(row.file)
    ? { ...row, reason: `${unavailable.get(row.file).join('、')}的 JSON 无法解析` } : row)
  const removed = text.filter(row => row.change !== '新增')
  const added = text.filter(row => row.change === '新增')
  const summary = `生成一致性${generation.consistent ? '通过' : '有差异或生成命令失败'} · 改动文件 ${files.length} 个 · 原文变动 ${removed.length} 句 · 新增 ${added.length} 句`
  const textLines = rows => rows.length ? rows.flatMap(row => [
    `- ${row.change} · ${row.file} · ${row.field}`,
    ...(row.before === null ? [] : [`  - 原句 · ${row.before}`]),
    ...(row.after === null ? [] : [`  - 新句 · ${row.after}`]),
  ]) : ['无']
  const markdown = ['# 游戏改动报告', '', summary, '',
    '## 生成一致性', '',
    ...generation.runs.map(run => `- ${run.file} · ${run.exitCode === 0 ? '成功' : `失败（${run.error || run.stderr?.trim() || `退出码 ${run.exitCode}`}）`}`),
    ...(generation.differences.length
      ? ['', '重新生成后与被检查目录逐字节不同的文件', '', ...generation.differences.map(row => `- ${row.change} · ${row.file}`)]
      : ['', '无生成文件差异。']),
    '', '## 删除、改短与改写', '', ...textLines(removed), '', '## 新增原文', '', ...textLines(added),
    '', '## 有改动、未能逐句对比', '', ...(unpaired.length ? unpaired.map(row =>
      `- ${row.change} · ${row.file}${row.reason ? ` · ${row.reason}` : ''}`) : ['无']),
    '', '## 全部改动文件', '', ...files.map(row =>
      `- ${row.change} · ${row.file}${row.outsideLogicScope ? ' · 超出逻辑修改范围' : ''}`), '',
  ].join('\n')
  writeReports(output, 'guard', { base, world, generation, files, text: { changed: removed, added, unpaired } }, markdown)
  return { summary, consistent: generation.consistent }
}

await cli(import.meta.url, async argv => {
  const usage = 'guard.mjs --base <改之前的游戏目录> --world <改之后的游戏目录> [--generated <已重建的副本>]'
  const args = argsFor(argv, { base: 1, world: 1, generated: 1, 'generated-base': 1, 'build-runs': 1 }, 0, 0, usage)
  const base = requireOption(args.base, 'base', usage)
  const world = requireOption(args.world, 'world', usage)
  const output = outputDirectory(process.cwd(), [base, world])
  const runs = args['build-runs'] ? JSON.parse(readFileSync(args['build-runs'], 'utf8')) : undefined
  const result = await withLock(output, '.guard.lock', () => guard(base, world, output, args.generated, args['generated-base'], runs))
  console.log(result.summary)
  console.log('报告已写入 guard.md 和 guard.json。')
  if (!result.consistent) process.exitCode = 1
})
