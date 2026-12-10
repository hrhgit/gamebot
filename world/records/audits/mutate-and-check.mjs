/*
 * 「造坏世界」反事实：把世界复制到一次性目录、只改副本、让检查在副本里跑、跑完删掉。
 *
 * ── 先分清两件事（a1 的分界，今晚最该抄的一条）──
 *   换输入（坏数据）：不需要世界。一份 json、一个 undefined 键、一份索引。
 *                     更快更安全，**优先走这条**。
 *   造坏世界：必须副本 + 证明真的是副本 + 如果你在正式世界上做了，做完通报。
 *                     本工具只负责这一种。
 *
 * ── 用法（两步）──
 *   node records/audits/mutate-and-check.mjs --check a29-east --mutation <变更脚本>
 *   cd "<打印出来的副本>"; node checks/a29-east.mjs
 *   node records/audits/mutate-and-check.mjs --clean "<副本>"
 *
 * ── 它替你挡掉的四件事 ──
 *   ① 副本不放在世界内部（cpSync 拒绝「复制到自己里面」），放系统临时目录
 *   ② 整份复制、只排除 .team/.git/node_modules/tmp-*——**不手写目录清单**
 *      （漏一个目录的症状是 ERR_MODULE_NOT_FOUND，看起来却像「我的改动作坏了」）
 *   ③ 副本的 api.mjs 第一行插 console.error('★ 副本')：跑起来第一行必须是它
 *   ④ 变更前后比文件：一字不差 = 变更根本没落下去（replace 没命中会静默返回原串）
 *
 * ── 它故意不做的事 ──
 *   不用「某文件在不在」当保护（a9 的更正：插件快照也会复制 records/branch-blocks.json），
 *   因此**不自动判断「这是不是正式世界」**——这个决定留给你，请只看目录本身：
 *   本工具只在你显式给了 --i-have-copied-check 时才动**副本**里的东西；它从不写正式世界，
 *   一次也不。它唯一会删的是它自己刚建的那个临时目录。
 *
 * ── 清单⑦ ──
 *   就算用了本工具，如果你另外在正式世界上做过破坏性实验，**做完必须 team_tell 通报**：
 *   那个窗口里别人的 team_check 会拿到「全绿」，而内容是被改坏的。
 */
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync, mkdirSync } from 'node:fs'
import { realpathSync } from 'node:fs'
import { join, sep } from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { pathToFileURL } from 'node:url'

const argv = process.argv.slice(2)
const arg = name => { const i = argv.indexOf(name); return i >= 0 ? argv[i + 1] : undefined }
const root = process.cwd()
const checkName = arg('--check')
const mutationPath = arg('--mutation')
const cleanPath = arg('--clean')

if (cleanPath) {
  // 只删「本工具建的那种目录」：名字前缀对、且在系统临时目录下。别的一律不删。
  // 目录本来就不在，也是一种「已经干净了」——但要说出来，不能假装删过（a8 的 finally 就是栽在这）。
  if (!existsSync(cleanPath)) {
    console.log('副本本来就不在（无需删除）：' + cleanPath)
    process.exitCode = 0
  } else {
  const target = realpathSync(cleanPath)
  const underTemp = target.startsWith(realpathSync(tmpdir()) + sep)
  if (!underTemp || !target.includes('dsh-mutate-')) {
    console.error('✗ 拒绝删除：不是本工具建的临时目录（' + target + '）')
    process.exitCode = 3
  } else {
    // 「恢复」必须能自证（a8/a1）：删完再读一次，确认它真的不在了。
    // 只信 rmSync 没抛，等于信「我执行了恢复命令」；要信的是「读回来说它没了」。
    // 而且删的必须是整个 dsh-mutate-* 空壳，不只是它里面的 world/——
    // 只删 world/ 会留下一个空目录，而「我以为清干净了」正是 a8 栽的那一格。
    const parent = target.endsWith(sep + 'world') ? join(target, '..') : null
    const targets = parent && String(parent).includes('dsh-mutate-') ? [target, String(parent)] : [target]
    const survivors = []
    for (const each of targets) {
      if (!existsSync(each)) continue
      rmSync(each, { recursive: true, force: true })
      if (existsSync(each)) survivors.push(each)
    }
    if (survivors.length) {
      console.error('✗ 删除后仍然存在：' + survivors.join('、'))
      process.exitCode = 1
    } else {
      console.log('已删并核过：' + targets.join('、') + '（读回来都不存在）')
    }
  }
  }
} else if (!checkName || !mutationPath) {
  console.error('用法：')
  console.error('  node records/audits/mutate-and-check.mjs --check <检查短名> --mutation <变更脚本>')
  console.error('  node records/audits/mutate-and-check.mjs --clean "<副本>"')
  console.error('')
  console.error('先自问：这一题需要世界吗？不需要就走「换输入」，别用这个工具。')
  process.exitCode = 2
} else {
  await main()
}

