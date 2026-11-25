// 审查员的命令入口。
import { resolve } from 'node:path'
import { alternatives, branchActions, branchEcho, closedBranches, compareBranches, diceBranches,
  diffText, execute, groupResults, isFork, makeRow, resultRecord } from './actions.mjs'
import { caseNote, caseRows, caseScreen } from './case-session.mjs'
import { openWorld } from './kit-loader.mjs'
import { argsFor, cli, localFile, outputDirectory, requireOption, shortId, withLock, writeText } from './files.mjs'
import { itemPreviews } from './item-preview.mjs'
import { travel } from './navigation.mjs'
import { branchNote, flushBranches, oneLine, reviewNote } from './records.mjs'
import { diceSite, initSession, openSession, readSession, recordStep, reference, rememberScreen, saveSession, token } from './session.mjs'

const list = entries => entries.map(entry => entry.name).join('、') || '无'
const inferredRolls = record => record.unverifiedDice || record.rolls.some(roll => roll.inferred)
const inferredNote = '判定分档仅按骰子与数值推算，暂无法从引擎核实。'
const print = output => new Promise((resolve, reject) =>
  process.stdout.write(output + '\n', error => error ? reject(error) : resolve()))

async function scene(context, { lead, describe = true, showOrigin = false } = {}) {
  const { engine, session, state } = context
  const view = engine.view(state)
  const menu = engine.choices(state)
  const why = showOrigin && !session.originShown && session.origin?.why
  const lines = [
    why, lead, `地点 · ${view.place}`, describe ? view.description : '',
    `人 · ${list(view.people)}　物 · ${list(view.items)}`,
    view.encounterTarget ? `遭遇 · ${view.encounterTarget.name}${view.encounterTarget.blocking ? '（挡路）' : ''}` : '',
    `出口 · ${view.exits.map(exit => `${exit.label}→${exit.name}`).join('、') || '无'}`,
    `生命 ${view.health}　时辰 第 ${view.day} 天 ${String(view.hour).padStart(2, '0')}:00　主线 ${view.stageName}`,
    `${Object.entries(view.attributes).map(([key, value]) => `${key} ${value}`).join('　')}`,
    `手上 · ${view.inventory.map(item => `${item.name}×${item.count}`).join('、') || '无'}`,
    view.ending ? `结局 · ${view.ending.text ?? engine.endingName(view.ending.id ?? view.ending)}` : '',
    menu.slot ? `选${menu.slot}` : '选项',
  ]
  if (!session.displayed.includes(view.location)) session.displayed.push(view.location)
  if (session.mode === 'inspect') {
    const paths = engine.actionPaths(state)
    const direct = new Set(paths.filter(path => path.length === 1).map(path => path[0].id))
    // Keep navigation, dialogue and cancel choices even when actionPaths only returns their leaves.
    const choices = [...menu.choices.filter(choice => !direct.has(choice.id)).map(choice => [choice]), ...paths]
    lines.push(...optionDetails(context, choices.map(path => ({ option: engine.actionSpec(path), words: [] }))))
    lines.push(...itemPreviews(engine, state, view, paths))
  } else {
    for (const choice of menu.choices) {
      const id = token(session, engine.actionSpec([choice]))
      lines.push(`  ${id}  ${oneLine(choice.label)}`)
    }
  }
  const output = lines.filter(Boolean).join('\n')
  saveSession(context)
  flushBranches(context)
  await print(output)
  if (why) session.originShown = true
  rememberScreen(session, output)
  saveSession(context)
}

function markExamined(context, option, rolls) {
  const { engine, session, state } = context
  const view = engine.view(state)
  for (const roll of rolls) {
    const site = diceSite(view.location, option, roll)
    const row = session.examined[site] ??= {
      label: option.label, target: option.targetName, place: view.location, outcomes: {},
    }
    const outcome = roll.inferred ? 'uncertain' : roll.outcome
    row.outcomes[outcome] = true
  }
}

