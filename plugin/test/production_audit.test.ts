/*
 * 用渡口样板的公开 API 验证新增内容清单和已验收收场的重放保护。
 */
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { cpSync, mkdtempSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { basename, dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { test } from 'node:test'
import type { ApprovedReplay, ProductionAudit } from '../src/team/types.ts'

test('production audit uses semantic IDs and frozen routes and treats API rejection as inconclusive', t => {
  const temp = realpathSync(tmpdir())
  const root = mkdtempSync(join(temp, 'gamebot-production-audit-'))
  t.after(() => {
    const actual = realpathSync(root)
    assert.equal(dirname(actual), temp)
    assert.match(basename(actual), /^gamebot-production-audit-/)
    rmSync(actual, { recursive: true, force: true })
  })
  const world = join(root, 'world'), input = join(root, 'branches.json')
  cpSync(new URL('../seed/records/examples/sample/', import.meta.url), world, { recursive: true })
  cpSync(new URL('../seed/content/', import.meta.url), join(world, 'content'), { recursive: true })
  const branch = { id: 'b1', submission: { startId: 'ferry', proofId: 'ferry-proof', blockId: 'branch:ferry' } }
  const script = fileURLToPath(new URL('../seed/checks/base.mjs', import.meta.url))
  const seed = fileURLToPath(new URL('../seed/', import.meta.url))
  const audit = (mode: string, branches: unknown[] = [branch]): ProductionAudit => {
    writeFileSync(input, JSON.stringify({ mode, branches }))
    return JSON.parse(execFileSync(process.execPath, ['--permission', `--allow-fs-read=${seed}`,
      `--allow-fs-read=${script}`, `--allow-fs-read=${world}`, `--allow-fs-read=${input}`, script,
      '--world', world, '--production-input', input], { encoding: 'utf8' }))
  }
  const initial = audit('inventory')
  const kit = fileURLToPath(new URL('../seed/checks/kit/host.mjs', import.meta.url))
  const preflight = JSON.parse(execFileSync(process.execPath,
    [kit, 'preflight', world, JSON.stringify(branch.submission)], { encoding: 'utf8' })) as { approvedReplay: ApprovedReplay }
  const evidence = preflight.approvedReplay
  assert.deepEqual(evidence.closures, ['crossed'])
  for (const id of ['block:branch:ferry', 'option:return/board', 'rules:boarded', 'events:bell'])
    assert.ok(initial.inventory.some(row => row.id === id && row.owner === 'a1'), id)
  const path = join(world, 'api.mjs')
  const content = readFileSync(path, 'utf8')
  writeFileSync(path, content.replace("id: 'boarded'", "id: 'renamed'"))
  assert.equal(audit('inventory').inventory.find(row => row.id === 'rules:renamed')?.key,
    initial.inventory.find(row => row.id === 'rules:boarded')?.key)
  writeFileSync(join(world, 'records/starts/ferry-proof.json'), 'replaced text')
  assert.deepEqual(audit('replay', [{ ...branch, evidence }]).branches, [{ id: 'b1', closures: ['crossed'] }])
  writeFileSync(path, content.replace("row.id === choice", "row.id === choice && choice !== 'board'"))
  assert.equal(audit('replay', [{ ...branch, evidence }]).branches[0]!.unavailable, true)
  writeFileSync(path, content.replace("id: 'crossed', fact: 'crossed'", "id: 'replacement', fact: 'crossed'"))
  assert.match(audit('replay', [{ ...branch, evidence }]).branches[0]!.error!, /到不了已验收的收场 crossed/)
})
