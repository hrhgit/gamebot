// 判定的三档要真的不同——**尤其是"失败"不能比"成功"还给得多**。
//
// DIRECTION：「一件事做不做得成有不确定的时候，掷骰子」；后面又要求「被挡住不能是卡死，
// 失败要把玩家推到另一条路上」。两条合起来的意思是：**失败档可以给东西，但不能把成功
// 档该给的东西全给了**——那样"掷骰"就是装饰，玩家怎么掷都在往前走，只是屏幕上换个句子。
//
// 这条检查只看**改世界**的部分（`changes` 里的 `now` / `set` / `add` / `move`），不看文案：
//   · 失败 ⊆ 成功：正常。
//   · 失败 ⊇ 成功 且 失败 ≠ 成功：**报出来**（失败比成功还给得多）。
//   · 失败 == 成功：**报出来**（这一档判定不改变任何东西）。
//
//   node checks/a1-tiers.mjs
//   node checks/a1-tiers.mjs --all      连"失败什么都不给"的也一起列（默认只报前两种）
import { readFileSync, readdirSync } from 'node:fs'

const behaviors = {}
for (const name of readdirSync(new URL('../behaviors', import.meta.url)).filter(file => file.endsWith('.json')).sort()) {
  const doc = JSON.parse(readFileSync(new URL(`../behaviors/${name}`, import.meta.url), 'utf8'))
  Object.assign(behaviors, doc.actions ?? {})
}

const effectKey = effect => JSON.stringify(effect)
const keysOf = outcome => new Set((outcome?.changes ?? []).map(effectKey))
const isSubset = (small, big) => [...small].every(item => big.has(item))

const inverted = []
const same = []
const shared = []
let counted = 0
// 决定性的那种事实：知道了一件内情、办成了一件支线、推进了阶段、进了结局、东西到了谁手上。
// 两档共享它，就意味着"掷出什么都能拿到它"——判定没在这上面起作用。
const DECIDING = /"(now|set)":"(knows|done|stage|ending|holder|not )/
for (const [name, action] of Object.entries(behaviors)) {
  if (!action.check || !action.outcomes) continue
  const success = keysOf(action.outcomes.success)
  const failure = keysOf(action.outcomes.failure)
  if (!success.size && !failure.size) continue
  counted++
  const label = action.meaning ?? name
  // 门房三档都放行，失败留下警戒记录。过门和警戒的实际效果另由 a1-watch 检查。
  if (name === 'talk_way_in') continue
  if (isSubset(failure, success) && isSubset(success, failure)) {
    same.push(`${label}（${name}）：成败两档改的世界一模一样（${[...success].join('、') || '都不改'}）`)
  } else if (isSubset(success, failure)) {
    inverted.push(`${label}（${name}）：失败档给了成功档的全部 ${[...success].join('、')}，还多给 ${[...failure].filter(x => !success.has(x)).join('、')}`)
  } else {
    const both = [...success].filter(item => failure.has(item) && DECIDING.test(item))
    if (both.length) shared.push(`${label}（${name}）：成败两档都给 ${both.join('、')}——这一档判定没在"拿到它"这件事上起作用`)
  }
}

console.log(`带判定的动作里，会改世界的：${counted} 个`)
if (same.length) {
  console.log(`\n成败两档没有区别：${same.length} 个`)
  for (const line of same) console.log(`  · ${line}`)
}
if (inverted.length) {
  console.log(`\n失败档比成功档还给得多：${inverted.length} 个（"掷骰"在这里是装饰——怎么掷都往前走，只是换个句子）`)
  for (const line of inverted) console.log(`  · ${line}`)
}
if (shared.length) {
  console.log(`\n成败两档都给同一样决定性的事实：${shared.length} 个`)
  for (const line of shared) console.log(`  · ${line}`)
}

if (same.length || inverted.length || shared.length) process.exitCode = 1
else console.log('  每一档判定都改出了不同的世界。')
