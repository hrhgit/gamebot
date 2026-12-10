import { readFileSync } from 'node:fs'
import { publishJSON } from '../../checks/kit/publish.mjs'
/*
 * 共享文件的「读-改-写」（2026-12-02，a21 提出、a18 修正判据、a29 补第③问）
 *
 * 三个动作、三个顺序，每个顺序都有人在里面栽过：
 *
 *   ① 「写之前再比」而不是「写完再比」（a18）
 *      写完之后的比只能证明「我写得对不对」，证不了「有没有人插进来」——
 *      因为写完以后条目数必然等于我写进去的数，那是一个恒真条件。
 *
 *   ② 「别人的条目一条没少」必须在 publish 之前判（我这一轮）
 *      写在 publish 之后判，坏东西已经落盘了，再重做也救不回来。
 *
 *   ③ 基线必须是「最初读到的那一版」，不能每次重试重取（我这一轮）
 *      否则第 1 次写坏之后，第 2 次就把坏状态当成基线。
 */
const keySet = (j) => new Set(j && typeof j === 'object' && !Array.isArray(j) ? Object.keys(j) : [])

export const editShared = (file, mutate, { tries = 5, quiet = false } = {}) => {
  // ③ 基线锁在最初那一版
  const baseline = readFileSync(file, 'utf8')
  const baseKeys = keySet(JSON.parse(baseline))
  for (let attempt = 1; attempt <= tries; attempt++) {
    const raw1 = readFileSync(file, 'utf8')
    const parsed = JSON.parse(raw1)
    const next = mutate(JSON.parse(JSON.stringify(parsed)))

    // ① 写之前再比：读与写之间有人改过吗
    const raw2 = readFileSync(file, 'utf8')
    if (raw2 !== raw1) {
      if (!quiet) console.log('⚠ 第 ' + attempt + ' 次：读与写之间文件变了（有人在我读之后改了），丢弃重做')
      continue
    }

    // ② 我改动的键不算「盖掉」，其余任何消失都算——而且这一判必须在写之前
    const nextKeys = keySet(next)
    const mine = new Set([...nextKeys].filter(k => JSON.stringify(next[k]) !== JSON.stringify(parsed[k])))
    const lost = [...baseKeys].filter(k => !nextKeys.has(k) && !mine.has(k))
    if (lost.length) {
      if (!quiet) console.log('⚠ 第 ' + attempt + ' 次：这次改动会盖掉 ' + lost.length + ' 条别人的东西（' + lost.slice(0, 3).join(', ') + '），不写，丢弃重做')
      continue
    }

    publishJSON(file, next)
    // 回读核对：写进去的就是我打算写的那份（这一条 publishJSON 的往返校验也管，这里再看一眼整文件）
    if (readFileSync(file, 'utf8') !== JSON.stringify(next, null, 2) + '\n') {
      if (!quiet) console.log('⚠ 第 ' + attempt + ' 次：回读与我要写的不一致——重做')
      continue
    }
    return { ok: true, attempts: attempt }
  }
  throw new Error('重试 ' + tries + ' 次仍没法安全写入：' + file)
}
