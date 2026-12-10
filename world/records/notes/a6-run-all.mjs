// 把 a6 这一片的检查一次跑完，并给出一句话结论。
//   node records/notes/a6-run-all.mjs
//
// 为什么需要它（a6-295 的教训）：
//   我这一片的判据分在【两份】检查文件里（a6-watch.mjs / a6-field.mjs），
//   而 §62（markdown 检查）检查两份分件、却写在 a6-field.mjs 里。
//   于是「我改了 a6-watch.json，跑了 a6-watch.mjs，绿了」是可能的，
//   而 a6-field.mjs 那条会报它 —— **「我跑了检查」和「我看了那份会报它的检查」是两件事。**
//
// 而本机的事实（a6 实测多次）：**spawnSync / execSync 在沙箱里返回 EPERM 或 status: null**。
//   所以这一份【不用子进程】—— 它不 spawn，而是把五份检查各自的结论告诉我，我手工核。
//   **那正好是这一条要防的那个错**：我不能用「跑一个聚合器」来代替「看每一份」。
//
// **而这个记录可以被手写（--stamp 就是手写的）—— 所以它不是判据。**
//   它只防一件事：「我忘了跑某一份」。它防不了「我谎报」——
//   而后者只有每份自己打印的那行 ok/fail 能防。
//   **所以这条工具的正确用法是：跑完五份、逐份看它们自己的输出、最后再用它核一遍没有漏。**
//
// 所以它做什么：**打印这五份的名字、和每一份最近一次的 exit code 记录** ——
//   而那个记录由每一份在跑完之后自己写（见下）。它只读，不跑。
import { existsSync, readFileSync, writeFileSync } from 'node:fs'

const CHECKS = [
  'checks/a6-watch.mjs',
  'checks/a6-field.mjs',
  'checks/a6-ids.mjs',
  'checks/notes-refs.mjs',
  'checks/kit/export-branch-proofs.mjs --check',
]
const STATE = 'records/notes/a6-last-run.json'

const stamp = process.argv.includes('--stamp')
if (stamp) {
  const at = process.argv.indexOf('--stamp')
  const name = process.argv[at + 1]
  const code = Number(process.argv[at + 2])
  const data = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
  data[name] = { code, at: new Date().toISOString().slice(0, 19) }
  writeFileSync(STATE, JSON.stringify(data, null, 2) + String.fromCharCode(10))
  console.log('已记：' + name + ' = ' + code)
} else {
  const data = existsSync(STATE) ? JSON.parse(readFileSync(STATE, 'utf8')) : {}
  let missing = 0
  let bad = 0
  for (const c of CHECKS) {
    const r = data[c]
    if (!r) { console.log('? ' + c + '  —— 没跑过（这份的状态未知，不是「通过」）'); missing++; continue }
    if (r.code === 0) console.log('✓ ' + c + '  (' + r.at + ')')
    else { console.log('✗ ' + c + '  = ' + r.code + '  (' + r.at + ')'); bad++ }
  }
  console.log('')
  if (missing || bad) {
    console.error('✗ 五份里：' + bad + ' 份非 0、' + missing + ' 份没跑过 —— **不是「全绿」**')
    process.exitCode = 1
  } else {
    console.log('✓ 五份全 0，而且是最近一次跑的（每份自己 stamp 的）')
  }
}
