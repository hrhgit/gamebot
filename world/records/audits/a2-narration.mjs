import { readFileSync } from "node:fs"
/*
 * 注意：这是「候选器」，不是「证明器」。
 *  - 它报的每一处都必须人看（每处都要复核「它是因为哪个词被报的」）。
 *  - 它不报，不能当证明。
 *  - 已知不覆盖：第三人称的「他想了想」「那块地方早就干了」——我的规则写死了主格是「你」，
 *    这对外是对的（我禁的是「旁白替玩家想」），但它不是「表懂用法」。
 *  - 更大的一条：这六条规则的关键词在真文本里 0 处出现（2026-11-30 实测）。
 *    所以它拦的是「以后写进来的新犯规」，不是「现在里面的旧犯规」——
 *    它现在绿，是因为还没有人写进来，不是因为写进来过又改掉了。
 */
// 用法：node records/audits/a2-narration.mjs <分件...>
// 扫的容器：分件里 menus[].options[] 的 text / label / reason / outcomes[*].text（递归整棵选项对象）。
// 实测：整个分件对象树里的 text / label / reason / saidText 都会被收（含 rules[].then[].text、events[].text）。
// 真正不扫的：world.json 里的 openLabel / goLabel / 地点与实体的 name（那些不在分件里）。
// 覆盖率是逐字段植入犯规实测过的（text / label / reason / outcomes 四项都能报），不是按字数估的。
// 覆盖率按「字段 × 容器」的乘积算（a9/a22）：
//   容器 ① 分件（menus / rules / events / names 全部递归）  ← 本脚本扫
//   容器 ② world.json 里的实体与地点（openLabel / goLabel / name）  ← 本脚本不扫，由 a2-labelscan.mjs 兜
const files = process.argv.slice(2)
const RULES = [
  ["替玩家知道", /你先(就)?知道|你其实(早就)?知道|你早就知道|你已然知道/],
  ["替玩家想要", /你(应该|该|需要|得)去|你打算|你决定/],
  ["替玩家想", /你想了|你明白了|你想明白|你意识到|你猜到/],
  ["说出留白·沃为什么跑", /为什么跑|跑是因为|因为怕|逃出来是因为/],
  ["说出留白·鬼兵名字", /鬼兵(叫|名叫)/],
  ["说出留白·沉船上的人", /沉船上的人(去了|最后)/]
]
const collect = (o, out) => {
  if (Array.isArray(o)) return o.forEach(v => collect(v, out))
  if (!o || typeof o !== "object") return
  for (const [k, v] of Object.entries(o)) {
    if (typeof v === "string" && (k === "text" || k === "label" || k === "reason" || k === "saidText")) out.push(v)
    else collect(v, out)
  }
}
let total = 0, skipped = 0, bad = 0
let filesSeen = 0, filesEmpty = 0
const hits = []
for (const f of files) {
  const src = JSON.parse(readFileSync(f, "utf8"))
  const lines = []
  collect(src, lines)
  filesSeen++
  if (!lines.length) { filesEmpty++; console.log('⚠ 覆盖闸：' + f + ' 一段正文都没读到（文件读了？字段名对得上？）') }
  for (const line of lines) {
    // 剥掉引号里的话（人物说的不算旁白），只剩旁白部分
    const quoted = line.match(/「[^」]*」|“[^”]*”/g) ?? []
    skipped += quoted.length
    const narration = line.replace(/「[^」]*」|“[^”]*”/g, "")
    if (!narration.trim()) continue
    total++
    for (const [name, re] of RULES) {
      const m = narration.match(re)
      if (m) { bad++; hits.push(f + ':' + name); console.log("✗ " + name + " @ " + f + " :: " + m[0] + " | " + line.slice(0, 50)) }
    }
  }
}
// 覆盖闸：真的跑了几个文件、读到几段。0 命中只有在「文件数 > 0 且 行数 > 0」时才算数。
console.log("覆盖闸：读了 " + filesSeen + " 个文件（空文件 " + filesEmpty + " 个），读到正文 " + (total + skipped) + " 段")
console.log("扫了旁白行：" + total + " 行（剥掉台词 " + skipped + " 段），命中 " + bad + " 处（去重：按『文件+规则』算 " + new Set(hits).size + " 项）")
if (!filesSeen || !(total + skipped)) { console.error('✗ 覆盖闸：一个文件/一段正文都没读到，「0 命中」不算数'); process.exitCode = 2 }
console.log("（这是提示不是结论：它只说明『这几行里没有这些词』，不说明『这片没泄漏』）")
// 判词的器不配 exitCode（a9）：它只打提示。误报的守卫挂着红，会教人忽略红。