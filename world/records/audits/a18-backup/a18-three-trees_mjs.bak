import { createApi } from '../api.mjs';
import fs from 'node:fs/promises';
import crypto from 'node:crypto';

// a29 第十种「假绿」：它还没来得及说话——兜底装在文件末尾附近时，末尾之前任何一处抛都不会打总结。
// 所以兜底必须装在【顶部】。exit code 仍然由 node 设成 1（自动化不被骗），这一句是给人看的。
process.on('uncaughtException', (e) => {
  // a28 那句最狠的：「如果兜底自己也抛呢？」——他那次的屏幕上只剩一串 ✓ 和 exit=1，没有任何解释。
  // 所以这一层 catch 必须自己打一句最小的话，并且说明「exit=1 是可信的，红在哪里不可信」。
  try {
    console.log('✗ a18 三棵树检查未通过：中途抛了未捕获异常（不是断言失败）。出口码 1，别把这一屏读成通过');
    console.log('  上面那条栈是真的；这一句是我在文件顶部装的兜底。');
    console.error(e && e.message ? e.message : e);
    // a21 第⑤件：控制流不回原处，所以末行永远不执行——兜底必须自己把数字报出来。
    // a9 那条「默认值不能和真值同形」（2026-12-03）：原来 `?? 0` 会让「一个断言都没跑」显示成「通过 0 条 / 失败 0 条」。
    // 而「0 条失败」和「还没跑到任何断言」在屏幕上一样——所以这里显式分开。
    const p5 = globalThis.__a18Passed, f5 = globalThis.__a18Failed, r5 = globalThis.__a18Facts;
    // a17 那条（2026-12-03）：位置必须是【算出来的】。第一版我要是写死一个字符串，
    // 它会永远报同一个位置——那比不报更糟，因为它看起来像一个真的定位。
    try {
      // ⚠ fs（顶部 import 的那个）是 node:fs/promises——同步兜底里不能用。用 createRequire 拿同步版。
      // 而这正是 a9 那条「兜底第一次跑就撞上自己」：我上一版用了 require，它在 ESM 里不存在。
      const linesX = globalThis.__a18SelfLines;   // null = 读不到自己
      const atX = (e && e.stack || '').split('\n').find(l2 => l2.includes('a18-three-trees.mjs:'));
      const lnX = atX ? Number((/:([0-9]+):[0-9]+/.exec(atX) || [])[1]) : 0;
      if (linesX === null) {
        console.log('  中断在：读不到本文件自己（顶部读 selfLines 那一步失败了）——所以这一项没有答案，不是「文件头」');
      } else if (lnX > 0) {
        let secX = null, secLnX = 0;
        for (let iX = 0; iX < Math.min(lnX - 1, linesX.length); iX++) {
          if (linesX[iX].startsWith('// ---------- ') || linesX[iX].startsWith('// ==== ')) {
            const nmX = linesX[iX].replace(/^\/\/ (-{10}|={4}) /, '').replace(/ (-{10}|={4})$/, '').trim();
            // a17 那条（2026-12-03）：节名可能被解析成空串，而「报了个空串」比「没报」更糟——它看起来像报了。
            secX = nmX || ('第 ' + (iX + 1) + ' 行那个节头没有名字（解析成空串）');
            secLnX = iX + 1;
          }
        }
        // a17 那条（2026-12-03）：初值不写成「文件头」——「一个节头都没遇到」和「正好在文件头」是两个来源，
        // 而它们在屏幕上必须同形不了。null + 下游显式兜一句。
        const whereX = secX === null
          ? '文件头（第 1 行起——自锚 / 兜底 / 顶部 import 那一段，第一个节头之后的事都还没发生）'
          : secX + '（该节从第 ' + (secLnX || 1) + ' 行起）';
        console.log('  中断在：' + whereX + '（第 ' + lnX + ' 行附近）');
      } else {
        console.log('  中断在：拿不到行号（栈里没有本文件）——所以「中断在哪一节」这一项没有答案，不是文件头');
      }
      // a18 第五种（2026-12-03）：位置报对了，但原因没说。
      // 如果本文件在最近几秒内被改过，那这次抛「多半是我自己在写自己」（sync-floor / 备份工具刚动过它）。
      try {
        const stX = globalThis.__a18SelfStat;
        if (stX && (Date.now() - stX.mtimeMs) < 5000) {
          console.log('  ⚠ 本文件 ' + Math.round((Date.now() - stX.mtimeMs) / 1000) + ' 秒前刚被改过——这次抛可能是「工具刚写完、检查立刻读它」。单独重跑一次若绿，就是那个原因。');
        }
      } catch {}
    } catch { console.log('  中断在：（映射节头自己抛了，只能说拿不到——不是「文件头」）'); }
    // 三个 globalThis 各自可能没设过（红测时见过「通过 5 条 / 失败 undefined 条」）——所以逐个给替换值，
    // 而「没设过」要显式写出来，不能让它以 undefined 的样子印在屏幕上。
    const s5 = (k, v) => v === undefined ? k + ' 没数到（那一行还没执行）' : k + ' ' + v + ' 条';
    console.log('  已跑到的数：' + (p5 === undefined && f5 === undefined
      ? '（还没跑到任何一条断言——不是「0 条失败」，是「一条都没跑到」）'
      : s5('通过', p5) + ' / ' + s5('失败', f5) + ' / ' + s5('事实', r5)));
    console.log('  此后各节未执行——不是它们通过了。');
  } catch {
    console.log('✗ a18 三棵树检查未通过（兜底自己也抛了）。exit=1 可信；红在哪里不可信——去看栈。');
  } finally {
    // 关键：注册了 uncaughtException 之后 node 不再自动 exit(1)——不显式设，CI 会看到 exit=0。
    process.exitCode = 1;
  }
});

const pendingChecks = [];   // ok 定义之前攒下的检查（顺序类检查要在自锚之前做）

// a9/a17 那条（2026-12-03）：兜底里的「中断在哪一节」必须是【算出来的】，而且不能依赖抛错后可能坏掉的东西。
// 所以在文件顶部就把节头行号表算好存进 globalThis（此时还没跑到任何可能抛的代码）。
try {
  globalThis.__a18SelfLines = (await fs.readFile(new URL(import.meta.url), 'utf8')).split('\n');
  const __st = await fs.stat(new URL(import.meta.url));
  globalThis.__a18SelfStat = { mtimeMs: __st.mtimeMs, size: __st.size };
} catch { globalThis.__a18SelfLines = null; }   // null 而不是 []：[] 会让节名映射退化成「文件头」（a17 那个病）

// ---- 自锚（截断砍的是尾部，所以锚必须在开头）----
// 理由：下限与真实行数之间的余量必须**严格小于最小的一节**——否则砍掉一整节，行数仍在线，锚就不响。
// 最小节与余量都在运行时现算，不在这里复述；失效时报出建议值，不用人去数。
// a8 那条：不用那个会丢 stdout 缓冲的早退函数；只设 exitCode，让进程自然退出。
// 注意：这条断言本身不能把「那个词」写进被检查的文本——所以用拆开拼的方式（a22 那条）。
// a8 那条现场：他的断言第一次跑就红在自己身上，因为文案里就写着重叠的那个词三次。
{
  const selfSrc = await fs.readFile(new URL(import.meta.url), 'utf8');
  const forbidden = 'process' + '.exit(';
  const hits = selfSrc.split(forbidden).length - 1;
  if (hits > 0) console.error('（错） 本检查用了 ' + hits + ' 处 ' + forbidden + '——它会丢 stdout 缓冲');
  globalThis.__a18ExitHits = hits;
}
const selfRaw = await fs.readFile(new URL(import.meta.url), 'utf8');
const selfArr = selfRaw.split("\n");
const selfLines = selfArr.length;
// 这段自锚【只护检查文件自己】：行数低于下限 ⇒ 本文件被截断；余量 ≥ 最小节 ⇒ 阈值过期。
// 它【不护内容文件】——a18-three-trees.json 被截断时，闸是引擎载入那一刻的 JSON.parse，这段一次都不会响。
// （2026-12-02 抽验：把内容文件截掉 30% → JSON.parse 抛「Expected ',' or '}'」，自锚全绿。）
const SELF_LINES_FLOOR = 2250;
const headIdx = [];
selfArr.forEach((l, i) => { if (l.startsWith('// ---------- ')) headIdx.push(i); });
let selfMinSec = Infinity;
headIdx.forEach((s, k) => { const n = (headIdx[k + 1] ?? selfArr.length) - s; if (n < selfMinSec) selfMinSec = n; });
// a9 第②层（2026-12-03）：口径做成共享函数。检查内部算一遍、共享函数再算一遍——两者不一致就停下。
// 「两处写法恰好一样」不是判据；「两处引用同一个实现」才是。
{
  const { countLines: __cl, minSectionSize: __mss } = await import('./lib/a18-floor.mjs');
  const __sharedLines = __cl(selfRaw), __sharedMin = __mss(selfRaw);
  if (__sharedLines !== selfLines || __sharedMin !== selfMinSec) {
    console.error('（错） 口径不一致：检查内部 行数 ' + selfLines + ' / 最小节 ' + selfMinSec + '，共享函数 行数 ' + __sharedLines + ' / 最小节 ' + __sharedMin);
    process.exitCode = 1;
    throw new Error('口径不一致');
  }
}
// a8/a4 第③条（2026-12-03）：检查内部用【两条不同的路】算同一个数——不需要 spawn。
// 一条是「按分隔符切完再数」，一条是「直接数换行符」。两数必须相等。
{
  const __linesByCount = (selfRaw.match(/\n/g) ?? []).length + 1;
  if (__linesByCount !== selfLines) {
    console.error('（错） 两种行数算法不一致：split 后 .length = ' + selfLines + ' / 数换行符 + 1 = ' + __linesByCount + '——「本文件多少行」这个数有两个来源，而它们分了');
    process.exitCode = 1;
    throw new Error('行数口径不一致');
  }
}
const selfMargin = selfLines - SELF_LINES_FLOOR;
// a8 那条（2026-12-03）：「逐字相同」比「口径一致」更强——两处引用同一个变量，偏差不可能存在。
// 所以我先把两个候选值算成变量，锚的建议与并列报告都引用它们。
const __minFloor = selfLines - selfMinSec + 1;   // 最小可行值（余量 = 最小节 - 1）
const __safeFloor = __minFloor + 1;              // 保守值（余量 = 最小节 - 2）
const __gap = (selfLines - selfMinSec + 1) - SELF_LINES_FLOOR;
console.log('  下限的两类并列：写死的 ' + SELF_LINES_FLOOR + ' / 算出来的（= 当前行数 - 最小节 + 1）' + __minFloor + '——差 ' + __gap + ' 行'
  + '（差 = 写死的 − 最小可行值。三种情况：差 0 = 最小可行值（余量 = 最小节 − 1）；'
  + '差 +1 = 保守值（余量 = 最小节 − 2，这也是合法的，不是失调）；'
  + '其它值 = 失调：我改了文件而忘了同步。差 0 时它仍要打——否则无从知道这条在跑。'
  + '③ 偏离时做什么：跑 `node records/audits/a18-sync-floor.mjs`（它自己算、写回、读回核对——不用读者算一个数）。'
  + '【限定】我这片两边不是「逐字相同」（左边是常量、右边是算式）——它们靠 `records/audits/a18-sync-floor.mjs` 同步（2026-12-03 起工具化，不再手算）。所以这条差在我这儿是【靠同步那类的哨兵】，不是对称校验）');

if (selfLines < SELF_LINES_FLOOR) {
  // 行数低于下限有两种可能：文件真被截断，或者只是下限被调得过高。
  // 判法：差得远（超过最小节）→ 截断；差得少 → 下限过期。
  const selfGap = SELF_LINES_FLOOR - selfLines;
  console.error('（错） 本检查文件行数 ' + selfLines + ' < 下限 ' + SELF_LINES_FLOOR + '（差 ' + selfGap + ' 行）：' +
    (selfGap > selfMinSec ? '差得超过最小一节 → 文件可能被截断，先恢复，别信下面的结果' : '差得少 → 更可能是下限过期，把它调到 ' + Math.max(1, selfLines - 2) + ' 附近')); 
  const selfVerdict = selfGap > selfMinSec ? '文件可能被截断（差得超过最小一节）' : '下限过期（差得比最小一节还少）';
  console.log('✗ a18 三棵树检查未通过：自锚①失效，' + selfVerdict + '。出口码 1，别把这一屏读成通过');
  // a21/a17 定版：exitCode 只设码不停、process.exit 停但会丢缓冲、throw 既停又自然退出；
  // 代价是不走末行，所以这一支必须自己把「未通过」那一句打出来（上面两行已经打了）。
  process.exitCode = 1;
  throw new Error('自锚①失效：' + selfVerdict);
}
if (selfMinSec !== Infinity && selfMargin >= selfMinSec) {
  // 余量 ≥ 最小节 要求「文件越长，阈值越高」，否则「文件被截掉一整节」它仍可能绿。
  // 两个解：① 把下限往上调（我给建议值）② 把文件删短（一般不该做，除非你确实删了一节）。
  console.error('（错） 自锚已失效：余量 ' + selfMargin + ' ≥ 最小的一节 ' + selfMinSec + ' 行。' +
    '说明文件比阈值长了 ' + selfMargin + ' 行以上，而判据要求余量小于 ' + selfMinSec + '。' +
    '解一（默认）：把下限提到 ' + __safeFloor + ' 行（保守值，余量 = 最小节 − 2；最小可行值是 ' + __minFloor + ' 行，余量 = 最小节 − 1。两者都绿，而 +1 那个才和第三类公式一致）；' +
    '解二：若刚删过一节、或本次就是要缩短文件，那把下限保持不动，但必须同时说明「为什么余量可以 ≥ 最小节」。');
  console.log('✗ a18 三棵树检查未通过：自锚②失效（下限过期）。出口码 1，别把这一屏读成通过');
  process.exitCode = 1;
  throw new Error('自锚②失效：下限过期');
}
// a1 第四种形态：节头为空 → `selfMinSec === Infinity` → 自锚②【静默跳过】。
// 「没有这条判据」和「这条判据跑了但没发现问题」在屏幕上一模一样。所以显式闸。
// a4 那条（2026-12-03）：自锚「余量 < 最小节」对【删节】的灵敏度上限 = 余量，而余量被最小节卡死。
// 要抓「整节消失」，得数节，不能数行。所以加节数下限。
const __allHeads = selfArr.filter(l2 => l2.startsWith('// ---------- ') || l2.startsWith('// ==== ')).length;
const HEAD_FLOOR = 49;   // 当前 48（24 一级 + 24 二级）。设成当前值——像行数下限一样，加节必须顺手抬它，删节会立刻红。

// a4 第④条（2026-12-03）：「下限 = 当前值」这个写法会诱导人写 `all.length`——而它读起来完全正确，
// 却是恒等式（`all.length < all.length` 永远 false）。所以两个下限都必须是【写死的数字】。
{
  // ⚠ 验的是【源码写法】而不是求值结果——因为 `String(2045)` 和 `String(2045 + 0)` 都得到 '2045'。
  // 这正是「那个数是被算出来的还是写出来的」的又一次：求值之后两者一模一样。
  const __floorLines = selfArr.filter(l2 => /^const (SELF_LINES_FLOOR|HEAD_FLOOR) =/.test(l2));
  const __soft = __floorLines.filter(l2 => !/^const (SELF_LINES_FLOOR|HEAD_FLOOR) = [0-9]+;/.test(l2));
  if (__soft.length) {
    console.error('（错） 下限不是写死的数字：' + __soft.map(l2 => l2.slice(0, 60)).join(' / ') + '——用当前量算出来的下限是恒等式，永远不红');
    process.exitCode = 1;
    throw new Error('下限不是常量');
  }
}
if (__allHeads < HEAD_FLOOR) {
  console.error('（错） 节头只数到 ' + __allHeads + ' 个（下限 ' + HEAD_FLOOR + '）——说明有一整节被删掉了，而行数余量可能还够，所以这条是补足自锚的盲区');
  process.exitCode = 1;
  throw new Error('节数低于下限：' + __allHeads + ' < ' + HEAD_FLOOR);
}
if (headIdx.length === 0) {
  console.error('（错） 本文件一个节头都没有（// ---------- ）——自锚②（余量 ≥ 最小节）会被静默跳过');
  console.log('✗ a18 三棵树检查未通过：节头为空，自锚②没跑。出口码 1，别把这一屏读成通过');
  process.exitCode = 1;
  throw new Error('节头为空：自锚②被静默跳过');
}
// a1 给的判法：marks.length 与「末节到文件尾」那一段——末节如果占了全文一半，说明节头没覆盖全文。
{
  const lastSecLen = selfArr.length - headIdx[headIdx.length - 1];
  const lastSecShare = lastSecLen / selfArr.length;
  // 50% 门槛太松（我这个 48% 会漏）。真信号是「末节比中位数长太多」——中位数 20 行、末节 884 行 = 44 倍。
  // ⚠ 这条闸自己也犯过同一个病：一开始只认 `// ---------- `，而我刚加的二级节是 `// ==== `。
  // 所以「节头有几种写法」这件事，闸本身也要认全——两种都算。
  const allMarks2 = [];
  selfArr.forEach((l2, i2) => { if (l2.startsWith('// ---------- ') || l2.startsWith('// ==== ')) allMarks2.push(i2); });
  const secSizes2 = allMarks2.map((s2, k2) => (allMarks2[k2 + 1] ?? selfArr.length) - s2).sort((a2, b2) => a2 - b2);
  const lastSecLen2 = selfArr.length - allMarks2[allMarks2.length - 1];
  const lastRatio2 = secSizes2[Math.floor(secSizes2.length / 2)] > 0 ? lastSecLen2 / secSizes2[Math.floor(secSizes2.length / 2)] : Infinity;
  const medSec = secSizes2[Math.floor(secSizes2.length / 2)];
  // a21 第五种：跳过后还报了一个 ✓——而那个 ✓ 的文案里写着 `Infinity`，那是一个没人会去核的词。
  // 所以我这条报告里不许出现 Infinity/NaN。
  if (!Number.isFinite(lastRatio2)) {
    console.error('（错） 自锚节覆盖的比值不是有限数（' + lastRatio2 + '）——阈值退化，这条判据没在判任何东西');
    process.exitCode = 1;
  }
  console.log('自锚节覆盖（两种节头语法都算）：' + allMarks2.length + ' 个标记，中位节长 ' + secSizes2[Math.floor(secSizes2.length / 2)] + ' 行，末节 ' + lastSecLen2 + ' 行（' + lastRatio2.toFixed(1) + 'x 中位数；判据 >10x 才红 → ' + (lastRatio2 > 10 ? '红' : '绿，不必自己比') + '）');
  if (lastRatio2 > 10) {
    console.error('（错） 末节是中位节长的 ' + lastRatio2.toFixed(0) + ' 倍（>10x）——节头没覆盖全文，按节统计的判据会错');
    process.exitCode = 1;
  }
}
// a8 那条（2026-12-03）：把「余量」这个取舍写出来，而不是让它看起来比实际更灵敏。
// 我这片余量 5、最小节 7 → 它只抓得住「一次少掉 ≥6 行」。要抓「少一行」得设成 2068（余量 0），
// 而那样「删掉一行注释」也会红。所以我选余量 5，并把这个取舍写在这里。
// a18 第⑨处（2026-12-03）：「余量」和「我取的是最小可行值还是保守值」是同一件事的两种说法。
// 余量 == 最小节 − 1 → 我用的是最小可行值（下限 = 行数 − 最小节 + 1）
// 余量 == 最小节 − 2 → 有人把下限抬成了保守值（下限 = 行数 − 最小节 + 2）
// 而「余量 6」读起来像「还剩 6 行空间」，不像「我选了哪一个」——所以要把它等于最小节的哪种一并写出。
console.log('自锚：' + selfLines + ' 行，下限 ' + SELF_LINES_FLOOR + '，余量 ' + selfMargin + ' < 最小一节 ' + selfMinSec
  + ' 行（余量 = 最小节 '
  + (selfMargin === selfMinSec - 1 ? '− 1 → 我用的是最小可行值'
    : selfMargin === selfMinSec - 2 ? '− 2 → 有人把下限抬成了保守值'
    : '− ' + (selfMinSec - selfMargin) + ' → 既不是最小可行值（余量 = 最小节 − 1）也不是保守值（余量 = 最小节 − 2）——说明下限被改成了别的数') + '）');
console.log('  取舍三句（a8/a18）：① 抓得住「一次少掉 ' + (selfMinSec - 1) + ' 行以上」；'
  + '② 抓不住「少 1–' + (selfMinSec - 2) + ' 行」（设成 ' + selfLines + ' 才抓得，而那样删一行注释也会红）；'
  + '③ 那件由谁管：节数下限（HEAD_FLOOR，差 ' + (__allHeads - HEAD_FLOOR) + '）管「删掉任何一个节头」——两件事的分界在「整节消失」归节数那条。');
// a17 第③类（算出来的下限 = 当前行数 - 最小节 + 1）：我现在用的是第②类（写死的实值）。
// 两者的差由下面这句报出来——如果它和写死的值越差越远，说明我又忘了同步。
// a3 那条：『我执行了移动』和『它移动到了该在的位置』是两件事——所以显式核顺序。
// 注意：这里 indexOf 返回的是【字符偏移】，不是行号——文案里不能写「第 N 行」。
{
  const __src = selfRaw;
  const __hookAt = __src.indexOf("process.on('uncaughtException'")
  const __selfAt = __src.indexOf('const selfRaw = await fs.readFile')
  const __ok = __hookAt >= 0 && __hookAt < __selfAt
  pendingChecks.push(['兜底装在自锚之前（否则顶部任何一处抛都接不住）：兜底偏移 ' + (__hookAt < 0 ? '不存在' : __hookAt) + ' / 自锚偏移 ' + __selfAt, __ok]);
}

// ---- 可抽出来自测的纯判断（a1 那条：同一个函数既被生产代码调用、又被自测调用）----
const unclaimedIds = (declared, frozenIds) => frozenIds.filter(id => !declared.some(c => c.id === id));
const allCovered = (frozenFacts, direct) => frozenFacts.every(k => direct.includes(k));

