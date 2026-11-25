// 载入引擎要用的全部资料：世界内容、行为模板、沟通语法、数值、主线、规则。
//
// 文件怎么放：
//   data/world.json           世界内容（可以没有）
//   data/world/*.json         世界内容，按文件名排序，后面的覆盖前面的
//   behaviors/base.json       行为模板的基础
//   behaviors/*.json          行为模板的补充，按文件名排序，合并进 base（traits/actions/submenus 合并，encounters 按对象合并）
//   grammar/base.json         沟通语法
//   numbers/base.json         数值
//   story/base.json           主线
//   rules/index.mjs           规则入口（导出 { rules } 或数组或默认导出）。没有就扫 rules/*.json
//
// 世界内容的形状见 data/world/ 里的示例和引擎给 a3 的约定：
//   { start, names, player, locations, characters, items }

import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..')

// 括号配不配平（跳过字符串里的括号）。用来分辨“文件正在被写”和“文件真的写错了”：
// 前者等几秒就好，后者得改文件——报错要给的是这个区别，不是一句 JSON 语法。
function looksCutShort(text) {
  let depth = 0
  let inString = false
  let escaped = false
  for (const char of text) {
    if (inString) {
      if (escaped) escaped = false
      else if (char === '\\') escaped = true
      else if (char === '"') inString = false
      continue
    }
    if (char === '"') inString = true
    else if (char === '{' || char === '[') depth += 1
    else if (char === '}' || char === ']') depth -= 1
  }
  return depth !== 0
}

const readJson = path => {
  let text = readFileSync(path, 'utf8')
  // **正在被写的文件，读到的不是“世界坏了”。** 生成器（`tools/gen-*.mjs`）是直接覆盖
  // `rules/characters.json`（850 KB）的，写的那几毫秒里任何人读都会拿到半截 JSON——
  // 2026-11-24 这一轮全队因此一起 exit 2 过两次。文件变过就立刻再读一次（不睡、不等），
  // 内容没变就说明是**真的写坏了**，不再重试、直接报下面那句。
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      return JSON.parse(text)
    } catch (error) {
      const again = readFileSync(path, 'utf8')
      if (again === text) return failJson(path, text, error)
      text = again
      if (attempt === 2) return failJson(path, text, error)
    }
  }
  return failJson(path, text, new Error('读不动'))
}

function failJson(path, text, error) {
  // 报错里原来没有文件名，看的人不知道等谁写完。生成器是用 writeFileSync 直接覆盖大文件的
  // （rules/characters.json 已经 850 KB），读的人会落在写了一半的中间状态——
  // 那一刻**所有人的检查都 exit 2“检查自己坏了”**，而真正的信息只是“晚几秒再跑”。
  const short = path.startsWith(ROOT) ? path.slice(ROOT.length + 1) : path
  throw new Error(`${short} 读不进来（${error.message}）`
    + (looksCutShort(text) ? '——括号没有配平：要么有人正在写它（等写完再跑），要么它真的写坏了（那就得改文件）。' : ''))
}

const jsonFiles = dir => (existsSync(dir)
  ? readdirSync(dir).filter(file => file.endsWith('.json')).sort().map(file => join(dir, file))
  : [])

function emptyBehaviors() {
  return { traits: {}, actions: {}, submenus: {}, encounters: {} }
}

function mergeBehaviors(into, next) {
  for (const key of ['traits', 'actions', 'submenus']) {
    Object.assign(into[key], next[key] ?? {})
  }
  const encounters = { ...(next.encounters ?? {}), ...(next.encounters_example ?? {}) }
  for (const [id, list] of Object.entries(encounters)) {
    if (!Array.isArray(list)) continue
    into.encounters[id] = list
  }
  return into
}

function loadBehaviors() {
  const all = emptyBehaviors()
  const base = join(ROOT, 'behaviors/base.json')
  if (existsSync(base)) mergeBehaviors(all, readJson(base))
  const more = jsonFiles(join(ROOT, 'behaviors')).filter(path => path !== base)
  for (const path of more) mergeBehaviors(all, readJson(path))
  return all
}

function emptyWorld() {
  return { start: null, names: {}, player: {}, locations: {}, characters: {}, items: {}, facts: [] }
}

function mergeWorld(into, next) {
  if (typeof next.start === 'string' && next.start) into.start = next.start
  for (const key of ['names', 'player']) Object.assign(into[key], next[key] ?? {})
  for (const key of ['locations', 'characters', 'items']) Object.assign(into[key], next[key] ?? {})
  if (Array.isArray(next.facts)) into.facts.push(...next.facts)
  // 不认识的键原样留着（intro 开场白、intro_note 这类），引擎要用的时候直接取。
  for (const [key, value] of Object.entries(next)) {
    if (!(key in into)) into[key] = value
  }
  return into
}

function loadWorld() {
  const world = emptyWorld()
  const single = join(ROOT, 'data/world.json')
  if (existsSync(single)) mergeWorld(world, readJson(single))
  for (const path of jsonFiles(join(ROOT, 'data/world'))) mergeWorld(world, readJson(path))
  return world
}

async function loadRules() {
  const index = join(ROOT, 'rules/index.mjs')
  if (existsSync(index)) {
    const module = await import(pathToFileURL(index).href)
    const rules = module.rules ?? module.default ?? module
    if (Array.isArray(rules)) return { rules, from: 'rules/index.mjs' }
  }
  const rules = []
  for (const path of jsonFiles(join(ROOT, 'rules'))) {
    if (path.endsWith('base.json')) continue
    const loaded = readJson(path)
    if (Array.isArray(loaded)) rules.push(...loaded)
    else if (Array.isArray(loaded.rules)) rules.push(...loaded.rules)
  }
  return { rules, from: 'rules/*.json' }
}

export async function loadAll() {
  return {
    root: ROOT,
    grammar: readJson(join(ROOT, 'grammar/base.json')),
    numbers: readJson(join(ROOT, 'numbers/base.json')),
    story: readJson(join(ROOT, 'story/base.json')),
    data: loadWorld(),
    behaviors: loadBehaviors(),
    ...(await loadRules()),
  }
}
