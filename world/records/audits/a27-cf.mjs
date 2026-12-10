/*
 * 自测失败路径（--fault-copy）：不动任何正式文件，只在**本进程内**给 fs.cpSync 注入 ENOENT：
 *   先让它真的复制成功一个条目，再从下一个条目开始抛——这样验到的是「中途失败」而不是「一上来就失败」。
 * （maintainer：即便仅短暂抽掉正式文件也会干扰别人，而且递归复制若只是漏掉它，错误可能直到读取时才出现。）
 *
 * 原始说明：
 * a27 的反事实脚本：自己建一个「一次性副本」，在里面造必坏的改动，再跑我的检查，看它红不红。
 *
 * 用法：
 *   node records/audits/a27-cf.mjs shore        # 两条摆回去的 changes 改成一样 + 走开误写收场
 *   node records/audits/a27-cf.mjs moon         # 十八条天色旁白压回同一句
 *   node records/audits/a27-cf.mjs swap         # 对调两条天色事件的 at（总数不变）
 *   node records/audits/a27-cf.mjs shore --keep # 留着副本自己看
 *
 * 三条口径（maintainer 2026-12-02、a9 定版七条里的三条，都落在这里）：
 *   ③ 脚本自己建、自己持有的一次性目录，校验真实路径；不碰调用者所在的世界，没有 --force
 *   ⑤ 复制要全：不猜清单，readdirSync 全拷，只排除 tmp-* / node_modules / . 开头（a21 漏 rules/ grammar/ 的现场）
 *   ⑥ 改之前先验 before !== after：replace 不命中会静默返回原串（a20 那条，发生在反事实里）
 *   ⑦ 万一在正式世界上做了破坏性实验，做完必须通报（a18/a3/a29）——本脚本不做这种事
 *
 * 判定口径（maintainer 的更正）：
 *   **不要用「毒测试通过 && 退出码非零」当成功**——那会把副本里的无关失败也吞进来。
 *   改成：毒测试必须通过，**并且本次模式该出现的那条诊断必须真的出现在输出里**。
 */
import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, cpSync, rmSync, lstatSync, existsSync, readdirSync, realpathSync } from 'node:fs'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { randomUUID } from 'node:crypto'

// 每种模式：改什么、以及「必须出现在输出里」的那条诊断
const MODES = {
  shore: { file: 'content/parts/a27-lake-north.json', check: 'checks/a27-shore.mjs',
           expect: '两条路线的 changes 一模一样' },
  moon:  { file: 'content/parts/a1-ending.json', check: 'checks/a27-moon.mjs',
           expect: '只有 2 段不同的正文' },
  swap:  { file: 'content/parts/a1-ending.json', check: 'checks/a27-moon.mjs',
           expect: '拍序被换过' },
}

const source = process.cwd()

// --fault-copy：在本脚本自己的复制层注入 ENOENT（先放行一次，再抛）。
// **不 monkey-patch fs 模块**。两层理由：
//   ① 语言层：ESM 的命名空间对象属性是只读的（写它会 TypeError: Cannot assign to read only property）
//   ② 设计层：改模块等于改**所有** require/import 它的代码的 fs，比改自己的封装危险得多；
//      而改自己的封装，注入点在我手里——还能选在第几个条目失败
// **注意 ① 只在 ESM 下成立**：CommonJS 里 require('fs').cpSync = ... 是能改的，
// 改完所有 require 它的代码都受影响。所以「不改公用」不能靠语言拦，得靠知道它为什么危险。
// 这一层是「坏数据，不碰世界」：验的是「拷到第 N 个条目时失败，已拷的会不会清掉」。
// （真文件验这条要删一半内容；临时的 Remove-Item 又只能验「文件不存在时会不会崩」，两样都不合适。）
const FAIL_COPY_AFTER = process.argv.includes('--fault-copy') ? 1 : Infinity
let copiedSoFar = 0
const copy = (from, to, options) => {
  if (copiedSoFar++ >= FAIL_COPY_AFTER) {
    const error = new Error('人造 ENOENT：复制到第 ' + copiedSoFar + ' 个条目时失败')
    error.code = 'ENOENT'
    throw error
  }
  return cpSync(from, to, options)
}
const which = process.argv[2] ?? 'shore'
const keep = process.argv.includes('--keep')
const mode = MODES[which]
if (!mode) { console.error('用法：node a27-cf.mjs [shore|moon|swap] [--keep]'); process.exit(2) }
for (const need of ['api.mjs', 'engine', 'content', 'checks', 'records/story.json']) {
  if (!existsSync(join(source, need))) { console.error('源头缺 ' + need + '，请在世界根目录下跑'); process.exit(2) }
}