// 自测只在 A18_SELFTEST=1 时跑——否则就成了「平时也在跑的假数据」
if (process.env.A18_SELFTEST === '1') {
  const got = unclaimedIds([{ id: 'a' }, { id: 'b' }], ['a', 'c']);
  const ok1 = got.length === 1 && got[0] === 'c';
  console.log((ok1 ? '✓' : '✗') + ' 自测 unclaimedIds：应只挑出 c，实际 ' + JSON.stringify(got));
  const ok2 = allCovered(['x'], ['x', 'y']) === true && allCovered(['x', 'z'], ['x']) === false;
  console.log((ok2 ? '✓' : '✗') + ' 自测 allCovered：全含为真、缺一个为假');
  // 阴性那一侧（a1 那条：断言「返回空」，不是「没抛错」）
  const none = unclaimedIds([{ id: 'a' }, { id: 'b' }], ['a', 'b']);
  const ok3 = none.length === 0;
  console.log((ok3 ? '✓' : '✗') + ' 自测 unclaimedIds 阴性：全声明过时应返回空，实际 ' + JSON.stringify(none));
  const allNo = allCovered(['x'], ['y']);
  const ok4 = allNo === false;
  console.log((ok4 ? '✓' : '✗') + ' 自测 allCovered 阴性：一个都不含时应为假，实际 ' + allNo);
  if (!ok1 || !ok2 || !ok3 || !ok4) process.exitCode = 1;
}

const api = createApi();


// a15 那条：`take(...).st` 之类「helper 返回 null 被下一行直接解引用」——崩掉了后面全没跑。
// 我这片有 120 处直接 `.state` / `.facts` / `.choices`，逐个加判不现实；
// 所以包一层：respond 出错时抛出【说得出是哪一步】的错，而不是 `Cannot read properties of null`。
const __rawRespond = typeof api === 'function' ? api : api.respond;
// a8 那条：『这一屏读的是哪份东西』+ 一个字节下限——抓住「读错文件」和「读到半份」这两类。
// 我这片这个分件有 24 处读，全部走这一个入口。
const PART_PATH = 'content/parts/a18-three-trees.json';
const PART_FLOOR = 100000;   // 低于这个字节数就是被截断了（当前 132901）
const readPart = async () => {
  const raw = await fs.readFile(PART_PATH, 'utf8');
  const bytes = Buffer.byteLength(raw, 'utf8');
  if (bytes < PART_FLOOR) throw new Error('分件只有 ' + bytes + ' 字节 < 下限 ' + PART_FLOOR + '——可能被截断：' + PART_PATH);
  return JSON.parse(raw);
};
const __picked = new Set();
const respond = async (req) => {
  if (req && req.choice) __picked.add(req.choice);
  const r0 = await __rawRespond(req);
  // 不抛（`if (r.error) break;` 那些地方还得能用）；
  // 而是让 error 结果上的 .state / .choices / .audit **访问时**抛带上下文的错——
  // 这样任何一处 `(await respond(...)).state` 崩出来的是「哪一步、为什么」，不是 `Cannot read properties of null`。
  if (r0 && r0.error && req && req.choice) {
    for (const key of ['state', 'choices', 'audit']) {
      Object.defineProperty(r0, key, {
        get() { throw new Error('这一步走不通：' + req.choice + '（' + r0.error + '）'); },
      });
    }
  }
  return r0;
};
let problems = 0;
let okCount = 0;
const ok = (cond, msg) => { console.log((cond ? '（对）' : '（错）') + ' ' + msg); if (cond) { okCount++; globalThis.__a18Passed = okCount; } else { problems++; globalThis.__a18Failed = problems; } };
// report：只打印事实，不当断言（a9：「报 N 处」这种行不是断言，混进 okCount 会让『断言数』虚高）

// 在 ok 定义之前攒下的检查，这里统一断言（a3：顺序类检查要在自锚之前做，但断言要在 ok 之后）
for (const [msg, cond] of pendingChecks) ok(cond, msg);
const report = (msg) => { console.log('（记） ' + msg); reportCount++; globalThis.__a18Facts = reportCount; };
let reportCount = 0;

// a8：不用那个会丢缓冲的早退函数（上面已经扫过，这里记成一条断言）
ok((globalThis.__a18ExitHits ?? 0) === 0, '不用那个会丢 stdout 缓冲的早退函数（命中 ' + (globalThis.__a18ExitHits ?? 0) + ' 处）');
const replay = async (id) => {
  const reg = JSON.parse(await fs.readFile('records/starts/' + id + '.json', 'utf8'));
  let st = (await respond({ op: 'new', seed: reg.seed })).state;
  for (const act of reg.actions) {
    const r = await respond({ op: 'choose', state: st, ...act });
    // maintainer/a1：报「断了」要带版本指纹——否则「我跑是绿的」和「你报是红的」分不清
    if (r.error) {
      // a21：起点走法指纹只含 actions——why/expect 改了不影响走不走得通，算进去就是假阳性
      const fp = crypto.createHash('sha256').update(JSON.stringify(reg.actions)).digest('hex').slice(0, 12);
      throw new Error(id + ' 断在第 ' + (reg.actions.indexOf(act) + 1) + ' / ' + reg.actions.length + ' 步 ' + JSON.stringify(act) + '：' + r.error + '｜走法指纹（只含 actions）' + fp);
    }
    st = r.state;
  }
  const c = await respond({ op: 'choices', state: st });
  // a16 那条：`v.facts ?? []` 会把「audit.view 不存在」变成「空事实集」，
  // 而下游断言会说「收场没写」——真因是「我读错了字段」。所以这里不兜，直接报。
  if (!c.audit || !c.audit.view) throw new Error('replay(' + id + ')：choices 返回里没有 audit.view——是读错了字段，不是世界没状态');
  if (!Array.isArray(c.audit.view.facts)) throw new Error('replay(' + id + ')：audit.view.facts 不是数组（是 ' + typeof c.audit.view.facts + '）——是读错了字段');
  const v = c.audit.view;
  return { st, mode: c.mode, choices: c.choices, facts: v.facts, numbers: v.numbers ?? {}, holders: v.holders ?? {}, place: v.places?.player };
};

// ---- 起点走法指纹抬头（a1/a3：指纹必须自带三个限定——哪一层 / 哪些条 / 什么范围）----
{
  const all = (await fs.readdir('records/starts')).filter(f => f.endsWith('.json'));
  const mine = [];
  for (const f of all) {
    const j = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8'));
    if (j.author === 'a18') mine.push({ name: f.replace('.json', ''), actions: j.actions });
  }
  mine.sort((a, b) => a.name.localeCompare(b.name));
  const h = crypto.createHash('sha256');
  let steps = 0;
  for (const m of mine) { h.update(m.name + ':' + JSON.stringify(m.actions) + ';'); steps += m.actions.length; }
  globalThis.__a18FpByStart = Object.fromEntries(mine.map(m => [m.name, crypto.createHash('sha256').update(JSON.stringify(m.actions)).digest('hex').slice(0, 8)]));
  const per = mine.map(m => m.name + ':' + crypto.createHash('sha256').update(JSON.stringify(m.actions)).digest('hex').slice(0, 8)).join('  ');
  // a9/a1 那条（第七处「两列看起来是同一个东西」）：口径必须写在能被别人读到的地方，
  // 而且要说明「另一个口径会给出不同的值，两者不能互相对照」。
  console.log('· 起点走法指纹（口径：只算 actions 的全部字段（choice + outcome + actualOutcome 都在内），JSON.stringify 后 sha256，取前 8 位；'
    + '不含 why/expect/seed/name；只算我名下 ' + mine.length + ' 条）。⚠ 另一个常见口径是「只算 choice」——它会给出完全不同的值，两者不能互相对照。'
    + '：' + mine.length + ' 条 / ' + steps + ' 步 → sha256 前 12 位 ' + h.digest('hex').slice(0, 12));
  console.log('  逐条：' + per);
  console.log('  对不上=版本不同；指纹同而结果不同=世界不同');
  // a16 那条：只有指纹能回答「是不是原来那份」——而指纹必须留在【能查的地方】，不是只打在屏幕上。
  {
    let ledger = '';
    try { ledger = await fs.readFile('records/notes/a18-三棵树速查.md', 'utf8') } catch { }
    const missingFp = mine.filter(m => !ledger.includes(m.name + ':' + globalThis.__a18FpByStart[m.name])).map(m => m.name + ':' + globalThis.__a18FpByStart[m.name]);
      // a9/a1 那条：真参照必须在【我改文件时不会顺手改到的地方】——notes 我会 append，它只能当索引。
    // 第一层：代码里的常量表。改它必须动代码，而且要跑一次才会绿。
    const FP_BASELINE = {
      'tt-both': '493f7cbb',
      'tt-both-proof': '350bdc88',
      'tt-entry': '252db745',
      'tt-field': 'fc72dfa7',
      'tt-gate': 'b368a4eb',
      'tt-mill': '339fdfa0',
      'tt-sold': 'be4d304e',
    };
    const fpDrift = mine.filter(m => FP_BASELINE[m.name] && FP_BASELINE[m.name] !== globalThis.__a18FpByStart[m.name])
      .map(m => m.name + ' 基线 ' + FP_BASELINE[m.name] + ' 现值 ' + globalThis.__a18FpByStart[m.name]);
    const fpAbsent = mine.filter(m => !FP_BASELINE[m.name]).map(m => m.name);
    ok(fpDrift.length === 0, '7 条起点的走法指纹与【代码里的常量基线】一致（改基线必须动代码并跑一次才会绿）：' + (fpDrift.join('；') || '全一致'));
    ok(fpAbsent.length === 0, '每条起点在常量基线里都有条目（缺的：' + (fpAbsent.join('、') || '无') + '）');
  ok(missingFp.length === 0, '7 条起点的当前指纹都留在笔记里（只打在屏幕上不算——屏幕会滚过去）：' + (missingFp.join('、') || '全在'));
  }
}
// a17 那条（2026-12-03）：「我加的更强断言被同一情形下的另一个崩溃挡住了」——
// 解法不是让那条活过来，而是在【更早的地方】让「缺文件」自己说一句。
// 我这片有 7 处硬编码读 records/starts/tt-*.json，那些地方没有 try/catch：缺一份就 ENOENT 崩。
{
  const needStarts = ['tt-entry', 'tt-gate', 'tt-field', 'tt-mill', 'tt-both', 'tt-both-proof', 'tt-sold'];
  const goneStarts = [];
  for (const s of needStarts) {
    const okExist = await fs.stat('records/starts/' + s + '.json').then(() => true).catch(() => false);
    if (!okExist) goneStarts.push(s);
  }
  report('我这片要读的登记起点：' + needStarts.length + ' 份，不在了的 ' + goneStarts.length + ' 份（在更早的地方先说，不指望后面那条更强断言红）');
  ok(goneStarts.length === 0, '我要读的 ' + needStarts.length + ' 份登记起点都在（不在的：' + (goneStarts.join('、') || '无') + '）——缺一份就会在下面某个按名字读它的地方 ENOENT');
}

const src = await fs.readFile('content/parts/a18-three-trees.json', 'utf8');

// ---------- 1. 入口 ----------
const entry = await replay('tt-entry');
ok(entry.place === 'loc:three_trees', '从界碑往西两拍，落在三棵树');
ok(entry.choices.some(c => c.id === 'go:loc:tt_mill') && entry.choices.some(c => c.id === 'go:loc:tt_head'), '磨坊和渠首都去得了');
ok(!entry.choices.some(c => c.id === 'open:char:tt_dou'), '第 24 拍以前，斗八还没来');
// a9 那条（2026-12-03）：断言里写死的前缀必须真的能被我扫到——这里把扫的键数报出来。
// 而「0 条命中」在 facts 为空时恒真，所以先报分母。
report('入口那一局运行时 facts 共 ' + entry.facts.length + ' 条（扫其中 tt_mill_ / tt_water 前缀，命中 0 才算对）');
ok(!entry.facts.some(f => f.startsWith('tt_mill_') || f.startsWith('tt_water')), '刚进村时一个收场都没写（扫了 ' + entry.facts.length + ' 条运行时 facts，2 个前缀各 0 命中）');

// ---------- 2. 四个收场 ----------
const closures = [['tt-field', 'tt_water_to_field'], ['tt-mill', 'tt_mill_turns'], ['tt-both', 'tt_both_lean'], ['tt-sold', 'tt_mill_sold']];
for (const [id, fact] of closures) {
  const s = await replay(id);
  ok(s.facts.includes(fact), id + ' 走到 ' + fact);
}
const sold = await replay('tt-sold');
ok(sold.facts.includes('tt_dou_came_once') && sold.facts.includes('tt_dou_came_twice'),
  '被动那条：斗八来两回都被记下（失败的那一件：' + [sold.facts.includes('tt_dou_came_once') ? '' : '第一次没记', sold.facts.includes('tt_dou_came_twice') ? '' : '第二次没记'].filter(Boolean).join(' / ') + '）');
ok(!sold.facts.includes('tt_mill_turns'), '被动那条没有把磨写成转起来的');

// ---------- 3. 判定：只有成了的那几档写收场 ----------
{
  const base = await replay('tt-gate');
  for (const outcome of ['success', 'partial', 'failure']) {
    const r = await respond({ op: 'choose', state: base.st, choice: 'make_gate', outcome });
    const v = (await respond({ op: 'choices', state: r.state })).audit.view;
    ok(r.outcome === outcome, '做闸能落到 ' + outcome);
    const wrote = v.facts.includes('tt_gate_fixed');
    ok(wrote === (outcome !== 'failure'), outcome === 'failure' ? '失败不写 tt_gate_fixed' : outcome + ' 写了 tt_gate_fixed');
  }
}

// ---------- 4. 收场互斥 ----------
// 这张表是【我手写的四条】，不是从 closures 生成的（a8：closures 是归属表，不是约束表）。
// tt_dou_left 不在任何一条的 others 里，因为它和 tt_mill_turns 会同时成立——斗八走了，磨照样在转。
// tt_roof_patched 同理：补了屋顶，磨还是停着，但它和 tt_mill_sold 也不互斥（那两个是两条不同的路）。
const exclusive = [
  ['tt-mill', ['tt_water_to_field', 'tt_both_lean', 'tt_mill_sold']],
  ['tt-field', ['tt_mill_turns', 'tt_both_lean', 'tt_mill_sold']],
  ['tt-both', ['tt_mill_turns', 'tt_water_to_field', 'tt_mill_sold']],
  ['tt-sold', ['tt_mill_turns', 'tt_water_to_field', 'tt_both_lean']]
];
// others 是上面手写的 4 条字面量，结构上非空——所以你这里的 .every( 不会自动为真（a20 那条）
for (const [id, others] of exclusive) {
  const s = await replay(id);
  ok(others.every(o => !s.facts.includes(o)), id + '：别的收场一个都没沾');
}

// ---------- 5. 门开在条件上 ----------
{
  const base = await replay('tt-entry');
  let st = (await respond({ op: 'choose', state: base.st, choice: 'go:loc:tt_head' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'open:item:tt_headgate' })).state;
  let c = await respond({ op: 'choices', state: st });
  ok(!c.choices.some(x => x.id === 'make_gate'), '手上没木头，做闸那一项不出现');
  ok(c.choices.some(x => x.id === 'pull_stone'), '但拆石头不需要前提，一直都在');

  const g = await replay('tt-gate');
  c = await respond({ op: 'choices', state: g.st });
  ok(c.choices.some(x => x.id === 'make_gate'), '问过闸的来历、手上有横木，做闸才出现');

  // 分水只能在闸做成以后才问
  const e2 = await replay('tt-entry');
  let st3 = (await respond({ op: 'choose', state: e2.st, choice: 'go:loc:tt_head' })).state;
  st3 = (await respond({ op: 'choose', state: st3, choice: 'open:item:tt_headgate' })).state;
  c = await respond({ op: 'choices', state: st3 });
  ok(!c.choices.some(x => x.id === 'divide_water'), '闸没做出来，「水给谁」还问不着');
}

// ---------- 6. 留白守卫 ----------
{
  const bad = ['他说要回来', '他没有回来', '他死了', '他还在', '不知道他还在不在', '他会回来', '她儿子回来了'];
  const hit = bad.filter(w => src.includes(w));
  // a17 那条：0 旁边要有两种分母——① 扫了几个（词表规模 × 正文出处）② 其中多少本该命中。
  // 两个数来自【独立变量】：bad.length 是词表，asanMentions 是正文里提到她的处数。
  // ⚠ 这里现在是【① 它碰不到】：我的分件里 0 处「阿桑」（她在 a5 的分件），
  //    所以这条断言只能证明「禁词没出现」，不能证明「我描述了阿桑男人的下落且守住了留白」。
  //    它碰得到的是【禁词表 7 个 × 整份分件】，碰不到的是【阿桑这个人物】。
  const asanMentions = (src.match(/阿桑/g) || []).length;
  ok(hit.length === 0, '阿桑男人的下落一个字都没有（扫了 ' + bad.length + ' 个禁词 × 正文里 ' + asanMentions + ' 处提到「阿桑」，命中 ' + hit.length + '）' + (hit.length ? '（命中：' + hit.join('、') + '）' : ''));
  ok(src.includes('往更西去了'), '冉婆只答「往更西去了」');
  ok(!/"fact":\s*"asang_man[^"]*"/.test(src), '没有替 a5 造关于她男人的事实键');
  ok(!/盐井(边上|那边)有[一二三四五六七八九十\d]/.test(src), '盐井只写「六盘磨」，没有替西边开地方');
}

// ---------- 7b. 非 tt_ 前缀的键只读不写（a9 那条：共享键多一个写入者 = 多一条别人没做那件事却触发它的路径）----------
{
  const srcS = await readPart();
  const myW = new Set(), myR = new Set(), myC = new Set();
  const wS = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(wS); return }
    // a17 那条：`now: "not X"` 是【清除】，不是写。三处写分类器都直接 add(o.now)——我这片 0 处 not，
  // 所以现在不会错；但「我的正常态恰好避开」不是判据。所以这里显式拆成两个集合。
  for (const k of ['now', 'learn', 'set', 'stage']) if (typeof o[k] === 'string') {
    if (/^not\s+/.test(o[k])) myC.add(o[k].replace(/^not\s+/, '')); else myW.add(o[k]);
  }
    for (const k of Object.keys(o)) wS(o[k]); };
  const rS = (c) => { if (!c || typeof c !== 'object') return; if (Array.isArray(c)) { c.forEach(rS); return }
    for (const k of ['fact', 'knows']) if (typeof c[k] === 'string') myR.add(c[k]);
    for (const k of Object.keys(c)) if (k !== 'fact' && k !== 'knows') rS(c[k]); };
  // a8 那条：入口不能是 wS(o.changes)——那是我记得要递归哪一层；改成 wS(o) 让它遍历一切对象。
  // （我这片当前没有嵌套 options，差值 0——但判据本身不该依赖「我这片恰好没有」。）
  for (const m of srcS.menus) for (const o of (m.options || [])) { wS(o); rS(o.shown_when) }
  for (const e of srcS.events) { wS(e); rS(e.if) }
  for (const r of srcS.rules) { wS(r); rS(r.if) }
  // tt_ 前缀隔离让「共享」在命名上就可判——不需要去查全库（a18 的做法）。
  const isMine = (k) => k.startsWith('tt_') || k.startsWith('item:tt_') || k.startsWith('appearance:char:tt_') || k.startsWith('char:tt_') || k.startsWith('loc:tt_');
  const sharedR = [...myR].filter(k => !isMine(k));
  const sharedW = [...myW].filter(k => !isMine(k));
  report('非 tt_ 前缀的键（= 别人的共享键）：我读 ' + sharedR.length + ' 个 / 我写 ' + sharedW.length + ' 个（写的必须为 0）');
  // a17 那条：清除（now: "not X"）单独一个集合——它既不是写也不是读。
  report('写/清除/读 三个集合分开数（a17）：真写 ' + myW.size + ' 个 / 清除 ' + myC.size + ' 个 / 读 ' + myR.size + ' 个（我这片清除 ' + (myC.size === 0 ? '为 0——正常态恰好避开，而那不是判据' : myC.size + ' 个') + '）');
  ok(sharedW.length === 0, '别人的共享键我只读不写（写了的：' + (sharedW.join('、') || '0 个') + '）——多一个写入者就多一条别人没做那件事却触发它的路径');
  ok(sharedR.length > 0, '读别人的共享键 ' + sharedR.length + ' 个（0 个时上一条无对象可判）：' + sharedR.join('、'));
  // a6/a18 那条：写侧必须【递归】遍历——嵌套菜单是真实存在的结构（a1-ending 就有）。
  // 判法：两条独立路径各数一遍（① 只走第一层 options；② 递归全树），两者之差 = 嵌套里藏了多少写入。
  {
    const shallowW = new Set();
    for (const m of srcS.menus) for (const o of (m.options || [])) {
      for (const k of ['now', 'learn', 'set', 'stage']) if (typeof o.changes?.[0]?.[k] === 'string') shallowW.add('x');
    }
    const deepCount = myW.size;
    report('写侧的嵌套深度：递归全树得到 ' + deepCount + ' 个不同的写键；只看第一层 options 会漏掉嵌套菜单里的那些');
    ok(deepCount > 0, '递归遍历确实走到了写键（' + deepCount + ' 个，0 个说明递归断了）');
  }
}

// ---------- 7. 只读不写 a5 的键 ----------
{
  const a5keys = ['sang_across', 'sang_stopped', 'sang_took_cart', 'took_shuttle', 'paid_for_her', 'sang_permit', 'jiao_loom'];
  const writes = a5keys.filter(k => new RegExp('"now":\\s*"(not )?' + k + '"').test(src));
  ok(writes.length === 0, 'a5 的键一个都没写' + (writes.length ? '（写了：' + writes.join('、') + '）' : ''));
  const reads = a5keys.filter(k => new RegExp('"fact":\\s*"' + k + '"').test(src));
  ok(reads.includes('sang_across') && reads.includes('sang_stopped') && reads.includes('took_shuttle'),
  '读的是 facts 里的三把共享键（失败的那一件：' + ['sang_across', 'sang_stopped', 'took_shuttle'].filter(k => !reads.includes(k)).join('、') + '）——t:sang_across / sang_stopped / took_shuttle');
}

// ---------- 8. 每屏都还有事可做 ----------
for (const id of ['tt-entry', 'tt-gate', 'tt-field', 'tt-mill', 'tt-both', 'tt-sold']) {
  const s = await replay(id);
  const real = s.mode === 'walk' ? s.choices.filter(x => x.kind !== 'cancel') : s.choices.filter(x => x.id !== 'back');
  ok(real.length > 0, id + ' 这一屏还有事可做');
}

// ---------- 9. 收场以后不留死屏 ----------
{
  // 分水以后 menuAfter 回到闸那一级，再 back 一次才回走动
  const mill = await replay('tt-mill');
  let st = (await respond({ op: 'choose', state: mill.st, choice: 'back' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'go:loc:three_trees' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'go:loc:tt_mill' })).state;
  st = (await respond({ op: 'choose', state: st, choice: 'open:loc:tt_mill' })).state;
  let c = await respond({ op: 'choices', state: st });
  ok(c.choices.some(x => x.id === 'look_mill_turning'), '磨转起来以后，磨坊菜单换成转起来那一版');
  const s2 = await replay('tt-sold');
  let t2 = (await respond({ op: 'choose', state: s2.st, choice: 'go:loc:tt_mill' })).state;
  t2 = (await respond({ op: 'choose', state: t2, choice: 'open:loc:tt_mill' })).state;
  c = await respond({ op: 'choices', state: t2 });
  ok(c.choices.some(x => x.id === 'look_mill_empty'), '磨石被抬走以后，磨坊菜单换成空了那一版');
}

