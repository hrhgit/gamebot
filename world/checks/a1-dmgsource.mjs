/*
 * a1 可重复伤害源检查：找出「看起来能反复扣血」的选项，并标出它执行后会不会离开/改变世界。
 *
 * 起因（2026-12-05 晚）：我想给 `ask_luoen_collapse`（要 collapse >= 1，而 collapse 只在 health <= 0 时由
 * engine/simulation.mjs:162 写）找一条重复扣血的路。筛出 5 个「没有 shown_when 的减血选项」，
 * 一度以为它们能无限点。实测三条，全部一次就断：
 *   a2/wade                  失败两次后把人冲到对岸（loc:east_landing），wade 不在菜单里
 *   a30-wolf/fight_the_pack  一次后菜单关闭，重开 wolf_den 菜单换成看/站着/取消，狼没了
 *   a30-wolf/drive_them_off  同上
 *
 * 所以判据是：【没有 shown_when】不等于【可以无限点】—— 要看执行之后那个菜单/那个地方还在不在。
 * 这条检查不判「够不够打死玩家」（那要实走），只判「哪些选项是真正不受条件约束的减血源」。
 *
 * 它守不住的部分写在最后一行：真正的可重复性还是要走一遍。
 */
import { readFileSync, readdirSync } from 'node:fs'

const files = readdirSync('content/parts').filter(x => x.endsWith('.json'))
const rows = []
for (const f of files) {
  let j
  try { j = JSON.parse(readFileSync('content/parts/' + f, 'utf8')) } catch { continue }
  const walk = o => {
    if (Array.isArray(o)) return o.forEach(walk)
    if (!o || typeof o !== 'object') return
    if (Array.isArray(o.options)) for (const x of o.options) {
      if (x.shown_when) continue
      const dmgTiers = Object.entries(x.outcomes ?? {}).filter(([, b]) => (b.changes ?? []).some(c => c.add === 'health' && c.by < 0))
      const direct = (x.changes ?? []).some(c => c.add === 'health' && c.by < 0)
      if (!dmgTiers.length && !direct) continue
      const leaves = !!x.menuAfter || !!x.to || !!x.menu || dmgTiers.some(([, b]) => b.move || b.ending || b.menuAfter)
      rows.push({ where: f + '/' + (o.id ?? '?') + '/' + x.id, leaves, tiers: dmgTiers.map(([k]) => k) })
    }
    for (const v of Object.values(o)) if (v && typeof v === 'object') walk(v)
  }
  walk(j)
}

if (!rows.length) {
  console.log('✗ 一个无条件的减血选项都没扫到（未跑，不算通过）')
  process.exitCode = 1
  throw new Error('未扫到')
}
const clean = rows.filter(r => !r.leaves)
const leaves = rows.filter(r => r.leaves)
console.log('无 shown_when 的减血选项 ' + rows.length + ' 个：')
for (const r of clean) console.log('  · ' + r.where + '（菜单内，档 ' + r.tiers.join('/') + '）—— 但它是否真能反复点，要走一遍')
for (const r of leaves) console.log('  · ' + r.where + '（点完会离开/改世界，档 ' + r.tiers.join('/') + '）')
console.log('【守不住】这一条只判「选项自己受不受条件约束」，判不了「执行后那个菜单/那个地方还在不在」——')
console.log('  而实测：a2/wade 把人冲到对岸、a30-wolf 那三个打完狼就没，都只生效一次。要看这条，得实走。')
console.log('a1 可重复伤害源检查通过（清单已列出）。')
