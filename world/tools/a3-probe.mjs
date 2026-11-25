
import { createGame } from '../engine/game.mjs'
const game = await createGame()
const st = game.handle({ op: 'new', seed: 1 }).state
const j = JSON.parse(JSON.stringify(st))
console.log('type', Array.isArray(j), 'len', j.length)
console.log('0 keys', Object.keys(j[0]||{}))
console.log('1 keys', Object.keys(j[1]||{}))
console.log('1 sample', JSON.stringify(j[1]).slice(0,800))
