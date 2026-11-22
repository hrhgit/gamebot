// 在临时副本重新生成世界，报告文件范围与玩家可见文字的改动。
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { cpSync, existsSync, mkdtempSync, readFileSync, readdirSync, realpathSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, relative, sep } from 'node:path'
import { argsFor, cli, localFile, outputDirectory, requireOption, withLock, writeReports } from './files.mjs'

const commands = ['content/build.mjs', 'build/bundle.mjs']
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

function regenerate(world, original) {
  const temporary = mkdtempSync(join(tmpdir(), 'bench-guard-'))
  const copy = join(temporary, 'world')
  try {
    cpSync(world, copy, { recursive: true })
    // 先移除生成目录的现有内容，旧产物不能参加本次打包。
    const generated = localFile(copy, 'data/world')
    if (existsSync(generated)) rmSync(generated, { recursive: true, force: true })
    rmSync(localFile(copy, 'web/world-data.js'), { force: true })
    const runs = []
    for (const file of commands) {
      const run = spawnSync(process.execPath, [file], { cwd: copy, encoding: 'utf8', timeout: 60000,
        maxBuffer: 4 * 1024 * 1024, windowsHide: true })
      runs.push({ file, exitCode: run.status, stdout: run.stdout?.split(copy).join('<临时世界>'),
        stderr: run.stderr?.split(copy).join('<临时世界>'), error: run.error?.message, signal: run.signal })
      if (run.status !== 0) break
    }
    const differences = changes(original, inventory(copy))
    return { consistent: runs.length === commands.length && runs.every(run => run.exitCode === 0) && !differences.length,
      runs, differences }
  } finally {
    // 临时根由本次 mkdtemp 创建，递归删除前核对实际路径。
    const root = realpathSync(tmpdir())
    const actual = realpathSync(temporary)
    const leaf = relative(root, actual)
    if (leaf.startsWith('bench-guard-') && !leaf.includes(sep)) rmSync(actual, { recursive: true, force: true })
  }
}