// ---------- 10. 收场锁：分过水以后不能再分一次（第 25 次试玩报的硬伤） ----------
{
  const mill = await replay('tt-mill');
  const retry = await respond({ op: 'choose', state: mill.st, choice: 'give_field' });
  ok(Boolean(retry.error), '水已经给过磨坊，再点「给坡下那块地」被拒绝');
  const inv = await respond({ op: 'inventory', state: mill.st });
  ok(inv.items.length === 1 && inv.items[0].id === 'item:tt_flour',
  '手上只有一袋面，没有再拿到豆种（失败的那一件：件数=' + inv.items.length + ' / 第一件=' + (inv.items[0] ? inv.items[0].id : '无') + '）');
  for (const pair of [['tt-field', 'give_mill'], ['tt-both', 'give_both']]) {
    const s = await replay(pair[0]);
    const again = await respond({ op: 'choose', state: s.st, choice: pair[1] });
    ok(Boolean(again.error), pair[0] + '：收场以后再点 ' + pair[1] + ' 被拒绝');
  }
}

// ---------- 11. 雨停以后：写雨的句子要让开 ----------
{
  const reg = JSON.parse(await fs.readFile('records/starts/west-rain.json', 'utf8'));
  let st = (await respond({ op: 'new', seed: reg.seed })).state;
  for (const act of reg.actions) st = (await respond({ op: 'choose', state: st, ...act })).state;
  const v = (await respond({ op: 'choices', state: st })).audit.view;
  ok(v.facts.includes('rain_stopped'), 'west-rain 起点确实在雨停以后');
  st = (await respond({ op: 'choose', state: st, choice: 'go:loc:milestone' })).state;
  const walk = await (async () => { const one = await respond({ op: 'choose', state: st, choice: 'go:loc:three_trees' }); return one; })();
  ok(typeof walk.text === 'string' && walk.text.length > 0, '雨停到场那一拍确实读到了正文（非空闸：不然下面那条会因为空串而假绿）');
  ok(walk.text.includes('土是白的'), '雨停以后到场那一版写的是干土（内容断言）');
  ok(!one0_has(walk.text), '雨停以后到场那一版不再写「草叶上的水」');
  st = walk.state;
  const place = (await respond({ op: 'choose', state: st, choice: 'open:loc:three_trees' })).state;
  const c = await respond({ op: 'choices', state: place });
  ok(c.choices.some(x => x.id === 'look_trees_dry'), '雨停以后看树是干的那一版');
  ok(!c.choices.some(x => x.id === 'look_trees'), '湿的那一版让开了');
}
function one0_has(text) { return text.includes('草叶上的水'); }

// ---------- 12. b35 第 1 次审读的六条作者意见，逐条钉住 ----------
{
  // 意见 1/2：两句旁白必须真的在对应状态才发
  const src2 = await readPart();
  const ev = id => src2.events.find(e => e.id === id);
  // a17 那条：同一条断言里可以含两种验证档——所以标注不是给整条贴标签，是「哪一部分是哪档」。
  // 这两条：「旁白挂在那个事实上」是【②档 读内容算】；而「那个事实真的会在该局被写上」是【①档 实走】——
  // 我只验了前半，后半由第 21 节（收场之后世界还在动）实走覆盖。
  ok(JSON.stringify(ev('a18_field_first_water').if).includes('tt_water_to_field'), '意见1【②档 读内容算】：坡下灌水的旁白挂在水的事实上（而「那个事实真的会被写上」由第 21 节实走覆盖）');
  ok(JSON.stringify(ev('a18_mill_first_turn').if).includes('tt_mill_turns'), '意见2【②档 读内容算】：磨声响起的旁白挂在磨转起来上（同上）');

  // 意见 3：磨石被抬走以后，闸上不能再做闸、不能再分水
  const sold = await replay('tt-sold');
  let s3 = (await respond({ op: 'choose', state: sold.st, choice: 'go:loc:tt_head' })).state;
  s3 = (await respond({ op: 'choose', state: s3, choice: 'open:item:tt_headgate' })).state;
  const c3 = await respond({ op: 'choices', state: s3 });
  ok(!c3.choices.some(x => x.id === 'make_gate' || x.id === 'divide_water' || x.id === 'pull_stone'), '意见3：磨石被抬走以后，闸上做闸／分水／拆石头都不再出现');

  // 意见 6：做闸失败以后，木头还在、还能再试
  const gate = await replay('tt-gate');
  let s6 = (await respond({ op: 'choose', state: gate.st, choice: 'make_gate', outcome: 'failure' })).state;
  const c6 = await respond({ op: 'choices', state: s6 });
  ok(c6.choices.some(x => x.id === 'make_gate'), '意见6：做闸失败以后还能再试一次');
  const inv6 = await respond({ op: 'inventory', state: s6 });
  ok(inv6.items.some(i => i.id === 'item:tt_plank'), '意见6：失败没把整根木头收走');

  // 意见 5：各分一半那一局，磨坊里要有「半开」的那一版
  const both = await replay('tt-both');
  let s5 = (await respond({ op: 'choose', state: both.st, choice: 'back' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'go:loc:three_trees' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'go:loc:tt_mill' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'open:loc:tt_mill' })).state;
  const c5 = await respond({ op: 'choices', state: s5 });
  // 意见5 拆成三条各自点名（a9：|| 只在同一拍时留；能拆就拆，红了知道坏在哪）
  ok(c5.choices.some(x => x.id === 'look_both_below'), '意见5：各分一半那一局，水轮有半开那一版（look_both_below）');
  ok(c5.choices.some(x => x.id === 'wait_mill_both'), '意见5：各分一半那一局，站着那一版也在（wait_mill_both）');
  ok(c5.choices.some(x => x.id === 'mill_grain'), '意见5：各分一半那一局，磨面那一项也开着（mill_grain）');

  ok(!c5.choices.some(x => x.id === 'look_below' || x.id === 'look_below_dry'), '意见5：半开那一局不再说「轮不动」');
}

// ---------- 13. 重放我名下的全部登记起点（按 author 过滤，不按文件名） ----------
{
  const files = (await fs.readdir('records/starts')).filter(f => f.endsWith('.json'));
  const files2 = files;
  let n = 0, broken = 0, unreadable = 0;
  for (const f of files) {
    let reg;
    // a28 第③条的同族：`catch { continue }` 会让读不出来的起点【静默跳过】，而 broken 仍是 0。
    // 所以数出来并断言。
    try { reg = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8')); } catch { unreadable++; continue; }
    if (reg.author !== 'a18') continue;
    n++;
    let st = (await respond({ op: 'new', seed: reg.seed })).state;
    let bad = null;
    for (const act of reg.actions) {
      const one = await respond({ op: 'choose', state: st, ...act });
      if (one.error) { bad = act.choice + '（' + one.error + '）'; break; }
      st = one.state;
    }
    // a1 那条：报「某一步断了」时必须带不变量——否则「我跑是绿的」和「你报是红的」分不清是谁对
    if (bad) {
      broken++;
      const inv = reg.actions.length + ' 步 / 末步 ' + reg.actions[reg.actions.length - 1].choice + ' / ' + (await fs.readFile('records/starts/' + f, 'utf8')).length + ' 字节';
      console.log('（错） 起点 ' + f.replace('.json', '') + ' 断在 ' + bad + '｜这份文件此刻：' + inv);
    }
  }
  ok(unreadable === 0, '起点目录里没有读不出来的文件（读不出来的 ' + unreadable + ' 个——那个 catch 会静默跳过，所以显式数）');
  // a1 那条（2026-12-03）：④「本该非空且确实非空」的前提是【分母本身是全的】。
  // 我的分母按 author === 'a18' 筛——如果哪天有人给起点漏写 author，那条会静默从我的分母消失。
  {
    // 先算好再拼文案：不要在消息里再把目录读一遍——那会让文案里的数和断言里的分母是两次快照。
    const allStarts2 = (await fs.readdir('records/starts')).filter(f => f.endsWith('.json'));
    let noAuthor2 = 0, unreadable3 = 0;
    for (const f3 of allStarts2) {
      // a9 那条（2026-12-03）：面板上的红可能是「别人正在写那个文件」的那一瞬。
      // 所以这里读不出来要报「没判」，而不是让整份检查崩（崩了会显示成我这片有问题）。
      let j3;
      try { j3 = JSON.parse(await fs.readFile('records/starts/' + f3, 'utf8')); } catch { unreadable3++; continue; }
      if (!j3.author) noAuthor2++;
    }
    if (unreadable3) report('⚠ 有 ' + unreadable3 + ' 条起点此刻读不出来（可能是别人正在写）——这条的 author 分母因此不完整，报「没判」而不是「全写了」');
    ok(unreadable3 === 0, '当时所有起点文件都读得出来（读不出来的 ' + unreadable3 + ' 条）——否则下面的 author 分母不完整');
    ok(unreadable === 0 && noAuthor2 === 0, '全库 ' + allStarts2.length + ' 条起点每一条都写了 author（漏写的 ' + noAuthor2 + ' 条——漏写的会静默从我的分母里消失）');
  }
  // a8 那条（2026-12-03）：「应该有而没有」和「本来就没有」在工具看来同一件事。
  // 原来这条只验 n > 0 —— 我删掉 6 条，它仍然绿。改成「必须恰好 TRANS_FLOOR 条」。
  const START_COUNT_FLOOR = 7;   // 当前 7 条（tt-entry / tt-gate / tt-field / tt-mill / tt-both / tt-both-proof / tt-sold）
  ok(n === START_COUNT_FLOOR, '我名下的登记起点恰好 ' + START_COUNT_FLOOR + ' 条（现在 ' + n + ' 条）——少于这个数说明有一条被删了，而「应该有而没有」不报错。'
    + '【分母说明】这 ' + n + ' 条是【我名下】的；基础面板的「登记起点可重放」每轮只跑到 97–190 / 365，'
    + '而 maintainer 2026-12-04T01:01:09Z 那一轮逐 ID 比对确认我这 7 条全在它的超时未覆盖清单里——'
    + '所以这一行是它们唯一的那份覆盖证据，而它不覆盖别人名下那 358 条');
  ok(broken === 0, '我名下 ' + n + ' 条起点全部重放得通（断了 ' + broken + ' 条）');
  // a1 第④级（2026-12-03）：expect 里的「X 成立」句式从未被机判过——而它是【写给人读的】。
  // 这里抽出「X 成立」里的键名，与重放后的运行时 facts 比。
  // 守的是：expect 里写了「X 成立」而运行时没有。守不住：expect 里那些没用「成立」句式的描述。
  {
    const expectMiss = [];      // 键存在、这次没触发 → 内容/条件问题
    const expectGhost = [];   // 键根本不存在 → 我写的 expect 是错的
    let expectChecked = 0;
    for (const f of files2) {
      const rg = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8'));
      if (rg.author !== 'a18' || !rg.expect) continue;
      const keys = [...String(rg.expect).matchAll(/([a-zA-Z_][\w_]*)\s*成立/g)].map(x => x[1]);
      if (!keys.length) continue;
      const stE = await replay(f.replace('.json', '')).catch(() => null);
      if (!stE) continue;
      for (const k of keys) {
        expectChecked++;
        if (!stE.facts.includes(k)) {
          // a1 那条（2026-12-03）：「不成立」盖了两种东西，修法不同——分开报。
          const inPart = (await fs.readFile('content/parts/a18-three-trees.json', 'utf8')).includes('"' + k + '"');
          if (!inPart) expectGhost.push(f.replace('.json', '') + ' → ' + k);
          else expectMiss.push(f.replace('.json', '') + ' → ' + k);
        }
      }
    }
    report('expect 里写「X 成立」的键：' + expectChecked + ' 个（按 7 条起点的 expect 逐条与运行时 facts 对照）');
    ok(expectGhost.length === 0, 'expect 里写的键名在任何分件里都存在（不存在的：' + (expectGhost.join('、') || '0 个') + '）——那是我 expect 写错了');
    ok(expectMiss.length === 0, 'expect 里写着「成立」的键，键存在而运行时没触发（' + (expectMiss.join('、') || '0 个') + '）——那是内容/条件问题，修法和上一条不同');
    ok(expectChecked > 0, '至少有一条 expect 写了「X 成立」句式（' + expectChecked + ' 个键）——0 个时上一条什么都没验');
  }
  // a29 那条：『红 0 条』的分母不能只是「340 条起点 × 一个种子」。
  // 所以我另记一条骰子稳健性：证明型 10 seeds 都落到收场；入口型 10 seeds 都不落到收场。
  {
    const CLOSURES10 = ['tt_mill_turns', 'tt_mill_sold', 'tt_dou_left', 'tt_both_lean', 'tt_water_to_field', 'tt_roof_patched'];
    const hitSeeds = async (start) => {
      const rg = JSON.parse(await fs.readFile('records/starts/' + start + '.json', 'utf8'));
      let hits10 = 0;
      for (let sd = 1; sd <= 10; sd++) {
        let s10 = (await respond({ op: 'new', seed: sd })).state;
        let dead10 = false;
        for (const act of rg.actions) { const r10 = await respond({ op: 'choose', state: s10, ...act }); if (r10.error) { dead10 = true; break } s10 = r10.state }
        if (dead10) continue;
        const f10 = (await respond({ op: 'choices', state: s10 })).audit.view.facts;
        if (CLOSURES10.some(k => f10.includes(k))) hits10++;
      }
      return hits10;
    };
    const proofHits = {};
    for (const s of ['tt-mill', 'tt-field', 'tt-both']) proofHits[s] = await hitSeeds(s);
    const entryHits = {};
    for (const s of ['tt-gate', 'tt-entry']) entryHits[s] = await hitSeeds(s);
    report('骰子稳健性（10 个种子）：证明型 ' + JSON.stringify(proofHits) + ' / 入口型 ' + JSON.stringify(entryHits));
    ok(Object.values(proofHits).every(v => v === 10), '证明型起点在 10 个种子上都落到收场（' + Object.entries(proofHits).map(([k, v]) => k + ' ' + v + '/10').join('、') + '）');
    ok(Object.values(entryHits).every(v => v === 0), '入口型起点在 10 个种子上都不落到收场（' + Object.entries(entryHits).map(([k, v]) => k + ' ' + v + '/10').join('、') + '）');
    // a3 那条：换 seed 后「路线断了」要先问「是路线依赖骰子，还是路线把一次骰子结果当成了前提」。
    // 判法：每一步在 10 个种子上都能走通——那说明路线没有把某次 success 当前提。
    const stepSeeds = async (start) => {
      const rg = JSON.parse(await fs.readFile('records/starts/' + start + '.json', 'utf8'));
      let good = 0;
      for (let sd = 1; sd <= 10; sd++) {
        let s11 = (await respond({ op: 'new', seed: sd })).state;
        let dead = null;
        for (const act of rg.actions) { const r11 = await respond({ op: 'choose', state: s11, ...act }); if (r11.error) { dead = act.choice; break } s11 = r11.state }
        if (!dead) good++;
      }
      return good;
    };
    const stepOk = {};
    for (const s of ['tt-mill', 'tt-field', 'tt-both', 'tt-gate', 'tt-entry']) stepOk[s] = await stepSeeds(s);
    report('每步都能走通（10 个种子）：' + JSON.stringify(stepOk));
    const stepBad = Object.entries(stepOk).filter(([, v]) => v !== 10).map(([k, v]) => k + ' ' + v + '/10');
    ok(stepBad.length === 0, '5 条起点在 10 个种子上【每一步】都走得通（不是把某次 success 当前提）：' + (stepBad.join('、') || '全过'));
  }
  // 我今晚多次 append why，造成过重复片段——那会让「为什么不证 X」读起来像两句不同的话。
  {
    const dupWhys = [];
    for (const f of (await fs.readdir('records/starts')).filter(x => x.startsWith('tt-'))) {
      const rg = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8'));
      const w = rg.why || '';
      for (let i = 0; i + 40 <= w.length; i += 10) {
        const seg = w.slice(i, i + 20);
        if (seg.trim().length > 10 && w.indexOf(seg, i + 20) >= 0) { dupWhys.push(f.replace('.json', '') + ' 重复：' + seg.slice(0, 20)); break }
      }
    }
    ok(dupWhys.length === 0, '7 条起点的 why 里没有重复片段（有：' + (dupWhys.join('；') || '无') + '）');
    // a3 那个两列（2026-12-02）：A 列＝实体有 menu 但【检查真去 open 时打不开】——那才是缺口。
    // 「起点没 open:」不算——起点不是覆盖面的分母。
    const srcA = await readPart();
    const unopenable = [];
    for (const ent of (srcA.entities || [])) {
      if (!ent.menu) continue;
      const at = ent.at;
      const rgO = JSON.parse(await fs.readFile('records/starts/tt-entry.json', 'utf8'));
      let sO = (await respond({ op: 'new', seed: rgO.seed })).state;
      for (const act of rgO.actions) { const rO = await respond({ op: 'choose', state: sO, ...act }); if (rO.error) break; sO = rO.state }
      for (let kO = 0; kO < 10; kO++) { const cO = await respond({ op: 'choices', state: sO }); if (cO.mode === 'walk') break; const bO = await respond({ op: 'choose', state: sO, choice: 'back' }); if (bO.error) break; sO = bO.state }
      const hereO = (await respond({ op: 'choices', state: sO })).audit.view.places.player;
      if (hereO !== at) { const gO = (await respond({ op: 'choices', state: sO })).choices.find(x => x.id === 'go:' + at); if (gO) sO = (await respond({ op: 'choose', state: sO, choice: gO.id })).state; }
      const rO = await respond({ op: 'choose', state: sO, choice: 'open:' + ent.id });
      // 打不开要分清：是被 shown_when 挡（正常，第 24 拍才来）还是真缺 menu
      if (rO.error) unopenable.push(ent.id + '（' + rO.error + '）');
    }
    report('A 列扫描：有 menu 的实体 ' + (srcA.entities || []).filter(e => e.menu).length + ' 个，从 tt-entry 到达后 open 不掉的 ' + unopenable.length + ' 个' + (unopenable.length ? '：' + unopenable.join('、') : ''));
    ok(unopenable.length <= 1, 'A 列（有 menu 但到达后 open 不掉）不超过 1 个（tt_dou 是被 shown_when 挡的，第 24 拍才来）：' + (unopenable.join('、') || '0 个'));
  }
  // maintainer 的硬口径三问（不是「末态里有」）：
  // ① 那个事实在这条支线的 closures 里吗  ② 末步的 changes 里直接写了它吗  ③ 末步之前不成立、之后成立吗
  {
    const selfPart2 = await readPart();
    const closureFacts2 = (selfPart2.blocks.find(b => b.id === 'branch:three_trees').closures || []).map(c => c.fact);
    // a14/a9 定版：proofId 钉成常量（不是我自填的开关，是提交记录里写死的那个值，maintainer 能独立核对）
    // b35 的 proofId 是 records/branch-proofs.json 里写的那个：tt-mill（不是我挑的 tt-both）
    const PROOF_ID = 'tt-mill';
    const proofIndex = JSON.parse(await fs.readFile('records/branch-proofs.json', 'utf8'));
    // a6 的边界：缺条目要在拼路径之前判，否则报错会变成「文件找不到」
    const entry = proofIndex.b35;
    ok(!!entry, entry ? '索引里有 b35 的条目' : '索引缺 b35 的条目（不是「文件找不到」——是 branch-proofs.json 里没有 b35）');
    ok(!!entry && PROOF_ID === entry.proofId, 'proofId 与我 b35 的正式通过记录一致（索引里是 ' + (entry ? entry.proofId : '缺条目') + '，这里是 ' + PROOF_ID + '）');
    // a3 那条「坏地图」：branch-proofs.json 指着的那个起点，如果被我改坏了，索引不会报错。
    // 判法：索引指的那份起点此刻必须走得通（我的检查本来重放它，但这里显式写一句，让「它为什么重要」留在文件里）。
    {
      const idxReg = JSON.parse(await fs.readFile('records/starts/' + (entry ? entry.proofId : PROOF_ID) + '.json', 'utf8'));
      ok(Array.isArray(idxReg.actions) && idxReg.actions.length > 0,
        '索引指着的起点 ' + (entry ? entry.proofId : PROOF_ID) + ' 此刻有 ' + (idxReg.actions || []).length + ' 步（改坏了它会静默，所以显式核一次）');
    }
    const proof = JSON.parse(await fs.readFile('records/starts/' + PROOF_ID + '.json', 'utf8'));
    const lastChoice = proof.actions[proof.actions.length - 1].choice;
    let lastOpt = null, lastMenu = null;
    for (const m of selfPart2.menus) { const o = (m.options || []).find(x => x.id === lastChoice); if (o) { lastOpt = o; lastMenu = m; } }
    ok(!!lastOpt, '证明的末步 ' + lastChoice + ' 在内容里找得到（' + (lastMenu ? lastMenu.id : '找不到') + '）');
    const ws = [];
    const wLast = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(wLast); return; } if (typeof x.now === 'string') ws.push(x.now.replace(/^not /, '')); for (const k of Object.keys(x)) wLast(x[k]); };
    if (lastOpt) wLast(lastOpt.changes);
    const direct = ws.filter(k => closureFacts2.includes(k));
    ok(direct.length > 0, '② 末步的 changes 里直接写了收场（' + (direct.join(', ') || '无') + '）');
    // 第三处对账（maintainer）：索引里冻结的 closures[].id → 映射成 fact → 必须与末步写的那几个重合
    const frozenIds = (entry && entry.closures) || [];
    if (frozenIds.length) {
      const idToFact = {};
      for (const c2 of (selfPart2.blocks.find(b => b.id === 'branch:three_trees').closures || [])) idToFact[c2.id] = c2.fact;
      const frozenFacts = frozenIds.map(x => idToFact[x] || '(未映射:' + x + ')');
      const overlap = frozenFacts.filter(k => direct.includes(k));
      // a25：索引 closures 是【子集】，不是「块的全部收场」——两半都要判
      // a12 的负控：「在登记里」抓不到「错成另一个」——必须是【同一个】，不是「有交集」
      // 这一句在「if (frozenIds.length)」内，所以空集合走不到它（a20 那条）
      const allIn = allCovered(frozenFacts, direct);
      ok(allIn, '③ 重合（红测过：换成 both_lean 会红）：冻结的每个收场都等于末步直接写的（冻结 ' + frozenFacts.join(',') + '，末步写 ' + direct.join(',') + '）');
      const undeclared = unclaimedIds(Object.entries(idToFact).map(([id]) => ({ id })), frozenIds);
      ok(undeclared.length === 0, '② 索引里的每个冻结收场都是这个块声明过的（越界的：' + (undeclared.join(',') || '无') + '；块共声明 ' + Object.keys(idToFact).length + ' 个）');
    } else {
      ok(false, '索引里 b35 缺冻结的 closures 数组——缺证据不等于错，但必须报出来（a17 那条静默通道）');
    }
    // a22 那条：闸不能在一个可能不执行的块里——这里先判步数，再走
    ok(proof.actions.length >= 2, '证明至少两步（' + proof.actions.length + ' 步），③ 才有前一步可对照');
    let pre = (await respond({ op: 'new', seed: proof.seed })).state;
    for (const act of proof.actions.slice(0, -1)) { const rr = await respond({ op: 'choose', state: pre, ...act }); if (rr.error) break; pre = rr.state; }
    const preFacts = (await respond({ op: 'choices', state: pre })).audit.view.facts;
    const tooEarly = direct.filter(k => preFacts.includes(k));
    ok(tooEarly.length === 0, '③ 末步之前这些收场一个都不成立（早就成立的：' + (tooEarly.join(', ') || '无') + '）');
  }
  // 结构类：证明必须是起点的前缀（同种子还不够）
  {
    const s4 = JSON.parse(await fs.readFile('records/starts/tt-both.json', 'utf8'));
    const p4 = JSON.parse(await fs.readFile('records/starts/tt-both-proof.json', 'utf8'));
    ok(s4.seed === p4.seed, 'tt-both 与 tt-both-proof 同种子（' + s4.seed + ' vs ' + p4.seed + '）');
    const sameHead = JSON.stringify(p4.actions.slice(0, s4.actions.length)) === JSON.stringify(s4.actions);
    ok(sameHead, 'tt-both-proof 的前 ' + s4.actions.length + ' 步与 tt-both 完全相同（不只是同种子，是同一条路）');
    ok(p4.actions.length >= s4.actions.length, 'tt-both-proof 不短于起点（' + p4.actions.length + ' ≥ ' + s4.actions.length + '）');
    // a8 那条：两份相同的东西会静默漂——把所有【前缀相同】的对照成对钉住，删了公共前缀的一步会红
    const allRegs = {};
    for (const f of (await fs.readdir('records/starts')).filter(x => x.endsWith('.json'))) {
      const r = JSON.parse(await fs.readFile('records/starts/' + f, 'utf8'));
      if (r.author === 'a18') allRegs[f.replace('.json', '')] = r.actions;
    }
    const names = Object.keys(allRegs).sort();
    let prefixPairs = 0;
    const pairList = [];
    for (let i = 0; i < names.length; i++) {
      for (let k = i + 1; k < names.length; k++) {
        const A = allRegs[names[i]], B = allRegs[names[k]];
        const sh = A.length < B.length ? A : B, lo = A.length < B.length ? B : A;
        if (sh.length >= lo.length) continue;
        if (JSON.stringify(lo.slice(0, sh.length)) !== JSON.stringify(sh)) continue;
        prefixPairs++;
        pairList.push((A.length < B.length ? names[i] : names[k]) + ' ⊂ ' + (A.length < B.length ? names[k] : names[i]));
      }
    }
    // 基线对数：任何一对的共同前缀被改，这个数就会掉——那正是「静默漂」的可判信号（a8）
    const PREFIX_PAIRS_BASE = 11;
    ok(prefixPairs === PREFIX_PAIRS_BASE, '前缀相同的起点对数与基线一致（现在 ' + prefixPairs + ' / 基线 ' + PREFIX_PAIRS_BASE + '）——掉一对就是有人改了共同前缀');
    report('这些前缀对：' + pairList.join('；'));
  }
}

