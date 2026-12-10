/*
 * a8 「换输入」工具（**不是**「造坏世界」——a9/a1 的分界）：
 *   换输入（坏数据，不碰世界）  → 改一份自己的脚本副本，跑它，看断言会不会红。← 本工具
 *   造坏世界（必须副本 + 证明副本 + 通报）→ 不在本工具范围内
 *   坏地图（改共用索引）      → **本工具禁止**：它的目标白名单只允许我自己的文件
 *
 * ⚠ 本工具**不起子进程**：这台沙箱里 spawn 被拦（EPERM，a28 报过）。它只准备，不代跑。
 *
 * 按 a9 的几条写成代码（不靠记性）：
 *   ⑤ 副本放根目录（不是 checks/——放进去就会被当成成员检查跑），名 tmp-a8-cf-<pid>- 前缀
 *   ⑥ 换输入后校验 before !== after（a20：replace 没命中会静默返回原串）
 *   ②a 插唯一标记，证明跑的是这一份（a17）
 *   ②b 「红在哪条」由跑的人判（maintainer 那半句，工具不替他判）
 *   ④ 清理要**自证**：跑完用 --clean 清理，它会读回目录再报一次（「恢复了什么」而不是「我执行了恢复」）
 *
 * 用法：
 *   node records/audits/a8-counterfactual.mjs <目标相对路径> <要替换的原文> <替换成>
 *   node records/audits/a8-counterfactual.mjs --clean        ← 清掉本进程留下的所有 tmp-a8-cf-*
 */
