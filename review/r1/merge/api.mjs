// api.mjs：引擎对外的唯一出口。基础检查只通过它看游戏。
//
// 一行一个 JSON 请求，一行一个 JSON 回答，直到标准输入关闭。
//   {"op":"new","seed":1}                 开一局
//   {"op":"choices","state":"s0"}          现在能选什么
//   {"op":"choose","state":"s0","choice":"move:north"}   选一项
//   {"op":"rules"}                         有哪些规则
// 除回答以外不要往标准输出打印任何东西；调试信息写标准错误。

import { createInterface } from 'node:readline'
import { createGame } from './engine/game.mjs'

let game
try {
  game = await createGame()
} catch (error) {
  process.stderr.write(`引擎启动失败：${error?.stack ?? error}\n`)
  process.exit(1)
}

const answer = request => {
  try {
    return game.handle(request)
  } catch (error) {
    return { error: String(error?.message ?? error) }
  }
}

const input = createInterface({ input: process.stdin, crlfDelay: Infinity })
input.on('line', line => {
  const text = line.trim()
  if (!text) return
  let request
  try {
    request = JSON.parse(text)
  } catch {
    process.stdout.write(`${JSON.stringify({ error: '请求不是合法的 JSON' })}\n`)
    return
  }
  process.stdout.write(`${JSON.stringify(answer(request))}\n`)
})