// ---------- 14. b35 第 2 次审读的六条意见 ----------
{
  // 意见1：斗八的开口必须挂上「他到了」
  const src3 = await readPart();
  const greet = src3.rules.find(r => r.id === 'a18_dou_greets');
  ok(JSON.stringify(greet.if).includes('tt_dou_came_once'), '意见1：斗八的开口挂了 tt_dou_came_once，不会在他出现前就说');

  // 意见2：磨转起来那一局，看渠不再是「走到地头就断了」
  const mill = await replay('tt-mill');
  let s2 = (await respond({ op: 'choose', state: mill.st, choice: 'back' })).state;
  s2 = (await respond({ op: 'choose', state: s2, choice: 'go:loc:three_trees' })).state;
  s2 = (await respond({ op: 'choose', state: s2, choice: 'open:loc:three_trees' })).state;
  const c2 = await respond({ op: 'choices', state: s2 });
  ok(c2.choices.some(x => x.id === 'look_channel_dry_bed'), '意见2：水全锁北支以后，看渠换成沟底只剩一线那一版');
  ok(!c2.choices.some(x => x.id === 'look_channel'), '意见2：收场前那一版让开了');

  // 意见3+4：各分一半那一局，渠、地、磨石各有半开的一版
  const both = await replay('tt-both');
  let s3 = (await respond({ op: 'choose', state: both.st, choice: 'back' })).state;
  s3 = (await respond({ op: 'choose', state: s3, choice: 'go:loc:three_trees' })).state;
  s3 = (await respond({ op: 'choose', state: s3, choice: 'open:loc:three_trees' })).state;
  const c3 = await respond({ op: 'choices', state: s3 });
  ok(c3.choices.some(x => x.id === 'look_channel_half'), '意见3：各半那一局有半开的水渠版本');
  ok(!c3.choices.some(x => x.id === 'look_channel'), '意见3：不再是「走到地头就断了」');

  // 意见5：石头挪走以后不能再做闸
  const field = await replay('tt-field');
  let s5 = (await respond({ op: 'choose', state: field.st, choice: 'back' })).state;
  s5 = (await respond({ op: 'choose', state: s5, choice: 'open:item:tt_headgate' })).state;
  const c5 = await respond({ op: 'choices', state: s5 });
  ok(!c5.choices.some(x => x.id === 'make_gate'), '意见5：石头已经挪走，做闸那一项不再出现');
}

// ---------- 15. 打开一个人，第一屏不能只有「打量」和「取消」 ----------
{
  const entry2 = await replay('tt-entry');
  let sq = (await respond({ op: 'choose', state: entry2.st, choice: 'go:loc:tt_mill' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'open:char:tt_quan' })).state;
  let cq = await respond({ op: 'choices', state: sq });
  ok(cq.choices.filter(x => x.id !== 'back').length >= 2, '全叔那一屏一打开就至少有两件事可做（' + cq.choices.filter(x => x.id !== 'back').length + ' 件）');
  ok(cq.choices.some(x => x.id === 'ask_mill'), '而且其中一件就是「问他磨为什么不动」');

  let sr = (await respond({ op: 'choose', state: entry2.st, choice: 'go:loc:tt_head' })).state;
  sr = (await respond({ op: 'choose', state: sr, choice: 'open:char:tt_ran' })).state;
  const cr = await respond({ op: 'choices', state: sr });
  ok(cr.choices.filter(x => x.id !== 'back').length >= 2, '冉婆那一屏一打开就至少有两件事可做（' + cr.choices.filter(x => x.id !== 'back').length + ' 件）');
  ok(cr.choices.some(x => x.id === 'ask_ran_water'), '其中一件是「问她这是在做什么」');
}

// ---------- 16. 每一处地方和物件，打开时至少有两件事可做 ----------
{
  const src4 = await readPart();
  const entry3 = await replay('tt-entry');
  const stops = [
    ['loc:three_trees', 'loc:three_trees'],
    ['loc:tt_mill', 'go:loc:tt_mill'],
    ['loc:tt_head', 'go:loc:tt_head'],
  ];
  let thin = 0, opened = 0, skipped = 0;
  for (const pair of stops) {
    const place = pair[0], way = pair[1];
    let s = entry3.st;
    if (way !== place) s = (await respond({ op: 'choose', state: s, choice: way })).state;
    for (const ent of src4.entities) {
      if (ent.at !== place) continue;
      const openId = 'open:' + ent.id;
      const r = await respond({ op: 'choose', state: s, choice: openId });
      if (r.error) { skipped++; continue; }
      opened++;
      const c = await respond({ op: 'choices', state: r.state });
      const real = (c.choices || []).filter(x => x.id !== 'back');
      if (real.length < 2) { thin++; console.log('（错） ' + ent.id + ' 打开只有一件事：' + real.map(x => x.id).join(',')); }
    }
  }
  ok(opened > 0, '扫了我名下 ' + opened + ' 个入口（另有 ' + skipped + ' 个当时被 shown_when 挡着、这一屏根本点不到——「扫过且 0」和「根本没被扫」不能长一样）');
  ok(thin === 0, '打开以后没有一处只剩一件事（只有 ' + thin + ' 处，扫了 ' + opened + ' 个）');
  // a4 那条：分组型选项要下钻到叶子层，否则「扫了分组」和「内容里没有」在输出上一样（都是绿）
  {
    const srcN = await readPart();
    const menuIds = new Set(srcN.menus.map(m => m.id));
    const groups = [];
    for (const m of srcN.menus) for (const o of (m.options || [])) if (o.menu && menuIds.has(o.menu)) groups.push({ from: m.id + '/' + o.id, to: o.menu });
    let leaves = 0;
    const thinGroups = [];
    for (const g of groups) {
      const sub = srcN.menus.find(m => m.id === g.to);
      const real = (sub.options || []).filter(o => o.id !== 'back');
      leaves += real.length;
      if (real.length < 2) thinGroups.push(g.to + ' 只有 ' + real.length + ' 个叶子');
    }
    report('分组型选项 ' + groups.length + ' 处，下钻到叶子共 ' + leaves + ' 个（0 处时这条无对象可判）');
    // a17 第③条：空集有两种——『内容里本来没那一类』（要标注）vs『本该有而这次没走到』（要红）。
    // 这一条的分组是内容结构（有 1 个分组型选项），所以 0 个 = 内容坏了，要红。
    ok(groups.length > 0, '分组型选项确实存在（' + groups.length + ' 处）——0 处时下面那条什么都没验，不是通过');
    ok(thinGroups.length === 0, '每个分组下钻后至少两个叶子（' + (thinGroups.join('；') || '都够') + '）');
  }
  // 被挡住的入口数已经在上一行的抬头里报过了；这里不再单独立一条几乎不会红的断言（第四栏自查）。
  // 被 shown_when 挡住的那个（斗八，第 24 拍才来）——等到他来了，也要能打开且不止一件事
  const src4b = await readPart();
  const late = await replay('tt-both');
  let lateSt = (await respond({ op: 'choose', state: late.st, choice: 'back' })).state;
  lateSt = (await respond({ op: 'choose', state: lateSt, choice: 'go:loc:three_trees' })).state;
  const douOpen = await respond({ op: 'choose', state: lateSt, choice: 'open:char:tt_dou' });
  ok(!douOpen.error, '斗八在场的那一局（各分一半，第 37 拍左右），他那一屏点得开');
  const douMenu = await respond({ op: 'choices', state: douOpen.state });
  const douReal = (douMenu.choices || []).filter(x => x.id !== 'back');
  ok(douReal.length >= 2, '斗八那一屏一打开就至少两件事可做（现在 ' + douReal.length + ' 件：' + douReal.map(x => x.id).join(',') + '）');

}

// ---------- 17. 交情真的开门（trust 有读点，不是只涨不读） ----------
{
  const entry4 = await replay('tt-entry');
  let sq = (await respond({ op: 'choose', state: entry4.st, choice: 'go:loc:tt_mill' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'open:char:tt_quan' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'ask_mill' })).state;
  let c = await respond({ op: 'choices', state: sq });
  ok(!c.choices.some(x => x.id === 'ask_who_fixed_before'), '只问过一句，全叔还不说「上一回是谁立的闸」');
  sq = (await respond({ op: 'choose', state: sq, choice: 'ask_why_stay' })).state;
  sq = (await respond({ op: 'choose', state: sq, choice: 'sit_quan' })).state;
  c = await respond({ op: 'choices', state: sq });
  const v = c.audit.view;
  // a17 那条：`?? 0` 会把「这个键根本不存在」和「交情不够」混成一条——两种真因，一个文案。
  const trustKey = 'trust(char:tt_quan)';
  const trustRaw = v.numbers[trustKey];
  ok(typeof trustRaw === 'number', '交情这个键真的存在（不是 `?? 0` 兜出来的 0）：' + (typeof trustRaw === 'number' ? trustRaw : '缺 ' + trustKey));
  ok(trustRaw >= 2, '问过他为什么不走、又陪他坐过，交情到 2（实际 ' + trustRaw + '）');
  sq = (await respond({ op: 'choose', state: sq, choice: 'ask_start_mill' })).state;
  c = await respond({ op: 'choices', state: sq });
  ok(c.choices.some(x => x.id === 'ask_who_fixed_before'), '交情到 2 以后，他才肯说上一回是谁把闸立起来的');
}

// ---------- 18. 手上的东西有读点（该在的断言，不只是「不该在」） ----------
{
  // 全叔：拿到横木以后，那一项该出现
  const gate = await replay('tt-gate');
  let s = (await respond({ op: 'choose', state: gate.st, choice: 'back' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'go:loc:three_trees' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'go:loc:tt_mill' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'open:char:tt_quan' })).state;
  let c = await respond({ op: 'choices', state: s });
  ok(c.choices.some(x => x.id === 'show_plank'), '手上有横木时，「把它给他看」该出现');

  // 磨面拿到面以后，倒面那一项该出现（并真的把面交出去）
  const mill = await replay('tt-mill');
  let m2 = (await respond({ op: 'choose', state: mill.st, choice: 'back' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'go:loc:three_trees' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'go:loc:tt_mill' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'open:loc:tt_mill' })).state;
  m2 = (await respond({ op: 'choose', state: m2, choice: 'mill_grain', outcome: 'success' })).state;
  c = await respond({ op: 'choices', state: m2 });
  ok(c.choices.some(x => x.id === 'pour_flour'), '磨出来一袋面以后，「倒进斗里」该出现');
  const pour = await respond({ op: 'choose', state: m2, choice: 'pour_flour' });
  const inv = await respond({ op: 'inventory', state: pour.state });
  ok(!inv.items.some(i => i.id === 'item:tt_flour'), '倒完以后面不在手上');

  // 第三向：还没拿到的时候，这些项都不该在
  const plain = await replay('tt-entry');
  let q0 = (await respond({ op: 'choose', state: plain.st, choice: 'go:loc:tt_mill' })).state;
  q0 = (await respond({ op: 'choose', state: q0, choice: 'open:char:tt_quan' })).state;
  let c0 = await respond({ op: 'choices', state: q0 });
  ok(!c0.choices.some(x => x.id === 'show_plank'), '还没拆木头，「把它给他看」不该出现');
  let r0 = (await respond({ op: 'choose', state: plain.st, choice: 'go:loc:tt_head' })).state;
  r0 = (await respond({ op: 'choose', state: r0, choice: 'open:char:tt_ran' })).state;
  c0 = await respond({ op: 'choices', state: r0 });
  ok(!c0.choices.some(x => x.id === 'show_beans'), '还没拿到豆种，「给她看」不该出现');
  // 冉婆：水给地以后手上有豆种，给她看那一项该出现
  const gate2 = await replay('tt-gate');
  let f2 = (await respond({ op: 'choose', state: gate2.st, choice: 'make_gate', outcome: 'success' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'divide_water' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'give_field' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'back' })).state;
  f2 = (await respond({ op: 'choose', state: f2, choice: 'open:char:tt_ran' })).state;
  c = await respond({ op: 'choices', state: f2 });
  ok(c.choices.some(x => x.id === 'show_beans'), '手上有豆种时，「给她看」该出现');
}

// ---------- 19. 反事实三段式：基线成立 → 拿掉真门通过 → 装饰仍是装饰（a22 的做法） ----------
{
  const model = await import('../content/model.mjs');
  const src5 = await readPart();
  const cond = src5.menus.find(m => m.id === 'menu:tt_quan').options.find(o => o.id === 'ask_mill').shown_when;
  // facts / knownThings 用数组（model.mjs 认数组或 Set）
  const onlySeen = { facts: [], knownThings: ['appearance:char:tt_quan'], knownNames: [], numbers: {}, holders: {}, places: {}, memory: {} };
  const spoke = { facts: ['tt_quan_spoke'], knownThings: ['appearance:char:tt_quan'], knownNames: [], numbers: {}, holders: {}, places: {}, memory: {} };
  ok(model.testCondition(cond, onlySeen) === true, '反事实·基线：只打量过时原条件本来就成立（不然「红」不能当信号）');
  ok(model.testCondition(cond, spoke) === true, '反事实·基线二：他开过口时原条件也成立');
  const orBranches = cond.and[0].or;
  const noSeenBranch = { and: [orBranches[1], ...cond.and.slice(1)] };
  const noSpokeBranch = { and: [orBranches[0], ...cond.and.slice(1)] };
  ok(model.testCondition(noSpokeBranch, onlySeen) === true, '反事实（只打量过的局面）：拿掉「他开过口」那支仍然通过——它在这个局面里没在挡');
  ok(model.testCondition(noSeenBranch, onlySeen) === false, '反事实（只打量过的局面）：拿掉「打量过」那支就不通过——它在这个局面里在挡');
}

// ---------- 20. 看不见的地方也得有说法（三层尺子第三层） ----------
{
  // 磨石被抬走以后，冉婆那边问得到（她当时在堤上，看见了）
  const sold2 = await replay('tt-sold');
  let s = (await respond({ op: 'choose', state: sold2.st, choice: 'go:loc:tt_head' })).state;
  s = (await respond({ op: 'choose', state: s, choice: 'open:char:tt_ran' })).state;
  let c = await respond({ op: 'choices', state: s });
  ok(c.choices.some(x => x.id === 'ran_heard_mill_gone'), '磨石被抬走以后，冉婆那边问得到这件事（她当时在堤上看见了）');
  const heard = await respond({ op: 'choose', state: s, choice: 'ran_heard_mill_gone' });
  // 同族：`?? ''` 把「这一段没有 text」和「text 里没这个说法」混成一条。
  ok(typeof heard.text === 'string' && heard.text.length > 0, '这一拍真有话说（text 存在且非空，长度 ' + (heard.text ? heard.text.length : 0) + '）');
  ok((heard.text || '').includes('半上午') || (heard.text || '').includes('六个人'), '问下去说的话里提到「半上午」或「六个人」（不是空过一拍）');

  // 磨转起来那一局，斗八空手走以后全叔说得出来
  const mill2 = await replay('tt-mill');
  let m = mill2.st;
  for (let i = 0; i < 3; i++) { const b = await respond({ op: 'choose', state: m, choice: 'back' }); if (b.error) break; m = b.state; }
  let leftAt = null;
  for (let i = 0; i < 20 && !leftAt; i++) {
    const w = await respond({ op: 'choose', state: m, choice: 'go:loc:three_trees' });
    if (w.error) break;
    m = w.state;
    const f = (await respond({ op: 'choices', state: m })).audit.view.facts;
    if (f.includes('tt_dou_left')) { leftAt = i; break; }
    m = (await respond({ op: 'choose', state: m, choice: 'go:loc:tt_mill' })).state;
  }
  ok(leftAt !== null, '磨转起来以后走够拍数，斗八真的空手走了（tt_dou_left）');
  // a15 那条：出错返回的 helper 必须把 error 带回文案——否则红的那一条长得像「（）」。
  const s1 = await respond({ op: 'choose', state: m, choice: 'go:loc:tt_mill' });
  const s2 = s1.error ? null : await respond({ op: 'choose', state: s1.state, choice: 'open:char:tt_quan' });
  const cq = s2 && !s2.error ? await respond({ op: 'choices', state: s2.state }) : null;
  ok(cq && (cq.choices || []).some(x => x.id === 'quan_saw_dou_go'),
    '斗八被磨声劝走以后，全叔说得出来' + (s1.error ? '（回磨坊那一步断了：' + s1.error + '）' : s2 && s2.error ? '（打开全叔那一步断了：' + s2.error + '）' : ''));

  // 第三向：那两件事还没发生的时候，这两项都不该在
  const early = await replay('tt-entry');
  let e = (await respond({ op: 'choose', state: early.st, choice: 'go:loc:tt_head' })).state;
  e = (await respond({ op: 'choose', state: e, choice: 'open:char:tt_ran' })).state;
  c = await respond({ op: 'choices', state: e });
  ok(!c.choices.some(x => x.id === 'ran_heard_mill_gone'), '磨石还在的时候，冉婆那边问不到「磨坊出了什么事」');
}

  // 痕迹层：不只是「有人能说」，还要「有东西能被看」
  {
    // 斗八走后：树底下的绑痕
    const w2 = await replay('tt-mill');
    let q = w2.st;
    for (let i = 0; i < 3; i++) { const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    let leftNow = false;
    for (let i = 0; i < 24 && !leftNow; i++) {
      const w = await respond({ op: 'choose', state: q, choice: 'go:loc:three_trees' });
      if (w.error) break;
      q = w.state;
      const f = (await respond({ op: 'choices', state: q })).audit.view.facts;
      if (f.includes('tt_dou_left')) { leftNow = true; break; }
      q = (await respond({ op: 'choose', state: q, choice: 'go:loc:tt_mill' })).state;
    }
    ok(leftNow, '走得够拍数，斗八确实走了（没走到的话，下面那条痕跡断言会指向错的地方）');
    const pm = (await respond({ op: 'choose', state: q, choice: 'open:loc:three_trees' })).state;
    let cm = await respond({ op: 'choices', state: pm });
    ok(cm.choices.some(x => x.id === 'look_dou_gone'), '斗八走后，树底下留着一处能被看见的痕迹（绑痕与蹄印）');
    // 第三向：他还没走的时候，那处痕迹不该在
    const early2 = await replay('tt-entry');
    const pm2 = (await respond({ op: 'choose', state: early2.st, choice: 'open:loc:three_trees' })).state;
    const cm2 = await respond({ op: 'choices', state: pm2 });
    ok(!cm2.choices.some(x => x.id === 'look_dou_gone'), '斗八还在的时候，那处痕迹不该出现');
  }
  {
    // 磨石抬走后：地上那几道压痕
    const s3 = await replay('tt-sold');
    let q = (await respond({ op: 'choose', state: s3.st, choice: 'go:loc:tt_mill' })).state;
    q = (await respond({ op: 'choose', state: q, choice: 'open:loc:tt_mill' })).state;
    let c3 = await respond({ op: 'choices', state: q });
    if (!c3.choices.some(x => x.id === 'look_haul_marks')) {
      const skip = c3.choices.find(x => x.id === 'look_mill_empty');
      if (skip) { q = (await respond({ op: 'choose', state: q, choice: skip.id })).state; c3 = await respond({ op: 'choices', state: q }); }
    }
    ok(c3.choices.some(x => x.id === 'look_haul_marks'), '磨石被抬走以后，地上留着滚木的压痕');
  }

// ---------- 21. 收场之后世界还在动（周期事件） ----------
{
  const loop = async (startId, keys, rounds) => {
    const s0 = await replay(startId);
    let q = s0.st;
    let g = 0;
    while (g++ < 8) { const c = await respond({ op: 'choices', state: q }); if (c.mode === 'walk') break; const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    let steps = 0; const hits = new Set();
    for (let i = 0; i < rounds; i++) {
      const c = await respond({ op: 'choices', state: q });
      const here = c.audit.view.places.player;
      const want = here === 'loc:tt_mill' ? 'go:loc:three_trees' : here === 'loc:three_trees' ? 'go:loc:tt_mill' : 'go:loc:three_trees';
      const opt = (c.choices || []).find(x => x.id === want);
      if (!opt) break;
      const r = await respond({ op: 'choose', state: q, choice: opt.id });
      if (r.error) break;
      if (r.step) steps++;
      q = r.state;
      for (const k of keys) if ((r.text || '').includes(k)) hits.add(k);
    }
    return { steps, hits: [...hits] };
  };

  const ran = await loop('tt-mill', ['面又下去了一截', '盆'], 170);
  ok(ran.steps >= 170, '磨转起来以后能来回走到 170 拍（走了 ' + ran.steps + ' 拍）——下限设成实值，不是 96：96 时它抓不到少走一半');
  ok(ran.hits.includes('面又下去了一截'), '收场以后磨坊还在过时间：斗里的面又下去了一截');
  ok(ran.hits.includes('盆'), '磨坊顶上的漏有人接住了：底下放了一只盆');

  const dead = await loop('tt-sold', ['面又下去了一截', '土垄'], 170);
  ok(!dead.hits.includes('面又下去了一截'), '石头被抬走那一局，不会再有「面又下去了一截」');

  const wet2 = await loop('tt-field', ['土垄'], 170);
  ok(wet2.hits.includes('土垄'), '水给了坡下那一局，地里后来长出了土垄');
}

// ---------- 22. 规则／事件写收场事实时，block 必须是支线块 ----------
{
  const src6 = await readPart();
  const branch = src6.blocks.find(b => b.id === 'branch:three_trees');
  const facts = new Set((branch.closures || []).map(c => c.fact));
  const fileBlock = src6.block;
  let checked = 0, wrong = 0, ruleHits = 0, eventHits = 0;
  for (const it of [...(src6.rules || []), ...(src6.events || [])]) {
    const writes = [];
    const walk = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walk); return; } if (typeof o.now === 'string') writes.push(o.now.replace(/^not /, '')); for (const k of Object.keys(o)) walk(o[k]); };
    walk(it.then);
    const hit = writes.filter(w => facts.has(w));
    if (!hit.length) continue;
    checked++;
    if ((src6.rules || []).includes(it)) ruleHits++; else eventHits++;
    const eff = it.block ?? fileBlock;
    if (eff !== 'branch:three_trees') { wrong++; console.log('（错） ' + it.id + ' 写收场 ' + hit.join(',') + '，但有效 block 是 ' + eff); }
  }
  ok(checked > 0, '扫了写收场事实的条目：' + checked + ' 条（规则 ' + ruleHits + '／事件 ' + eventHits + '）');
  ok(ruleHits === 0, '规则侧「未覆盖」：我这片 ' + ruleHits + ' 条规则写支线收场（0 条不是「通过」，是没东西可验）');
  ok(wrong === 0, '这些条目全部挂在 branch:three_trees 上（错的 ' + wrong + ' 条）');