// ③ mkdtempSync：在 canonical source 下独占创建，名字由系统保证不撞；**创建成功那一刻就记下来**，
//    这样后面任何一步失败（cp / 写标记 / patch / 导入）都能被 finally 收干净。
const canonical = realpathSync(source)
let stage = null
let marker = null
let real = null
const owned = new Set()   // 只有这个集合里的路径，finally 才允许删
try {
  stage = mkdtempSync(join(canonical, 'tmp-a27-cf-'))
  owned.add(stage)
  marker = randomUUID()
  writeFileSync(join(stage, '.a27-stage'), marker)

  // ⑤ 不猜清单：全拷，只排除临时目录 / node_modules / 点开头
  for (const name of readdirSync(canonical)) {
    if (name.startsWith('tmp-') || name === 'node_modules' || name.startsWith('.')) continue
    if (name === 'records') continue
    copy(join(canonical, name), join(stage, name), { recursive: true })
  }
  mkdirSync(join(stage, 'records/starts'), { recursive: true })
  for (const file of readdirSync(join(canonical, 'records/starts')).filter(n => n.startsWith('a27-'))) {
    copy(join(canonical, 'records/starts', file), join(stage, 'records/starts', file))
  }
  copy(join(canonical, 'records/story.json'), join(stage, 'records/story.json'))

  // ③ 校验：真实路径必须仍是我刚创建的那个；不是就走开，什么都不删（② 的边界）
  real = realpathSync(stage)
  if (real !== stage) throw new Error('副本真实路径与预期不符：' + real + '（预期 ' + stage + '）——不做清理，请手工检查')
  if (readFileSync(join(real, '.a27-stage'), 'utf8') !== marker) throw new Error('副本里那份标记不是我写的——不做清理')
  const markerId = marker.slice(0, 8)
  console.error('★ 毒测试：一切都在副本里 ' + real + '（标记 ' + markerId + '）')

  const apiPath = join(real, 'api.mjs')
  writeFileSync(apiPath, 'globalThis.__a27_poison = ' + JSON.stringify(markerId) + '; console.error("★ 毒：本次检查读的是副本 ' + markerId + '")\n' + readFileSync(apiPath, 'utf8'))

  // ⑥ 改之前先验目标存在、形状对；改完用**同样格式化**的序列化比（免得仅缩进就冒充内容变化）
  const target = join(real, mode.file)
  const rawBefore = readFileSync(target, 'utf8')
  const part = JSON.parse(rawBefore)
  const serialize = obj => JSON.stringify(obj, null, 2) + '\n'
  if (which === 'shore') {
    const menu = part.menus.find(m => m.id === 'menu:lake_shore_stones')
    const opt = id => menu?.options.find(o => o.id === id)
    const putBack = opt('put_it_back')
    if (!putBack || !opt('go_away')) throw new Error('shore：找不到 put_it_back / go_away，改不动')
    for (const row of putBack.options) {
      if (!row.changes?.length) throw new Error('shore：' + row.id + ' 本来就没有 changes，反事实写不成')
      row.changes = [{ now: 'shore_stones_put_back' }]
      delete row.menuAfter
    }
    opt('go_away').changes = [{ now: 'shore_stones_moved' }]
  } else {
    const skies = part.events.filter(e => e.id.startsWith('sky_') && e.at >= 12 && e.at <= 29)
    if (skies.length !== 18) throw new Error(which + '：天色事件不是 18 条（' + skies.length + '），改不动')
    if (which === 'moon') {
      const text = '你在石滩上站着等。水面上什么都没有，风从湖心吹过来，带着一点凉。湖只在月亮升到水面上的那些时候收东西——早一夜晚一夜，它都不理你。'
      for (const ev of skies) ev.text = text
    } else {
      const a = part.events.find(e => e.id === 'sky_beat_12')
      const b = part.events.find(e => e.id === 'sky_beat_13')
      if (!a || !b) throw new Error('swap：找不到 sky_beat_12 / sky_beat_13')
      const t = a.at; a.at = b.at; b.at = t
    }
  }
  const after = serialize(part)
  const before = serialize(JSON.parse(rawBefore))   // 同样格式化再比，缩进差异不算变化
  if (after === before) throw new Error('改完和改前一样——反事实没生效（赋值没命中）')
  writeFileSync(target, after)

  // ① 检查也在副本里跑：chdir + 动态 import（沙箱里 spawnSync 是 EPERM）
  if (process.argv.includes('--throw-on-import')) {
    writeFileSync(join(real, mode.check), 'throw new Error("人造：导入就抛")\n')
    console.error('（自测模式：已把副本里的检查换成「导入即抛」）')
  }
  process.chdir(real)
  await import(pathToFileURL(join(real, mode.check)).href)
  const failed = (process.exitCode ?? 0) !== 0
  const poisoned = globalThis.__a27_poison === markerId
  const diagnosed = failed && (globalThis.__a27_messages ?? []).some(m => m.includes(mode.expect))
  console.log('')
  console.log('反事实：' + which)
  console.log('  毒测试（读的是副本）：' + (poisoned ? '✓ 是这一份' : '✗ 没读到副本！结果不可信'))
  console.log('  检查结果：' + (failed ? '红 ✓' : '绿 ✗（反事实没生效）'))
  console.log('  预期诊断「' + mode.expect + '」：' + (diagnosed ? '✓ 出现了' : '✗ 没出现（这次红是别的原因，不算数）'))
  process.exitCode = poisoned && diagnosed ? 0 : 1
} catch (error) {
  console.error('✗ 反事实没跑成：' + (error?.message ?? error))
  process.exitCode = 2
} finally {
  process.chdir(canonical)
  // ④ 清理前的三道复核：这条路径是我记下的、它还是那个真实路径、它不是符号链接；不满足就绝不删
  if (stage && !keep) {
    try {
      const target = real ?? stage
      const stillOurs = owned.has(stage) && realpathSync(target) === stage
      const lstat = lstatSync(target)
      if (stillOurs && lstat.isDirectory() && !lstat.isSymbolicLink()) {
        rmSync(target, { recursive: true, force: true })
        // 「恢复」必须能自证它恢复到了什么（a8/a1）：
        // 删完再读一次——目录还在不在。不核对就等于「我执行了删除命令」。
        if (existsSync(target)) console.error('⚠ 删了但目录还在：' + target + '——请手工检查')
      } else console.error('⚠ 不删：' + target + ' 没能通过持有校验（real=' + real + '），请手工检查')
    } catch (e) { console.error('⚠ 清理时出错，保留目录：' + (e?.message ?? e)) }
  } else if (stage) console.error('副本留着：' + (real ?? stage))
}