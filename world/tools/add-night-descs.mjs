// 给"夜里该有话说"的地方补 desc.night（a2 的 records/night-gaps.md）。
// 原则：夜景只写"夜里看得见/听得见什么变了"，不改事实、不提会走的人。
import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const nights = {
  'loc:herb_market': '药市的棚子都收了，地上留着一圈圈压出来的席子印。总有那么一两个摊子底下还亮着一盏小灯——卖药的人夜里也守着。空气里全是煮过的草味，凉的。',
  'loc:barrow_foot': '坡在夜里只剩一道更黑的边。脚底下是碎土和碎瓦，走一步响一下。',
  'loc:barrow_slope': '半坡上没有风，草贴着地。往上看，坡顶的轮廓像有人蹲在那儿，很久没动。',
  'loc:barrow_top': '顶上什么也挡不住风。往下看，柳渡那边只有几点黄光，稀得像快要灭。',
  'loc:barrow_trench': '壕沟里比外面更黑，也更干。沟底有什么东西反了一下光——不是水，是骨头那种白。',
  'loc:barrow_graves': '土堆在夜里数不清。有人在数，声音很轻：一下，停很久，再一下。停的时候你以为他忘了。',
  'loc:barrow_stone': '残碑上的字夜里摸得出来，看不出来。石头是凉的，刻痕里积着一层更凉的露水。',
  'loc:barrow_below': '坡下的低处积着夜里的凉气。有一截东西横在草里，看不清是哪一头朝着你。',
  'loc:barrow_steps': '石阶在夜里是一道一道浅灰，通向官道。缝里的草比白天更红，红到发黑。',
  'loc:pinewood_trail': '兽径夜里只剩脚底下的一条软。两边的树把声音都吞了——你走一步，听见的不是自己的脚步，是别的东西停下来。',
  'loc:pinewood_thicket': '荆丛夜里密得没有缝。有人在这儿待过：压平的草还没回弹，摸上去是温的。',
  'loc:pinewood_camp': '营地在夜里分不清是空地还是林子。火堆早熄了，可那几根柴还是干的——有人走之前盖过。',
}
let n = 0
for (const place of data.places) {
  const night = nights[place.id]
  if (!night) continue
  if (typeof place.desc === 'string') place.desc = { first: place.desc, night }
  else place.desc = { ...place.desc, night }
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`补了 ${n} 处夜景`)