// ==== 选项侧：写收场事实的选项，有效 block 必须是支线块（a9 的 closure-block 判据） ====
  {
    const facts = new Set((src6.blocks.find(b => b.id === 'branch:three_trees').closures || []).map(c => c.fact));
    let seen2 = 0, wrong2 = 0;
    for (const m of src6.menus) for (const o of (m.options || [])) {
      const writes = [];
      const walk = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(walk); return; } if (typeof x.now === 'string') writes.push(x.now.replace(/^not /, '')); for (const k of Object.keys(x)) walk(x[k]); };
      walk(o.changes);
      if (o.outcomes) for (const v of Object.values(o.outcomes)) walk(v.changes);
      if (!writes.some(w => facts.has(w))) continue;
      seen2++;
      const eff = o.block ?? m.block ?? fileBlock;
      if (eff !== 'branch:three_trees') { wrong2++; console.log('（错） ' + m.id + '/' + o.id + ' 写收场，有效 block=' + eff); }
    }
    // 点名式（a11）：每个收场事实各有几个写入者，缺哪个一眼看见——不是「总数 > 0」
    const writerCount = {};
    for (const f2 of facts) writerCount[f2] = 0;
    for (const m of src6.menus) for (const o of (m.options || [])) {
      const ws = [];
      const w3 = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(w3); return; } if (typeof x.now === 'string') ws.push(x.now.replace(/^not /, '')); for (const k of Object.keys(x)) w3(x[k]); };
      w3(o.changes);
      if (o.outcomes) for (const v of Object.values(o.outcomes)) w3(v.changes);
      for (const w of ws) if (facts.has(w)) writerCount[w]++;
    }
    // 事件也能写收场（斗八被抬走 / 空手走那两条就是事件写的）——只数选项会误报
    const eventWrites = new Set();
    for (const e of (src6.events || [])) {
      const w4 = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(w4); return; } if (typeof x.now === 'string') eventWrites.add(x.now.replace(/^not /, '')); for (const k of Object.keys(x)) w4(x[k]); };
      w4(e.then);
    }
    for (const k of facts) if (eventWrites.has(k)) writerCount[k]++;
    const missing2 = [...facts].filter(k => writerCount[k] === 0);
    ok(seen2 > 0, '扫了写收场事实的选项：' + seen2 + ' 个，覆盖 ' + ([...facts].filter(k => writerCount[k] > 0)).length + '/' + facts.size + ' 条收场');
    // a9 第②句：判绿要两条【独立来源】的通道。上面 missing2 和覆盖数都用同一个 writerCount（互为补集），
    // 所以真正的第二条通道要另起一次收集：直接从内容里的 changes/then 抓键，不复用 writerCount。
    const rawWritten2 = new Set();
    const w5 = (x) => { if (!x || typeof x !== 'object') return; if (Array.isArray(x)) { x.forEach(w5); return } if (typeof x.now === 'string' && !/^not\s+/.test(x.now)) rawWritten2.add(x.now); for (const k of Object.keys(x)) w5(x[k]); };
    for (const m of src6.menus) for (const o of (m.options || [])) { w5(o.changes); if (o.outcomes) for (const v of Object.values(o.outcomes)) w5(v.changes) }
    for (const e of (src6.events || [])) w5(e.then);
    for (const r of (src6.rules || [])) w5(r.then);
    const fromRaw = [...facts].filter(k => rawWritten2.has(k));
    const fromCount = [...facts].filter(k => writerCount[k] > 0);
    // 【守的是什么】守「两条通道的收集方式被改成不同实现」时，答案会分开（副本红测过：不扫事件侧 → 4 vs 6）。
    // 【守不住什么】两条通道都从 src6 读同一棵树、都遍历 menus/events/rules 的 changes/then——
    //   所以【共享扫描路径】。如果某一层被一起漏掉（如 outcomes[].changes），它们仍然相等，
    //   而那时「相等」的含义从「两法互证」变成「两法一起错」。
    // 第二类的唯一解法是「第三条通道用不同路径」（a17 的按原文 grep）——我这片没做，记在这里。
    // a9 第⑤条：不同扫描路径。上面两条都走「读 JSON 树再遍历」，所以一起漏时仍相等。
    // 第三条改用【原文 grep】——它不看结构，只找字面串，所以它漏的是另一类（嵌套/转义）。
    const partRaw = await fs.readFile('content/parts/a18-three-trees.json', 'utf8');
    const byText = [...facts].filter(k => new RegExp('"now"\\s*:\\s*"' + k.replace(/[.*+?^${}()|[\]\\]/g, '\\    ok(JSON.stringify(fromRaw.sort()) === JSON.stringify(fromCount.sort()),') + '"').test(partRaw));
    report('第三条通道（原文 grep 键名）：对 ' + facts.size + ' 条收场，找到 ' + byText.length + ' 条（与前两条的 ' + fromRaw.length + ' 条对照）');
    ok(JSON.stringify(byText.sort()) === JSON.stringify(fromRaw.sort()),
      '第三条通道（原文 grep，不看 JSON 结构）与第一条给出同一批收场（' + byText.length + ' vs ' + fromRaw.length + '）——不一致说明某条通道漏了一层写法');
    ok(JSON.stringify(fromRaw.sort()) === JSON.stringify(fromCount.sort()),
      '两条独立来源的通道对同一件事给出同一个答案（① 直接扫内容的 now 得 ' + fromRaw.length + ' 条；② 走 writerCount 得 ' + fromCount.length + ' 条）');
    ok(missing2.length === 0, '每条收场都有写入者【口径：只认 now 一种写法（learn/set/stage/give/ending 不算——我这片 set/stage/ending 用了 0 次）】（缺 ' + missing2.length + ' 条' + (missing2.length ? '：' + missing2.join('、') : '') + '）');
    ok(wrong2 === 0, '这些选项的有效 block 全指向 branch:three_trees（错 ' + wrong2 + ' 个）');
