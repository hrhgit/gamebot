/*
 * 验证样板的等待事实可开启登船，守卫的敲钟事实也是条件。
 */
import assert from 'node:assert/strict'
import { openGame, openRegistered, walk } from './kit/index.mjs'
const api = await openGame()
const start = await openRegistered(api, 'ferry')
const run = await walk(api, start.position, ['ask', 'board'])
assert.equal(run.position.menu.position.ending.id, 'crossed')
console.log('渡口样板经共用检查工具走到收场')
