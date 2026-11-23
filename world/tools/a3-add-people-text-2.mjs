import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.characters.map(person => [person.id, person]))
const text = {
  'char:swamp_frog': '它蹲的那块泥比周围干，是它自己压出来的。脚背上有一道旧伤，像被什么咬过。',
  'char:grave_digger': '铲口是圆的，真的没开刃。腰上挂着一小截麻绳，打了一个结又一个结。',
  'char:iron_monger': '他转的那枚扣子没有孔，转不起来，只能来回推。靴子堆里缺的都是右脚。',
  'char:message_runner': '怀里那个皮筒被焐得发软，蜡封上是两个印。他站住的时候先把两只脚换过来——站不住。',
  'char:fisherman': '补网用的针是骨头磨的。网眼有大有小，大的那几个是新补的。',
  'char:flower_girl': '花是从路边采的，茎的断口不齐。她隔一会儿把最蔫的那枝往下压一压。',
  'char:deserter': '衣服的针脚很大，但每一针都回了线——怕开。袖子短，是别人的衣服改的。',
  'char:minstrel': '琴上有一根弦是接的，打的结很小。他的手指在琴身上敲，敲的是同一段。',
  'char:beggar': '毯子里头那层比外面新，边是剪齐的。碗底那两枚铜板底下还压着一枚。',
  'char:king_courier': '靴子上的白灰只在鞋帮上，鞋底是干净的。斗篷下摆有一处被泥溅过，已经干了。',
  'char:noble': '袖口起的球在手腕内侧，是反复摩出来的。那杯酒端了很久，杯沿没有水痕。',
  'char:maid': '托盘底下垫着一块布，布的角折起过很多次。她走路时脚跟先落地。',
  'char:lost_traveler': '剩下那只鞋的鞋底磨穿了，脚趾从破口里露出来。裤脚上的泥干成了壳。',
  'char:cooper': '手里削的是一片桶塞，已经有形状了。脚边堆着七八个削好的。',
  'char:butcher': '刀背上有一道凹，是砍到骨头留下的。围裙上的血渍一层一层，最深的那块在腰上。',
  'char:border_guard': '旧军服上的肩章被拆掉了，只剩线痕。他坐的那块界碑被磨出一个人形。',
  'char:pilgrim': '他跪的地方有一小块垫子，已经压扁。鞋子脱在旁边，摆得整整齐齐。',
  'char:patient': '孩子那只手垂在外面，手背上有一道抓痕，是她自己抓的。她的袖子被孩子的汗浸湿了一片。',
  'char:waiting_woman': '包袱是打两道结的那种，结在侧面。鞋尖是走路磨的，不是踢的。',
  'char:leaving_man': '油罐里的油快见底了。捆绳是双道，打的是活结，一拉就开。',
  'char:gate_guard': '盔歪是因为带子断了一头，用绳接的。枪靠在墙上，枪尖朝外。'
}
const touched = []
for (const [id, line] of Object.entries(text)) {
  const person = byId.get(id)
  if (!person) throw new Error('找不到 ' + id)
  person.text = line
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
const check = JSON.parse(readFileSync(path, 'utf8'))
console.log('补了 ' + touched.length + ' 个人；现在没有 text 的：' + check.characters.filter(p => !p.text).map(p => p.id).join(', '))
