/*
 * 用公开 content 清单核对可见条件、读写链、菜单后果和主要人物的定时推进。
 */
import { conditionReads, contentAccess, effectWrite, matchesAccess as matches, testCondition } from '../../content/model.mjs'
import { outlineGraph } from './outlines.mjs'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { isDeepStrictEqual } from 'node:util'

const list = (value, label) => {
  if (!Array.isArray(value)) throw new Error(`${label} 应该是数组`)
  return value
}
const named = value => typeof value === 'string' && value.trim() !== ''
const show = row => `${row.file ?? '未知文件'} · ${row.label ?? row.id}`
const customResults = values => Object.fromEntries(Object.entries(values ?? {}).filter(([, value]) => typeof value === 'boolean')
  .map(([id, value]) => [id, () => value]))
const conditions = row => row.shown_when === undefined ? [] : [row.shown_when]
const customIds = condition => Array.isArray(condition) ? condition.flatMap(customIds)
  : !condition ? [] : condition.custom !== undefined ? [condition.custom]
    : customIds(condition.and ?? condition.or ?? condition.not)
// An explicit write by the player can make a declared heard response impossible on every result.
function contradicted(condition, facts, expected = true) {
  const all = Array.isArray(condition) ? condition : condition?.and
  if (all) return expected ? all.some(row => contradicted(row, facts)) : all.every(row => contradicted(row, facts, false))
  if (condition?.or) return expected ? condition.or.every(row => contradicted(row, facts)) : condition.or.some(row => contradicted(row, facts, false))
  if (condition?.not) return contradicted(condition.not, facts, !expected)
  if (typeof condition?.fact !== 'string' || /[($]/.test(condition.fact)) return false
  const key = effectWrite({ now: condition.fact })
  const positive = !/^\s*not\s+/.test(condition.fact)
  return facts.has(key) && (facts.get(key) === positive) !== expected
}

const compatible = (a, b) => matches(a, b) || matches(b, a)
const patternKey = key => /\*|\$[\p{L}_]/u.test(key)
function lookup(index) {
  const patterns = [...index].filter(([key]) => patternKey(key))
  return key => patternKey(key)
    ? [...index].flatMap(([candidate, rows]) => compatible(key, candidate) ? rows : [])
    : [...(index.get(key) ?? []), ...patterns.flatMap(([candidate, rows]) => matches(candidate, key) ? rows : [])]
}

export function auditContent(data, problem, world) {
  if (data?.version !== 1) throw new Error('content 回答需要 version: 1')
  const menus = new Map(), rules = new Map(), events = new Map()
  const names = list(data.names, 'names')
  if (names.some(row => !named(row?.id) || !named(row.label)) || new Set(names.map(row => row.id)).size !== names.length)
    throw new Error('names 须提供唯一 id 和非空 label')
  const characters = list(data.characters, 'characters')
  const reads = [], writers = new Map(), sources = new Map(), unmarked = []
  const byBlock = new Map()
  const location = (row, container = row) => ({
    id: row.id, label: row.label ?? row.id, file: row.file ?? container.file, owner: row.owner ?? container.owner,
    block: row.block ?? container.block,
  })
  function noteBlock(id, readKeys, writeKeys) {
    if (!id) return
    if (!byBlock.has(id)) byBlock.set(id, { reads: new Set(), writes: new Set() })
    const use = byBlock.get(id)
    for (const key of readKeys) use.reads.add(key)
    for (const key of writeKeys) use.writes.add(key)
  }

  function inspect(row, source, kind) {
    if (![source.id, source.file, source.owner].every(named)) throw new Error('内容缺少 id、file 或 owner')
    const visit = key => {
      const entry = { ...source, condition: key }
      unmarked.push(entry)
      problem('content', `${show(source)} 的函数条件 ${key} 没有声明 reads`)
    }
    let access
    try { access = contentAccess(row, visit) }
    catch (error) { throw new Error(`${source.file} · ${source.id}：${error.message}`, { cause: error }) }
    const { reads: used, writes, required, sources: supplied } = access
    for (const key of writes) {
      if (!writers.has(key)) writers.set(key, [])
      writers.get(key).push(source)
    }
    for (const key of supplied) {
      if (!sources.has(key)) sources.set(key, [])
      sources.get(key).push(source)
    }
    for (const key of used) reads.push({ key, row, kind, source, required: required.includes(key) })
    noteBlock(source.block, used, writes)
    return writes
  }

  function group(menu, options, source) {
    if (menus.has(menu)) throw new Error(`菜单编号重复：${menu}`)
    menus.set(menu, { source, options })
    const ids = new Set()
    for (const option of list(options, menu)) {
      if (!named(option?.id) || !named(option.label) || ids.has(option.id)) throw new Error(`菜单 ${menu} 的选项编号或标签无效`)
      ids.add(option.id)
      const here = location(option, source)
      const { options: children, outcomes, ...base } = option
      inspect(base, here, 'option')
      for (const [id, outcome] of Object.entries(outcomes ?? {}))
        inspect(outcome, { ...here, label: `${here.label} / ${id}` }, 'option')
      if (children !== undefined) {
        if (!named(option.menu)) throw new Error(`子菜单 ${option.id} 需要 menu 编号`)
        group(option.menu, children, here)
      }
    }
  }
  for (const row of list(data.menus, 'menus')) {
    if (![row?.id, row.file, row.owner].every(named)) throw new Error('菜单缺少 id、file 或 owner')
    group(row.id, row.options, row)
  }
  for (const [collection, key] of [[rules, 'rules'], [events, 'events']]) {
    for (const row of list(data[key], key)) {
      if (!row || collection.has(row.id)) throw new Error(`${key} 的 id 重复或无效`)
      collection.set(row.id, row)
      inspect(row, location(row), key === 'rules' ? 'rule' : 'event')
    }
  }
  for (const reader of data.readers ?? []) {
    if (![reader?.id, reader.file, reader.owner].every(named) || !Array.isArray(reader.reads) || !reader.reads.every(named))
      throw new Error('readers 需要 id、file、owner 和 reads')
    const kind = reader.kind === 'navigation' ? 'navigation' : 'engine'
    for (const key of reader.reads) reads.push({ key, row: reader, kind, source: location(reader), required: true })
    noteBlock(reader.block, reader.reads, [])
  }
  const byRead = new Map()
  for (const row of reads) {
    if (!byRead.has(row.key)) byRead.set(row.key, [])
    byRead.get(row.key).push(row)
  }
  const getReaders = lookup(byRead), getWriters = lookup(writers)
  const getSources = lookup(sources)
  for (const block of data.blocks ?? []) for (const ending of block.closures ?? []) {
    const key = effectWrite({ now: ending.fact })
    if (!getSources(key).some(source => source.block === block.id)) {
      problem('outlines', `支线 ${block.id} 的收场 ${ending.id} 没有写入者`)
    }
  }
  const used = key => getReaders(key).some(reader => reader.kind !== 'event' ||
      writers.get(key)?.some(source => source.id !== reader.source.id || source.file !== reader.source.file))
  const intrinsic = key => key === 'stage' || key === 'ending'
  const live = key => intrinsic(key) || used(key)
  const unused = [...writers].filter(([key]) => !live(key)).map(([key, sources]) => ({ key, sources }))
  const groups = Object.fromEntries([...new Set(unused.flatMap(row => row.sources.map(source => source.owner)))].sort()
    .map(owner => [owner, unused.flatMap(row => {
      const sources = row.sources.filter(source => source.owner === owner)
      return sources.length ? [{ key: row.key, sources }] : []
    })]))
  const initial = list(data.initial ?? [], 'initial')
  if (!initial.every(named)) throw new Error('initial 需要读写键')
  const hasInitial = key => initial.some(value => compatible(value, key)) || intrinsic(key)
  const submittedFile = world && join(world, 'records', 'branch-blocks.json')
  const submitted = new Set(submittedFile && existsSync(submittedFile) ? JSON.parse(readFileSync(submittedFile, 'utf8')) : [])
  const missing = []
  const dependencies = [...new Set([...reads.map(row => row.key), ...writers.keys()])].sort().map(key => {
    const inputs = getReaders(key)
    const outputs = getWriters(key)
    const exists = hasInitial(key)
    const needsSource = byRead.get(key)?.filter(row => row.required) ?? []
    if (needsSource.length && !getSources(key).length && !exists) {
      const locations = [...new Set(needsSource.map(row => show(row.source)))]
      const text = `读了但没有写入：${key}（${locations.join('、')}）`
      missing.push(text)
      if (needsSource.some(row => submitted.has(row.source.block))) problem('content', text)
    }
    return { key, initial: exists, readers: [...new Set(inputs.flatMap(row => row.source.block ? [row.source.block] : []))].sort(),
      writers: [...new Set(outputs.flatMap(row => row.block ? [row.block] : []))].sort(),
      read: inputs.length > 0, written: outputs.length > 0, missing: needsSource.length > 0 && !getSources(key).length && !exists }
  })
  const declaredBlocks = list(data.blocks ?? [], 'blocks').concat(characters.filter(row =>
    named(row?.id) && !data.blocks?.some(block => block?.id === row.id)).map(row => ({ id: row.id, kind: 'character' })))
  const graph = world && outlineGraph(world, declaredBlocks, byBlock, dependencies, problem)
  function hasEffect(option, visited = new Set()) {
    const keys = contentAccess(option).writes
    if (keys.some(live) || (option.triggers ?? []).some(id => {
      const rule = rules.get(id)
      if (!rule) { problem('content', `选项 ${option.id} 引用了不存在的规则 ${id}`); return false }
      return contentAccess(rule).writes.some(live)
    })) return true
    if (!option.menu || visited.has(option.menu)) return false
    const children = menus.get(option.menu)?.options ?? []
    const next = new Set(visited).add(option.menu)
    return children.some(child => hasEffect(child, next))
  }

  for (const [menu, { options }] of menus) for (const option of options) {
    if (!option.triggers?.length) continue
    const branches = Object.values(option.outcomes ?? {})
    const factsWritten = (branches.length ? branches : [{}]).map(result => {
      const effects = [...(option.changes ?? []), ...(result.changes ?? [])]
      return new Map(effects.filter(row => typeof row.now === 'string').map(row => [effectWrite(row), !/^\s*not\s+/.test(row.now)]))
    })
    for (const id of option.triggers) {
      const rule = rules.get(id)
      if (rule?.when?.heard && factsWritten.every(facts => facts.size && contradicted(rule.if, facts))) {
        problem('content', menu + ' 的选项 ' + option.id + ' 先改事实，使听见规则 ' + id + ' 的条件始终不成立')
      }
    }
  }

  const checkedMenus = new Set()
  const optionRef = (menu, id) => `${menus.get(menu)?.source.file ?? '未知文件'} · ${menu}/${id}`
  function emptyOptions(menu, options) {
    const empty = options.filter(option => !hasEffect(option))
    if (empty.length < 2) return
    const key = JSON.stringify([menu, empty.map(row => row.id).sort()])
    if (checkedMenus.has(key)) return
    checkedMenus.add(key)
    problem('option_effects', `同屏有多个选项没有被读取的后果：${empty.map(row => `${optionRef(menu, row.id)}「${row.label}」`).join('；')}`)
  }
  for (const [id, { options }] of menus) {
    // Options with no gating can always appear together. Conditional siblings are checked on actual screens.
    emptyOptions(id, options.filter(option => !conditions(option).length && option.needs === undefined && !option.names?.length))
  }

  const seenCharacters = new Set()
  const areas = new Map()
  const storyFile = world && join(world, 'records', 'story.json')
  if (storyFile) {
    try {
      const declared = JSON.parse(readFileSync(storyFile, 'utf8')).characters
      if (!Array.isArray(declared) || !isDeepStrictEqual(declared, characters))
        problem('character_plans', '公开人物清单与 records/story.json 不一致')
    } catch { problem('character_plans', '无法读取 records/story.json 的人物清单') }
  }
  const possible = (condition, positive = true, ownEvent) => {
    if (condition === undefined) return positive
    const all = Array.isArray(condition) ? condition : condition.and
    const any = condition.or
    if (all) {
      if (!positive) return all.some(row => possible(row, false, ownEvent))
      const values = all.map(row => JSON.stringify(row))
      return all.every(row => possible(row, true, ownEvent) && !(row.not && values.includes(JSON.stringify(row.not))))
    }
    if (any) return positive ? any.some(row => possible(row, true, ownEvent)) : any.every(row => possible(row, false, ownEvent))
    if (condition.not) return possible(condition.not, !positive, ownEvent)
    const required = conditionReads(condition, undefined, true, positive)
    return required.every(key => hasInitial(key) || getSources(key).some(source => source.id !== ownEvent?.id || source.file !== ownEvent?.file))
  }
  for (const row of characters) {
    if (![row?.id, row.region, row.owner, row.goal].every(named) || !Array.isArray(row.plans) || !row.plans.length
      || !row.plans.every(named) || !Array.isArray(row.knows) || !row.knows.every(named)
      || !Array.isArray(row.unknown) || !row.unknown.every(named) || seenCharacters.has(row.id)) {
      problem('character_plans', `主要人物 ${row?.id ?? '缺编号'} 的登记格式不完整或重复`)
      continue
    }
    seenCharacters.add(row.id)
    const area = areas.get(row.region) ?? []
    area.push(row)
    areas.set(row.region, area)
    const scheduled = [...events.values()].filter(event => event.character === row.id && Number.isFinite(event.at) && event.at >= 0)
    const advances = scheduled.some(event => possible(event.if, true, event) &&
      contentAccess(event).writes.some(key => reads.some(reader => reader.row !== event && possible(reader.row.shown_when ?? reader.row.if) &&
        (reader.kind === 'option' || reader.kind === 'navigation' || (reader.kind === 'rule' && named(reader.row.who) && reader.row.who !== row.id))
        && matches(reader.key, key))))
    if (!advances) {
      const reason = scheduled.length
        ? '已登记定时事件，但检查未找到可触发且写入会被选项、导航条件或其他角色规则读取的事件'
        : '未登记以此人物为 character 且 at 有效的定时事件'
      problem('character_plans', `${row.owner} · ${row.id} ${reason}`)
    }
  }
  for (const [area, rows] of areas) {
    if (rows.length > 5 && rows.some(row => !named(row.reason)))
      problem('character_plans', `${area} 登记了 ${rows.length} 位主要人物，超出五位须说明理由`)
  }
  if (!characters.length) problem('character_plans', '未登记主要人物')
  const diagnosed = new Set()
  function warn(name, text) {
    const key = `${name}|${text}`
    if (!diagnosed.has(key)) { diagnosed.add(key); problem(name, text) }
  }
  return {
    counts: { written: writers.size, readAndWritten: [...writers.keys()].filter(used).length,
      intrinsic: [...writers.keys()].filter(key => intrinsic(key) && !used(key)).length, unread: unused.length },
    groups, unmarked, missing, graph, characters: characters.length, menus: menus.size, optionRef,
    changed(answer) {
      return Array.isArray(answer.audit?.changes) ? answer.audit.changes.some(effect => live(effectWrite(effect))) : answer.changes.length > 0
    },
    signature(answer) {
      if (!Array.isArray(answer.audit?.changes)) return
      try {
        return JSON.stringify([answer.audit.changes.filter(effect => live(effectWrite(effect)))
          .map(effect => JSON.stringify(Object.entries(effect).sort())).sort(), answer.replies ?? [], answer.voices ?? []])
      } catch (error) {
        warn('content', `choose 的 audit.changes 格式有误：${error.message}`)
      }
    },
    sample(answer) {
      const audit = answer.audit
      const options = menus.get(audit?.menu)?.options
      if (answer.mode !== 'menu') return
      if (!options || !audit.view || typeof audit.view !== 'object') {
        warn('option_visibility', 'choices 的菜单回答缺少有效的 audit.menu 或 audit.view')
        return
      }
      const declared = new Map(options.map(row => [row.id, row]))
      const visible = []
      const shown = new Set(answer.choices.map(choice => choice.id))
      const known = customResults(audit.custom)
      const evaluate = (condition, id) => {
        const absent = customIds(condition).filter(key => !Object.hasOwn(known, key))
        if (absent.length) {
          warn('option_visibility', `菜单 ${audit.menu} 的 ${id} 缺少函数条件结果 ${absent.join('、')}`)
          return undefined
        }
        return testCondition(condition, audit.view, known)
      }
      for (const row of options) {
        if (!shown.has(row.id) && row.needs !== undefined && evaluate(row.shown_when, row.id) === true &&
            evaluate(row.needs, row.id) === false) {
          warn('option_visibility', `菜单 ${audit.menu} 须显示不可选的 ${row.id} 并说明原因`)
        }
      }
      for (const choice of answer.choices.filter(row => row.kind === 'pick')) {
        const row = declared.get(choice.id)
        if (!row) { warn('option_visibility', `菜单 ${audit.menu} 出现未登记选项 ${choice.id}`); continue }
        if (!choice.disabled) visible.push(row)
        if (evaluate(row.shown_when, choice.id) === false)
          warn('option_visibility', `菜单 ${audit.menu} 显示了条件不满足的选项 ${choice.id}`)
        const eligible = evaluate(row.needs, choice.id)
        if (eligible === false && (!choice.disabled || !named(choice.reason)))
          warn('option_visibility', `菜单 ${audit.menu} 的 ${choice.id} 应不可选并写明差什么`)
        if (eligible === true && row.needs !== undefined && choice.disabled)
          warn('option_visibility', `菜单 ${audit.menu} 的 ${choice.id} 已满足 needs 却不可选`)
        for (const id of new Set([...(row.names ?? []), ...names.filter(name => choice.label.includes(name.label)).map(name => name.id)])) {
          if (!testCondition({ knows: id, kind: 'name' }, audit.view))
            warn('option_visibility', `菜单 ${audit.menu} 的选项 ${choice.id} 泄露了玩家没听过的名字 ${id}`)
        }
      }
      emptyOptions(audit.menu, visible)
    },
  }
}