async function expand(context, [query, talk, template]) {
  const { engine, session, state } = context
  if (session.mode === 'experience') throw new Error('体验模式不能展开选项，请用 scene 和 do')
  if (talk && talk !== 'talk') throw new Error('展开对话请用 expand <人> talk [句式]')
  let paths
  let savedOption
  const lines = []
  if (!query || /^[a-f\d]{8}-[a-z\d]+$/.test(query)) {
    if (talk) throw new Error('展开对话请用人名，展开当前动作请用 expand [短编号]')
    if (query) {
      const ref = reference(session, query)
      const current = engine.choices(state).choices
      const choice = ref.option.path.length === 1 && current.find(item => item.id === ref.option.path[0].id)
      lines.push(`展开 · ${ref.option.label}`)
      if (choice) paths = engine.actionPaths(state, [], [choice])
      else savedOption = ref.option
    } else {
      const encounter = engine.view(state).encounterTarget
      lines.push(`展开 · ${encounter ? `${encounter.name}的遭遇菜单` : '当前菜单'}`)
      paths = engine.actionPaths(state)
    }
  } else {
    const target = engine.subject(state, query)
    const menu = engine.objectMenu(state, target.id)
    lines.push(`展开 · ${target.name}`)
    if (talk) {
      const templates = engine.talkMenu(menu.state, menu.path)
      if (!template) {
        for (const type of new Set(templates.map(entry => entry.type))) {
          lines.push(`${type} · ${templates.filter(entry => entry.type === type).map(entry => entry.label).join('、')}`)
        }
        lines.push(templates.length ? '用 expand <人> talk "<句式>" 试说。' : '当前没有可用句式。')
      } else {
        const found = templates.filter(entry => entry.title === template || entry.label === template)
        if (found.length !== 1) throw new Error('找不到唯一的句式，请先用 expand <人> talk 并复制句式或「类别 / 句式」')
        const fillings = engine.talkFillings(found[0])
        paths = fillings.paths
        lines.push(`${found[0].title} · 共 ${fillings.total} 种，试了 ${paths.length} 种${paths.length < fillings.total ? '（均匀抽样）' : ''}`)
      }
    } else {
      paths = engine.actionPaths(menu.state, menu.path)
      if (engine.choices(menu.state).choices.some(choice => choice.opens === 'talk')) {
        lines.push('对话句式用 expand <人> talk 查看。')
      }
    }
  }
  if (paths || savedOption) {
    const plans = savedOption ? [{ option: savedOption, words: [] }] : paths.map(path => ({
      option: engine.actionSpec(path), words: talk ? path.filter(choice => choice.kind === 'word').slice(2).map(choice => choice.label) : [],
    }))
    lines.push(...optionDetails(context, plans))
  }
  const output = lines.join('\n')
  rememberScreen(session, output)
  saveSession(context)
  await print(output)
}

function optionDetails(context, plans) {
  const { engine, session, state } = context
  const lines = []
  const rows = []
  for (const { option, words } of plans) {
    const variants = alternatives(engine, state, option)
    const optionId = variants[0].want ? token(session, option, undefined, undefined,
      resultRecord(engine, state, execute(engine, state, option))) : undefined
    const label = words.length ? words.join(' / ') : option.label
    if (variants[0].want) lines.push(`  ${optionId}  ${label}（自然掷骰）`)
    for (const variant of variants) {
      const row = makeRow(engine, state, option, variant)
      const ordinal = variant.multiple ? ` · 判定 ${variant.ordinal}` : ''
      const percent = variant.want ? `${ordinal} · ${engine.outcomes[variant.want]} ${(variant.probability * 100).toLocaleString('zh-CN', { maximumFractionDigits: 3 })}%` : ''
      if (!row.result) {
        lines.push(`  ${label}${percent}（不可掷出）`)
        continue
      }
      const id = token(session, option, variant.want, variant.rollAt, row.record)
      const shown = variant.rollAt
        ? row.result.rolls.filter(roll => engine.sameRoll(roll, variant.rollAt))
        : row.result.rolls.filter(roll => roll.inferred)
      const unresolved = row.record.unverifiedDice ? ' · 有未核实的判定'
        : !variant.rollAt && shown.length ? ` · ${shown.length} 次判定分档待核实` : ''
      rows.push({ ...row, caption: `${id}  ${row.result.spoken ?? label}${percent}${unresolved}` })
      markExamined(context, option, shown)
    }
  }
  if (!rows.length) lines.push('没有可执行的动作。')
  if (rows.some(row => row.record.unverifiedDice)) lines.push('有未核实的判定，整步骰子变化无法由已观察到的判定解释。')
  if (rows.some(row => row.record.rolls.some(roll => roll.inferred))) lines.push(inferredNote)
  if (rows.some(row => row.result.said !== undefined && row.result.reply === undefined)) {
    lines.push('未能分离部分对话的玩家台词和回应，保留完整原文。')
  }
  let common = 0
  const prefix = rows[0]?.record.prefixes ?? []
  while (common < prefix.length && rows.every(row => row.record.prefixes[common] === prefix[common])) common++
  if (common) lines.push('共同前置反馈', ...prefix.slice(0, common))
  for (const group of groupResults(rows)) {
    const [first] = group
    if (group.length > 1) lines.push(`这 ${group.length} 项结果一字不差`)
    lines.push(...group.map(row => `  ${row.caption}`))
    lines.push(...first.record.prefixes.slice(common))
    const text = first.result.reply ?? first.record.text
    if (text) lines.push(text)
    else if (!first.record.prefixes.length) lines.push('（无文字）')
    lines.push(diffText(engine, first.record.diff))
    if (first.menuChanged) lines.push(`下一屏 · ${first.record.menu.choices.map(choice => choice.label).join('、') || '无选项'}`)
    if (first.empty) lines.push('空动作')
  }
  return lines
}