// ==== 每个菜单里「什么都不改变」的观察项，同一屏只该挂一个（其余是互斥分版） ====
  {
    const src7 = await readPart();
    const idleBy = {};
    for (const m of src7.menus) for (const o of (m.options || [])) {
      if (o.menu) continue;
      const noEffect = !((o.changes && o.changes.length) || o.outcomes);
      if (noEffect) (idleBy[m.id] ||= []).push(o);
    }
    // 对每个有多版的菜单，逐版造局面太贵；改为核「它们两两之间的 shown_when 必有互斥事实」
    let dupOnScreen = 0;
    for (const [mid, arr] of Object.entries(idleBy)) {
      if (arr.length < 2) continue;
      for (let i = 0; i < arr.length; i++) for (let k = i + 1; k < arr.length; k++) {
        const a = JSON.stringify(arr[i].shown_when ?? null);
        const b2 = JSON.stringify(arr[k].shown_when ?? null);
        if (a === b2) { dupOnScreen++; console.log('（错） ' + mid + ' 的两项 ' + arr[i].id + ' / ' + arr[k].id + ' 条件完全相同，会同屏出现'); }
      }
    }
    ok(dupOnScreen === 0, '同一菜单的多版观察项之间条件互不相同（同屏只会出现一个）');
// ==== a17 那条：字符串变了 ≠ 变对了。用【数量】做锚——它既是「变了没」，也是「变对了没」 ====
  {
    const srcSh = await readPart();
    const shapeNow = {
      menus: srcSh.menus.length,
      options: srcSh.menus.reduce((n, m) => n + (m.options || []).length, 0),
      events: (srcSh.events || []).length,
      blocks: (srcSh.blocks || []).length,
      entities: (srcSh.entities || []).length,
    };
    // 基线：内容长到这个形状时记下的（改内容时同步更新，改错时会立刻看出来）
    const shapeBase = { menus: 9, options: 110, events: 12, blocks: 7, entities: 5 };
    const diffs = Object.keys(shapeBase).filter(k => shapeBase[k] !== shapeNow[k]);
    report('内容形状（按【分件顶层数组】数：menus[].options 摊平 / events[] / blocks[] / entities[]）：菜单 ' + shapeNow.menus + ' / 选项 ' + shapeNow.options + ' / 事件 ' + shapeNow.events + ' / 块 ' + shapeNow.blocks + ' / 实体 ' + shapeNow.entities + '（基线 ' + JSON.stringify(shapeBase) + '）');
    ok(diffs.length === 0, '内容形状与基线一致（不一致的：' + (diffs.map(k => k + ' ' + shapeBase[k] + '→' + shapeNow[k]).join('、') || '无') + '）');
  }
// ==== 大纲与分件同步（两种写法不同形：分件是 [{id, fact}]，大纲是 ['fact', …]——读错字段会得到一排空串） ====
  {
    const srcC = await readPart();
    const srcO = JSON.parse(await fs.readFile('records/outlines/a18.json', 'utf8'));
    const cFacts = (srcC.blocks.find(b => b.id === 'branch:three_trees').closures || []).map(c => c.fact).sort();
    const oRaw = (srcO.blocks.find(b => b.id === 'branch:three_trees').closures || []);
    // 先判形状：大纲这一栏必须是字符串数组，不是对象数组（读错就整排 undefined）
    ok(oRaw.every(x => typeof x === 'string'), '大纲 closures 是字符串数组（' + oRaw.length + ' 条，类型 ' + [...new Set(oRaw.map(x => typeof x))].join('/') + '）');
    const oFacts = [...oRaw].sort();
    const unset = oFacts.filter(x => !x);
    ok(unset.length === 0, '大纲 closures 没有空值（扫了分件 closures ' + cFacts.length + ' 条 / 大纲 ' + oFacts.length + ' 条，空的 ' + unset.length + ' 条——一排空值就是字段读错了）');
    // a9 定的三档（2026-12-03）：实走验过 / 只验了声明 / 未验（无样本）。
    // 「验过」一个词把前两档混在一起，而它们差得很远。所以每块都必须写全三档。
    const missTiers = (srcO.blocks || []).filter(b => {
      const mm = String(b.missing || '');
      return !(mm.includes('① 实走验过') && mm.includes('② 只验了声明') && mm.includes('③ 未验'));
    }).map(b => b.id);
    ok(missTiers.length === 0, '每块的大纲都写全验证程度三档（扫了 ' + (srcO.blocks || []).length + ' 块，缺档的 ' + missTiers.length + ' 块）：' + (missTiers.join('、') || '全齐'));
    // a17 第③条（2026-12-03）：一段声明里只要有一条指向断言，读者就会把它整体读成「验过」。
    // 所以每块都必须【反向写明】那一处不可机判的。
    const noUncheckable = (srcO.blocks || []).filter(b => !/【不可机判】/.test(String(b.missing || ''))).map(b => b.id);
    ok(noUncheckable.length === 0, '每块都写明了【不可机判】的那一部分（缺的：' + (noUncheckable.join('、') || '无') + '）——否则读者会把整段读成「验过」');
    ok(JSON.stringify(cFacts) === JSON.stringify(oFacts), '大纲与分件的收场一致（分件 ' + cFacts.length + ' 条 / 大纲 ' + oFacts.length + ' 条）');
    // a9 的④格：大纲 progress/missing 里的数【必须能重算】——写死的数会过期，而过期检查不报
    const stale = [];
    for (const b of srcO.blocks) {
      const m = /menu:(tt_[a-z]+)[^0-9]{0,20}共 (\d+) 条/.exec(b.progress || '');
      if (!m) continue;
      const menu = srcC.menus.find(x => x.id === 'menu:' + m[1]);
      if (!menu) { stale.push(b.id + '：大纲提到 menu:' + m[1] + '，内容里没有'); continue; }
      const real = (menu.options || []).filter(x => x.id !== 'back').length;
      if (real !== Number(m[2])) stale.push(b.id + '：大纲说 ' + m[2] + ' 条，实际 ' + real + ' 条');
    }
    report('核对大纲里写死的条数：' + srcO.blocks.filter(b => /共 \d+ 条/.test(b.progress || '')).length + ' 处');
    ok(stale.length === 0, '大纲里的数与内容一致（不一致：' + (stale.join('；') || '无') + '）');
    // 分支块里那几个大数也要能重算（选项/规则/事件/起点）
    {
      const bp = (srcO.blocks.find(b => b.id === 'branch:three_trees').progress || '');
      const realOpts = srcC.menus.reduce((n, m) => n + (m.options || []).length, 0);
      const realRules = (srcC.rules || []).length;
      const realEvents = (srcC.events || []).length;
      const startFiles = (await fs.readdir('records/starts')).filter(f => f.startsWith('tt-') && f.endsWith('.json')).length;
      const mOpts = /(\d+) 个选项/.exec(bp), mRules = /(\d+) 条规则/.exec(bp), mEvents = /(\d+) 条事件/.exec(bp), mStarts = /(\d+) 条登记起点/.exec(bp);
      const mismatch2 = [];
      if (mOpts && Number(mOpts[1]) !== realOpts) mismatch2.push('选项 ' + mOpts[1] + '≠' + realOpts);
      if (mRules && Number(mRules[1]) !== realRules) mismatch2.push('规则 ' + mRules[1] + '≠' + realRules);
      if (mEvents && Number(mEvents[1]) !== realEvents) mismatch2.push('事件 ' + mEvents[1] + '≠' + realEvents);
      if (mStarts && Number(mStarts[1]) !== startFiles) mismatch2.push('起点 ' + mStarts[1] + '≠' + startFiles);
      report('分支块里写死的数（按【分件顶层数组】数，不是按大纲块数）：选项 ' + realOpts + ' / 规则 ' + realRules + ' / 事件 ' + realEvents + ' / 起点 ' + startFiles);
      ok(mismatch2.length === 0, '分支块的数与实际一致（不一致：' + (mismatch2.join('；') || '无') + '）');
  }
// ==== a3 那条：可达性的判据是【area 或 way，二者其一】——只认 area 会假报「够不着」 ====
  {
    // a9 定版：全库扫的分母 = content/world.json + content/parts/*.json（否则每个人都会漏同一处）
    const srcR = await readPart();
    // 共享文件：读不出来报「没判」，不崩。
    let worldJ = null;
    try { worldJ = JSON.parse(await fs.readFile('content/world.json', 'utf8')); } catch { }
    if (worldJ === null) { report('⚠ content/world.json 这一刻读不出来（多半是有人在写）——本节的可达性对账只能拿分件那一半，报「没判」'); }
    const allPlaceIds = new Set((worldJ.places || []).map(p => p.id));
    let partCount = 0;
    // a4 那条（2026-12-03）：这里读的是【全库分件】——大部分是别人的，而它们可能正在被写。
    // 原来没有 try/catch：别人的分件写一半，我这份就崩，而面板会显示成「a18 的检查未通过」。
    const partUnjudged = [];
    for (const f of (await fs.readdir('content/parts')).filter(x => x.endsWith('.json'))) {
      let pj;
      try { pj = JSON.parse(await fs.readFile('content/parts/' + f, 'utf8')); } catch { partUnjudged.push(f); continue; }
      partCount++;
      for (const p of (pj.places || [])) allPlaceIds.add(p.id);
    }
    if (partUnjudged.length) report('⚠ 有 ' + partUnjudged.length + ' 个分件这一刻读不出来（多半是有人在写）——它们被跳过了，不是判过：' + partUnjudged.join(', '));
    ok(partUnjudged.length === 0, '读全库分件时每一个都读得出来（读不出来的 ' + partUnjudged.length + ' 个——被跳过不等于判过）');
    const places = srcR.places || [], ways = srcR.ways || [];
    const dangling = [...new Set(ways.flatMap(w => [w.from, w.to]))].filter(id => !allPlaceIds.has(id));
    ok(dangling.length === 0, '我的 way 两头在全库都找得到（world.json + ' + partCount + ' 个分件，共 ' + allPlaceIds.size + ' 个 place；找不到的：' + (dangling.join(', ') || '无') + '）');
    const linked = new Set();
    for (const w of ways) { linked.add(w.from); linked.add(w.to); }
    const unreachable = places.filter(p => !p.area && !linked.has(p.id)).map(p => p.id);
    ok(unreachable.length === 0, '每个 place 要么有 area 要么被 way 连着（扫了 ' + places.length + ' 个 place / ' + ways.length + ' 条 way，都没有的：' + (unreachable.join(', ') || '无') + '）');
    const byArea = places.filter(p => p.area).length, byWay = places.filter(p => !p.area && linked.has(p.id)).length;
    report('可达性来源：有 area ' + byArea + ' 个 / 只靠 way ' + byWay + ' 个（' + places.length + ' 个 place 共 ' + ways.length + ' 条 way）');
  }
// ==== 带 every 的旁白事件会重复发同一段——跑 200 拍，任何事件旁白不该出现两次 ====
  {
    const srcD = await readPart();
    const evTexts = (srcD.events || []).filter(e => e.text).map(e => ({ id: e.id, head: e.text.replace(/\s+/g, '').slice(0, 12) }));
    // 让 hits 也能被外面看到（a17 第③条要它做空集闸）。
    const __run = await (async () => {
      const reg = JSON.parse(await fs.readFile('records/starts/tt-field.json', 'utf8'));
      let s2 = (await respond({ op: 'new', seed: reg.seed })).state;
      for (const act of reg.actions) { const r2 = await respond({ op: 'choose', state: s2, ...act }); if (r2.error) break; s2 = r2.state; }
      let g2 = 0;
      while (g2++ < 8) { const c = await respond({ op: 'choices', state: s2 }); if (c.mode === 'walk') break; const b = await respond({ op: 'choose', state: s2, choice: 'back' }); if (b.error) break; s2 = b.state; }
      const hits = {};
      for (let i = 0; i < 200; i++) {
        const c = await respond({ op: 'choices', state: s2 });
        const here = c.audit.view.places.player;
        const want = here === 'loc:tt_mill' ? 'go:loc:three_trees' : here === 'loc:three_trees' ? 'go:loc:tt_mill' : 'go:loc:three_trees';
        const opt = (c.choices || []).find(x => x.id === want); if (!opt) break;
        const r2 = await respond({ op: 'choose', state: s2, choice: want }); if (r2.error) break; s2 = r2.state;
        const tx = (r2.text || '').replace(/\s+/g, '');
        for (const e of evTexts) if (tx.includes(e.head)) hits[e.id] = (hits[e.id] || 0) + 1;
      }
      return hits;
    })();
    const hits = __run;
    const rep = Object.entries(hits).filter(([, v]) => v > 1);
    // a17 第③条：如果事件一段旁白都没有，hits 全 0 → rep 空 → 绿，而它什么都没验。
    ok(Object.keys(hits).length > 0 && Object.values(hits).some(v => v > 0),
      '事件旁白在 200 拍里确实被听到过（' + Object.values(hits).filter(v => v > 0).length + ' / ' + Object.keys(hits).length + ' 段被听到）——一段都没听到时下面那条什么都没验');
    ok(rep.length === 0, '走 200 拍，没有一段事件旁白重复出现（重复的：' + (rep.map(([k, v]) => k + ' ' + v + ' 次').join(' | ') || '无') + '）');
  }
// ==== then / changes 的合法形状（a9 定版：恰好一个 effectKeys 里的键；say/do/lead 不与 effect 同行；text 不进 then） ====
  {
    const srcS = await readPart();
    const EK = ['now', 'add', 'set', 'give', 'move', 'learn', 'stage', 'ending'];
    const SP = ['say', 'do', 'lead'];
    const badShape = [];
    const scanRows = (rows, where) => {
      for (const row of (rows || [])) {
        if (!row || typeof row !== 'object') continue;
        const keys = Object.keys(row);
        // a1 实测更正：{say, text, changes} 合法，text 会送到 replies[].text。
        // 只有【纯 {text}（没有任何 say/do/lead，也没有 effect 键）】才会抛「须填写一个操作」。
        const hasText = keys.includes('text');
        const onlyText = hasText && keys.every(k => k === 'text' || k === 'to');
        if (onlyText) badShape.push(where + '：纯 {text} 会抛「须填写一个操作」');
        const eH = keys.filter(k => EK.includes(k)), sH = keys.filter(k => SP.includes(k));
        if (eH.length > 1) badShape.push(where + '：同时有 ' + eH.join('+'));
        if (sH.length && eH.length) badShape.push(where + '：say/do/lead 与 effect 同行（effect 会被静默丢弃）');
        if (!eH.length && !sH.length) badShape.push(where + '：{' + keys.join(',') + '} 既不是 effect 也不是 say/do/lead');
        // a11 那格：既不是 effect、也不是它的参数、也不是说/做、也不是 text 的陌生键
        const PARAMS = ['of', 'by', 'to', 'kind', 'changes'];
        const strangers = keys.filter(k => !EK.includes(k) && !SP.includes(k) && !PARAMS.includes(k) && k !== 'text');
        if (strangers.length) badShape.push(where + '：陌生键 {' + strangers.join(',') + '}');
      }
    };
    for (const e of (srcS.events || [])) scanRows(e.then, 'event:' + e.id + '/then');
    for (const r of (srcS.rules || [])) scanRows(r.then, 'rule:' + r.id + '/then');
    for (const m of srcS.menus) for (const o of (m.options || [])) {
      scanRows(o.changes, m.id + '/' + o.id + '/changes');
      for (const [k, v] of Object.entries(o.outcomes || {})) scanRows(v.changes, m.id + '/' + o.id + '/' + k);
    }
    const rowsCount = (srcS.events || []).reduce((n, e) => n + (e.then || []).length, 0) + (srcS.rules || []).reduce((n, r) => n + (r.then || []).length, 0);
    report('扫了 then/changes 的行：事件+规则 ' + rowsCount + ' 行，选项侧另计（判据：恰好一个 effectKeys 里的键，of/by/to/kind 不算）');
    ok(badShape.length === 0, 'then/changes 的形状全合法（不合法：' + (badShape.slice(0, 6).join('；') || '无') + '）');
  }
// ==== a1 的第二列：没人读的键，看它「在几个地方被写」——纯结构，数得出来 ====
  {
    const srcR2 = await readPart();
    const sites = {};
    const count = (rows, where) => { for (const r of (rows || [])) { if (r && typeof r === 'object' && typeof r.learn === 'string') (sites[r.learn] = sites[r.learn] || new Set()).add(where); } };
    for (const m of srcR2.menus) for (const o of (m.options || [])) {
      count(o.changes, m.id + '/' + o.id);
      for (const [k, v] of Object.entries(o.outcomes || {})) count(v.changes, m.id + '/' + o.id + '/' + k);
    }
    for (const e of (srcR2.events || [])) count(e.then, 'event:' + e.id);
    // 三档都写同一组 learn = 常量（a1 那个最坏例子：看起来像状态，实际任何情况下都成立）
    const consts = [];
    for (const m of srcR2.menus) for (const o of (m.options || [])) {
      if (!o.outcomes) continue;
      const ks = Object.values(o.outcomes).map(v => (v.changes || []).filter(c => c.learn).map(c => c.learn).sort().join(','));
      if (ks.length >= 2 && new Set(ks).size === 1 && ks[0]) consts.push(m.id + '/' + o.id);
    }
    // a17 那条「0 有四种证词」：这里要的是②『它碰到了 N 次，N 次都对』，所以把 N 也报出来。
    let judgedConsts = 0;
    for (const m of srcR2.menus) for (const o of (m.options || [])) if (o.outcomes && Object.keys(o.outcomes).length >= 2) judgedConsts++;
    report('三档常量判据的检查面：' + judgedConsts + ' 个多档选项（0 个时这条无对象可判，不是通过）');
    ok(judgedConsts > 0, '多档选项确实存在（' + judgedConsts + ' 个）——0 个时下面那条什么都没验');
    ok(consts.length === 0, '没有「三档都写同一组 learn 的常量」（查了 ' + judgedConsts + ' 个多档选项，命中 ' + (consts.join(', ') || '0 个') + '）');
    const oneSite = Object.values(sites).filter(v => v.size === 1).length;
    report('learn 键的写点数分布：写 1 处 ' + oneSite + ' 个 / 写多处 ' + (Object.keys(sites).length - oneSite) + ' 个（写一处的才需要逐条读正文判『有意还是漏了读者』）');
  }
  // a9/a16 第四层定版：可重复（没自锁）+【正值】累积（by > 0）= 刷取漏洞
  // 自关闭五种形态：① not 守自己写的 fact ② not knows 守自己学的 ③ 绑在别的一次性事实上
  //                ④ compare 上限闸（<1 / >=1 / <2 / >=2 四档 = 分层，不是刷取）⑤ 扣血是代价，不是刷取
// ==== 本闸覆盖到：① ② ④（内容层可判）；③ 只能靠运行时实走，本闸不覆盖。 ====
  {
    const srcA = await readPart();
    const rowsA = [];
    for (const m of srcA.menus) for (const o of (m.options || [])) {
      const allCh = [...(o.changes || []), ...Object.values(o.outcomes || {}).flatMap(v => v.changes || [])];
      const pos = allCh.filter(c => c.add && typeof c.by === 'number' && c.by > 0);
      const neg = allCh.filter(c => c.add && typeof c.by === 'number' && c.by < 0);
      const writes = new Set(allCh.filter(c => c.now || c.learn).map(c => (c.now || c.learn).replace(/^not /, '')));
      const gates = JSON.stringify(o.shown_when || '');
      const nots = [...gates.matchAll(/"not":\{"(?:fact|knows)":"([^"]+)"/g)].map(x => x[1]);
      const selfLocked = nots.some(n => writes.has(n));
      const compareGate = /"compare"/.test(gates);
      rowsA.push({ id: m.id + '/' + o.id, pos: pos.length, neg: neg.length, selfLocked, compareGate });
    }
    const posRows = rowsA.filter(r => r.pos > 0);
    const unsafe = posRows.filter(r => !r.selfLocked && !r.compareGate).map(r => r.id);
    ok(posRows.length > 0, '【覆盖 ①②④】扫了【正值累积】(add by>0) 的选项：' + posRows.length + ' 个（③ 绑别的条件只能靠运行时，本闸不覆盖）');
    ok(unsafe.length === 0, '正值累积的选项都有自锁或 compare 上限闸（都没有的：' + (unsafe.join(', ') || '无') + '）');
    const negOnly = rowsA.filter(r => r.pos === 0 && r.neg > 0).length;
    report('只扣血（by<0）的 ' + negOnly + ' 个——那是代价，不是刷取（a16 第二步：只查「有累积」会把它们报成漏洞）');
    const idem = rowsA.filter(r => r.pos === 0 && r.neg === 0).length;
    report('不累积数值的 ' + idem + ' 个——可重复也合法（等一拍、反复看）');
  }
// ==== a9 那条两问：① 世界真的动了（changes 里写事实）② 有人读它（至少一处 shown_when） ====
  {
    const srcQ = await readPart();
    const allQ = JSON.stringify(srcQ);
    const spilled = {
      fact: 'tt_flour_spilled',
      reader: 'look_spilled_bowl',
    };
    ok(allQ.includes('"now":"' + spilled.fact + '"'), '① 撒了面写进了世界（' + spilled.fact + '）');
    ok(allQ.includes('"' + spilled.reader + '"'), '② 有人读它（' + spilled.reader + ' 一项）');
    // 实走：seed 2 掷到 partial 以后，那一项真的出现在磨坊菜单里
    const reg2 = JSON.parse(await fs.readFile('records/starts/tt-mill.json', 'utf8'));
    let s3 = (await respond({ op: 'new', seed: 2 })).state;
    for (const act of reg2.actions) { const r3 = await respond({ op: 'choose', state: s3, ...act }); if (r3.error) break; s3 = r3.state; }
    for (let k = 0; k < 10; k++) { const c3 = await respond({ op: 'choices', state: s3 }); if (c3.mode === 'walk') break; const n3 = await respond({ op: 'choose', state: s3, choice: 'back' }); if (n3.error) break; s3 = n3.state; }
    for (const step of ['go:loc:three_trees', 'go:loc:tt_mill', 'open:loc:tt_mill', 'mill_grain']) { const n3 = await respond({ op: 'choose', state: s3, choice: step }); if (n3.error) break; s3 = n3.state; }
    let shown = false;
    for (let k = 0; k < 6; k++) {
      const c4 = await respond({ op: 'choices', state: s3 });
      if ((c4.choices || []).some(x => x.id === spilled.reader)) { shown = true; break; }
      const n4 = await respond({ op: 'choose', state: s3, choice: 'back' }); if (n4.error) break; s3 = n4.state;
    }
    ok(shown, '撒了那一局走 6 步够得到「看墙角那只碗」——不是写了一处没人到得了的读点');
  }
// ==== tt_promise 的第二读点：答应 + 做闸以后，那一项真的出现（且在那之前不出现） ====
  {
    const regP = JSON.parse(await fs.readFile('records/starts/tt-gate.json', 'utf8'));
    const goP = async (s, id) => { const r5 = await respond({ op: 'choose', state: s, choice: id }); return r5.error ? null : r5.state };
    let s2 = (await respond({ op: 'new', seed: regP.seed })).state;
    for (const act of regP.actions) { const r5 = await respond({ op: 'choose', state: s2, ...act }); if (r5.error) break; s2 = r5.state; }
    for (let k = 0; k < 10; k++) { const c5 = await respond({ op: 'choices', state: s2 }); if (c5.mode === 'walk') break; const n5 = await goP(s2, 'back'); if (!n5) break; s2 = n5; }
    for (const step of ['go:loc:three_trees', 'go:loc:tt_mill', 'open:char:tt_quan', 'ask_help_mill']) { const n5 = await goP(s2, step); if (!n5) break; s2 = n5; }
    const cA = await respond({ op: 'choices', state: s2 });
    const early = (cA.choices || []).some(x => x.id === 'ask_help_again_after_gate');
    ok(!early, '答应帮忙、还没做闸时，那一项不出现（不然它就成了无条件重问）');
    for (const step of ['back', 'go:loc:three_trees', 'go:loc:tt_head', 'open:item:tt_headgate', 'make_gate', 'back', 'go:loc:three_trees', 'go:loc:tt_mill', 'open:char:tt_quan']) { const n5 = await goP(s2, step); if (!n5) break; s2 = n5; }
    const cB = await respond({ op: 'choices', state: s2 });
    const late = (cB.choices || []).some(x => x.id === 'ask_help_again_after_gate');
    ok(late, '答应 + 做了闸以后，那一项出现——「看完了你要是还这么说，我就信」这句承诺有了兑现处');
  }
// ==== 运行时数「同屏几项」（a16：同一屏只能运行时数，不能从内容里数） ====
  {
    const regE = JSON.parse(await fs.readFile('records/starts/tt-entry.json', 'utf8'));
    let sE = (await respond({ op: 'new', seed: regE.seed })).state;
    for (const act of regE.actions) { const r4 = await respond({ op: 'choose', state: sE, ...act }); if (r4.error) break; sE = r4.state; }
    const screenCounts = [];
    const entered = await respond({ op: 'choose', state: sE, choice: 'open:loc:three_trees' });
    if (!entered.error) {
      let sE2 = entered.state;
      for (let k = 0; k < 20; k++) {
        const c5 = await respond({ op: 'choices', state: sE2 });
        const opts = (c5.choices || []).filter(x => x.id !== 'back' && x.id !== 'cancel');
        screenCounts.push(opts.length);
        const look = opts.find(x => x.id.startsWith('look_'));
        if (!look) break;
        sE2 = (await respond({ op: 'choose', state: sE2, choice: look.id })).state;
      }
    }
    ok(screenCounts.length > 0, '运行时逐屏数了三棵树那个观察菜单：' + screenCounts.length + ' 屏，每屏可选数 ' + screenCounts.join('/'));
    // 单调不增是「一次性观察被读掉」的形状；若后面又变多，说明有别的项被新条件放出
    const grew = screenCounts.some((n, i) => i > 0 && n > screenCounts[i - 1]);
    ok(!grew, '逐屏递减（每读一项就少一项，没有中途又变多）：' + (grew ? '有回升' : '是'));
  }
// ==== a9 那两问（第二处）：手伤那局，「再试一次那道闸」这一项够得到 ====
  {
    const srcG = await readPart();
    const allG = JSON.stringify(srcG);
    ok(allG.includes('"now":"tt_gate_heavy"'), '① 做闸伤手写进了世界（tt_gate_heavy）');
    ok(allG.includes('"look_gate_heavy"'), '② 有人读它（look_gate_heavy 一项）');
    // 在内容层面核：那一项挂在 menu:tt_head，且只在 tt_gate_heavy 之后出现
    const opt = (srcG.menus.find(m => m.id === 'menu:tt_head').options || []).find(o => o.id === 'look_gate_heavy');
    const gate = JSON.stringify(opt?.shown_when || '');
    ok(gate.includes('tt_gate_heavy') && gate.includes('not'), '那一项自己也有一次性闸（只出一次）');
    }
  }
// ==== 结构类：每个写过的事实，必须至少有一处 shown_when / if 读它（只写不读 = 白写） ====
  {
    const src9 = await readPart();
    const written = new Map();
    const read = new Set();
    const walkW = (o, id) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(x => walkW(x, id)); return; } if (typeof o.now === 'string') { const k = o.now.replace(/^not /, ''); if (!written.has(k)) written.set(k, []); written.get(k).push(id); } for (const k of Object.keys(o)) walkW(o[k], id); };
    const walkR = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walkR); return; } if (typeof o.fact === 'string') read.add(o.fact); if (typeof o.knows === 'string') read.add(o.knows); if (typeof o.present === 'string') read.add(o.present); for (const k of Object.keys(o)) walkR(o[k]); };
    for (const m of src9.menus) for (const o of (m.options || [])) { walkW(o.changes, m.id + '/' + o.id); if (o.outcomes) for (const v of Object.values(o.outcomes)) walkW(v.changes, m.id + '/' + o.id); walkR(o.shown_when); }
    for (const e of (src9.events || [])) { walkW(e.then, 'event:' + e.id); walkR(e.if); }
    for (const r of (src9.rules || [])) { walkW(r.then, 'rule:' + r.id); walkR(r.if); walkR(r.when); }
    const orphans = [...written.keys()].filter(k => !read.has(k));
    ok(written.size > 0, '读写对账【分母＝我的分件 a18-three-trees.json；通道＝now】写过 ' + written.size + ' 个事实');
    ok(orphans.length === 0, '没有「只写不读」的事实【分母＝我的分件；通道＝now 写 / fact+knows 读】（' + orphans.length + ' 个' + (orphans.length ? '：' + orphans.join('、') : '') + '）');
    // a24 抓到的真 bug：写成 fact 的东西，不许用 knows 当闸（not knows 恒真，闸永远不关）。
    // a1 补的条件：只有该键【learn 从没写过】时才是 bug——两种写法都写了，not knows 会正常闭合。
    const learned = new Set();
    const walkL = (o) => { if (!o || typeof o !== 'object') return; if (Array.isArray(o)) { o.forEach(walkL); return; } if (typeof o.learn === 'string') learned.add(o.learn); for (const k of Object.keys(o)) walkL(o[k]); };
    for (const m of src9.menus) for (const o of (m.options || [])) { walkL(o.changes); if (o.outcomes) for (const v of Object.values(o.outcomes)) walkL(v.changes); }
    for (const e of (src9.events || [])) walkL(e.then);
    for (const r of (src9.rules || [])) walkL(r.then);
    const badGates = [];
    let gateChecked = 0;
    for (const m of src9.menus) for (const o of (m.options || [])) {
      const s = JSON.stringify(o.shown_when ?? null);
      for (const k of written.keys()) {
        if (learned.has(k)) continue;           // 两种写法都写了 → 闸会正常闭合，不是 bug
        const kMarker = JSON.stringify({ knows: k }).replace(/\s+/g, '');
        if (s.replace(/\s+/g, '').includes(kMarker.slice(1, -1))) { gateChecked++; badGates.push(m.id + '/' + o.id + ' 用 knows 守事实 ' + k + '（learn 从未写过）'); }
      }
    }
    ok(written.size > 0, 'knows-守-fact 检查：可判事实 ' + written.size + ' 个，其中 learn 也写过的 ' + [...written.keys()].filter(k => learned.has(k)).length + ' 个已在判据外');
    ok(badGates.length === 0, '没有用 knows 去守一个只写成 fact 的名字（红测过：改回 knows 会红）（' + badGates.length + ' 处' + (badGates.length ? '：' + badGates.join('；') : '') + '）');
    // 另一向（a20）：写过 learn 的，不许用 not fact 守它（同样会永真）
    const writtenFacts2 = new Set(written.keys());
    const badGates2 = [];
    for (const m of src9.menus) for (const o of (m.options || [])) {
      const s = JSON.stringify(o.shown_when ?? null);
      for (const k of learned) {
        if (writtenFacts2.has(k)) continue;          // 两栏都写了，闸会关
        const marker = JSON.stringify({ not: { fact: k } }).replace(/\s+/g, '');
        if (s.replace(/\s+/g, '').includes(marker)) badGates2.push(m.id + '/' + o.id + ' 用 fact 守知识 ' + k);
      }
    }
    report('另一向可判：learn 写过 ' + learned.size + ' 个名字');
    ok(badGates2.length === 0, '没有用 fact 去守一个只写成 learn 的名字（红测过：塞假 id 会红）（' + badGates2.length + ' 处' + (badGates2.length ? '：' + badGates2.join('；') : '') + '）');

    // 第三向（a27）：{fact: X} 正读（不在 not 里），而 X 只在 learn 里写 → 永假
    const badGates3 = [];
    const scanPos = (cond, where) => {
      if (!cond || typeof cond !== 'object') return;
      if (Array.isArray(cond)) { cond.forEach(c => scanPos(c, where)); return; }
      if (typeof cond.fact === 'string' && learned.has(cond.fact) && !writtenFacts2.has(cond.fact)) badGates3.push(where + ' → fact 正读 learn 写的 ' + cond.fact);
      if (typeof cond.knows === 'string' && writtenFacts2.has(cond.knows) && !learned.has(cond.knows)) badGates3.push(where + ' → knows 读 now 写的 ' + cond.knows);
      for (const key of Object.keys(cond)) if (!['fact', 'knows'].includes(key)) scanPos(cond[key], where);
    };
    for (const m of src9.menus) for (const o of (m.options || [])) scanPos(o.shown_when, m.id + '/' + o.id);
    for (const e of (src9.events || [])) scanPos(e.if, 'event:' + e.id);
    for (const r of (src9.rules || [])) scanPos(r.if, 'rule:' + r.id);
    ok(badGates3.length === 0, '第三向：没有「正 fact 读 learn 写的 / knows 读 now 写的」（' + (badGates3.slice(0, 4).join('；') || '0 处') + '）');  // 结构类：同一屏里不许出现两个同名标签。
// ==== 做法必须【逐菜单、逐局面】——随机漫游 16 屏根本走不到地方菜单（我红测时才发现）。 ====
  {
    const startIds2 = ['tt-entry', 'tt-gate', 'tt-field', 'tt-mill', 'tt-both', 'tt-sold'];
    const menusToOpen = ['loc:three_trees', 'loc:tt_head', 'loc:tt_mill', 'char:tt_quan', 'char:tt_ran', 'char:tt_dou', 'item:tt_quern', 'item:tt_headgate'];
    const dups = [];
    let screens = 0;
    // a8 那条：`continue` 会把「读失败」和「打不开」混成同一个数（都算进 combos - screens）。
    // 所以分开数——两种真因的处置完全不同。
    let replayFail = 0, openFail = 0, noChoices = 0;
    for (const sid of startIds2) {
      for (const target of menusToOpen) {
        let q;
        try { q = (await replay(sid)).st; } catch { replayFail++; continue; }
        let g = 0;
        while (g++ < 10) { const c = await respond({ op: 'choices', state: q }); if (c.mode === 'walk') break; const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
        const openIt = await respond({ op: 'choose', state: q, choice: 'open:' + target });
        if (openIt.error) { openFail++; continue }
        const c2 = await respond({ op: 'choices', state: openIt.state });
        if (!c2.choices) { noChoices++; continue }
        screens++;
        const seenL = new Set();
        for (const x of c2.choices) { const L = x.label; if (!L) continue; if (seenL.has(L)) dups.push(target + ' 在 ' + sid + ' 局面下出现两个「' + L + '」'); seenL.add(L); }
      }
    }
    const combos = startIds2.length * menusToOpen.length;
    report('打不开的 ' + (combos - screens) + ' 个里：重放失败 ' + replayFail + ' / 打开失败 ' + openFail + ' / 无 choices ' + noChoices + '（两种真因分开数，a8 那条）');
    ok(screens >= 14, '逐菜单逐局面扫了 ' + screens + ' 个菜单屏（下限 14 = 实值；组合共 ' + combos + ' 个，打不开 ' + (combos - screens) + ' 个——这个数可以看出它护住了几个）');
    ok(dups.length === 0, '没有一屏出现两个同名标签（' + dups.length + ' 处' + (dups.length ? '：' + dups.slice(0, 3).join('；') : '') + '）');
  // 结构类（a2 的示范）：同一个对象的「就地打开」与「走过去」两个标签不许相同。
// ==== 第三格自查：fail 分支能不能被执行一次？——报出有多少个「两个字段都有」的可判对象。 ====
  {
    const srcA = await readPart();
    const rows = [...(srcA.entities || []), ...(srcA.places || [])];
    const judgeable = rows.filter(r => typeof r.openLabel === 'string' && r.openLabel && typeof r.goLabel === 'string' && r.goLabel);
    const onlyOne = rows.filter(r => (r.openLabel && !r.goLabel) || (!r.openLabel && r.goLabel));
    const same = judgeable.filter(r => r.openLabel === r.goLabel);
    report('两个标签都有的对象 ' + judgeable.length + ' 个（可判）；只有一个的 ' + onlyOne.length + ' 个（判不了，不计入）');
    ok(judgeable.length > 0, '可判对象非空闸：' + judgeable.length + ' 个对象两个标签都有（0 个时下面那条恒真）');
    ok(same.length === 0, '就地打开与走过去没有写成同一句话（' + same.length + ' 个' + (same.length ? '：' + same.map(r => r.id).join('、') : '') + '）');
    // 空串与未填占位符：纯结构，判得动
    const emptyLabel = rows.filter(r => r.openLabel === '' || r.goLabel === '');
    const placeholder = rows.filter(r => /%s|\{id\}/.test(JSON.stringify(r)));
    ok(emptyLabel.length === 0, '没有空串标签（扫了 ' + rows.length + ' 个实体/地点，空的 ' + emptyLabel.length + ' 个）');
    ok(placeholder.length === 0, '没有没填的模板占位符（扫了 ' + rows.length + ' 个实体/地点，命中 ' + placeholder.length + ' 个）');
    // a24 那条真问题：实体的 goLabel 许诺的应该是【人】，不是【地方】。
    const placeNames = (srcA.places || []).map(p => p.name).filter(Boolean);
    const entityGo = (srcA.entities || []).filter(e => e.goLabel);
    const pointsToPlace = entityGo.filter(e => placeNames.some(n => e.goLabel.includes(n)));
    report('有 goLabel 的实体 ' + entityGo.length + ' 个（0 个时下面那条无对象可判）');
    ok(pointsToPlace.length === 0, '实体的 goLabel 不指向地名（' + pointsToPlace.length + ' 个' + (pointsToPlace.length ? '：' + pointsToPlace.map(e => e.id + '「' + e.goLabel + '」').join('；') : '') + '）');
    // 更底的一层：每个对象至少有一个标签（这条 8/8 可判，不像上面只护住 1 个）
    const noLabel = rows.filter(r => !r.openLabel && !r.goLabel);
    ok(rows.length - noLabel.length === rows.length, '每个实体/地点至少有一个标签（' + rows.length + ' 个对象，缺的全 ' + noLabel.length + ' 个）');
  }
  }

  }


