/*
 * 可配置的公开接口测试世界，用于基础检查抽样和异常场景。
 */
import { createInterface } from 'node:readline'
import { randomUUID } from 'node:crypto'
import { appendFileSync } from 'node:fs'

if (process.argv[1]?.endsWith('selftest.mjs')) {
  console.log(config.kitFailure ?? '检查工具可用')
  process.exit(config.kitFailure ? 1 : 0)
}

const random = config.random || config.randomChanges ? randomUUID() : ''
const choice = (id, label, kind) => ({ id, label, kind })
const cancel = choice('back', '取消', 'cancel')
const rules = [
  { id: 'ferryman_gives_oar_when_paid', problems: [] },
  { id: 'new_rule', problems: [] },
  { id: 'test_rule', problems: config.ruleProblems ?? (config.badRule ? ['缺少条件'] : []) },
]
const defaultMap = {
  start: 'loc:a',
  places: [
    { id: 'loc:a', name: '南头', area: '对岸' },
    { id: 'loc:b', name: '东门', area: '银冠城' },
  ],
  ways: [
    { from: 'loc:a', to: 'loc:b', dir: 'east', how: 'walk', length: 6 },
    { from: 'loc:b', to: 'loc:a', dir: 'west', how: 'walk' },
  ],
}
const menus = config.menus ?? {
  cabinet: [
    { id: 'ask', label: '问铜钥匙在哪', changes: ['知道钥匙在箱子里'],
      said: '{ask: at(item:key, ?)}', replies: [{ by: 'char:keeper', sentence: '{tell: at(item:key, loc:box)}' }] },
    { id: 'search', label: '找钥匙', submenu: 'drawers' },
    { id: 'idle', label: '闲聊', changes: [], said: '{tell: not open(item:cabinet)}', replies: [] },
  ],
  drawers: [
    { id: 'top', label: '打开上层', changes: ['拿到一枚铜钥匙'] },
    { id: 'bottom', label: '打开下层', changes: ['看到一封没有署名的信'] },
  ],
}
function respond({ op, state, choice: id, seed: newSeed, ...request }) {
  const position = { stage: { id: 'opening', name: '开场' }, ending: null }
  if (op === 'rules') return config.rulesUnavailable ? { error: '规则暂时不可用' } : { rules }
  if (op === 'content') return config.content ?? { error: '旧接口' }
  if (op === 'map') {
    if (config.mapMissing) return { error: '未知请求：map' }
    return Object.hasOwn(config, 'map') ? config.map : defaultMap
  }
  if (op === 'new') return { state: JSON.stringify({ seed: newSeed, revision: 0, path: ['entrance'] }), position }
  const { seed, revision, path } = JSON.parse(state)
  const screen = path.at(-1)
  const options = menus[screen]?.filter(({ id }) => !config.bySeed?.[seed]?.[id]?.hidden)
  if (op === 'choices') {
    if (config.emptyWorld) return { mode: 'walk', choices: [], position }
    if (seed === config.reverseAtSeed) options?.reverse()
    const answer = options
      ? { mode: 'menu', choices: [...options.map(({ id, label, outcomes, disabled, reason }) => ({ ...choice(id, label, 'pick'), outcomes, disabled, reason })), cancel] }
      : { mode: 'walk', choices: screen === 'entrance'
        ? [choice('to-room', '去暖房' + (config.random ? random : ''), 'go')]
        : screen === 'garden'
          ? [choice('open-bench', '查看长椅', 'open')]
          : [choice('to-entrance', '回前厅', 'go'), choice('open-cabinet', '查看柜子', 'open'),
            ...(config.tour ? [choice('to-garden', '去花园', 'go'), choice('open-shelf', '查看书架', 'open')] : [])] }
    return { ...answer, position, ...(config.audit?.[screen] && { audit: config.audit[screen] }), ...config.choicesPatch }
  }
  if (op !== 'choose') return { error: '未知请求' }
  const declaration = options?.find(option => option.id === id)?.outcomes
  if ('outcome' in request && !config.ignoreOverride) {
    if (!declaration) return { error: '不支持指定结果', code: 'outcome_unsupported' }
    if (!declaration.some(row => row.id === request.outcome)) return { error: '结果不存在', code: 'unknown_outcome' }
  }

  const result = (next, changes = [], step = false, text = '你看了一眼。', nextRevision = revision) =>
    ({ state: JSON.stringify({ seed, revision: nextRevision, path: next }), changes, step, text, position })
  if (id === cancel.id) return result(path.length > 2 && config.badNestedCancel ? ['room'] : path.slice(0, -1))
  if (id.startsWith('to-')) {
    const destination = id.slice(3)
    return { ...result([destination], [`at(player, loc:${destination})`, ...(config.randomChanges ? [random] : []),
      ...(config.forcedRng ? [`抽签 ${revision}`] : [])], true), ...config.goPatch }
  }
  if (id.startsWith('open-')) return { ...result([...path, id.slice(5)]), ...config.openPatch }
  const pick = options?.find(option => option.id === id)
  if (!pick || pick.disabled) return { error: '没有这个选项' }
  if (pick.submenu) return result([...path, pick.submenu], pick.changes, pick.step)
  const changes = config.bySeed?.[seed]?.[id]?.changes ?? pick.changes
  const chosen = result(pick.stay ? path : [path[0]], changes, pick.step ?? true, pick.text,
    revision + Number(!!pick.advance) + Number(!!config.forcedRng && 'outcome' in request))
  return { ...chosen, ...(declaration ? { outcome: config.ignoreOverride ? declaration[0]?.id :
    request.outcome ?? declaration[0]?.id } : {}), ...(pick.said === undefined ? {} : { said: pick.said, replies: pick.replies }) }
}

let game = 0
for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line)
  if (request.op === 'new') game++
  if (config.slowSampling && game >= 2 && request.op === 'choices') await new Promise(resolve => setTimeout(resolve, config.slowSampling))
  if (config.trace) appendFileSync(new URL('requests.jsonl', import.meta.url), JSON.stringify({ ...request, game }) + '\n')
  console.log(config.brokenNew && request.op === 'new' ? '非 JSON' : config.output ?? JSON.stringify(respond(request)))
}
