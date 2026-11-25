/*
 * 开局、展示公开选项、试演判定、执行选择与记录试玩证据。
 */
import { withWorld, screenKey } from './api.mjs'
import { writeFileSync } from 'node:fs'
import { argsFor, cli, localFile, outputDirectory, requireOption, shortId, withLock, writeText } from './files.mjs'
import { startId } from '../../seed/checks/lib/starts.mjs'
import { branchNote, flushBranches, reviewNote } from './records.mjs'
import { follow, initSession, matches, openSession, readSession, recordStep, reference, replay, saveSession, snapshot, token } from './session.mjs'

function feedback(record) {
  if (!record) return []
  return [record.text, ...record.changes.map(change => `变化 · ${change}`)].filter(Boolean)
}

function scene(context, lead = []) {
  const { session, position: { menu, record } } = context
  const origin = !session.originShown && session.origin?.why
  const lines = [
    origin, ...lead, ...(session.mode === 'experience' ? [record?.text] : feedback(record)),
    menu.mode === 'walk' ? '走动 · 去或打开' : '菜单 · 选择或取消',
    ...menu.choices.map(option => `  ${token(session, option)}  ${option.label}`),
    ...(!menu.choices.length ? ['当前没有可选项。'] : []),
  ].filter(Boolean)
  session.originShown ||= Boolean(origin)
  const output = lines.join('\n')
  session.recent = [...session.recent.slice(-2), output]
  saveSession(context)
  flushBranches(context)
  console.log(output)
}

async function expand(context, id) {
  const { api, session, position } = context
  if (session.mode !== 'inspect') throw new Error('体验模式请直接选择当前屏幕的选项')
  const options = id ? [reference(session, id).option] : position.menu.choices
  const lines = []
  for (const option of options) {
    for (const row of [undefined, ...option.outcomes ?? []]) {
      const { record } = await follow(api, position, option, row?.id)
      lines.push(`  ${token(session, option, row?.id)}  ${option.label}${row ? ` · 指定 ${row.label}（${row.id}）` :
        record.outcome !== undefined ? ` · 自然结果 ${option.outcomes.find(item => item.id === record.outcome).label}` : ''}`,
      ...feedback(record), `下一屏 · ${record.menu.choices.map(choice => choice.label).join('、') || '无选项'}`)
      if (row) {
        const key = JSON.stringify([screenKey(position.menu), option.id, row.id])
        session.examined[key] = { option, outcome: row.id }
      }
    }
  }
  saveSession(context)
  console.log(lines.join('\n') || '当前没有可选项。')
}

async function act(context, { option, want }) {
  const { api, session, position } = context
  if (want !== undefined && session.mode !== 'inspect') throw new Error('体验模式只能自然判定')
  const next = await follow(api, position, option, want)
  const group = { id: shortId('D'), option: option.label, outcome: next.record.outcome, effect: next.record.changes }
  const lines = []
  for (const outcome of option.outcomes ?? []) {
    if (outcome.id === next.record.outcome) continue
    let other
    try { other = await follow(api, position, option, outcome.id) } catch (error) {
      if (session.mode === 'inspect') lines.push(`试演 ${outcome.label} 失败 · ${error.message}`)
      continue
    }
    const menuChanged = screenKey(next.menu) !== screenKey(other.menu)
    const endingChanged = next.menu.position?.ending?.id !== other.menu.position?.ending?.id
    const changesDiffer = JSON.stringify([...next.record.changes].sort()) !== JSON.stringify([...other.record.changes].sort())
    const fork = menuChanged ? 'options' : changesDiffer ? 'changes' : 'same'
    const reason = endingChanged ? '结局不同'
      : { options: '下一屏选项不同', changes: '公开变化不同', same: '选项和公开变化相同' }[fork]
    const id = branchNote(context, { option, want: outcome.id, outcome, kind: 'outcome', fork, reason, group, result: other.record })
    if (session.mode === 'inspect') lines.push(`其他结果 · ${outcome.label} · ${reason} · ${id}`)
  }
  session.lastAction = { option, want, result: next.record }
  recordStep(context, option, want, next)
  scene(context, [`› ${option.label}`, ...lines])
}