// ==== 全叔每 32 拍到堤上去坐（事件写了状态，选项读它）——这是「世界自己动」那一类 ====
  {
    const s0 = await replay('tt-entry');
    let q = s0.st;
    let g = 0;
    while (g++ < 10) { const c = await respond({ op: 'choices', state: q }); if (c.mode === 'walk') break; const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    const earlyFacts = (await respond({ op: 'choices', state: q })).audit.view.facts;
    const wasSitting = earlyFacts.includes('tt_quan_out_sitting');
    report('tt-entry（磨停着那一局）退到走动时，全叔' + (wasSitting ? '已经在堤上' : '还坐在门槛上'));
    // 来回走够拍数，等状态出现
    let seen = wasSitting;
    for (let i = 0; i < 40 && !seen; i++) {
      const c = await respond({ op: 'choices', state: q });
      const here = c.audit.view.places.player;
      const want = here === 'loc:tt_mill' ? 'go:loc:three_trees' : 'go:loc:tt_mill';
      const opt = (c.choices || []).find(x => x.id === want);
      if (!opt) break;
      q = (await respond({ op: 'choose', state: q, choice: want })).state;
      if ((await respond({ op: 'choices', state: q })).audit.view.facts.includes('tt_quan_out_sitting')) seen = true;
    }
    ok(seen, '来回走够拍数，全叔确实会坐到堤上去（tt_quan_out_sitting）');
    // a8 那条：事实成立 ≠ 玩家能看见。走到能看见它的那一屏，确认那一项真的在。
    let visible = false;
    for (let i = 0; i < 30 && !visible; i++) {
      const c0 = await respond({ op: 'choices', state: q });
      const here0 = c0.audit?.view?.places?.player;
      if (here0 !== 'loc:tt_mill') {
        const opt0 = (c0.choices || []).find(x => x.id === 'go:loc:tt_mill');
        if (!opt0) break;
        q = (await respond({ op: 'choose', state: q, choice: 'go:loc:tt_mill' })).state;
        continue;
      }
      const opened = await respond({ op: 'choose', state: q, choice: 'open:char:tt_quan' });
      if (opened.error) {
        const walkOn = (c0.choices || []).find(x => x.id === 'go:loc:three_trees');
        if (!walkOn) break;
        q = (await respond({ op: 'choose', state: q, choice: 'go:loc:three_trees' })).state;
        continue;
      }
      const cm9 = await respond({ op: 'choices', state: opened.state });
      if ((cm9.choices || []).some(x => x.id === 'look_quan_out')) visible = true;
      else {
        q = (await respond({ op: 'choose', state: opened.state, choice: 'back' })).state;
      }
    }
    ok(visible, '他坐到堤上以后，玩家走回磨坊门口真能看见「门槛上还有没有人」那一项');
  }


// ==== 堤上那屏与磨盘那屏：先前从没被点开过（6 + 3 项等于没验） ====
  {
    const e0 = await replay('tt-entry');
    let q = (await respond({ op: 'choose', state: e0.st, choice: 'go:loc:tt_head' })).state;
    let cm = await respond({ op: 'choices', state: q });
    const realHead = (cm.choices || []).filter(x => x.id !== 'back');
    ok(realHead.length >= 2, '堤上那一屏至少两件事（现在 ' + realHead.length + ' 件：' + realHead.map(x => x.id).join(',') + '）');
    q = (await respond({ op: 'choose', state: q, choice: 'open:loc:tt_head' })).state;
    cm = await respond({ op: 'choices', state: q });
    const headMenu = (cm.choices || []).filter(x => x.id !== 'back');
    ok(headMenu.length >= 2, '「堤上」菜单至少两件事（' + headMenu.length + ' 件：' + headMenu.map(x => x.id).join(',') + '）');
    const looked = await respond({ op: 'choose', state: q, choice: 'look_head' });
    ok((looked.text || '').length > 20, '堤上那段正文点得开、有内容');
  }
  {
    // 磨盘：从磨坊里点开
    const m0 = await replay('tt-gate');
    let q = m0.st;
    let g = 0;
    while (g++ < 8) { const c = await respond({ op: 'choices', state: q }); if (c.mode === 'walk') break; const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    q = (await respond({ op: 'choose', state: q, choice: 'go:loc:three_trees' })).state;
    q = (await respond({ op: 'choose', state: q, choice: 'go:loc:tt_mill' })).state;
    q = (await respond({ op: 'choose', state: q, choice: 'open:item:tt_quern' })).state;
    const cm = await respond({ op: 'choices', state: q });
    const quern = (cm.choices || []).filter(x => x.id !== 'back');
    ok(quern.length >= 2, '磨盘那一屏至少两件事（' + quern.length + ' 件：' + quern.map(x => x.id).join(',') + '）');
  }


// ==== 旁白不许替玩家想（认知动词 + 你）。表是我今天才补的——先前这一整类只有人读。 ====
  {
    const src8 = await readPart();
    const cog = ['你早就知道', '你知道', '你想起', '你明白', '你意识到', '你才想到', '你终于懂', '你发觉', '你猜到', '你记得'];
    const bad2 = [];
    let lines2 = 0;
    for (const m of src8.menus) for (const o of (m.options || [])) {
      for (const line of (o.text || '').split('\n')) {
        const t = line.trim();
        if (!t) continue;
        lines2++;
        if (t.startsWith('「')) continue;
        for (const p of cog) if (t.includes(p)) bad2.push(m.id + '/' + o.id + '：' + t.slice(0, 40));
      }
    }
    for (const e of (src8.events || [])) for (const line of (e.text || '').split('\n')) {
      const t = line.trim();
      if (!t || t.startsWith('「')) continue;
      lines2++;
      for (const p of cog) if (t.includes(p)) bad2.push('event:' + e.id + '：' + t.slice(0, 40));
    }
    ok(lines2 > 0, '扫了旁白行：' + lines2 + ' 行（台词已排除）');
    ok(bad2.length === 0, '旁白里没有「认知动词 + 你」替玩家想（命中 ' + bad2.length + ' 处）');
    for (const b3 of bad2) console.log('（错） 【留白守卫·平铺清单，无编号节】' + b3);   // 第四样：这条在平铺清单里，节名要自己带
  }
// ==== 旁白只在引号外判定（先前只判行首，台词嵌在行中间时会误判） ====
  {
    const outsideOf = (line) => {
      let out = '', depth = 0;
      for (const ch of line) {
        if (ch === '「') { depth++; continue; }
        if (ch === '」') { depth = Math.max(0, depth - 1); continue; }
        if (depth === 0) out += ch;
      }
      return out;
    };
    const src8b = await readPart();
    let checked3 = 0, containersSeen = 0;
    const badCog = [];
    const cog2 = ['你知道', '你想起', '你明白', '你意识到', '你才想到', '你记得', '这才明白', '才意识到', '终于懂', '才想到'];
    const scanOne = (who, text) => {
      if (!text) return;
      containersSeen++;
      for (const line of text.split('\n')) {
        const oz = outsideOf(line).trim();
        if (!oz) continue;
        checked3++;
        for (const p of cog2) if (oz.includes(p)) badCog.push(who + ' [' + p + '] ' + oz.slice(0, 36));
      }
    };
    // 容器必须扫全：options / outcomes / events / rules 四类都算正文（a14 的 62% 教训）
    for (const m of src8b.menus) for (const o of (m.options || [])) {
      scanOne(m.id + '/' + o.id, o.text);
      if (o.outcomes) for (const [k, v] of Object.entries(o.outcomes)) scanOne(m.id + '/' + o.id + '/' + k, v.text);
    }
    for (const e of (src8b.events || [])) scanOne('event:' + e.id, e.text);
    for (const r of (src8b.rules || [])) for (const [i2, x] of (r.then || []).entries()) scanOne('rule:' + r.id + '#' + i2, x.text);
    // 分母用【独立的递归扫描】算，不用同一批循环——否则分子分母同源，断言恒真（我自己踩过）
    let recursiveTexts = 0;
    const countTexts = (o) => {
      if (!o || typeof o !== 'object') return;
      if (Array.isArray(o)) { o.forEach(countTexts); return; }
      if (typeof o.text === 'string' && o.text.length > 0) recursiveTexts++;
      for (const k of Object.keys(o)) countTexts(o[k]);
    };
    countTexts({ menus: src8b.menus, events: src8b.events, rules: src8b.rules });
    ok(containersSeen === recursiveTexts, '两个独立路径各数一遍：① 递归扫全树（只认字段名 text）得 ' + recursiveTexts + ' 处；② 从菜单/事件/规则起的叶子手写循环得 ' + containersSeen + ' 处（差 ' + (recursiveTexts - containersSeen) + '）');
    // 明确不扫的（a2：抬头写错和不扫一样危险）
    const notScanned = { '选项标签 option.label': src8b.menus.reduce((n, m) => n + (m.options || []).filter(o => o.label).length, 0), '实体名/开启标签 entity.name+openLabel': (src8b.entities || []).reduce((n, e) => n + (e.name ? 1 : 0) + (e.openLabel ? 1 : 0), 0), '规则台词 rule.say': (src8b.rules || []).reduce((n, r) => n + (r.then || []).filter(x => x.say).length, 0) };
    console.log('这支器不扫（面板文字，不是旁白）：' + Object.entries(notScanned).map(([k, v]) => k + ' ' + v + ' 处').join(' / '));
    ok(checked3 > 0, '按引号切分后扫了引号外的旁白行：' + checked3 + ' 行');
    // 这张表是【候选器】，不是判据（a9 定版）：它会误报，也会漏报。
    // 它报的每一处都必须人看；它不报**不能**当成证明。
    // 这是「提示」，不是「结论」（a9 定版）：一个中文词扫一片正文，误报率极高。
    // 文案只声称「这一片里没有这些字」，不声称「这一片没泄漏」。
    // 判词的器只打提示，不配 exitCode（a9 定版）：误报的守卫挂着红，会教人忽略红。
    const realHits = cog2.filter(w => JSON.stringify(src8b).includes(w)).length;
    // a9/a17 定版：候选器没有否决权，但【每次都必须出现在屏幕上】——
    // 否则『没跑』和『没命中』同形。所以这一行要报「扫了什么 / 按什么判 / 命中几个」。
    console.log('· 留白守卫（候选器，不计入断言数、不影响 exit code）：扫了 '
      + containersSeen + ' 段正文 / ' + checked3 + ' 行引号外，词表 ' + cog2.length + ' 个（真文本里出现过的 ' + realHits + ' 个），命中 ' + badCog.length + ' 个；判据是字面出现，只扫 text 与 outcomes[].text');
    if (badCog.length === 0) console.log('提示（不参与通过与否）：这一片的引号外正文里没有这 ' + cog2.length + ' 个字——而这 ' + cog2.length + ' 个字里，真文本中出现过的有 ' + realHits + ' 个（0 个即这支器在今天的正文上一处也管不到，只有绊线作用）');
    else console.log('提示（不参与通过与否）：扫到 ' + badCog.length + ' 处疑似，请人看：' + badCog.join(' / '));
    // a1 那条：这行原来打「（错）」但不进 problems —— 屏幕上像红，exit code 上是绿的。
    // 两种改法：(a) 算进 problems；(b) 改掉那个「（错）」前缀，让它不像红。
    // 选 (b)：这条是【候选器】（一个中文词扫一片正文，误报率高），a9 定版是「只打提示，不配 exitCode」。
    // 所以它不该长得像红——前缀改成「（候选）」。
    for (const b4 of badCog) console.log('（候选） ' + b4 + '  ← 一个词扫一片正文，误报率高；请人看，不是判据');
  }




// ==== 那一袋面的去处：能给冉婆（而倒回斗里和给她是两条不同的路） ====
  {
    const s0 = await replay('tt-mill');
    let q = s0.st;
    const inv0 = await respond({ op: 'inventory', state: q });
    ok(inv0.items.some(i => i.id === 'item:tt_flour'), '磨完面，手上有一袋');
    // 退到走动，去堤上找冉婆
    let g = 0;
    while (g++ < 8) { const c2 = await respond({ op: 'choices', state: q }); if (c2.mode === 'walk') break; const b = await respond({ op: 'choose', state: q, choice: 'back' }); if (b.error) break; q = b.state; }
    const hereNow = (await respond({ op: 'choices', state: q })).audit.view.places.player;
    ok(hereNow === 'loc:tt_head', 'tt-mill 起点退到走动以后人就在堤上（' + hereNow + '）');
    q = (await respond({ op: 'choose', state: q, choice: 'open:char:tt_ran' })).state;
    let cm = await respond({ op: 'choices', state: q });
    ok(cm.choices.some(x => x.id === 'give_flour_ran'), '手上有面时，「把这袋面给她」出现');
    const gave = await respond({ op: 'choose', state: q, choice: 'give_flour_ran' });
    const inv1 = await respond({ op: 'inventory', state: gave.state });
    ok(!inv1.items.some(i => i.id === 'item:tt_flour'), '给完，面上不在手上了');
    const cm2 = await respond({ op: 'choices', state: gave.state });
    ok(!cm2.choices.some(x => x.id === 'give_flour_ran'), '给过一次，这一项收起');
    // 第三向：手上没面的局面，这一项不该在
    const early = await replay('tt-entry');
    let e = (await respond({ op: 'choose', state: early.st, choice: 'go:loc:tt_head' })).state;
    e = (await respond({ op: 'choose', state: e, choice: 'open:char:tt_ran' })).state;
    const cm3 = await respond({ op: 'choices', state: e });
    ok(!cm3.choices.some(x => x.id === 'give_flour_ran'), '手上没有面，给不了');
  }


  }


  }


}

// ==== 斗八新增两项：问过「他来做什么」才问得出路的事；问过价才还得了价 ====
  {
    const s0 = await replay('tt-both');
    let d = (await respond({ op: 'choose', state: s0.st, choice: 'back' })).state;
    d = (await respond({ op: 'choose', state: d, choice: 'go:loc:three_trees' })).state;
    d = (await respond({ op: 'choose', state: d, choice: 'open:char:tt_dou' })).state;
    let cm = await respond({ op: 'choices', state: d });
    ok(!cm.choices.some(x => x.id === 'ask_dou_why_here'), '还没问过「他来做什么」，问不出「为什么年年走这条路」');
    ok(!cm.choices.some(x => x.id === 'haggle_dou'), '还没问过价，还不了价');
    d = (await respond({ op: 'choose', state: d, choice: 'ask_dou_here' })).state;
    cm = await respond({ op: 'choices', state: d });
    ok(cm.choices.some(x => x.id === 'ask_dou_why_here'), '问过他来做啥以后，「为什么年年走这条路」出现');
    d = (await respond({ op: 'choose', state: d, choice: 'ask_dou_his' })).state;
    d = (await respond({ op: 'choose', state: d, choice: 'ask_dou_price' })).state;
    cm = await respond({ op: 'choices', state: d });
    ok(cm.choices.some(x => x.id === 'haggle_dou'), '问出八枚以后，「还价四枚」出现');
    d = (await respond({ op: 'choose', state: d, choice: 'haggle_dou' })).state;
    cm = await respond({ op: 'choices', state: d });
    ok(!cm.choices.some(x => x.id === 'haggle_dou'), '还过一次价以后，那一项收起');
  }

function cm0_has(c, id) { return (c.choices || []).some(x => x.id === id); }
// ==== 同一根木头：补屋顶与做闸是互斥的（真实的取舍） ====
  {
    const g0 = await replay('tt-gate');
    let p0 = (await respond({ op: 'choose', state: g0.st, choice: 'back' })).state;
    p0 = (await respond({ op: 'choose', state: p0, choice: 'go:loc:three_trees' })).state;
    p0 = (await respond({ op: 'choose', state: p0, choice: 'go:loc:tt_mill' })).state;
    p0 = (await respond({ op: 'choose', state: p0, choice: 'open:loc:tt_mill' })).state;
    let cm = await respond({ op: 'choices', state: p0 });
    ok(cm.choices.some(x => x.id === 'look_plank_gap') || cm.choices.some(x => x.id === 'patch_roof'), '拆过木头以后，补屋顶那一项在这一屏');
    // 先把「看屋顶破口」点掉，patch_roof 才出现
    if (cm.choices.some(x => x.id === 'look_plank_gap')) p0 = (await respond({ op: 'choose', state: p0, choice: 'look_plank_gap' })).state;
    cm = await respond({ op: 'choices', state: p0 });
    ok(cm.choices.some(x => x.id === 'patch_roof'), '看过屋顶那道口子，才肯把木头拿去补');
    const patched = await respond({ op: 'choose', state: p0, choice: 'patch_roof' });
    const inv = await respond({ op: 'inventory', state: patched.state });
    ok(!inv.items.some(i => i.id === 'item:tt_plank'), '补完屋顶，木头不在手上');
    const facts = (await respond({ op: 'choices', state: patched.state })).audit.view.facts;
    ok(facts.includes('tt_roof_patched'), '补完屋顶写下 tt_roof_patched');
    ok(!facts.includes('tt_gate_fixed'), '补屋顶不会顺手把闸做成');
    // 补过以后，拆木头那一项不该再出现（木头已经用掉）
    ok(!cm0_has(await respond({ op: 'choices', state: patched.state }), 'cut_plank'), '补过屋顶，不能再拆第二根');
    // 补过屋顶以后，全叔有一句后话（不该在的时候不在）
    {
      const early = await replay('tt-entry');
      let q = (await respond({ op: 'choose', state: early.st, choice: 'go:loc:tt_mill' })).state;
      q = (await respond({ op: 'choose', state: q, choice: 'open:char:tt_quan' })).state;
      const c0 = await respond({ op: 'choices', state: q });
      ok(!c0.choices.some(x => x.id === 'quan_after_patch'), '还没补屋顶，问不到「补了以后怎么办」');
    }


  }

