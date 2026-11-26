/*
 * 读取作者大纲，形成可查的手写关系和公开内容依赖。
 */
import { lstatSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const named = value => typeof value === 'string' && !!value.trim()
const strings = value => Array.isArray(value) && value.every(named)
const kinds = ['place', 'character', 'branch', 'ending']
const relations = ['属于', '引出', '需要', '相撞', '取代']
export const blockId = value => typeof value === 'string' && /^[a-z][a-z0-9_:-]{0,95}$/.test(value)
export function readOutlines(world) {
  const folder = join(world, 'records', 'outlines')
  const blocks = new Map(), problems = []
  for (const dir of [join(world, 'records'), folder]) {
    const info = lstatSync(dir, { throwIfNoEntry: false })
    if (!info) return { blocks: [], problems }
    if (!info.isDirectory()) return { blocks: [], problems: ['大纲目录须为普通目录'] }
  }
  for (const name of readdirSync(folder).filter(name => /^(?:a\d+|maintainer)\.json$/.test(name)).sort()) {
    const file = join(folder, name)
    const owner = name.slice(0, -5)
    try {
      if (!lstatSync(file).isFile()) throw new Error('需要普通文件')
      const outline = JSON.parse(readFileSync(file, 'utf8'))
      if (!Array.isArray(outline.blocks) || !strings(outline.next) || outline.next.length > 3) throw new Error('需要 blocks 数组和最多三条 next')
      for (const block of outline.blocks) {
        if (!blockId(block?.id) || !kinds.includes(block.kind) || block.owner !== owner || !named(block.title) ||
            ![block.bones?.start, block.bones?.turn, block.progress, block.missing].every(named) ||
            !Array.isArray(block.bones?.ends) || !block.bones.ends.length ||
            !block.bones.ends.every(ending => named(ending?.choice) && named(ending.result)) ||
            !Array.isArray(block.links) || !block.links.every(link => relations.includes(link?.type) && blockId(link.to))) {
          problems.push(`${name} 的块 ${block?.id ?? '缺编号'} 格式有误`)
        } else if (blocks.has(block.id)) problems.push(`大纲块 ${block.id} 重复登记`)
        else blocks.set(block.id, { ...block, relations: block.links, reads: [], writes: [] })
      }
    } catch (error) { problems.push(`大纲 ${name}：${error.message}`) }
  }
  for (const block of blocks.values()) for (const edge of block.relations) {
    if (!blocks.has(edge.to)) problems.push(`${block.id} ${edge.type} 指向不存在的大纲块 ${edge.to}`)
  }
  return { blocks: [...blocks.values()], problems }
}

export function outlineGraph(world, declarations, access, dependencies, problem) {
  const { blocks, problems } = readOutlines(world)
  for (const issue of problems) problem('outlines', issue)
  const declared = new Map()
  for (const row of declarations) {
    if (!blockId(row?.id) || !kinds.includes(row.kind) || declared.has(row.id)) {
      problem('outlines', `公开内容的块编号或类型有误：${row?.id ?? '缺编号'}`)
      continue
    }
    declared.set(row.id, row.kind)
  }
  const known = new Map(blocks.map(row => [row.id, row]))
  for (const row of blocks) {
    if (declared.get(row.id) !== row.kind) problem('outlines', `大纲块 ${row.id} 在内容里找不到同类登记`)
    const use = access.get(row.id)
    if (use) {
      row.reads = [...use.reads].sort()
      row.writes = [...use.writes].sort()
    }
  }
  for (const [id, kind] of declared) if (['character', 'branch'].includes(kind) && !known.has(id)) {
    problem('outlines', `内容里的${kind === 'character' ? '主要人物' : '支线'} ${id} 未登记到大纲`)
  }
  for (const id of access.keys()) if (!declared.has(id)) problem('outlines', `内容引用未声明的块 ${id}`)
  return { blocks, dependencies }
}
