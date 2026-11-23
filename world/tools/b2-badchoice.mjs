import { createGame } from '../engine/game.mjs'
const game = await createGame()
const id = game.newGame(1)
const bad = game.handle({ op: 'choose', state: id, choice: '记数石' })
console.log(JSON.stringify({ text: bad.text, step: bad.step, error: bad.error }))
