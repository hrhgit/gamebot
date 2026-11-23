import { createGame } from '../engine/game.mjs'
const game = await createGame()
const out = game.handle({ op: 'new', seed: 1 })
console.log(String(out.text ?? '').split('\n').slice(0, 16).join('\n'))
