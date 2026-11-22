// 给共用动作补字：要么写一句通用的（"text"），要么让它显示目标自己的第二层（"show": "$target.text"）。
//
// 为什么现在才做：引擎原来 `show` 展开成空串就停在空，所以"共用动作 + 目标自己的 text"这条路走不通；
// a2 改了取字顺序（show 空 → 判定 text → 东西的描写 → 兜底句）之后，`$target.text` 才能给共用动作用：
// 有 text 的对象显示它，没有的退到兜底句（兜底句带对象名，基础检查要的就是那个名字）。
//
// 插入位置：那个动作对象里 `"meaning"` 那一行之后。字符串级，不重排文件。
import { readFileSync, writeFileSync } from 'node:fs'

const file = 'behaviors/world_props.json'
const patches = {
  // 目标自己的第二层够用，就把观感交给目标
  look_fire: { show: '$target.text' },
  look_under: { show: '$target.text' },
  kneel: { show: '$target.text' },
  touch_stone: { show: '$target.text' },
  stand_by: { show: '$target.text' },
  look_out: { show: '$target.text' },
  // 这些动作的"结果"不是目标长什么样，是一句当场发生的事——写通用句
  light: { text: '你点着了它。火苗先小后大，晃了两下才站稳；离得最近的那一小块地方，忽然都看得清了。' },
  ring_bell: { text: '钟响了一声。声音撞在墙上又回来，回来的比出去的慢半拍；响完之后，耳朵里还剩一点嗡嗡。' },
  touch_bell: { text: '钟口内侧磨得发亮，是一层层手摸出来的。摸到一处凹下去的小坑，像被什么东西砸过。' },
  sit_on: { text: '你坐下去。座面比看上去凉，也比看上去硬；你坐着的时候，它没有动。' },
  touch_arm: { text: '扶手上两处漆磨得最亮，正好是两只手放的位置。' },
  open_window: { text: '窗户推开了。风从缝里灌进来，把离得最近的那一样东西吹得动了一下。' },
  look_sill: { text: '窗台上有灰，灰被擦掉一小块——是有人常把手撑在这儿往外看。' },
  // 国王寝宫那四个动作：review 说"第一次就该看见"，所以第一次就把发现写出来
  peer_face: { text: '你凑近看他的脸。睫毛是湿的，像刚哭过；眼皮下面的眼球在动，很慢，动一下停很久。（他呼出来的气吹到蜡烛上，火苗跟着歪了一下。）' },
  check_pulse: { text: '你伸手试他的脉搏。慢，但稳——一下一下，间隔长得能数。手腕是温的，指头按下去会慢慢弹回来。' },
  call_name: { text: '你低声叫了一声他的名字。房间里没有别人应。（他眼皮底下的眼睛动了一下，像是听见了，又像是没有。）' },
  hold_hand: { text: '你把手放在他手上。他的手比你的温，指尖有一点潮；你握了一会儿，他的手没有动，温度也没有变。' },
}

let text = readFileSync(file, 'utf8')
const done = []
const missed = []
for (const [id, fields] of Object.entries(patches)) {
  const at = text.indexOf(`"${id}": {`)
  if (at < 0) {
    missed.push(id)
    continue
  }
  const meaningAt = text.indexOf('"meaning":', at)
  if (meaningAt < 0) {
    missed.push(`${id}（没有 meaning）`)
    continue
  }
  const meaningEnd = text.indexOf('\n', meaningAt)
  const blockEnd = text.indexOf('\n    },', meaningEnd)
  const block = text.slice(at, blockEnd < 0 ? meaningEnd : blockEnd)
  // 已经有字就不碰：这个脚本会重跑，不能越跑越多。
  if (/"text":|"show":/.test(block)) {
    missed.push(`${id}（已经有字）`)
    continue
  }
  const line = text.slice(meaningAt, meaningEnd)
  const withComma = line.endsWith(',') ? line : line + ','
  const body = Object.entries(fields)
    .map(([key, value]) => `      ${JSON.stringify(key)}: ${JSON.stringify(value)}`)
    .join(',\n')
  text = text.slice(0, meaningAt) + withComma + '\n' + body + ',' + text.slice(meaningEnd)
  done.push(id)
}
JSON.parse(text) // 写回去之前先验一遍，坏了就不写
writeFileSync(file, text, 'utf8')
console.log(`改了 ${done.length} 个动作：${done.join('、')}`)
if (missed.length) console.log(`没找到：${missed.join('、')}`)
