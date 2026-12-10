import { readFileSync } from 'node:fs'
/*
 * 内容规模闸（2026-12-02，a18 那条「自锚护什么」的补）
 *
 * 三个闸各护一格（都实测过）：
 *   自锚（lineCount）  护「检查文件被截断」
 *   JSON.parse/载入闸   护「内容文件被截断」
 *   规模闸（本器）      护「内容合法、但比原来少」 ← 上面两个都不响的格
 *
 * 实测现场：把 a2-marsh 的 menus 删到只剩 3 个（JSON 仍合法）→ 检查全绿。
 * 判据是**下限**不是精确值：只报「比基线少」，不报「比基线多」（加内容是正常的事）。
 */
const BASE = {
  "a2-barrow.json": {
    "menus": 3,
    "options": 24,
    "rules": 10,
    "events": 2,
    "blocks": 4
  },
  "a2-caravan.json": {
    "menus": 3,
    "options": 26,
    "rules": 12,
    "events": 6,
    "blocks": 5
  },
  "a2-laoke.json": {
    "menus": 1,
    "options": 12,
    "rules": 9,
    "events": 3,
    "blocks": 1
  },
  "a2-letter.json": {
    "menus": 3,
    "options": 15,
    "rules": 7,
    "events": 0,
    "blocks": 1
  },
  "a2-loko.json": {
    "menus": 1,
    "options": 8,
    "rules": 2,
    "events": 1,
    "blocks": 1
  },
  "a2-marsh.json": {
    "menus": 9,
    "options": 49,
    "rules": 9,
    "events": 3,
    "blocks": 11
  },
  "a2-pine.json": {
    "menus": 4,
    "options": 36,
    "rules": 8,
    "events": 2,
    "blocks": 6
  },
  "a2-pit.json": {
    "menus": 3,
    "options": 13,
    "rules": 0,
    "events": 0,
    "blocks": 2
  },
  "a2-se.json": {
    "menus": 1,
    "options": 12,
    "rules": 2,
    "events": 1,
    "blocks": 1
  },
  "a2.json": {
    "menus": 3,
    "options": 20,
    "rules": 18,
    "events": 1,
    "blocks": 4
  }
}
const fields = ['menus', 'options', 'rules', 'events', 'blocks']
let bad = 0, checked = 0
for (const [file, base] of Object.entries(BASE)) {
  let p
  try { p = JSON.parse(readFileSync('content/parts/' + file, 'utf8')) } catch (e) { console.log('✗ ' + file + ' 读不了：' + e.message); bad++; continue }
  checked++
  const now = {
    menus: (p.menus ?? []).length,
    options: (p.menus ?? []).reduce((n, m) => n + (m.options ?? []).length, 0),
    rules: (p.rules ?? []).length,
    events: (p.events ?? []).length,
    blocks: (p.blocks ?? []).length
  }
  for (const k of fields) if (now[k] < base[k]) { console.log('✗ ' + file + ' 的 ' + k + ' 从 ' + base[k] + ' 降到 ' + now[k]); bad++ }
}
if (!checked) { console.log('✗ 分母为零：一个分件都没核对'); process.exitCode = 2 }
else { console.log('本闸覆盖：五个计数的下限；**不覆盖**「内容质量」——只防「合法但少了一半」。')
console.log('核了 ' + checked + ' 个分件 × 5 个计数（下限判定）；规模缩水 ' + bad + ' 处'); process.exitCode = bad ? 1 : 0 }