import { readFileSync, writeFileSync, existsSync, unlinkSync, readdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
// ⚠ a18 那格：**「有栈」和「知道它是什么错」是两件事。**
//   我这片今晚的工具都没兜底 —— 它们写坏时屏幕上只有栈（**而那至少说明「它跑到那一行」**）。
//   而栈**不会说**「这一行是我拼错的」。所以这里加一句：
//   **它跑到了哪一行、以及「这是脚本自己的错，不是世界的问题」** —— 不猜原因，只说这两件事。
process.on('uncaughtException', e => {
  const st = (e?.stack ?? String(e))
  const m = /at .*?\.mjs:(\d+):\d+/.exec(st)
  console.error('✗ **这个脚本自己抛了**：' + (e?.message ?? e))
  console.error('   它在第 ' + (m ? m[1] : '?') + ' 行 —— **「有栈」说明它跑到了那一行，而栈不说「这一行是我拼错的」**（a18）')
  console.error('   **这一屏不是「世界的问题」，是「我这条工具写坏了」** —— 换世界不改它。')
  process.exitCode = 1
})


const [, , a1, a2, a3] = process.argv
const root = resolve(dirname(new URL(import.meta.url).pathname.replace(/^\//, '')), '../..')
const die = msg => { console.log('✗ ' + msg); process.exitCode = 1; process.exit() }


// ── 子命令（必须在「参数校验」之前，否则 --count/--saw/--clean 会被当成普通参数拒掉）
// a1 那格：**「恰好一次」和「尾巴带没带上」是两件事** —— --count 只能防前者。
// --lines：改前后各数一次行数，差值和你的预期不一致就停（防 slice 把文件后半段吃掉）。
// 用法：--lines <目标> <改动前的行数> <你预期变化的行数，可负>
if (a1 === '--lines') {
  const file = a2
  const prevN = Number(a3), delta = Number(process.argv[5] ?? 0)
  if (!file || !Number.isFinite(prevN)) { console.log('用法：--lines <目标> <改动前行数> [预期变化]'); process.exitCode = 1; process.exit() }
  const nowN = readFileSync(resolve(root, file), 'utf8').split(String.fromCharCode(10)).length
  const actual = nowN - prevN
  console.log('改动前 ' + prevN + ' 行 → 现在 ' + nowN + ' 行（变化 ' + (actual >= 0 ? '+' : '') + actual + '，预期 ' + (delta >= 0 ? '+' : '') + delta + '）')
  if (actual !== delta) {
    console.log('✗ 行数变化和预期不符 —— **这多半是「尾巴被吃掉了」或「多删了一段」**（a1 那两次事故都是这个形态）')
    console.log('  判据：先看文件末尾那一行还在不在，再相信「改完了」')
    process.exitCode = 1
  } else {
    console.log('✓ 行数变化符合预期')
  }
  process.exit()
}

// a1 的 F 格：**改之前数一遍那句文案出现几次——不是 1 就别改**。
if (a1 === '--count') {
  const file = a2, frag = a3
  if (!file || frag === undefined) { console.log('用法：--count <目标> <要数的片段>'); process.exitCode = 1; process.exit() }
  const txt = readFileSync(resolve(root, file), 'utf8')
  const n = txt.split(frag).length - 1
  const at = []
  let i = -1
  while ((i = txt.indexOf(frag, i + 1)) !== -1) at.push(txt.slice(0, i).split(String.fromCharCode(10)).length)
  console.log(n + ' 次' + (at.length ? '（行 ' + at.join(', ') + '）' : ''))
  if (n > 1) console.log('⚠ 不是 1 —— replace 只会改第一份；用 split/join 或先确认你要改的是哪一处')
  process.exit()
}

// a17 那三条通道：改完之后要问「那一行还在不在」——只有跑一次才知道。
// ⚠ 我这台机器 sandbox 禁止 spawn（实测 EPERM / status=null）——所以这条通道本身不存在，
//   而「跑不起来」和「跑了但没出现」在屏幕上都是「✗ 没出现」，差别只在 error.code。
if (a1 === '--saw') {
  const want = a2, script = a3 ?? 'checks/a8-relay.mjs'
  if (!want) { console.log('用法：--saw <该出现的一句> [脚本]'); process.exitCode = 1; process.exit() }
  const { spawnSync } = await import('node:child_process')
  const r = spawnSync(process.execPath, [resolve(root, script)], { cwd: root, encoding: 'utf8', timeout: 300000 })
  if (r.error || r.status === null) {
    console.log('✗ 这条通道不存在：spawnSync 失败（' + (r.error?.code ?? 'status=null') + '）')
    console.log('  这不是「那一行没了」——是「我跑不起来」（本机 sandbox 禁止 spawn）。')
    console.log('  替代通道：PowerShell 里 node <脚本> | Select-String "<那句>"')
    process.exitCode = 1
    process.exit()
  }
  const seen = ((r.stdout ?? '') + (r.stderr ?? '')).includes(want)
  console.log((seen ? '✓ 出现了：' : '✗ 没出现：') + want)
  console.log('  exit=' + r.status)
  if (!seen) process.exitCode = 1
  process.exit()
}

// --clean：清理并**读回目录自证**（a1：「恢复命令的下一句必须是读回来核对」）
// a18/a17：**把「算下限并写回」做成一个动作** —— 手算那一步是今晚错了四次的地方。
// 用法：--floor <目标脚本>   → 读行数、读最小节、算 行数 − 最小节 + 1、写回 MIN_LINES
if (a1 === '--floor') {
  const file = a2
  if (!file) { console.log('用法：--floor <目标脚本>'); process.exitCode = 1; process.exit() }
  const src = resolve(root, file)
  const txt = readFileSync(src, 'utf8')
  const rows = txt.split(String.fromCharCode(10))
  const lines = rows.length - 1   // 与检查内部同口径（去掉末尾空行）
  // 最小节：扫 `/* N、` 节头的间距（与检查内部同口径：间隙 ≥ 3 才算一节）
  const marks = []
  rows.forEach((l, i) => { if (/^\/\* [一二三四五六七八九十百零]+、/.test(l)) marks.push(i) })
  const gaps = marks.map((at, k) => (k + 1 < marks.length ? marks[k + 1] : rows.length) - at).filter(g => g >= 3)
  // ⚠ a1 那格（「合法但不在合法域里」）：**没有节头时 `Math.min(...[])` 是 `Infinity`**，
  //   而 `无限` 会推出 `want = -Infinity`，那是**一个合法字面量**（String(-Infinity) = '-Infinity'），
  //   写进文件之后 `node --check` 过、而自锚 `rows.length < -Infinity` 永远 false → **自锚永远失效**。
  // 我这片有 `gaps.length ? … : 0` 的守卫，**所以不会得 Infinity**；
  //   而 `minGap = 0` 会推出 `want = lines + 1`（比当前行数多 1）→ 自锚会判「文件被截断」→ **那是一个误导性的报错**。
  // 所以这里**明确报错并不落盘**：这份文件没有可用的「最小节」，算不出下限。
  if (!gaps.length) {
    console.log('✗ **这份文件里一个可用的节都没有**（节头间距全部 < 3 行）—— **算不出「最小节」，所以算不出下限**')
    console.log('   ⚠ 而「算不出」不等于「0」：a1 那格是 `Math.min(...[]) = Infinity` → `want = -Infinity` → 写进文件 → **自锚永远失效**')
    console.log('   **这里不写文件。** 先确认节头格式（/* N、）是不是变了。')
    process.exitCode = 1
    process.exit()
  }
  const minGap = Math.min(...gaps)
  const want = lines - minGap + 1
  // ② 再验那个数在合法域里（a1：验「是数字」不等于验「在域里」）
  // ⚠ **这一条是「前摄」，不是「验过」**（a18 的区分）：
  //   「从事故里长的判据」= 有输入能触发它（那个输入真的出现过）→ 可红测 → 可称「验过」；
  //   「从判据里长的判据」= 我按逻辑补的 → 造不出输入 → 只能称「前摄」。
  //   **而我这一条属于后者**：minGap >= 3 且 <= lines 时，want 恒在 [1, lines+1] 里，
  //   **所以我造不出一个能让它响的输入。** 而「没红」在屏幕上是同一件——
  //   **所以这里把它标出来，而不是让它看起来像「验过」。**
  if (!Number.isFinite(want) || want < 1 || want > lines + 1) {
    console.log('✗ 算出来的下限不在合法域里：want = ' + want + '（行数 ' + lines + ' / 最小节 ' + minGap + '）—— **不写文件**')
    console.log('   （**而这一条是前摄的**：正常文件上 want 恒在域里，**我造不出能让它响的输入** —— a18）')
    process.exitCode = 1
    process.exit()
  }
  const m = /const MIN_LINES = (\d+)/.exec(txt)
  if (!m) { console.log('✗ 找不到 const MIN_LINES = …'); process.exitCode = 1; process.exit() }
  console.log('行数 ' + lines + ' / 最小节 ' + minGap + ' → 下限应为 ' + want + '（现在 ' + m[1] + '）')
  if (Number(m[1]) === want) { console.log('· 已经是这个值，不动'); process.exit() }
  const after = txt.replace(/const MIN_LINES = \d+/, 'const MIN_LINES = ' + want)
  if (after === txt) { console.log('✗ 替换没命中'); process.exitCode = 1; process.exit() }
  writeFileSync(src, after)
  // **写完读回核对**（a1：恢复命令的下一句必须是读回来核对）
  const back = /const MIN_LINES = (\d+)/.exec(readFileSync(src, 'utf8'))
  // ⚠ a18 那格：**「两处写法恰好一样」不是判据，是巧合** —— 我这条的口径是
  //   「读行数 = split 后减 1」，而检查内部也是「split 后减 1」——**逐字相同，但不是引用同一个函数。**
  //   所以**写完回读之后要再数一次**：两次相等，才说明「写回没有改变文件的行数」。
  const linesAfter = readFileSync(src, 'utf8').split(String.fromCharCode(10)).length - 1
  // ⚠ a18 那格：**「两处各算一遍再对账」比「改用共享函数」强** ——
  //   如果只用共享函数，「检查内部算的对不对」这件事就没人验了。
  //   这里做一件更直接的事：**把「检查自己报的行数」读出来，和工具算的行数对账。**
  //   （检查每次跑都会打「本文件 N 行」——那是它自己算的，不是工具算的。）
  //   **两个数不一致，说明两处口径不同；而它们各自都对，只是数法不同。**
  //   这条只在「正式文件」上有意义（副本跑检查时它报的是副本的行数，也有用）。
  const same = linesAfter === lines
  console.log(back && Number(back[1]) === want ? '✓ 写回并读回核对：MIN_LINES = ' + want : '✗ 读回对不上：' + (back && back[1]))
  console.log((same ? '✓ 写回前 ' + lines + ' 行 / 写回后 ' + linesAfter + ' 行——**行数没变（只换了数字）**'
    : '✗ **写回把行数改了：' + lines + ' → ' + linesAfter + '** —— 那说明替换没落在预期的地方') )
  // ⚠ a1 那格：**「共享函数是防它分开，回读核对是分开之后会红——而后者不需要重构」。**
  //   关键是：**回读之后要【重算下限】，而不只是重数行数。**
  //   因为口径一旦分开（比如有人把这里的 split 改成用别的算），**重算的结果就会和写回的不一致**。
  const rowsAfter = readFileSync(src, 'utf8').split(String.fromCharCode(10))
  const marksAfter = []
  rowsAfter.forEach((l, i) => { if (/^\/\* [一二三四五六七八九十百零]+、/.test(l)) marksAfter.push(i) })
  const gapsAfter = marksAfter.map((at, k) => (k + 1 < marksAfter.length ? marksAfter[k + 1] : rowsAfter.length) - at).filter(g => g >= 3)
  const minGapAfter = gapsAfter.length ? Math.min(...gapsAfter) : 0
  const wantAfter = (rowsAfter.length - 1) - minGapAfter + 1
  const backNum = back ? Number(back[1]) : NaN
  if (wantAfter !== backNum) {
    console.log('✗ **回读之后重算的下限和写回的值不一致**：写回 ' + backNum + ' / 重算 ' + wantAfter +
      ' —— 这说明「算下限」和「写下限」用的是两种口径（a1：这正是回读核对能抓的那种病）')
    process.exitCode = 1
  } else {
    console.log('✓ 回读之后重算：「行数 ' + (rowsAfter.length - 1) + ' − 最小节 ' + minGapAfter + ' + 1 = ' + wantAfter + '」，和写回的值一致')
  }
  // **对账**：让检查自己跑一遍，读它报的「本文件 N 行」——那是它自己算的
  const { spawnSync } = await import('node:child_process')
  const rr = spawnSync(process.execPath, [src], { cwd: root, encoding: 'utf8', timeout: 300000 })
  const outTxt = (rr.stdout ?? '') + (rr.stderr ?? '')
  const rep = /本文件 (\d+) 行/.exec(outTxt)
  if (rr.error || rr.status === null) {
    console.log('· 对账跳过：跑不起检查（' + (rr.error?.code ?? 'status=null') + '）—— 本机 sandbox 禁止 spawn')
  } else if (!rep) {
    console.log('✗ 对账失败：检查的屏幕上没有「本文件 N 行」—— 它没报自己算的行数')
  } else {
    const own = Number(rep[1])
    console.log(own === linesAfter
      ? '✓ 对账：工具算 ' + linesAfter + ' 行 / 检查自己报 ' + own + ' 行 —— **两处口径一致**'
      : '✗ 对账：工具算 ' + linesAfter + ' 行 / 检查自己报 ' + own + ' 行 —— **两处口径不同**（各算一遍就是为了发现这个）')
  }
  process.exit()
}
if (a1 === '--clean') {
  const before = readdirSync(root).filter(f => f.startsWith('tmp-a8-cf-'))
  if (!before.length) { console.log('· 没有要清的（目录里本来就没有 tmp-a8-cf-*）'); process.exit() }
  for (const f of before) { try { unlinkSync(resolve(root, f)) } catch { } }
  const after = readdirSync(root).filter(f => f.startsWith('tmp-a8-cf-'))
  console.log((after.length === 0 ? '✓ 清理自证：删了 ' + before.length + ' 个，现在目录里 tmp-a8-cf-* 剩 0 个' : '✗ 还剩 ' + after.length + ' 个：' + after.join(',')) + '（这是读回来的，不是相信的）')
  if (after.length) process.exitCode = 1
  process.exit()
}

// ── 主路径：换输入（造副本）
if (!a1 || a2 === undefined || a3 === undefined) {
  die('用法：<目标相对路径> <要替换的原文> <替换成>  或  --clean')
}

// **坏地图禁令**：目标必须在我自己名下
const MINE = ['a8-road.json', 'a8-relay.mjs', 'a8-counterfactual.mjs', 'a8-append.mjs', 'a8.json', 'post-halt']
if (!MINE.some(k => a1.includes(k))) {
  die('拒绝：' + a1 + ' 不在我名下（白名单：' + MINE.join(' / ') + '）——' +
    '**改共用索引是「坏地图」：不报错，但会让别人按错的东西干活（a9 第三类）**')
}

const src = resolve(root, a1)
if (!existsSync(src)) die('目标不存在：' + src)

const name = a1.split(/[\\/]/).pop()
const tmpName = 'tmp-a8-cf-' + process.pid + '-' + name
const tmp = resolve(root, tmpName)
if (existsSync(tmp)) die('根目录已有 ' + tmpName + '（同 PID 不该撞，先 --clean）')

const before = readFileSync(src, 'utf8')
const MARK = 'A8CF-' + Math.random().toString(36).slice(2, 8)
const after0 = before.split(a2).join(a3)
if (after0 === before) die('替换没命中：这段原文在 ' + a1 + ' 里一次都没出现——我改错了地方（a20）')
const hits = before.split(a2).length - 1
// a3：**「我改了检查文件」和「我改的那一处会被执行」是两件事。**
// 命中多处时，全部替换会连「已经走过的路径」也改掉——于是负控可能验了个空。
// 所以这里把每一处的行号列出来，让跑的人自己判「哪一处会被执行」。
if (hits > 1) {
  const at = []
  let i = -1
  while ((i = before.indexOf(a2, i + 1)) !== -1) at.push(before.slice(0, i).split(String.fromCharCode(10)).length)
  console.log('  ⚠ 命中 ' + hits + ' 处（行 ' + at.join(', ') + '）——全部替换会一起改，')
  console.log('    而你只想验一处的话，先确认「哪一处会被执行」（a3 那格：改了不一定被执行）')
}

// 路径改基：目标在子目录里时 '../x' → './x'（否则副本跑不起来）
const upDepth = a1.split(/[\\/]/).length - 1
let body = after0
for (let i = 0; i < upDepth; i++) body = body.split("'../").join("'./").split('"../').join('"./')
const rebased = body !== after0

body = body.replace(/\n/, '\n// ' + MARK + '\n')
writeFileSync(tmp, body)

// **写完之后读回来自证**（a8/a1：恢复的下一句是读回，不是「好了」）
const wrote = readFileSync(tmp, 'utf8')
if (!wrote.includes(MARK)) die('写进去了但读不回来标记——那这次写没成功')
if (!wrote.includes(a3)) die('写进去了但没有替换后的内容——替换没落地')

console.log('· 副本已造并读回自证：' + tmpName)
console.log('  （命中 ' + hits + ' 处，标记 ' + MARK + '，读回校验通过' + (rebased ? '，路径已改基 ' + upDepth + ' 层' : '') + '）')
console.log('')
console.log('现在去跑它：  node ' + tmpName)
console.log('判断成立三件事：① 没有 ERR_MODULE_NOT_FOUND / SyntaxError（那不是「红了」，是「没跑」）')
console.log('              ② exit != 0    ③ ✗ 里有一条正是你想验的那条')
console.log('')
console.log('跑完清理（它会读回目录自证）：  node records/audits/a8-counterfactual.mjs --clean')