function prose(file, json) {
  const result = new Map()
  const names = ['content/names.json', 'content/night_descs.json'].includes(file)
  function visit(value, path, visible) {
    if (typeof value === 'string') {
      if (visible && !/^\$\w+(?:\.\w+)*$/.test(value.trim()) && value.trim()) result.set(path, value)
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

// 也记录这些目录中直接写在 JavaScript 字段里的中文文案，包括模板的原文。
function sourceProse(source, runtime) {
  const result = new Map()
  const indexes = new Map()
  const field = new RegExp(`\\b(${[...fields].join('|')})\\s*:\\s*([^\\n]+)`, 'g')
  let scope = '模块'
  for (const line of source.replace(/\/\*[\s\S]*?\*\//g, '').split(/\r?\n/)) {
    if (/^\s*\/\//.test(line)) continue
    scope = /^(?:export\s+)?(?:async\s+)?function\s+(\w+)/.exec(line)?.[1] ??
      /^ {2}(\w+)\([^)]*\)\s*\{$/.exec(line)?.[1] ?? scope
    const fieldsOnLine = [...line.matchAll(field)]
    if (runtime && !fieldsOnLine.length && /\breturn\b|\blines\.push\(|\bconst lines\s*=/.test(line) &&
        !/\bthrow\b|\bconsole\./.test(line)) {
      fieldsOnLine.push([null, '反馈', line])
    }
    for (const match of fieldsOnLine) {
      const literals = (match[2].match(/\x60(?:\\.|[^\x60\\])*\x60|'(?:\\.|[^'\\])*'|"(?:\\.|[^"\\])*"/g) ?? [])
        .filter(text => /\p{Script=Han}/u.test(text))
      if (!literals.length) continue
      const key = `${scope}.${match[1]}`
      const index = (indexes.get(key) ?? 0) + 1
      indexes.set(key, index)
      result.set(`${key}[${index}]`, literals.map(text => text.slice(1, -1)).join(' '))
    }
  }
  return result
}

function sentences(text = '') {
  return (text.match(/[^。！？!?…\n]*(?:[。！？!?…]+[」』”’）】]*|(?=\n|$))/gu) ?? [])
    .map(line => line.trim()).filter(Boolean)
}

export function sentenceChanges(before, after) {
  const a = sentences(before)
  const b = sentences(after)
  // 保留相同句子做锚点。锚点间按原顺序对照变更，再列剩余增删。
  const table = Array.from({ length: a.length + 1 }, () => new Uint32Array(b.length + 1))
  for (let i = a.length - 1; i >= 0; i--) for (let j = b.length - 1; j >= 0; j--) {
    table[i][j] = a[i] === b[j] ? 1 + table[i + 1][j + 1] : Math.max(table[i + 1][j], table[i][j + 1])
  }
  const result = []
  let oldStart = 0
  let newStart = 0
  function flush(i, j) {
    const removed = a.slice(oldStart, i)
    const added = b.slice(newStart, j)
    const length = Math.max(removed.length, added.length)
    for (let index = 0; index < length; index++) {
      const old = removed[index]
      const next = added[index]
      const change = old === undefined ? '新增' : next === undefined ? '删除'
        : [...next].length < [...old].length ? '改短' : '改写'
      result.push({ change, before: old ?? null, after: next ?? null })
    }
  }
  let i = 0
  let j = 0
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) {
      flush(i++, j++)
      oldStart = i
      newStart = j
    } else if (table[i + 1][j] >= table[i][j + 1]) i++
    else j++
  }
  flush(a.length, b.length)
  return result
}

function textChanges(base, world, files) {
  const unavailable = new Map()
  const changes = files.flatMap(({ file, change }) => {
    const authored = roots.has(file.split('/')[0]) && file !== 'content/voice_examples.json'
    const runtime = /^data\/world(?:\/.*)?\.json$|^engine\/(?:game|model|render)\.mjs$/.test(file)
    if ((!authored && !runtime) || !/\.(?:json|m?js)$/.test(file)) return []
    const read = (root, version) => {
      const text = readFileSync(join(root, file), 'utf8')
      if (!file.endsWith('.json')) return sourceProse(text, runtime)
      let data
      try { data = JSON.parse(text) } catch {
        const versions = unavailable.get(file) ?? []
        unavailable.set(file, [...versions, version])
        return undefined
      }
      return prose(file, data)
    }
    const before = change === '新增' ? new Map() : read(base, '原版')
    const after = change === '删除' ? new Map() : read(world, '修改版')
    if (!before || !after) return []
    return [...new Set([...before.keys(), ...after.keys()])].flatMap(field =>
      before.get(field) === after.get(field) ? [] : sentenceChanges(before.get(field), after.get(field))
        .map(row => ({ file, field, ...row, runtime })))
  })
  const signature = row => JSON.stringify([row.before, row.after])
  const authored = new Set(changes.filter(row => !row.runtime).map(signature))
  return { rows: changes.filter(row => !row.file.startsWith('data/') || !authored.has(signature(row))), unavailable }
}

export function guard(baseDir, worldDir, out, generated) {
  const base = realpathSync(baseDir)
  const world = realpathSync(worldDir)
  const output = outputDirectory(out, [base, world])
  const previous = inventory(base)
  const current = inventory(world)
  // The plugin can run the two builders in separately confined children.
  const generation = generated ? { runs: [], differences: changes(current, inventory(generated)) } : regenerate(world, current)
  if (generated) generation.consistent = generation.differences.length === 0
  const files = changes(previous, current).map(row => ({
    ...row, outsideLogicScope: row.file.startsWith('checks/') && row.file !== 'checks/base.mjs' &&
      !row.file.startsWith('checks/kit/'),
  }))
  const { rows: text, unavailable } = textChanges(base, world, files)
  const compared = new Set(text.map(row => row.file))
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
  const args = argsFor(argv, { base: 1, world: 1, generated: 1 }, 0, 0, usage)
  const base = requireOption(args.base, 'base', usage)
  const world = requireOption(args.world, 'world', usage)
  const output = outputDirectory(process.cwd(), [base, world])
  const result = await withLock(output, '.guard.lock', () => guard(base, world, output, args.generated))
  console.log(result.summary)
  console.log('报告已写入 guard.md 和 guard.json。')
  if (!result.consistent) process.exitCode = 1
})