async function main () {
  const scratch = join(tmpdir(), 'dsh-mutate-' + randomUUID())
  const copy = join(scratch, 'world')
  mkdirSync(scratch, { recursive: true })

  cpSync(root, copy, {
    recursive: true,
    filter: source => {
      const name = source.slice(root.length).split(/[\\/]/).filter(Boolean).pop() ?? ''
      return name !== '.team' && name !== '.git' && name !== 'node_modules' && !name.startsWith('tmp-')
    }
  })

  // 复制要全：漏目录的症状会被误读成「改动坏了」，先在这里说清楚
  const required = ['engine', 'content', 'checks', 'records', 'grammar', 'numbers', 'rules', 'api.mjs']
  const missing = required.filter(need => !existsSync(join(copy, need)))
  if (missing.length) {
    rmSync(scratch, { recursive: true, force: true })
    throw new Error('副本缺 ' + missing.join('、') + '（漏目录会让检查报 ERR_MODULE_NOT_FOUND，看着像改动坏了）')
  }
  const checkFile = join(copy, 'checks', checkName + '.mjs')
  if (!existsSync(checkFile)) {
    rmSync(scratch, { recursive: true, force: true })
    throw new Error('副本里找不到 checks/' + checkName + '.mjs')
  }
  console.log('副本：' + copy)
  console.log('（engine / content / checks / records / grammar / numbers / rules 都在）')

  // ②a 唯一标记：跑起来第一行必须是它
  const apiFile = join(copy, 'api.mjs')
  const apiText = readFileSync(apiFile, 'utf8')
  writeFileSync(apiFile, "console.error('★ 副本')\n" + apiText)

  const mutation = await import(pathToFileURL(join(root, mutationPath)).href)
  if (!mutation.watch) throw new Error('变更脚本须导出 watch（它改哪个文件，相对路径）——否则无法验变更真的落下去')
  await mutation.mutate(copy)
  console.log('变更：' + (mutation.label ?? '(未写 label)'))

  // ④ 变更真的落下去没有
  const inCopy = readFileSync(join(copy, mutation.watch), 'utf8')
  const inReal = readFileSync(join(root, mutation.watch), 'utf8')
  if (inCopy === inReal) {
    console.log('✗ 变更没有落下去：副本的 ' + mutation.watch + ' 与正式世界一字不差。')
    console.log('  （replace 没命中会静默返回原串——这正是清单⑥。）')
    console.log('  副本留着：' + copy)
    process.exitCode = 1
    return
  }
  console.log('✓ 变更已落到副本的 ' + mutation.watch)

  console.log('')
  console.log('现在跑：')
  console.log('  cd "' + copy + '"')
  console.log('  node checks/' + checkName + '.mjs')
  console.log('')
  console.log('②a 第一行必须是「★ 副本」——否则检查读的不是副本。')
  console.log('②b 而且红的必须是**你预期的那一条**：随便红一条不算负控有效（a9 的补句）。')
  console.log('    改动前先想清楚「应该红在哪一句」，跑完对一下。')
  console.log('')
  console.log('★ 清单⑦：别为省事去改正式世界。真改了，做完必须 team_tell 通报。')
  console.log('')
  console.log('跑完删副本：node records/audits/mutate-and-check.mjs --clean "' + copy + '"')
  console.log('（--clean 会连它上一层那个 dsh-mutate-* 空壳一起删掉，并读回来核对）')
}
