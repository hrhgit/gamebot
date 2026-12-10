/*
 * 重放一条登记起点或一条内联路线，逐步打印正文 / 选项 / 变化。
 * 用途：接手别人的支线、复验别人的证明、或查「这一步为什么断了」。
 *
 * 用法：
 *   node records/audits/a29-replay.mjs --start reed-smoke-mark
 *   node records/audits/a29-replay.mjs --start reed-shore --until look_shore
 *   node records/audits/a29-replay.mjs --route 'go:loc:liudu_shallow,open:loc:liudu_shallow,sound_the_ford,wade'
 *   node records/audits/a29-replay.mjs --start reed-smoke-kept --quiet   （只看选项和状态）
 *
 * 只读：不写任何文件，不开新世界。
 */
import { openGame, openPosition, choose } from '../../checks/kit/index.mjs'
import { readStart } from '../../checks/lib/starts.mjs'

const argv = process.argv.slice(2)

// 不加「这是不是正式世界」的守卫：本工具只读，在正式世界上跑正是它的用途。
// （a9 的更正：records/branch-blocks.json 插件快照也会复制，拿它当信号本来就不成立。
//   需要「造坏世界」时用 mutate-and-check.mjs，那个才需要副本。）
const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined }
const quiet = argv.includes('--quiet')
const startId = arg('--start')
const inline = arg('--route')
const until = arg('--until')

if (argv.includes('--list')) {
  const { listStarts } = await import('../../checks/lib/starts.mjs')
  const all = listStarts(process.cwd())
  console.log('全库登记起点 ' + all.length + ' 条：')
  for (const id of all) console.log('  ' + id)
} else if (!startId && !inline) {
  console.log('用法：--start <起点编号> | --route "选项,选项,..." [--until 选项] [--quiet]')
  process.exitCode = 2
} else {
  // 起点编号写错时先说清楚「有没有这个文件、相近的是哪些」，不要让人对着栈自己猜。
  if (startId) {
    const { listStarts } = await import('../../checks/lib/starts.mjs')
    const all = listStarts(process.cwd())
    if (!all.includes(startId)) {
      const near = all.filter(id => id.includes(startId) || startId.includes(id)).slice(0, 8)
      console.error('✗ 没有这个起点：' + startId + '（全库 ' + all.length + ' 条）')
      if (near.length) console.error('  相近的：' + near.join(', '))
      console.error('  列全部：node records/audits/a29-replay.mjs --list')
      process.exitCode = 4
      process.exit()
    }
  }

  const api = await openGame(process.cwd())
  // --seed 对两种模式都生效：起点也可以换种子重跑（340 条登记起点里 339 条是 seed 1，
  // 所以「换 3-5 个 seed 跑一次主路线」这个动作必须能一步做到）。
  const seedOverride = arg('--seed') === undefined ? undefined : Number(arg('--seed'))
  const base = startId
    ? readStart(process.cwd(), startId)
    : { seed: 1, actions: inline.split(',').map(choice => ({ choice: choice.trim() })) }
  const route = seedOverride === undefined ? base : { ...base, seed: seedOverride }

  console.log('路线：' + (startId ? '起点 ' + startId : '内联') + ' · seed ' + route.seed + ' · ' + route.actions.length + ' 步')
  let position = await openPosition(api, route.seed)
  const show = (label, record) => {
    if (quiet) return
    if (record?.text) console.log('  ' + record.text.split('\n').join('\n  '))
    for (const reply of record?.replies ?? []) console.log('  [' + reply.name + '] ' + reply.text.split('\n').join('\n  '))
    for (const voice of record?.voices ?? []) console.log('  [声音·' + voice.name + '] ' + voice.text.split('\n').join('\n  '))
    if (record?.changes?.length) console.log('  changes: ' + record.changes.join(' | '))
    if (label) console.log('  屏上：' + position.menu.choices.map(row => row.id).join(', '))
  }
  if (!until) show('开局', null)
  for (const [index, action] of route.actions.entries()) {
    const option = position.menu.choices.find(row => row.id === action.choice)
    if (!option) {
      console.log('✗ 第 ' + (index + 1) + ' / ' + route.actions.length + ' 步断了：' + action.choice + ' 不可选')
      console.log('  当时有：' + position.menu.choices.map(row => row.id).join(', '))
      process.exitCode = 1
      break
    }
    position = await choose(api, position, option, action.outcome)
    console.log('[' + (index + 1) + '] ' + action.choice + (position.record?.outcome ? ' (' + position.record.outcome + ')' : ''))
    show(action.choice, position.record)
    if (until && action.choice === until) { console.log('（--until 命中，停在这里）'); break }
  }
  const view = position.menu.audit?.view
  console.log('\n末态：' + view?.places?.player + ' · stage ' + (position.menu.position?.stage?.id) + ' · ' + (view?.facts ?? []).length + ' 个事实')
  console.log('末屏：' + position.menu.choices.map(row => row.id).join(', '))
}
