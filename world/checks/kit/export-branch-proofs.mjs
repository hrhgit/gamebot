import { randomUUID } from 'node:crypto'
import { readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'

export function branchProofs(branches) {
  const proofs = Object.create(null)
  for (const branch of branches) {
    const submission = branch.passedSubmission ?? (branch.conclusion === 'passed' ? branch.submission : undefined)
    if (!submission && !branch.everPassed && branch.conclusion !== 'passed') continue
    const { startId, proofId, blockId } = submission ?? {}
    if (!/^b[1-9]\d*$/.test(branch.id) || Object.hasOwn(proofs, branch.id) ||
        ![startId, proofId, blockId].every(value => typeof value === 'string' && value.trim())) {
      throw new Error('通过记录的编号或提交字段缺失或无效：' + branch.id)
    }
    const closures = branch.approvedReplay?.closures ?? null
    if (closures !== null && (!Array.isArray(closures) || !closures.length ||
        !closures.every(id => typeof id === 'string' && id.trim()) || new Set(closures).size !== closures.length)) {
      throw new Error('通过记录的收场证据无效：' + branch.id)
    }
    proofs[branch.id] = { startId, proofId, blockId, closures }
  }
  return proofs
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const statePath = new URL('../../.team/state.json', import.meta.url)
  const outputPath = new URL('../../records/branch-proofs.json', import.meta.url)
  const { branches } = JSON.parse(readFileSync(statePath, 'utf8'))
  const proofs = branchProofs(branches)
  const text = JSON.stringify(proofs, null, 2) + '\n'
  if (process.argv[2] === '--check') {
    if (readFileSync(outputPath, 'utf8') !== text) throw new Error('证明索引已过期，请重新导出')
  } else {
    const temp = new URL('../../records/tmp-maintainer-branch-proofs-' + randomUUID() + '.json', import.meta.url)
    try {
      writeFileSync(temp, text, { flag: 'wx' })
      renameSync(temp, outputPath)
    } finally { rmSync(temp, { force: true }) }
  }
  const rows = Object.values(proofs)
  const missing = rows.filter(row => row.closures === null).length
  console.log('支线证明索引：' + rows.length + ' 条通过记录，' + missing + ' 条缺少冻结收场证据')
}
