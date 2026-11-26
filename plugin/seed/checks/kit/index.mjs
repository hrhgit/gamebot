/*
 * 给成员用的进程内检查工具，调用世界公开请求并读写便携路线。
 */
import { readFile, realpath, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import { pathToFileURL } from 'node:url'
import { readStart } from '../lib/starts.mjs'
import { gameApi } from './public.mjs'
import { choose, expand, openPosition, replayStart, routeActions, walk } from './routes.mjs'

export async function openGame(world = process.cwd()) {
  const root = await realpath(world)
  const { createApi } = await import(pathToFileURL(join(root, 'api.mjs')).href)
  if (typeof createApi !== 'function') throw new Error('根目录 api.mjs 须导出 createApi()，见 checks/README.md')
  const api = await createApi()
  const respond = typeof api === 'function' ? api : typeof api?.respond === 'function' ? api.respond.bind(api) : undefined
  if (typeof respond !== 'function') throw new Error('createApi() 须返回 respond(request) 函数或含该方法的对象')
  return gameApi(root, async request => JSON.parse(JSON.stringify(await respond(request))))
}

export { choose, expand, openPosition, walk }
export { branchMaterial, buildSituationGraph, matchesConditions } from './graph.mjs'

export const openRegistered = (api, id) => replayStart(api, id, readStart(api.root, id))

export async function saveRoute(file, seed, actions) {
  const route = { seed, actions: routeActions(actions) }
  await writeFile(file, JSON.stringify(route, null, 2) + '\n')
  return route
}

export async function replayRoute(api, file) {
  const route = JSON.parse(await readFile(file, 'utf8'))
  if (!Number.isInteger(route?.seed) || !Array.isArray(route.actions)) throw new Error('路线须包含 seed 和 actions')
  return replayStart(api, '保存的路线', route)
}