async function note(context, [kind, ...words]) {
  const { session, root, api, position } = context
  if (kind === 'done') {
    const parsed = argsFor(words, {}, 1, 1, 'note done <总结>')
    writeText(localFile(root, 'summary.md'), parsed.words[0] + '\n')
    session.done = true
    saveSession(context)
    console.log('会话已结束，总结见 summary.md。')
    return
  }
  if (!['issue', 'good'].includes(kind)) throw new Error('请用 note issue、good 或 done')
  const { words: [id, title, details] } = argsFor(words, {}, 3, 3, `note ${kind} <last、here 或短编号> <标题> <详情>`)
  let entry, result
  if (id === 'last') {
    entry = session.lastAction
    if (!entry) throw new Error('当前没有已执行的选择')
    result = entry.result
  } else if (id !== 'here') {
    entry = reference(session, id)
    result = (await follow(api, position, entry.option, entry.want)).record
  }
  console.log(`已记${kind === 'issue' ? '问题' : '亮点'} ${reviewNote(context, kind, id, entry, result, title, details)}`)
}

export async function main([command, ...argv], root = process.cwd()) {
  if (!command || ['help', '--help'].includes(command)) {
    console.log('审查台 · start / scene / expand / do / replay / note / save-start，详细用法见 README.md。')
    return
  }
  const usage = 'start --world <游戏目录> [--mode inspect|experience] [--seed N | --from <路线或会话目录> | --start <起点编号>]'
  const start = command === 'start' ? argsFor(argv, { world: 1, seed: 1, mode: 1, from: 1, start: 1, prepare: 0 }, 0, 0, usage) : null
  const world = start && requireOption(start.world, 'world', usage)
  root = outputDirectory(root, world ? [world] : [])
  await withLock(root, '.bench.lock', async () => {
    const saved = start ? undefined : readSession(root)
    await withWorld(world || saved.world, async api => {
      if (start) {
        const mode = start.mode ?? 'inspect'
        const seed = start.seed === undefined ? undefined : Number(start.seed)
        if (!['inspect', 'experience'].includes(mode)) throw new Error('模式须为 inspect 或 experience')
        if (seed !== undefined && (!/^\d+$/.test(start.seed) || seed < 1 || seed > 0xffffffff)) {
          throw new Error('种子须为 1 至 4294967295 的整数')
        }
        const context = await initSession(root, api, { seed, mode, from: start.from, registered: start.start })
        if (start.prepare) return saveSession(context)
        return scene(context, [`会话开始 · ${mode} · 种子 ${context.session.seed}`])
      }
      const context = await openSession(root, api, saved)
      if (command === 'scene' || command === 'replay') {
        argsFor(argv, {}, 0, 0, command)
        return scene(context, command === 'replay' ? ['路线重放一致。'] : [])
      }
      if (command === 'save-start') {
        const { words: [id, author, name, why, expect] } = argsFor(argv, {}, 5, 5,
          'save-start <编号> <成员编号> <名称> <理由> <设想>')
        if (!startId(id) || !/^[a-zA-Z0-9_-]{1,64}$/.test(author)) throw new Error('起点编号或成员编号格式有误')
        const route = snapshot(saved)
        const explicit = route.actions.map(action => ({ ...action, want: action.record.outcome }))
        try { await replay(api, { ...route, actions: explicit }) }
        catch (error) { throw new Error(`起点无法导出：指定判定后未能重现保存的路线 · ${error.message}`) }
        const actions = explicit.map(({ option, want }) =>
          ({ choice: option.id, ...(want === undefined ? {} : { outcome: want }) }))
        const json = JSON.stringify({ name, why, author, seed: saved.seed, actions, expect }, null, 2) + '\n'
        const filename = `${id}.json`
        writeFileSync(localFile(root, filename), json, { flag: 'wx' })
        console.log(`已导出 ${filename}，请把这条 JSON 放入 records/starts/。\n${json}`)
        return
      }
      if (saved.done) throw new Error('会话已结束，请在新目录接续')
      if (command === 'expand') return expand(context, argsFor(argv, {}, 1, 0, 'expand [短编号]').words[0])
      if (command === 'do') {
        const { words: [id], want } = argsFor(argv, { want: 1 }, 1, 1, 'do <短编号> [--want <结果 id>]')
        const ref = reference(saved, id)
        if (ref.want !== undefined && want !== undefined && ref.want !== want) throw new Error('编号和 --want 指向不同结果')
        return act(context, { ...ref, want: want ?? ref.want })
      }
      if (command === 'note') return note(context, argv)
      throw new Error(`不认识「${command}」，请用 bench.mjs help`)
    }, start?.start)
  }, { atomic: true })
}

await cli(import.meta.url, main)