function validateAct(context, id, want) {
  const { engine, session } = context
  const ref = reference(session, id)
  if (want && !Object.hasOwn(engine.outcomes, want)) throw new Error('指定结果须为 success、partial 或 failure，请改用其中一个')
  if (want && ref.want && want !== ref.want) throw new Error('编号和 --want 指向不同结果，请用选项编号或去掉 --want')
  want ??= ref.want
  if (want && session.mode === 'experience') throw new Error('体验模式不能指定掷骰，请去掉 --want')
  return { ref, want }
}

function act(context, { ref, want }) {
  const { engine, session, state } = context
  const result = execute(engine, state, ref.option, { want, rollAt: ref.rollAt })
  const notes = []
  const observed = resultRecord(engine, state, result)
  session.lastAction = { state, option: ref.option, want, rollAt: ref.rollAt ?? result.selectedRoll, record: observed }
  const { roll, variants } = diceBranches(engine, state, result)
  const before = branchActions(engine, state), chosen = branchActions(engine, result.state)
  const chosenId = result.option.path.at(-1).id
  const group = { id: shortId('D'), option: result.option.label, outcome: roll?.inferred ? undefined : roll?.outcome,
    rollAt: result.selectedRoll ?? ref.rollAt, effect: observed.diff }
  const echoes = new Map()
  for (const variant of [...variants, ...closedBranches(engine, state, before, chosen, chosenId)]) {
    const { option, kind, want, rollAt, result: alternate } = variant
    let entry
    try {
      const other = branchActions(engine, alternate.state)
      const { fork, facts } = compareBranches(chosen, other, chosenId)
      const reason = { stage: '主线阶段或结局不同', place: `到${other.view.place}，原来到${chosen.view.place}`,
        retry: '还能再选原来那项', options: '之后能做的事不同', facts: '只差事实',
        cost: '只差生命、物品或属性', same: '后续局面相同' }[fork]
      const echo = facts && branchEcho(engine, chosen, other, result.state, alternate.state, echoes)
      if (facts && !echo) continue
      entry = { option, want, rollAt, kind, fork, facts, echo, reason, group, result: resultRecord(engine, state, alternate) }
    } catch { continue }
    const id = branchNote(context, entry)
    if (session.mode === 'inspect') notes.push(`其他走法 · ${option.label}${want ? ` · ${engine.outcomes[want]}` : ''}` +
      ` · ${entry.reason}${isFork(entry.fork) ? ` · 自动登记分支 ${id}` : ''}`)
  }
  recordStep(context, ref.option, result, 'do')
  const lead = [`› ${ref.option.label}${want ? `（指定${engine.outcomes[want]}）` : ''}`,
    ...result.prefixes,
    result.text, ...(result.unverifiedDice ? ['有未核实的判定，整步骰子变化无法核对。'] :
      inferredRolls(result) ? [inferredNote] : []), ...notes].filter(Boolean).join('\n')
  return scene(context, { lead })
}

function noteArgs([kind, ...args], cases) {
  const limits = { done: [1, 1, '<总结>'], issue: [3, 3, '<last、here 或编号> <标题> <详情>'],
    good: [3, 3, '<编号或 here> <标题> <详情>'] }
  if (cases) limits.same = [2, 1, '<问题编号> [补充]']
  if (!Object.hasOwn(limits, kind)) throw new Error('记录命令不认识，请用 note issue、good 或 done')
  const [max, min, usage] = limits[kind]
  return { kind, ...argsFor(args, {}, max, min, `note ${kind} ${usage}`) }
}

function note(context, parsed) {
  const { session, state, engine, root } = context
  const { kind, words } = parsed
  if (kind === 'done') {
    const [summary] = words
    writeText(localFile(root, 'summary.md'), summary + '\n')
    session.done = true
    saveSession(context)
    console.log('会话已结束，总结见 summary.md。')
    return
  }
  const [id, title, details] = words
  const last = kind === 'issue' && id === 'last'
  const entry = last ? session.lastAction : id === 'here' ? undefined : reference(session, id)
  if (last && !entry) throw new Error('刚才没有执行 do，请用 here 或选项短编号')
  const evidence = entry && (entry.record ?? resultRecord(engine, state,
    execute(engine, state, entry.option, { want: entry.want, rollAt: entry.rollAt })))
  console.log(`已记${kind === 'issue' ? '问题' : '亮点'} ${reviewNote(last ? { ...context, state: entry.state } : context, kind, entry, evidence, title, details)}`)
}

