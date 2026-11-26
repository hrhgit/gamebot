/*
 * 在宿主沙箱内预检、划分范围或重放证据，并区分预检内容错误与环境故障。
 */
import { readFile } from 'node:fs/promises'
import { openGame } from './index.mjs'
import { branchPreflight } from '../lib/branch.mjs'
import { readStart } from '../lib/starts.mjs'
import { readOutlines } from '../lib/outlines.mjs'
import { branchMaterial, reviewMaterials } from './graph.mjs'
import { verifyObservation } from './inspect.mjs'
import { choose, replayStart } from './routes.mjs'
const [command, world, raw] = process.argv.slice(2)
let inPreflight = false
function environmentError(error) {
  for (let reason = error; reason; reason = reason.cause) {
    if (['AbortError', 'TimeoutError'].includes(reason.name) ||
        /^(?:ABORT_ERR|ERR_ACCESS_DENIED|EACCES|EPERM|EAGAIN|EBUSY|EIO|EMFILE|ENFILE|ENOMEM|ENOSPC|ETIMEDOUT|ECONNRESET|ECONNREFUSED)$/.test(reason.code)) return true
  }
  return false
}
try {
  const input = JSON.parse(raw?.startsWith('@') ? await readFile(raw.slice(1), 'utf8') : raw ?? '{}')
  inPreflight = command === 'preflight'
  const api = await openGame(world)
  if (command === 'verify') {
    const rows = []
    const items = await api.content().then(content => branchMaterial(content).items, () => [])
    for (const evidence of input.routes) {
      try { rows.push(await verifyObservation(api, evidence, items)) }
      catch (error) { rows.push({ error: error.message, ...(error.cause && { transient: true }) }) }
    }
    console.log(JSON.stringify(rows))
  } else if (command === 'preflight') {
    const entry = readStart(api.root, input.startId)
    if (!input.proofId) {
      await replayStart(api, input.startId, entry)
      console.log('{}')
    } else {
      const { graph, ...checks } = await branchPreflight(api, input, (before, option, want) => choose(api, before, option, want))
      console.log(JSON.stringify({ ...checks, proof: graph.material.proof }))
    }
  } else if (command === 'plan') {
    const content = await api.content()
    const story = input.story ? JSON.parse(await readFile(input.story, 'utf8')) : undefined
    const { blocks } = readOutlines(api.root)
    const branches = input.branchesFile ? JSON.parse(await readFile(input.branchesFile, 'utf8')) : input.branches
    const pending = branches.flatMap(branch => (branch.pendingIssues ?? []).map(issue => ({
      ...issue, branch: branch.id, block: issue.blockId ?? branch.submission.blockId,
    })))
    const { materials } = reviewMaterials(content, blocks, story, pending, input.groups)
    console.log(JSON.stringify({ readers: materials.map((material, index) => ({
      id: `reader-${index}`, blocks: material.scope.full, pending: material.pending,
    })) }))
  } else throw new Error('未知宿主检查')
} catch (error) {
  console.error(error?.message ?? String(error))
  if (error?.exitCode === 4 && !error.cause) process.exitCode = 4
  else process.exitCode = inPreflight && !environmentError(error) ? 5 : 1
}
