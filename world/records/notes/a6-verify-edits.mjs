// 逐处核对「这次改的那些串，现在都在」（a9 那条：**每一次 replace 之后单独核那一处**，而不是最后比一次 before）。
//   node records/notes/a6-verify-edits.mjs
// 用法：把要核的 [说明, 文件, 原文片段] 写在 EDITS 里，跑它。
// **为什么需要这个**：我这片今晚上几十次 replace，每次都是最后比一次 before ——
// 而 `t !== before` 只能证明「至少一处改了」，抓不到「改了一半」。
// 所以「改动生效」这件事必须逐处核：每一条都要在文件里找到它自己那句。
import { readFileSync, readdirSync } from 'node:fs'

const EDITS = [
  ['watch：早期兜底（import 之后第一件事）', 'checks/a6-watch.mjs', '最早期兜底'],
  ['watch：兜底三分里的「文件头」', 'checks/a6-watch.mjs', '文件头（第'],
  ['watch：计数器必须在兜底之前声明', 'checks/a6-watch.mjs', '兜底里的计数器必须在兜底之前声明'],
  ['watch：余量恒等于最小节减一（公式推论）', 'checks/a6-watch.mjs', '余量恒等于 最小节 − 1'],
  ['watch：两边口径不同所以差是信号', 'checks/a6-watch.mjs', '两边口径不同，所以差是信号'],
  ['watch：行动建议改成跑命令', 'checks/a6-watch.mjs', '而别手算'],
  ['watch：「换主 + 雨停」那条断言', 'checks/a6-watch.mjs', '换主 + 雨停'],
  ['watch：「换主」三处的前摄标注', 'checks/a6-watch.mjs', '④前摄'],
  ['field：早期兜底', 'checks/a6-field.mjs', '最早期兜底'],
  ['field：兜底三分里的「文件头」', 'checks/a6-field.mjs', '文件头（第'],
  ['field：一条都没跑到（区分于 0 条失败）', 'checks/a6-field.mjs', '一条断言都没跑到'],
  ['field：默认值判词（第一处）', 'checks/a6-field.mjs', '这个默认值落在「空」这一侧'],
  ['field：走一圈与看碑是两条', 'checks/a6-field.mjs', '走一圈和看碑是相邻的两条'],
  ['field：碑上那个名字是四步', 'checks/a6-field.mjs', '碑上那个名字是四步'],
  ['field：租地不续与收种不打架', 'checks/a6-field.mjs', '租地不续'],
  ['field：那两处默认值的另一条判词', 'checks/a6-field.mjs', '这个默认值也落在「空」这一侧'],
  ['field：3~120 那个有依据的区间', 'records/notes/a6-cut-section.mjs', '3~120'],
  ['field：sync-floors 的读回重算', 'records/notes/a6-sync-floors.mjs', '回读重算得'],
  ['backup：--check 的两边集合都算', 'records/notes/a6-backup.mjs', '应有而没有'],
  // ── a6-357…a6-359 那四处更正（这一轮改的内容）──
  ['field：婆娘三年前走的', 'content/parts/a6-field.json', '我婆娘在三年前走的'],
  ['field：她走后第二年儿子也走了', 'content/parts/a6-field.json', '她走后的第二年，我儿子也走了'],
  ['field：那是我婆娘还在的时候（改时态）', 'content/parts/a6-field.json', '那是我婆娘还在的时候'],
  ['field：三十二年（不是三十年）', 'content/parts/a6-field.json', '我这三十二年'],
  ['field：续到今年（不报数）', 'content/parts/a6-field.json', '续到今年'],
  ['field：磨了十年名字（补宾语）', 'content/parts/a6-field.json', '我磨了十年名字'],
  ['field：把它磨掉了（补结果）', 'content/parts/a6-field.json', '后来我把它磨掉了'],
];

let miss = 0
const cache = new Map()
for (const [name, file, key] of EDITS) {
  if (!cache.has(file)) cache.set(file, readFileSync(file, 'utf8'))
  const src = cache.get(file)
  const n = src.split(key).length - 1
  if (n === 0) { miss++; console.error('✗ ' + name + ' —— 没找到「' + key + '」（在 ' + file + '）') }
  else console.log('✓ ' + name + '（命中 ' + n + ' 处）')
}
console.log('')
if (miss) { console.error('✗ ' + miss + ' / ' + EDITS.length + ' 条没在文件里——**这不是「改过了」，是「没改成」**'); process.exitCode = 1 }
else console.log('✓ ' + EDITS.length + ' 条改动逐处核对过，每一条都能在它自己的文件里找到那句话')

// ── 第③层（a1 那条）：**旧串残留扫描** —— 扫「旧版本才有的片段」。
//   它抓的是「我改了 N 处而漏了 M 处」，因为 ①② 只看我改的那一处。
//   **前提**：「旧版本才有的片段」必须挑【不会在新版本里自然出现】的完整短句，否则会一直报假阳性。
//   而它只扫【内容分件】，不扫检查文件 —— 因为检查里必然引旧串来判它不在（那是判据，不是漏改）。
const STALE = [
  ['东家要收这块地（已改成「租了三十年、要收回」）', '东家要收这块地'],
  ['押给东家（已改成「租的」）', '押给东家'],
  ['看袋子 jeszcze 写它在地上（乱码已修）', 'jeszcze'],
  ['结构验过，未实走到（已改成「④前摄」）', '结构验过，未实走到'],
];
const contentFiles = readdirSync('content/parts').filter(f => f.endsWith('.json')).map(f => 'content/parts/' + f)
let stale = 0
for (const [name, key] of STALE) {
  const hits = contentFiles.filter(f => readFileSync(f, 'utf8').includes(key))
  if (hits.length) { stale++; console.error('⚠ 旧串残留：' + name + ' → ' + hits.join('、')) }
  else console.log('✓ 旧串不在：' + name)
}
if (stale) { console.error('✗ ' + stale + ' / ' + STALE.length + ' 条旧版本片段还在内容里——**那可能是半截失败**'); process.exitCode = 1 }
else console.log('✓ ' + STALE.length + ' 条旧版本片段在内容里都不在（扫了 ' + contentFiles.length + ' 个分件）')