// a9/a18 那格：**判绿要筛三样** —— ① 该在的那句在 ② 不该在的那句不在 ③ exit code。
// ⚠ 本机 sandbox 禁止 spawn（EPERM）—— 所以这个脚本**不自己跑检查**，而是读一份已经抓下来的输出。
// 用法：
//   node checks/a8-relay.mjs *> out.txt
//   node records/audits/a8-verify.mjs out.txt
// **它验的是「那份输出」，而不是「现在的文件」** —— 这一点要记牢（报告是快照，a9）。
import { readFileSync } from 'node:fs'

process.on('uncaughtException', e => {
  const st = (e?.stack ?? String(e))
  const m = /at .*?\.mjs:(\d+):\d+/.exec(st)
  console.error('✗ **这个脚本自己抛了**：' + (e?.message ?? e))
  console.error('   它在第 ' + (m ? m[1] : '?') + ' 行 —— **「有栈」说明它跑到了那一行，而栈不说「这一行是我拼错的」**（a18）')
  console.error('   **这一屏不是「世界的问题」，是「我这条工具写坏了」** —— 换世界不改它。')
  process.exitCode = 1
})

// ⚠ a9/a1 第④样：**那个检测方法本身要验过** —— 它能对一句【确定存在】的句子返回「在」吗？
//   用法：node records/audits/a8-verify.mjs --selftest
//   它造两份假输出（一份有那句、一份没有），然后看筛子说得对不对。
if (process.argv[2] === '--selftest') {
  const withIt = '叶子覆盖\n兜底三句各验各的\n  已跑：手写走法 63 次'
  const without = '叶子覆盖\n  已跑：手写走法 63 次'
  // ⚠ a17 那格：**「那个阳性的『阳性』是谁的阳性？」** ——
  //   ① 我造的字面串里造出来的 → **恒等式**（它一定在，因为我刚写进去）
  //   ② 真输出里我读过的那一句 → **真对照**（它一定在，因为我刚看见过）
  //   而两者在代码里长得一样（都是 ['某句', 某输出, true]）—— 所以要**标出来源，并报那个比例**。
  const probes = [
    ['叶子覆盖', withIt, true, '该在的一句（假输出里确实有）', 'synthetic'],
    ['兜底三句各验各的', withIt, true, '该在的一句（假输出里确实有）', 'synthetic'],
    ['兜底三句各验各的', without, false, '该在的一句（假输出里确实没有）', 'synthetic'],
    ['此后各节未执行', without, false, '不该在的一句（假输出里确实没有）', 'synthetic'],
    ['  已跑：手写走法', withIt, true, '带前缀的一句（避开引用）', 'synthetic'],
  ]
  // 而这两条来自【真输出】——它们是【上次真跑抓下来的片段】（records/notes/a8-real-output.txt 里那两句）
  // ⚠ 它们的「阳性」来源是「我从真输出抄的」，而抄这个动作本身会让它变成 synthetic——
  //   所以这里**不把它们算进 synthetic**，但也不假装是真跑：**标成 'captured'，并说明来源文件**。
  const captured = [
    ['— 手写走法 ', 'captured: records/notes/a8-real-output.txt'],
    ['，全部通过 —', 'captured: records/notes/a8-real-output.txt'],
    // 再多两条——**都是从真输出抄的，而我抄的时候是「刚看见过那一句」**
    ['叶子覆盖', 'captured: records/notes/a8-real-output.txt'],
    ['兜底三句各验各的', 'captured: records/notes/a8-real-output.txt'],
  ]
  let sb = 0
  let fromSynthetic = 0, fromCaptured = 0
  for (const [needle, hay, want, why, src] of probes) {
    const got = hay.includes(needle)
    console.log((got === want ? '✓ ' : '✗ ') + why + ' —— 期待 ' + want + ' / 实得 ' + got + '　【来源：' + src + '】')
    if (got !== want) sb++
    if (src === 'synthetic') fromSynthetic++
  }
  // 那两条 captured 的「阳性」来自真输出抄下来的片段
  for (const [needle, src] of captured) {
    const at = readFileSync(new URL('../../' + src.split(': ')[1], import.meta.url), 'utf8').includes(needle)
    console.log((at ? '✓ ' : '· ') + '真输出的片段「' + needle + '」在不在那份抓稿里 —— ' + at + '　【来源：' + src + '】')
    fromCaptured++
  }
  console.log('')
  console.log('**那个比例（a17：它比「5/5 通过」有用得多）**：' +
    '**synthetic（我造的）' + fromSynthetic + ' 条 / captured（真输出抄的）' + fromCaptured + ' 条**')
  console.log('  ——**synthetic 的「阳性」是恒等式**（它一定在，因为我刚写进去）；**只有 captured 的算真对照**。')
  console.log('  ——**而这个比例本身是可读的数**：造得越多，「5/5 通过」证明的东西越少。')
  console.log('')
  console.log(sb ? '✗ 筛子自检没过（' + sb + ' 项）—— **那它报的「不在」不可信**' : '✓ 筛子自检过：**它对确定存在的说「在」，对确定不存在的说「不在」**')
  console.log('⚠ 而它守不住：**编码 / 换行 / 全角半角** —— 这三种只在真输出上才显形，而自检用的是我造的字面串。')
  process.exitCode = sb ? 1 : 0
  process.exit()
}
const file = process.argv[2]
if (!file) {
  console.log('用法：node records/audits/a8-verify.mjs <抓下来的输出文件>')
  console.log('     （本机禁止 spawn，所以它不自己跑检查——而「不自己跑」不等于「验过了」）')
  process.exitCode = 1
  process.exit()
}
let out = ''
try { out = readFileSync(file, 'utf8') } catch (e) {
  console.log('✗ 读不到那份输出（' + (e?.code ?? e) + '）—— **这不是「通过」，是「没判」**')
  process.exitCode = 1
  process.exit()
}

