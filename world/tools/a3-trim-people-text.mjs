import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.characters.map(person => [person.id, person]))
// 读者反馈：破折号后面那句解释、以及"不是…/有人…/怕…"这类结论，把观察变成了答案。
// 只留眼前看得见的东西。
const fixes = {
  'char:old_priest': '他数念珠不看手，指头过一颗停一下。停住的那几颗，珠子最亮。',
  'char:watchman': '矛杆上缠着布，缠得很紧，布是旧的，磨起了毛。',
  'char:grey_wolf': '它呼吸的声音很浅，很匀。你听的时候它停了一下，耳朵转向你这边。',
  'char:royal_healer': '袖口有一小片药渍是新的，另几片干成了硬壳。他翻东西的时候先伸中指。',
  'char:king': '被子外那两只手指尖发紫。指甲修得很齐，边角磨得圆。',
  'char:message_runner': '怀里那个皮筒被焐得发软，蜡封上是两个印。他站住的时候先把两只脚换过来，又换回去。',
  'char:deserter': '衣服的针脚很大，每一针都回了线。袖子短，是别人的衣服改的。',
  'char:leaving_man': '油罐里的油快见底了。捆绳是双道，绳头压在最上面一道底下。',
  'char:queen': '她站得很直，肩膀略往前。手上没有戒指，指根有一圈没晒到的白。',
  'char:noble': '袖口起的球在手腕内侧。那杯酒端了很久，杯沿没有水痕。',
  'char:old_soldier': '木腿的底磨出一块亮，常年点在同一个地方。杯子底下压着一张纸，只露出一个角。',
  'char:patient': '孩子那只手垂在外面，手背上有一道抓痕。她的袖子被孩子的汗浸湿了一片。'
}
const touched = []
for (const [id, line] of Object.entries(fixes)) {
  const person = byId.get(id)
  if (!person) throw new Error('找不到 ' + id)
  person.text = line
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('改了 ' + touched.length + ' 处：' + touched.join(', '))
