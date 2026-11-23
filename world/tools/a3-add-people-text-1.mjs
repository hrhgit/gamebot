import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.characters.map(person => [person.id, person]))
const text = {
  'char:ferryman': '绳子在他手里绕了三圈，每一圈都一样大。绳子旧，接上的那一段是新的。',
  'char:smith': '别头发的那根钉子是从马蹄铁上敲下来的，还带着一个弯。',
  'char:innkeeper': '她数铜板的时候手指沾一下舌头，数完再把那块糖塞回口袋。',
  'char:old_priest': '他数念珠不看手，指头过一颗停一下——停的那几颗最亮。',
  'char:child_ti': '鞋尖上补过一块，补丁的线是自己缝的，针脚歪。',
  'char:old_soldier': '木腿的底磨出一块亮，常年点在同一个地方。杯子底下压着一张纸，边角发黄。',
  'char:watchman': '矛杆上缠着布，缠得很紧，布是旧的——柄裂过，怕裂口扎手。',
  'char:bridge_troll': '一只搁在桥栏上，指甲比手掌长，缝里塞着石头渣。',
  'char:queen': '她站得很直，肩膀却略往前，是常年坐着不说话的那种姿势。指根有一圈没晒到的白。',
  'char:steward': '手里那卷纸被捏过很多次，纸边软了。压着它的那只手，指腹有一块磨出来的硬皮。',
  'char:royal_healer': '袖口有一小片药渍是新的，另几片干成了硬壳。他翻东西先伸中指——常年翻纸页的手。',
  'char:captain': '铠甲擦得亮，右肩那一处划痕怎么擦都还在。他站着脚不并，一只脚略朝门外。',
  'char:caravan_master': '三枚铜戒指戴在同一只手上，最外面那枚磨得最薄。说话时他用戒面敲桌面，敲一下停一下。',
  'char:herb_woman': '脖子上那把干草扎得很紧，草梗朝下。筐里的草药按颜色排着，最上面一层是今天新收的。',
  'char:witch': '剥豆子的时候把豆子和荚分成两堆，两堆大小几乎一样。脚边那只碗里已经剥好一半。',
  'char:lake_keeper': '手指缝里全是黑泥，洗不掉的那种。袖口湿过又干了，留下一圈印。',
  'char:kitchen_girl': '虎口斜到手腕有一道旧烫伤。面粉落在上面，白的。',
  'char:king': '被子外那两只手指尖发紫，不是冷。指甲修得很齐——有人替他修过。',
  'char:tax_collector': '簿子的书脊补过一条布，是裁开的旧衣服。每翻一页，手指都在页边上按一下。',
  'char:dog': '缺了一半的那只耳朵上有一道旧口子，长好了。它趴着的那块砖被压得发亮。',
  'char:cathedral_monk': '鞋跟磨到见线，走起来是侧着落地。袖口有一道墨水，从里往外透。',
  'char:city_child': '握着的那只铜扣子被握得发亮。膝盖上那块痂是新掉的，底下还是红的。',
  'char:tavern_boy': '端盘子的时候手腕是平的，一滴汤都不会晃出来。围裙兜里那块布是干净的。',
  'char:stable_hand': '那只不合手的皮手套戴在左边。他摸马脸用的是右手，手套一直空着。',
  'char:hunter': '三张弓挂在身上，最轻的那张在最顺手的位置。他站着的时候膝盖总是弯的。'
}
const touched = []
for (const [id, line] of Object.entries(text)) {
  const person = byId.get(id)
  if (!person) throw new Error('找不到 ' + id)
  person.text = line
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('补了 ' + touched.length + ' 个人的第二眼')