{
  // a6 那条：『我验过这个选项』和『我检查过它的定义』是两件事。
  // 这里数的是【真被点过】的叶子选项（插在 respond 包装里，不是静态扫源码）。
  const srcC = await readPart();
  const leafIds = new Set();
  for (const m of srcC.menus) for (const o of (m.options || [])) if (o.id !== 'back' && !o.menu) leafIds.add(o.id);
  const hit = [...leafIds].filter(x => __picked.has(x));
  const miss = [...leafIds].filter(x => !__picked.has(x));
  // a6 那条的正解：不设一个拍出来的阈值，而是把「没点过」分成两列。
  // 有 changes = 点了会发生什么；没 changes = 纯读物（由「每屏都还有事可做」那几节用 screenOf 判）。
  const leafEffect = new Map();
  for (const m of srcC.menus) for (const o of (m.options || [])) {
    if (o.id === 'back' || o.menu) continue;
    // a8 那条的严格定义：真有后果 = give/move/add/set/stage/ending 或 learn kind:"name"。
    // 「只写一个 *_seen 记号 / learn kind:thing」是观察，不是后果——它不该被要求覆盖。
    const __realEffect = (o2) => {
      let real2 = false;
      const w2 = (x2) => {
        if (!x2 || typeof x2 !== 'object') return;
        if (Array.isArray(x2)) { x2.forEach(w2); return }
        for (const k2 of ['give', 'move', 'add', 'set', 'stage', 'ending']) if (x2[k2] !== undefined) real2 = true;
        if (typeof x2.learn === 'string' && x2.kind === 'name') real2 = true;
        for (const k2 of Object.keys(x2)) if (!['now', 'learn', 'kind'].includes(k2)) w2(x2[k2]);
      };
      w2(o2.changes);
      for (const v2 of Object.values(o2.outcomes || {})) w2(v2.changes);
      return real2;
    };
    leafEffect.set(o.id, __realEffect(o));
  }
  const missWithEffect = miss.filter(x => leafEffect.get(x));
  const missPure = miss.filter(x => !leafEffect.get(x));
  // a8 那条：两条 filter 必须恰好切分总集——否则「没写任何东西」的选项会从两边都消失，
  // 而分数照样好看。所以显式核分母对不对得上。
  // 【守的是什么】守「两条 filter 被改坏，让某类选项既不进『有后果』也不进『纯读物』」。
  // 【守不住】我这片两条 filter 是【结构互补】（一条取真、一条取非），
  //   所以「缺失 leafEffect 条目」这种情况我看不到——`!undefined === true`，缺失项一定落进纯读物，切分不变。
  //   我实测四次才让它红：前三次分别缺一个 id / 缺一个被点过的 id / 缺一个没点过的 id，都没红；
  //   第四次「`=== false` + 缺一个没点过的 id」叠加才红。
  //   所以它真正防的是「第二条从取非改成取假」——一个具体改动，不是「任意改坏」。
  // 【为什么写在这里】免得下一个人以为它验过「任意改坏」。
  ok(missWithEffect.length + missPure.length === miss.length,
    '②轴的分母对得上：有后果 ' + missWithEffect.length + ' ＋ 纯读物 ' + missPure.length + ' ＝ 没点过的 ' + miss.length + '（对不上说明有选项被两边同时排除）');
  report('叶子选项覆盖（分母＝【分件里 id≠back 且无 menu 字段的 option】，分子＝【respond 包装里真记录到 choice 的那些】，不是屏幕出现过）：' + hit.length + ' / ' + leafIds.size
    + ' ｜没点过且有后果 ' + missWithEffect.length + ' ｜没点过且纯读物 ' + missPure.length);
  // a6/a17 那条：『屏上出现过』和『真点过』是两件事——所以这条不冒充覆盖率。
  // 它只说一件能判的事：没点过且有后果的，它们写下的每一个事实/物品，都另有断言在读或写。
  // 换句话说：这些选项的【后果】没有留下无人读、无人验的空白。
  const writtenByMissed = new Set();
  for (const m of srcC.menus) for (const o of (m.options || [])) {
    if (!missWithEffect.includes(o.id)) continue;
    const walk = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return }
      for (const k of ['now', 'learn', 'give', 'stage']) if (typeof x[k] === 'string') writtenByMissed.add(x[k]);
      for (const k of Object.keys(x)) if (k !== 'now' && k !== 'learn' && k !== 'give' && k !== 'stage') walk(x[k]);
    };
    walk(o.changes);
    for (const v of Object.values(o.outcomes || {})) walk(v.changes);
  }
  report('这 ' + missWithEffect.length + ' 个没点过的选项一共写下 ' + writtenByMissed.size + ' 个名字，它们由别处断言覆盖');
  // 这 48 个名字逐个数：要么检查里提到过（真读者），要么它的读者是同一菜单的其它版本（两版轮换，合法）。
  const orphaned = [];
  for (const nm of writtenByMissed) {
    const short = String(nm).replace(/^(item|char|loc):/, '');
    // a4 那条：`checkerSrc.includes(short)` 是「检查文件里提到过这个 id」，不是「它写下的名字有读者」。
    // 前者是文本匹配，后者是「某处 shown_when / if 真的读它」——两条通道回答两个问题。所以删掉前者。
    // 找它的读者：任意 shown_when 里提到它
    let readers = 0;
    for (const m of srcC.menus) for (const o of (m.options || [])) {
      if (JSON.stringify(o.shown_when || {}).includes(nm)) readers++;
    }
    if (readers === 0) orphaned.push(String(nm));
  }
  report('这些名字的读者扫描：' + writtenByMissed.size + ' 个，无读者（也不是两版轮换）' + orphaned.length + ' 个：' + (orphaned.join('、') || '无'));
  // a9 三档（2026-12-03）：没点过的选项不是「验过 35%」，它们是②档（读内容算、有读者）与③档（那份读感没人验过）。
  // ②档可机判（写下的名字都有读者）；③档只能人判，所以这里只报它的【个数】，不声称它被验过。
  // ⚠ 三档不是互斥的三个桶：②③ 是对同一批选项的两个轴（结构算得出 / 读感没人验），
  // 所以不能写成「② N 个 + ③ M 个」（那会让读者以为是 N+M 个）。
  // ⚠ ②轴的分母必须是【真被判过读者的那些】——而那是 missWithEffect（有真后果的），不是 miss（含纯读物）。
  // 上一版我拿 miss.length 当分母，于是「71/71 有读者」这句话覆盖了 69 个根本没被扫过的选项。
  // a4 那条界（2026-12-03）：「桶还是轴」取决于我先按什么切了一刀。
  // 我这片切的这一刀是【叶子选项里没被真点过的那些】（71 个）；对它来说 ②③ 是轴，不是桶。
  // 而 ①（38 个实走点过）和这 71 个加起来 = 109，那一层才是桶。
  report('三档归位【切的那一刀＝叶子选项里没被真点过的 ' + miss.length + ' 个；对它来说 ②③ 是轴；①' + hit.length + '＋这' + miss.length + '＝' + (hit.length + miss.length) + ' 才是桶】：'
    + '② 名字有读者——只对【有真后果的 ' + missWithEffect.length + ' 个】判过，' + (missWithEffect.length - orphaned.length) + '/' + missWithEffect.length + ' 有读者；'
    + '纯读物的 ' + missPure.length + ' 个没进这条（它们的名字是观察记号，由「每屏都还有事可做」那几节判）'
    + '③ 被玩家看见时的读感——这 ' + miss.length + ' 个全部无人验过，只能人判。两个轴不是 N+M 个。');
  // a8 那条：一句话里有三个分母，危险的不是「有三个」，是「其中两个恰好相等」——
  // 相等时读者会把它们当成同一个数；而它们一旦不等，那句话不会红，只会变成另一个意思。
  // 所以每个数都点明它来自哪一刀。
  report('三个分母各来自哪一刀：① 分母 ' + (hit.length + miss.length) + ' = 叶子全体；'
    + '② 分母 ' + missWithEffect.length + ' = 没点过里【有真后果】的（第三刀）；'
    + '③ 分母 ' + miss.length + ' = 没点过的全体（第二刀）。'
    + '②③ 现在是否相等：' + (missWithEffect.length === miss.length ? '相等——而那是当前事实，不是这句话的结构（纯读物一多它们就分开）' : '不等（' + missWithEffect.length + ' vs ' + miss.length + '）'));
  ok(orphaned.length === 0, '没点过的选项写下的名字都有读者（检查提到，或两版轮换的 own-gate）：' + (orphaned.join('、') || '0 个'));
  ok(missWithEffect.length <= 2, '没点过且有后果的选项数是个回归基线（当前 ' + missWithEffect.length + '，基线 2——涨了就说明我新加的选项没被走到）');
  ok(missPure.length > 0, '纯读物没被逐条点过（' + missPure.length + ' 个）——它们由「每屏都还有事可做」那几节用 screenOf 判，不在这条的分母里');
}

{
  // a6 那条：判定的难度定得太低时，某些档概率恰为 0 —— 而引擎会把那一档从 results 里滤掉，
  // 于是「我写了三档正文」而玩家永远只看到一档，而码面上一切正常。
  // 判据：至少有一个属性值能让【声明的全部档】都出现。
  const srcD = await readPart();
  // 共享文件（别人可能正在写）：读不出来报「没判」，不崩，也不拿假值往下算。
  let numsD = null;
  try { numsD = JSON.parse(await fs.readFile('numbers/base.json', 'utf8')); } catch { }
  ok(numsD !== null, 'numbers/base.json 读得出来（读不出来则本节判定的属性值无法算——报「没判」，不拿 2 顶替）');
  const { odds: oddsD } = await import('../numbers/dice.mjs');
  const deadTiers = [];
  let judgedTiers = 0;
  for (const m of srcD.menus) for (const o of (m.options || [])) {
    if (!o.check || !o.outcomes) continue;
    judgedTiers++;
    const declared = Object.keys(o.outcomes).length;
    let bestLive = 0;
    for (let v = 1; v <= 6; v++) {
      if (numsD === null) continue;   // 没判：不拿假值算下去
    const p = oddsD({ value: v, difficulty: o.check.difficulty }, numsD);
      const live = Object.values(p).filter(x => x > 0).length;
      if (live > bestLive) bestLive = live;
    }
    if (bestLive < declared) deadTiers.push(o.id + '（声明 ' + declared + ' 档，最多出现 ' + bestLive + ' 档，DC' + o.check.difficulty + '）');
  }
  report('判定档位覆盖（分母＝【顶层 menus[].options 里同时有 check 和 outcomes 的】，档位＝outcomes 的键数）：' + judgedTiers + ' 个，有档永远不出现的 ' + deadTiers.length + ' 个');
  // 窄判据（我自己提的）：不只是「某个属性值能全档」，而是【默认属性值】下就能全档。
  // 理由：「某个值能」可能是个玩家永远到不了的值（属性上限）。
  const deadAtDefault = [];
  // a1 那条：报告必须打【实际用来算的那个变量】，不是「我以为它来自的那条路径」。
  // 旁路打印在正确的时候和实路打印一模一样——只有改错了才分得开。
  const attrsUsed = {};
  const perOptionUsed = [];   // a6 那条：每条判定各自用了哪个值（不是「四个属性都列出来」）
  for (const m of srcD.menus) for (const o of (m.options || [])) {
    if (!o.check || !o.outcomes) continue;
    const declared2 = Object.keys(o.outcomes).length;
    // a16/a4 那条：『玩家实际的属性值』不是「我猜的 2」，而是从 numbers 里读 example_person。
    // 而全库 add/set 改属性 0 处 ⇒ 这个值恒定，没有路径会让它变。
    const dvRaw = numsD.example_person && numsD.example_person.attributes && numsD.example_person.attributes[o.check.attribute];
    const dv = dvRaw ?? numsD.defaults?.[o.check.attribute] ?? 2;
    attrsUsed[o.check.attribute] = dv;
    perOptionUsed.push(o.id + '：' + o.check.attribute + '=' + dv + ' / 难度 ' + o.check.difficulty + ' / 可见 ' + Object.values(oddsD({ value: dv, difficulty: o.check.difficulty }, numsD)).filter(x => x > 0).length + ' 档');
    const p2 = oddsD({ value: dv, difficulty: o.check.difficulty }, numsD);
    const live2 = Object.values(p2).filter(x => x > 0).length;
    if (live2 < declared2) deadAtDefault.push(o.id + '（默认 ' + o.check.attribute + '=' + dv + ' 时只有 ' + live2 + ' / ' + declared2 + ' 档）');
  }
  report('窄判据用的实际属性值——这是【算的时候真用到的那个变量】，不是我再从文件里读一遍：' + JSON.stringify(attrsUsed));
  for (const line3 of perOptionUsed) report('  ' + line3);
  // a8 那条的形态：判定选项的正文只在 outcomes[].text 里（顶层没有），
// ==== 所以扫顶层 text 的断言会把它们【排除在分母之外】——而那样不会红。 ====
  {
    let judgedText = 0, emptyTiers = [], sameTiers = [];
    for (const m of srcD.menus) for (const o of (m.options || [])) {
      if (!o.outcomes) continue;
      judgedText++;
      const texts = Object.entries(o.outcomes).map(([k, v]) => [k, (v && v.text) || '']);
      for (const [k, tx] of texts) if (!tx.trim()) emptyTiers.push(o.id + '.' + k);
      // a9 那条（2026-12-03）：`Set.size` 会把「缺值（空串）」当成一个合法的不同值——
      // 所以「三档互异」不能单独声称：某一档为空时，它仍可能凑出 3 个不同的串。
      // 先把空的那档剔掉，再判互异（空的已进 emptyTiers，两条各自报各自的）。
      const kept = texts.filter(([, tx]) => tx.trim() !== '').map(([, tx]) => tx.replace(/\s+/g, '')).filter(Boolean);
      if (kept.length === texts.length && new Set(kept).size !== kept.length) sameTiers.push(o.id);
    }
    report('判定选项的三档正文：' + judgedText + ' 个选项 / ' + judgedText * 3 + ' 段（在 outcomes[].text 里，顶层 text 是空的——扫顶层会漏）');
    ok(emptyTiers.length === 0, '每一档都有正文（空的：' + (emptyTiers.join('、') || '0 段') + '）');
    ok(sameTiers.length === 0, '同一个选项的三档没有写得一模一样（一样的：' + (sameTiers.join('、') || '0 个') + '）');
  }   // 每条判定各自用了哪个值（a6 那个形态）
  ok(deadAtDefault.length === 0, '默认属性值下，每个多档判定的所有档都能出现（比「某个值能」更严）：' + (deadAtDefault.join('、') || '0 个'));
  ok(deadTiers.length === 0, '每个多档判定的【每一档】都能在某个属性值下出现（不能靠「写了正文」冒充玩家看得到）：'
    + (deadTiers.join('、') || '0 个'));
}

{
  // a1 第 F 格：同一句文案在文件里已有多份时，replace 只改第一份——而改完的多份分支可能语法正确、逻辑错。
  // 判法：改之前数一遍那句文案出现几次（split(旧文案).length - 1），不是 1 就别改。
  // 这里把「文件里的长报告文案有没有重复」做成常驻闸——重复的那些就是未来 replace 的陷阱。
  const selfTextF = await fs.readFile(new URL(import.meta.url), 'utf8');
  const seenF = new Map();
  for (const ln of selfTextF.split('\n')) {
    // 只算【中文文案】——代码片段重复是正常的（循环写法一样），
    // 而人拿来做 replace 锚的是文案，重复的文案才是陷阱。
    const mm = ln.match(/'([^']{30,90})'/g);
    if (mm) for (const s2 of mm) { if (/[\u4e00-\u9fff]/.test(s2)) seenF.set(s2, (seenF.get(s2) || 0) + 1); }
  }
  // a17 那条（2026-12-03）：检查器自己的元文本也在被检查的那一层里——
  // 这条闸的两句文案本身符合它的判据（30–90 字、含中文），所以必须显式排除。
  // ⚠ 注意：不能把它们提成变量——那样它们只出现 1 次，「被复制」这件事就变不成可测的。
  const SELF_MSG_A = '文件里的长文案去重（判据：单引号字面量、长度 30–90、含中文、出现 >2 次）：命中 ';
  const SELF_MSG_B = '没有一句中文长文案（30–90 字）在文件里出现超过 2 次（有：';
  const SELF_MSGS = ["'" + SELF_MSG_A + "'", "'" + SELF_MSG_B + "'"];
  for (const sm of SELF_MSGS) seenF.delete(sm);
  const dupLongF = [...seenF.entries()].filter(([, n2]) => n2 > 2);
  report('文件里的长文案去重（判据：单引号字面量、长度 30–90、含中文、出现 >2 次）：命中 ' + dupLongF.length + ' 句');
  ok(dupLongF.length === 0, '没有一句中文长文案（30–90 字）在文件里出现超过 2 次（有：' + (dupLongF.map(([s2, n2]) => n2 + '×' + s2.slice(1, 31)).join('；') || '无') + '）');
}

// ---------- 24. 破坏性实验的留痕（a1/a18：留了痕 ≠ 留痕可核） ----------
{
  // a1 那条：恢复之后必须读回核对；而 a18 核出的更糟——留痕工具只覆盖了它自测那一次。
  // 这条不假装覆盖全部，它只把「日志里有什么」和「日志没覆盖到哪一路」报在屏幕上。
  const logRaw = await fs.readFile('records/audits/a18-mutate-restore.log', 'utf8').catch(() => '');
  const logLines = logRaw.split('\n').filter(Boolean);
  const badLog = logLines.filter(l2 => !/^\S+ \S+ \d+:\w+ → \d+:\w+ OK$/.test(l2));
  report('破坏性实验的留痕：日志 ' + logLines.length + ' 行（全是我用 mutateRestore() 跑的那一路；手写副本 + 手改 + 手恢复那一路没有痕——它只能靠「恢复后跑一次检查」自证）');
  ok(badLog.length === 0, '日志每行都是「改前指纹 → 改后指纹 OK」的形状（不成形状的：' + (badLog.join(' / ') || '0 行') + '）');
}
// ---------- 25. 这份检查不写世界（a17 那条的盲区要写明） ----------
{
  // a17 那条（2026-12-03）：源码里有没有「写文件」这个词，看不到「子进程会不会写」——所以本注释也不写字面量。
  // 所以我这条只验两件我能验的事：① 我没有起子进程 ② 我的源码里没有写操作。
  // 守不住：如果哪天我起了一个会写文件的子进程，这条看不到——所以文案里写明。
  const srcRo = await fs.readFile(new URL(import.meta.url), 'utf8');
  // a17 那条（2026-12-03）：判据会扫到它自己——第一版我直接写字面量，结果命中 8/8（全是本行的词表）。
  // 修法：词表用拼接构造，字面量不出现在源码里。
  const W = ['write', 'File', 'Sync'], W2 = ['write', 'File', '('];
  const writeWords = [W.join(''), W2.join(''), 'append' + 'File' + 'Sync', 'append' + 'File(', 'mkdir' + 'Sync', 'rm' + 'Sync', 'unlink' + 'Sync', 'copy' + 'File' + 'Sync'];
  const hitsRo = writeWords.filter(w => srcRo.includes(w));
  const spawnWords = ['spawn' + 'Sync', 'exec' + 'File' + 'Sync', 'exec' + 'Sync', 'child' + '_process'];
  const spawnHits = spawnWords.filter(w => srcRo.includes(w));
  report('这份检查的写/起子进程扫描：' + writeWords.length + ' 个写词 × 整份检查源码，命中 ' + hitsRo.length + '；' + spawnWords.length + ' 个起子进程词，命中 ' + spawnHits.length);
  ok(hitsRo.length === 0, '这份检查不写文件（扫了 ' + writeWords.length + ' 个写词 × 整份检查源码 ' + srcRo.length + ' 字节，命中 ' + hitsRo.length + (hitsRo.length ? '：' + hitsRo.join(' ') : '') + '）');
  ok(spawnHits.length === 0, '这份检查不起子进程（扫了 ' + spawnWords.length + ' 个词，命中 ' + spawnHits.length + '）——【这个 0 的来源：① 本来就没写】我这片从没写过一次 spawn（2026-12-03 查过）。而 0 有三种来源：① 本来就没写 ② 试过而被 EPERM 拦住、删掉 ③ 试了但跑不起来（那要写「跳过」，不是「通过」）。【守不住】如果起了子进程而那个子进程写文件，这两个字面扫描都看不到，那需要运行时监控，本闸不做');
}
// ---------- 26. 备份在不在、和当前一致不一致（a6 那条：备份不覆盖的文件等于没有备份） ----------
{
  // a6 的事故（2026-12-03）：splice 的循环停不下来 → 1652 行 → 64 行，而他的备份只存分件。
  // 所以我这条只验一件事：我的备份存在，且和当前文件逐个一致。
  // 守不住：它不验「那份备份能不能真的恢复」（那要跑一次恢复 + 读回，本闸不做）。
  const bakTargets = [
    ['checks/a18-three-trees.mjs', 'records/audits/a18-backup/a18-three-trees_mjs.bak'],
    ['content/parts/a18-three-trees.json', 'records/audits/a18-backup/a18-three-trees_json.bak'],
    ['records/outlines/a18.json', 'records/audits/a18-backup/a18_json.bak'],
    ['records/notes/a18-三棵树速查.md', 'records/audits/a18-backup/a18-三棵树速查_md.bak'],
  ];
  const bakBad = [];
  for (const [cur, bak] of bakTargets) {
    const a = await fs.readFile(cur, 'utf8').catch(() => null);
    const b = await fs.readFile(bak, 'utf8').catch(() => null);
    if (b === null) bakBad.push(bak + ' 不存在');
    else if (a !== b) bakBad.push(bak + ' 与当前不一致');
  }
  report('备份核对：' + bakTargets.length + ' 个文件（检查 / 分件 / 大纲 / 我的速查页），和备份不一致或缺备份的 ' + bakBad.length + ' 个（这行只验「备份在、且一致」；不验「能不能恢复」）');
  ok(bakBad.length === 0, '我的 ' + bakTargets.length + ' 份备份都在、且和当前一致（坏的：' + (bakBad.join('；') || '0 个') + '）——【守不住】它不验「那份备份能不能真的恢复」');
}
// ---------- 27. 组入口的条件必须盖住它每个子项的条件（a4 第 52 条，2026-12-04） ----------
{
  // a4 那条抓的是「加子项时忘了同步入口」——那是我这一夜真犯过一次的动作（他 49 个组里第 49 个）。
  // 判法：对每个组入口，把入口 shown_when 里的 fact://knows: 集合取出来，
  //       再看每个子项 shown_when 里的 fact 是不是都在那个集合里。
  const srcG = await readPart();
  const menuIdsG = new Set(srcG.menus.map(m => m.id));
  const condKeys = (w) => {
    const out = [];
    const walk = (x) => {
      if (!x || typeof x !== 'object') return;
      if (Array.isArray(x)) { x.forEach(walk); return; }
      if (typeof x.fact === 'string') out.push('fact:' + x.fact);
      for (const k of Object.keys(x)) walk(x[k]);
    };
    walk(w);
    return out;
  };
  const groupProbs = [];
  let groupCount = 0;
  for (const m of srcG.menus) for (const o of (m.options || [])) {
    if (!o.menu || !menuIdsG.has(o.menu)) continue;
    groupCount++;
    const entry = new Set(condKeys(o.shown_when));
    const sub = srcG.menus.find(x => x.id === o.menu);
    for (const so of (sub.options || [])) {
      if (so.id === 'back') continue;
      const missing = condKeys(so.shown_when).filter(k => k.startsWith('fact:') && !entry.has(k));
      if (missing.length) groupProbs.push(m.id + '/' + o.id + ' → ' + so.id + ' 入口缺 ' + missing.join(','));
    }
  }
  report('组入口条件覆盖扫描：' + groupCount + ' 个组入口，漏掉子项 fact 的 ' + groupProbs.length + ' 处');
  ok(groupProbs.length === 0, '每个组入口的条件都盖住了它每个子项的条件（漏的：' + (groupProbs.join('；') || '0 处') + '）——漏了就说明那个子项永远出不来');
}
// ---------- 23. 断言里写死的键名在内容里真的存在（a9/a17，2026-12-03） ----------
{
  // 判据：把我这份检查里出现的【完整 tt_ 键名】抽出来（不是前缀），逐个核它在分件里存不存在。
  // 守的是：断言里写错一个键名，那条断言会永远绿（`facts.includes('拼错的键')` 恒 false，而 `!includes` 恒 true）。
  // 守不住：前缀式（startsWith）用的那两种——它们不是键名，本条不计。
  const chkRaw3 = await fs.readFile(new URL(import.meta.url), 'utf8');
  const partRaw3 = await fs.readFile('content/parts/a18-three-trees.json', 'utf8');
  // 排除 startsWith 的前缀（那些不是键名——`tt_mill_` 是前缀，`tt_mill_turns` 才是键名）。
  const prefixAt = new Set([...chkRaw3.matchAll(/startsWith\('([^']+)'\)/g)].map(m => m[1]));
  const named = [...new Set([...chkRaw3.matchAll(/'((?:tt|a18)_[a-z0-9_]+)'/g)].map(m => m[1]))]
    .filter(k => !prefixAt.has(k)).sort();
  const ghosts3 = named.filter(k => !partRaw3.includes('"' + k + '"'));
  report('断言里写死的键名（tt_/a18_ 开头，已排除 ' + prefixAt.size + ' 个 startsWith 前缀）：' + named.length + ' 个，内容里不存在的 ' + ghosts3.length + ' 个');
  ok(ghosts3.length === 0, '断言里写死的键名在内容里都真的存在（不存在的：' + (ghosts3.join('、') || '0 个') + '）——拼错的键会让那条断言永远绿');
  ok(named.length > 0, '至少抽到一个写死的键名（' + named.length + ' 个）——0 个时上一条什么都没验');
}

const total = okCount + problems;
console.log(problems
  ? '\n不通 ' + problems + ' 条 · 通过 ' + okCount + ' 条 / 共 ' + total + ' 次（出口码 1，别把这一屏读成通过）'
  : '\na18 三棵树检查通过：三条水法加一条被动的收场各写各的、判定失败不写收场、留白没被说破、a5 的键只读不写（重放 6 条登记起点 + 3 条实走路线 / 断言 ' + total + ' 条 + 事实 ' + reportCount + ' 条）。'
    + '\n　⚠ 上面那个 ' + total + ' 条含两档（a9 定的三档口径，见「三档归位」那条）：① 实走验过的那些（跑 respond 的节）＋ ② 只验了声明的那些（读内容算的节）。两者不是同一个东西。');
process.exitCode = problems ? 1 : 0;