export async function main([command, ...argv], root = process.cwd(), loadWorld = openWorld) {
  if (!command || command === 'help' || command === '--help') {
    console.log('审查台 · start / scene / expand / do / go / find / case / note，详细用法见 README.md。')
    return
  }
  if (!['start', 'scene', 'expand', 'do', 'go', 'find', 'case', 'note'].includes(command)) {
    throw new Error(`不认识「${command}」，请用 bench.mjs help`)
  }
  const position = argv.indexOf('--kit')
  const literal = argv.indexOf('--')
  let kit
  if (position >= 0 && (literal < 0 || position < literal)) {
    kit = argv[position + 1]
    if (!kit || kit.startsWith('--')) throw new Error('请在 --kit 后指定检查工具目录')
    argv.splice(position, 2)
  }
  const usage = 'start --world <游戏目录> [--kit <目录>] [--seed N] [--mode inspect|experience] [--from <起点> | --cases <清单> --who <对象编号[,对象编号…]>]'
  const start = command === 'start' ? argsFor(argv, { world: 1, seed: 1, mode: 1, from: 1, cases: 1, who: 1 }, 0, 0, usage) : null
  const world = start ? requireOption(start.world, 'world', usage) : undefined
  root = outputDirectory(root, world ? [world] : [])
  const mode = start?.mode ?? 'inspect'
  if (start && (Boolean(start.cases) !== Boolean(start.who) ||
      (start.cases && (start.from || start.mode || start.seed)))) throw new Error(`请用 ${usage}`)
  if (start && !['inspect', 'experience'].includes(mode)) throw new Error('模式须为 inspect 或 experience，请改用其中一个')
  const seed = start?.seed === undefined ? undefined : Number(start.seed)
  if (seed !== undefined && (!/^\d+$/.test(start.seed) || seed < 1 || seed > 0xffffffff)) {
    throw new Error('种子须为 1 至 4294967295 的整数，请换一个种子')
  }
  const game = start ? await loadWorld(world, { kit }) : undefined
  if (!start) readSession(root)
  await withLock(root, '.bench.lock', async () => {
    if (start) {
      if (start.cases) {
        const file = resolve(start.cases), { who } = start
        const rows = caseRows(file, who)
        const names = [...new Map(rows.map(row => [row.who, row.name])).values()].join('、')
        const { context } = initSession(root, game, { mode: 'cases' })
        context.session.cases = { file, who, seen: [] }
        saveSession(context)
        await print(`案例会话开始 · ${names} · ${rows.length} 组。用 case 看下一组。`)
        return
      }
      const { context, text, inherited } = initSession(root, game, { seed, mode, from: start.from })
      await scene(context, { lead: [`会话开始 · ${mode} · 种子 ${context.session.seed}${inherited ? ' · 从快照接续' : ''}`,
        text].filter(Boolean).join('\n\n') })
      return
    }
    const context = await openSession(root, kit, loadWorld)
    if (context.session.cases) {
      if (context.session.done) throw new Error('案例会话已结束')
      if (command === 'case') return print(caseScreen(context, argv))
      if (command !== 'note') throw new Error('案例会话请用 case 或 note')
      const parsed = noteArgs(argv, true)
      if (parsed.kind === 'done') note(context, parsed)
      else await print(caseNote(context, parsed.kind, parsed.words))
      return
    }
    if (command === 'case') throw new Error('请先用 start --cases 开案例会话')
    if (context.session.done && command !== 'scene') throw new Error('会话已结束，请在新目录用 start --from 接续')
    const parsed = command === 'note' ? noteArgs(argv)
      : command === 'expand' ? argsFor(argv, {}, 3, 0, 'expand [短编号或对象] [talk [句式]]')
      : command === 'do' ? argsFor(argv, { want: 1 }, 1, 1, 'do <短编号> [--want success|partial|failure]')
      : command === 'scene' ? argsFor(argv, {}, 0, 0, 'scene') : argsFor(argv, {}, 1, 1, `${command} <名称>`)
    const action = command === 'do' ? validateAct(context, parsed.words[0], parsed.want) : undefined
    if (command === 'scene') {
      await scene(context, { showOrigin: true })
    } else if (command === 'expand') {
      await expand(context, parsed.words)
      flushBranches(context)
    } else if (command === 'do') {
      await act(context, action)
    } else if (command === 'go' || command === 'find') {
      const [target] = parsed.words
      const lead = travel(context, command, target)
      await scene(context, { lead, describe: false })
    } else {
      note(context, parsed)
      flushBranches(context)
    }
  }, { atomic: true })
}

await cli(import.meta.url, main)
