import { readFileSync, readdirSync } from 'node:fs'

// 扫「block 挂到了别人的块上」——块归属错一层，读写画像就记到别人账上。
// 判据：本文件 owner 与它引用的 block 的 owner 不同 → 报（a9-82：只报，判归属问人）。
//
// 已知约定（a1 2026-11-30 核过，69 处全部正确，一处都不用改）：
//   branch:ferry-oar 是「过河这条线」，不是「a1 这个人的东西」。
//   a1 自己的船/桨/格里姆 11 处 + a2 的浅滩与东岸 2 处 + a3 的车夫与女人 56 处，
//   三个地方都在做「过河」这个动作，共用块是这条线跨三个人的证据，不是漏洞。
const SHARED_BLOCKS = {
  'branch:ferry-oar': ['a1', 'a2', 'a3']
}

// 目录由参数驱动：列文件和读文件**用同一个常量**（a1 踩过：只改了「列哪些」，读还是硬编码 → 扫了副本却读真文件）
const PARTS_DIR = process.argv[2] && !process.argv[2].startsWith('--') ? process.argv[2] : 'content/parts'
const parts = readdirSync(PARTS_DIR).filter(f => f.endsWith('.json'))
const blockOwner = new Map()
const skipped = []

for (const f of parts) {
  let j
  try { j = JSON.parse(readFileSync(PARTS_DIR + '/' + f, 'utf8')) } catch { skipped.push(f); continue }
  for (const b of j.blocks ?? []) blockOwner.set(b.id, b.owner ?? j.owner)
}
if (parts.length - skipped.length === 0) { console.error('✗ 一份分件都没读到（未跑）'); process.exit(1) }

const rows = []
let allowed = 0
for (const f of parts) {
  let j
  try { j = JSON.parse(readFileSync(PARTS_DIR + '/' + f, 'utf8')) } catch { continue }
  const fileOwner = j.owner
  for (const [kind, arr] of [['menu', j.menus], ['event', j.events], ['rule', j.rules], ['entity', j.entities], ['place', j.places], ['way', j.ways]]) {
    for (const x of arr ?? []) {
      if (!x.block) continue
      const owner = blockOwner.get(x.block)
      if (!owner) { rows.push([f, kind + ':' + x.id, x.block, '(块未登记)']); continue }
      if (owner === fileOwner) continue
      const permit = SHARED_BLOCKS[x.block]
      if (permit && permit.includes(fileOwner)) { allowed += 1; continue }
      rows.push([f, kind + ':' + x.id, x.block, owner])
    }
  }
}

console.log('扫了 ' + parts.length + ' 份分件（目录 ' + PARTS_DIR + '）（跳过 ' + skipped.length + ' 份读不了的：' + (skipped.join(',') || '无') + '）')
console.log('约定共用的块：' + allowed + ' 处（' + Object.keys(SHARED_BLOCKS).join('、') + '，已放行）')
console.log('需要人看的：' + rows.length + ' 处')
for (const r of rows) console.log('  ' + r.join(' | '))
if (process.argv.includes('--list')) console.log('（--list 已默认展开；这里不再重复）')
