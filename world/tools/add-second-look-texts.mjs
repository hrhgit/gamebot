// 给东西补「再看一眼才注意到的那件事」（content/items.json 的 text）。
//
// 为什么要脚本：一批 16 件，逐个手改容易改错缩进，也容易碰到别人正在改的条目。
// 做法是字符串级插入：找到 `"id": "item:x"` 那一块里的 `"desc":` 行，在它后面插一行 text，
// 并且只在这一件还没有 text 的时候插。文件不重排、格式不变。
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'content/items.json'
const texts = {
  'item:willow_doll':
    '扎它的柳条是从新枝上折的，断口还是绿的。有人给它换过一回绳——旧的那截还压在底下，松了。',
  'item:scarecrow':
    '它一只袖子比另一只长。长的那只袖口磨破了，里面塞的是新草，硬得扎手——是最近才补的。',
  'item:forge_fire':
    '炉膛里是一层烧红的炭，靠边的已经发白。风箱的皮子裂了一道缝，每次推到底，都从那儿漏出一口气。',
  'item:stall_table':
    '筐子是空的，筐底的泥还是湿的。旁边压着一张纸，角上盖着印，被菜叶子糊住了一半。',
  'item:well_bucket':
    '桶底的铁丝断了一股，剩下两股绞在一起。桶壁上一圈白渍，是提上来的时候一路流下去留下的。',
  'item:village_well':
    '井壁的石头从上往下越来越黑。往下一臂深的地方有块石头被人摸得发亮——那是常年放桶的位置，比别处高出一线。',
  'item:candle':
    '蜡烛烧到一半就掐灭了，芯还是新的。烛身上有指甲掐出来的痕，一掐一道，从上往下数到七。',
  'item:inn_bed':
    '床板上有一道一道的划痕，是一个个数出来的。靠墙那头铺的草被睡塌了，形状正好是一个人侧躺的宽度。',
  'item:bone':
    '骨头一头是断的，断口旧了。上面有一圈牙印，很浅，不是野兽的——人咬过。',
  'item:torch':
    '缠在火把上的布是两层：里面那层烧黑过，外面那层是新的。柄上刻了一道，很浅，像是记数。',
  'item:beggar_bowl':
    '碗底刻的那个字被磨得快没了，只剩最后一笔。碗里两枚铜板，一枚是新的，一枚的边被人剪过。',
  'item:apple':
    '它一侧有一道压痕，是从筐里挤出来的。蒂还是绿的，皮却已经皱了一圈——放了有些天了。',
  'item:queen_cloak':
    '叠法是宫里人的叠法，一角压一角，压得整整齐齐。袖口磨破的那处补过，补的线颜色对不上。',
  'item:window_light':
    '光是从一层薄布后面透出来的，布上有个小小的焦洞。靠窗台那块玻璃有一道裂，从里往外裂的。',
  'item:castle_throne':
    '扶手上两处的漆磨得最厉害——是一个人坐久了、两只手老放在那儿的位置。座面上有一圈浅坑，很久没人坐了。',
  'item:kitchen_pot':
    '锅底糊着一层黑的，是烧干了没刮。锅沿有一处缺口，被磨圆了——用了很多年。',
  'item:chapel_altar':
    '台面正中那一圈最旧，边缘被手磨得发亮；旁边几个新印子偏了，说明点蜡的人换过一边站。脚边落着一根掐断的烛芯。',
  'item:wreck_lantern':
    '灯罩上有手印，印子很小，像是有人两只手捧着它挪过位置。油罐搁在灯下面接漏，罐底已经积了一层，没人倒过。',
  'item:chapel_hatch':
    '浅坑里的布是新的，边上压着两道折痕——原来包着什么，包得很仔细。布底下有一圈灰印，比布小一圈：东西是最近才拿走的，拿的人没把灰擦平。',
  'item:inn_hearth':
    '塘里烧的是劈得齐齐的松柴，柴底下压着一段没烧完的旧梁——那种梁要拆房子才拆得下来。灰被拨到一边、拢成一小堆，是有人每天清的。',
  'item:witch_fire':
    '锅底下的火不是柴烧的：是几块黑的东西，烧起来没有声音，也不塌。锅里的汤面上浮着一层绿，绿都聚在边上，中间是清的。',
}

let text = readFileSync(file, 'utf8')
const added = []
const skipped = []
for (const [id, line] of Object.entries(texts)) {
  const at = text.indexOf(`"id": "${id}",`)
  if (at < 0) {
    skipped.push(`${id}（找不到）`)
    continue
  }
  const descAt = text.indexOf('"desc":', at)
  if (descAt < 0) {
    skipped.push(`${id}（找不到 desc）`)
    continue
  }
  const descEnd = text.indexOf('\n', descAt)
  const blockEnd = text.indexOf('\n    },', descEnd)
  const between = text.slice(at, blockEnd < 0 ? descEnd : blockEnd)
  if (between.includes('"text":')) {
    skipped.push(`${id}（已经有 text）`)
    continue
  }
  const descLine = text.slice(descAt, descEnd)
  const withComma = descLine.endsWith(',') ? descLine : descLine + ','
  // 这一件如果 desc 就是最后一个属性，desc 后面紧跟 `}`：text 行不能带逗号，否则多一个尾逗号。
  const after = text.slice(descEnd + 1).match(/^\s*([}\]])/)
  const lastOne = after?.[1] === '}'
  const indent = '      '
  const insert = `${withComma}\n${indent}"text": ${JSON.stringify(line)}${lastOne ? '' : ','}`
  text = text.slice(0, descAt) + insert + text.slice(descEnd)
  added.push(id)
}
writeFileSync(file, text, 'utf8')
console.log(`补了 ${added.length} 件：${added.join('、')}`)
if (skipped.length) console.log(`跳过 ${skipped.length} 处：${skipped.join('、')}`)
