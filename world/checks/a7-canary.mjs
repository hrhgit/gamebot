/*
 * 留白守卫的 canary 三档自测（a9 定版）：
 *  ① 明显合法（不含关键词）→ 证「不是见谁都报」
 *  ② 差一步合法（离犯规一步）→ 证「认得边界在哪」
 *  ③ 同词不同用（含关键词但正常）→ 证「认的是用法，不是词」——最难，我这表做不到，只列出已知假阳性供人看
 * 结论口径：这张表是**候选器**——它报的每一处都必须人看；它不报也不能当证明。
 */
import { blankHits } from './a7-blank.mjs'

// 用 exit 事件兜底：任何退出路径（含 assert 抛错、未捕获异常）都打这一句（a3 的做法）
process.on('exit', code => {
  if (code !== 0) console.log('✗ 本检查未通过（出口码 ' + code + '）——上面的 ✗ / 报错是真的，别把这一屏读成通过')
})


const probes = [
  // ① 该抓（真犯规的几种写法）
  ['a7-river.json', '那是一只黄鼠狼。', true],
  ['a7-river.json', '它是只貂。', true],
  ['a7-river.json', '订下它的人姓赵。', true],
  ['a7-river.json', '笼子底下那几根黄毛是他自己的。', true],
  ['a7-chapel.json', '总管把那一本拿走了。', true],
  ['a7-chapel.json', '是塞维尔取走的。', true],
  ['a7-south.json', '再往南就是柳渡。', true],
  ['a7-lane.json', '她男人叫德顺。', true],
  // ② 明显合法（不含关键词）
  ['a7-river.json', '那一排三只笼子，最上头那只蒙着布。', false],
  ['a7-river.json', '笼子里那只黄毛的小东西不叫，也不退。', false],
  ['a7-river.json', '笼子先放我这儿，等主家来取。', false],
  ['a7-south.json', '往南的路走出十几步就让雨搅成一片灰。', false],
  ['a7-south.json', '界石上只认得出一个「南」和一道横线。', false],
  ['a7-chapel.json', '钟舌让绳勒在一处，动不了。', false],
  ['a7-chapel.json', '纸边上有半个字、半个印，看不出是什么印。', false],
  ['a7-lane.json', '她把刨子重新包好，抱在怀里走了。', false]
]

// ③ 含关键词但用法正常：这张表做不到分辨，所以只登记「已知假阳性」，供人复核
const knownFalsePositives = [
  ['a7-river.json', '订主没留名，只留了钱。', '「订主」是行话词，不点破是谁'],
]

let wrong = 0
for (const [file, sentence, shouldHit] of probes) {
  const hits = blankHits(file, [sentence])
  const hit = hits.length > 0
  if (hit === shouldHit) console.log((hit ? '抓到  ' : '放过  ') + file + ' | ' + sentence)
  else { wrong++; console.log('✗ 判错 ' + file + ' | ' + sentence + ' | 期望 ' + (shouldHit ? '抓到' : '放过') + '，实际 ' + (hit ? '抓到 ' + hits[0].word : '放过')) }
}
for (const [file, sentence, why] of knownFalsePositives) {
  const hits = blankHits(file, [sentence])
  if (hits.length) console.log('（已知假阳性，须人看）' + file + ' | ' + hits[0].word + ' | ' + why)
  else console.log('（原本以为是假阳性，其实没命中）' + file + ' | ' + sentence)
}
console.log('扫了 ' + probes.length + ' 句（该抓 ' + probes.filter(p => p[2]).length + '、该放过 ' + probes.filter(p => !p[2]).length + '）；判错 ' + wrong)
if (wrong) { process.exitCode = 1; console.log('a7 canary 检查未通过：' + wrong + ' 句判错（见上面 ✗）') }
else console.log('a7 canary 检查通过：' + probes.length + ' 句（该抓 ' + probes.filter(p => p[2]).length + ' · 该放过 ' + probes.filter(p => !p[2]).length + '），判错 0；这张表仍是候选器，命中要人看。')