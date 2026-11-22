// 骰子和判定的参考实现。只用 Node.js 自带的东西，浏览器里也能直接 import。
//
// 骰子几个、几面，差多少算“勉强”，都从 base.json 读（dice、check.partial_within）。
//
// 命令行：
//   node numbers/dice.mjs --odds                 打印各种属性和难度下三种结果的概率
//   node numbers/dice.mjs --check 2 8            属性 2、难度 8，掷一次（种子默认是 1）
//   node numbers/dice.mjs --check 2 8 --bonus 2 --seed 42

/**
 * 一副可以重放的骰子。同样的种子掷出同样的一串点数。
 * state 是随机数现在走到哪了：把它和世界的状态一起存，读档以后用 makeDice(state) 接着掷。
 */
export function makeDice(seed = 1) {
  let state = seed >>> 0
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0
    let t = state
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
  return {
    roll: (sides = 6) => 1 + Math.floor(next() * sides),
    get state() { return state },
  }
}

function outcomeOf(total, difficulty, numbers) {
  if (total >= difficulty) return 'success'
  return total >= difficulty - (numbers.check?.partial_within ?? 0) ? 'partial' : 'failure'
}

/**
 * 判定一次。value 是属性的值，bonus 是当时的加减之和。
 * 返回 { rolls: [3, 5], total: 10, difficulty: 8, outcome: 'success' | 'partial' | 'failure' }。
 */
export function check({ value, difficulty, bonus = 0 }, dice, numbers) {
  const { count, sides } = numbers.dice
  const rolls = Array.from({ length: count }, () => dice.roll(sides))
  const total = rolls.reduce((sum, roll) => sum + roll, 0) + value + bonus
  return { rolls, total, difficulty, outcome: outcomeOf(total, difficulty, numbers) }
}

/** 三种结果各自的概率（把骰子所有的掷法数一遍，不是抽样）。 */
export function odds({ value, difficulty, bonus = 0 }, numbers) {
  const { count, sides } = numbers.dice
  const counts = { success: 0, partial: 0, failure: 0 }
  const walk = (left, sum) => {
    if (left === 0) { counts[outcomeOf(sum + value + bonus, difficulty, numbers)]++; return }
    for (let face = 1; face <= sides; face++) walk(left - 1, sum + face)
  }
  walk(count, 0)
  const all = sides ** count
  return { success: counts.success / all, partial: counts.partial / all, failure: counts.failure / all }
}

// ---- 命令行 ----

async function main(argv) {
  const { readFileSync } = await import('node:fs')
  const numbers = JSON.parse(readFileSync(new URL('./base.json', import.meta.url), 'utf8'))
  const option = (name, fallback) => {
    const at = argv.indexOf(name)
    return at >= 0 && argv[at + 1] !== undefined ? Number(argv[at + 1]) : fallback
  }

  if (argv[0] === '--odds') {
    const percent = share => `${Math.round(share * 100)}%`.padStart(4)
    const { min, max } = numbers.attribute_range
    console.log('成功 / 勉强 / 失败')
    for (const [difficulty, word] of Object.entries(numbers.difficulty)) {
      console.log(`难度 ${difficulty}（${word}）`)
      for (let value = min; value <= max; value++) {
        const share = odds({ value, difficulty: Number(difficulty) }, numbers)
        console.log(`  属性 ${value}：${percent(share.success)} /${percent(share.partial)} /${percent(share.failure)}`)
      }
    }
    return 0
  }
  if (argv[0] === '--check' && argv.length >= 3) {
    const value = Number(argv[1])
    const difficulty = Number(argv[2])
    const bonus = option('--bonus', 0)
    if (![value, difficulty, bonus].every(Number.isFinite)) { console.error('属性、难度、加减都要是数字'); return 2 }
    const dice = makeDice(option('--seed', 1))
    console.log(JSON.stringify({ ...check({ value, difficulty, bonus }, dice, numbers), state: dice.state }))
    return 0
  }
  console.error('用法：node dice.mjs --odds | --check <属性> <难度> [--bonus <加减>] [--seed <种子>]')
  return 2
}

const invoked = typeof process !== 'undefined' && process.argv?.[1]
  ? (await import('node:url')).pathToFileURL(process.argv[1]).href.toLowerCase() === import.meta.url.toLowerCase()
  : false
if (invoked) process.exitCode = await main(process.argv.slice(2))