// ① 该在的那句（**原文片段**，不用我以为的词）
const MUST_HAVE = [
  // ⚠ a1 第⑤样：**它用的那句话不会过期** —— 原来这里筛的是「63 次 / 81 条 / 133 次」，
  //   而**那三个数每次跑都会变**（我加了断言就变）。所以只筛**名称那一半**。
  ['— 手写走法 ', '末行总结的开头（名称部分，不含数字）'],
  ['，全部通过 —', '结论那句'],
  ['叶子覆盖', '叶子覆盖那一节'],
  ['兜底三句各验各的', '第 129 节'],
]
// ② 不该在的那句
const MUST_NOT = [
  // ⚠ **不能筛「全文里有没有这句话」** —— 第 129 节的 ok 文案里就引用了它（我第一版因此误报）。
  //   要筛的是「它作为兜底那三句出现」——而兜底那三句的前缀是 '  ⚠ **'（两个空格 + ⚠ + 两个星号）。
  ['  ⚠ **此后各节未执行——不是它们通过了，是它们没跑到。**', '兜底那一句（带前缀，避开第 129 节的引用）'],
  ['兜底自己抛了', '兜底自己炸了'],
  ['一句话都没说过', '崩在无兜底区间里'],
  ['中断在最靠近', '中断位置报告'],
  ['未通过', '未通过'],
]

let bad = 0
for (const [needle, why] of MUST_HAVE) {
  const at = out.includes(needle)
  console.log((at ? '✓ ' : '✗ ') + '该在的：' + why + ' —— ' + (at ? '在' : '**不在**'))
  if (!at) bad++
}
for (const [needle, why] of MUST_NOT) {
  const at = out.includes(needle)
  console.log((at ? '✗ ' : '✓ ') + '不该在的：' + why + ' —— ' + (at ? '**在（不该在）**' : '不在'))
  if (at) bad++
}
// ③ exit code：**它不在那份输出里**，所以这里只能报「要自己看」——**不替它猜**
console.log('· exit code：**这份输出里没有它** —— 要自己看那一屏，或看调用时的 $LASTEXITCODE（a9：三样来自三条通道）')
console.log('')
console.log(bad ? '✗ 两样里有 ' + bad + ' 样不对（第三样 exit code 请自己看）' : '✓ 该在的在、不该在的不在（exit code 请自己看）——**两样来自两条不同通道，互相校对**')
process.exitCode = bad ? 1 : 0
// 我又改了
