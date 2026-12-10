// 在【正式内容】上做破坏性实验的整套动作（a6 那条的落地，2026-12-02）
//
// a6 的坑：他第二次做反事实时，是在文件已经被改过之后才读的 orig ——
// 于是 orig 里也是「被改过」的那份，恢复写回去的还是坏版。而恢复「成功」了。
//
// 所以三步都要能自证：
//   ① 改之前读，并记下字节数
//   ② 恢复之后回读，核对【字节数】和【内容】——两个都要
//   ③ 恢复失败要抛，不能静默（否则下一步的人以为世界是好的）
import fs from 'node:fs'
import { createHash } from 'node:crypto'

// a6 那条的三层：① 外部留存（.team/branch-reviews/ 里的世界副本）② 备份+指纹 ③ try/finally+读回核对。
// 这里做 ②③；① 靠审读快照——而那是脚本留的底，不是我以为我留的。
const fp = (s) => Buffer.byteLength(s, 'utf8') + ':' + createHash('sha1').update(s).digest('hex').slice(0, 12)

export function mutateRestore(file, mutate) {
  const before = fs.readFileSync(file, 'utf8')
  const fpBefore = fp(before)
  const bytesBefore = Buffer.byteLength(before, 'utf8')
  let result
  try {
    const j = JSON.parse(before)
    mutate(j)
    fs.writeFileSync(file, JSON.stringify(j, null, 2) + '\n')
    result = mutate === undefined ? undefined : 'ok'
  } finally {
    fs.writeFileSync(file, before)
    const after = fs.readFileSync(file, 'utf8')
    const bytesAfter = Buffer.byteLength(after, 'utf8')
    const fpAfter = fp(after)
    // 指纹落一行到审计日志——「我做过的每一次改」要留痕，而不只是「我脑子里知道」
    try { fs.appendFileSync('records/audits/a18-mutate-restore.log', new Date().toISOString() + ' ' + file + ' ' + fpBefore + ' → ' + fpAfter + ' ' + (fpBefore === fpAfter ? 'OK' : 'MISMATCH') + '\n') } catch {}
    if (after !== before) {
      throw new Error('恢复失败：内容不一致（改前 ' + bytesBefore + ' 字节，现在 ' + bytesAfter + ' 字节）——' + file)
    }
    if (bytesAfter !== bytesBefore) {
      throw new Error('恢复失败：字节数不一致（改前 ' + bytesBefore + '，现在 ' + bytesAfter + '）——' + file)
    }
  }
  return result
}