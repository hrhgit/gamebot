// r4 上去重后的真分叉，彼此还有多少重叠：同一件事换了地方或阶段；后果一模一样。
import { readdirSync, readFileSync, existsSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
const bench = 'E:/_workSpace/_Agents/gamebot/plugin/review/bench'
const load = f => import(pathToFileURL(join(bench, f)).href)
const { openWorld } = await load('kit-loader.mjs')
const { execute, branchActions, compareBranches, diceBranches, closedBranches, isFork } = await load('actions.mjs')
const { diceSite } = await load('session.mjs')
const root = 'E:/_workSpace/_Agents/gamebot/team/review/r4'
const json = f => existsSync(f) ? JSON.parse(readFileSync(f, 'utf8')) : null
const gateKey = (stage, place, option, roll) => JSON.stringify([stage, place, roll ? 'dice' : 'closed',
  roll ? diceSite(place, option, roll) : option.path.at(-1).id, roll?.outcome])
const engine = await openWorld(join(root, 'play'))
const forks = new Map(), walked = new Set()
for (const name of readdirSync(join(root, 'players')).sort()) {
  const dir = join(root, 'players', name), session = json(join(dir, 'session.json')); if (!session?.steps?.length) continue
  let state = engine.restore(json(join(dir, 'checkpoints/0.json')))
  for (const [i, step] of session.steps.entries()) {
    const result = execute(engine, state, step.option, { recorded: step, step: i + 1 })
    walked.add(gateKey(step.stage, step.from, step.option))
    for (const roll of step.rolls ?? []) if (roll.player && !roll.inferred) walked.add(gateKey(step.stage, step.from, step.option, roll))
    if (step.command === 'do') {
      const before = branchActions(engine, state), chosen = branchActions(engine, result.state)
      const chosenId = result.option.path.at(-1).id
      for (const v of [...diceBranches(engine, state, result).variants, ...closedBranches(engine, state, before, chosen, chosenId)]) {
        const other = branchActions(engine, v.result.state)
        const { fork } = compareBranches(chosen, other, chosenId)
        if (!isFork(fork)) continue
        const roll = v.kind === 'dice' ? v.result.rolls.find(r => engine.sameRoll(r, v.rollAt)) : undefined
        const key = gateKey(before.view.stage, before.view.location, v.option, roll)
        if (forks.has(key)) continue
        const d = engine.resultRecord(state, v.result).diff
        const clean = list => (list ?? []).filter(f => !f.startsWith('at(char:')).sort()
        // 同一件事：不看地点和阶段
        const what = JSON.stringify(roll ? [roll.actor ?? '', roll.action ?? v.option.action, roll.target ?? v.option.target, roll.picked ?? '', roll.occurrence ?? 0, roll.outcome]
          : [v.option.action, v.option.target, v.option.label])
        // 同样的后果：阶段、结局、去了哪、事实增减、物品增减、生命是升是降
        const effect = JSON.stringify([d.stage?.[1], d.ending?.[1], d.location?.[1], clean(d.facts?.added), clean(d.facts?.removed),
          d.inventory ?? null, d.health ? Math.sign(d.health[1] - d.health[0]) : 0])
        forks.set(key, { fork, kind: v.kind, what, effect, stage: before.view.stage, place: before.view.place,
          text: `${v.option.targetName && !v.option.label.includes(v.option.targetName) ? v.option.targetName + ' / ' : ''}${v.option.label}${v.want ? ' · ' + engine.outcomes[v.want] : ''}` })
      }
    }
    state = result.state
  }
}
for (const scope of ['全部', '待派']) {
  const list = [...forks].filter(([k]) => scope === '全部' || !walked.has(k)).map(([, f]) => f)
  const group = field => { const m = new Map(); for (const f of list) m.set(f[field], [...(m.get(f[field]) ?? []), f]); return m }
  const byWhat = group('what'), byEffect = group('effect')
  const both = new Map(); for (const f of list) { const k = f.what + f.effect; both.set(k, [...(both.get(k) ?? []), f]) }
  console.log(scope, { 关口结果: list.length, 同一件事不分地点阶段: byWhat.size, 其中后果也一样: both.size, 只按后果分: byEffect.size })
  if (scope === '待派') {
    console.log('—— 同一件事出现在多处（待派里）')
    for (const g of [...byWhat.values()].filter(g => g.length > 1).sort((a, b) => b.length - a.length)) {
      const effects = new Set(g.map(f => f.effect)).size
      console.log(`  ${g.length}× ${g[0].text} · 后果 ${effects} 种 · ${[...new Set(g.map(f => f.place + '/' + f.stage))].join('、')}`)
    }
    console.log('—— 不同的事、后果一样（待派里）')
    for (const g of [...byEffect.values()].filter(g => new Set(g.map(f => f.what)).size > 1).sort((a, b) => b.length - a.length).slice(0, 15)) {
      console.log(`  ${g.length} 个：${[...new Set(g.map(f => f.place + ' · ' + f.text))].slice(0, 5).join(' ｜ ')}`)
    }
  }
}
