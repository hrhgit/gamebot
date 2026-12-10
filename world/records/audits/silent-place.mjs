/*
 * 扫「只有看、没有人能开口」的地点。
 *
 * 由来（a9，2026-11-28）：原本「不加新人物」是防扩张的。但凡一个**已经存在**的地方
 * 只有「看」、没有一个人能开口，就允许配**一个人**：一个实体、一张菜单、一条定时事件，登记齐。
 * 反例仍不许：为新故事新开一片地方、再往那片里配三五个人。
 *
 * 判据：该地点有菜单，但菜单里所有选项的后果都只有 learn（或没有后果），
 * **并且**该地点没有任何 char 实体。
 *
 * 用法：
 *   node records/audits/silent-place.mjs          列出结果
 *   node records/audits/silent-place.mjs --json
 *
 * 已知的一类假阳性（a3 实测）：**有人会自己走过来**。
 * 沿河·南头本身没有任何 char 实体，但 a15 给老耿加了两条定时事件
 * （第 24 拍起每 48 拍走到南头、第 32 拍走回旧营），玩家撞见时屏上就从
 * go:char:lao_geng 变 open:char:lao_geng。静态扫只看「这个实体挂不挂在这儿」，
 * 看不见「有人会走过来」——所以这张表报出来的每一处，都要先问一句：
 * **是不是已经有人按时间走过来？** 问过再判「该补人」还是「本来就该空」。
 */
import { loadWorld } from '../../engine/data.mjs'

const wantJson = process.argv.includes('--json')

export function silentPlaces(world) {
  const rows = []
  for (const place of world.places.values()) {
    const menu = place.menu ? world.menuById.get(place.menu) : null
    const options = menu ? menu.options : []
    const characters = [...world.entities.values()].filter(row => row.at === place.id && row.id.startsWith('char:'))
    const lookOnly = options.length > 0 && options.every(option => {
      const changes = [...(option.changes ?? []), ...Object.values(option.outcomes ?? {}).flatMap(row => row.changes ?? [])]
      if (!changes.length) return true
      return changes.every(change => typeof change.learn === 'string')
    })
    if (!lookOnly || characters.length) continue
    rows.push({ id: place.id, name: place.name, area: place.area, options: options.length, file: place.file })
  }
  return rows
}

const rows = silentPlaces(loadWorld())
if (wantJson) { console.log(JSON.stringify(rows, null, 1)); process.exit(0) }

// a9 的规矩：机器能判的写「问题」并 exit 非零；要人走一遍才能定的写「候选」并 exit 0。
// 这支扫的是「只有看、没有人能开口」——而「该不该有人」机器判不了
// （可能有人会按时间走过来、可能是「经过」的地方、可能是故意留空），所以整张表都是候选。
console.log('扫了 ' + rows.length + ' 处（候选，不是问题）')
console.log('')
console.log('候选（需要人走一遍判断「该补人」还是「本来就该空」）：' + rows.length)
for (const row of rows) console.log('  ' + row.id.padEnd(24) + String(row.name).padEnd(18) + '[' + row.area + ']  选项 ' + row.options + '  ' + (row.file ?? ''))
console.log('')
console.log('按 a9 的口径：这些地方**可能**各配一个人（一个实体、一张菜单、一条定时事件），条件是人必须会自己动、unknown 比 knows 多、大纲两块要齐。')
console.log('但先问三句：① 是不是已经有人按时间走过来（沿河·南头就是这样解决的）？② 这地方的功能是「经过」还是「停留」？③ 是不是有意留空？')
process.exitCode = 0