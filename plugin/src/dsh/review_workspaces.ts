/*
 * 复用世界根目录的工作区，注销旧版留下的空审读工作区。
 */
import type { Context } from '@deepseek-ai/cordis'
import { mkdir, realpath } from 'node:fs/promises'
import { isAbsolute, relative } from 'node:path'

function legacyReviewWorkspace(path: string, title: string): boolean {
  const round = /^review\/(r[1-9]\d*)(?:\/scratch|\/players\/(p\d+)\/scratch)?$/.exec(path)
  if (round) {
    if (path.endsWith('/scratch')) return title === `Gamebot 审读 ${round[2] ?? 'organizer'}`
    return title === `Gamebot 审查 ${round[1]}`
  }
  if (/^playtests\/pt-[1-9]\d*\/players\/[1-9]\d*(?:\/scratch)?$/.test(path)) return title === '成员试玩'
  if (/^member-disputes\/d[1-9]\d*\/[1-9]\d*\/scratch$/.test(path)) return title === '成员争执裁定'
  if (/^branch-reviews\/b[1-9]\d*\/[1-9]\d*\/(?:arbiter(?:-retry)?|disputes\/[a-f0-9]{24})\/scratch$/.test(path))
    return title === '支线裁定'
  const branch = /^branch-reviews\/(b[1-9]\d*)\/([1-9]\d*)\/scratch$/.exec(path)
  return branch ? title === `${branch[1]} · 第 ${branch[2]} 次试玩`
    : path === 'branch-reviews' && title === '支线试玩'
}

export async function cleanupLegacyReviewWorkspaces(ctx: Context, teamDir: string, workDir: string): Promise<void> {
  try {
    const team = await realpath(teamDir)
    const world = await realpath(workDir)
    const registry = ctx.workspaceRegistry
    const archived = new Set(registry.archivedSessionIds)
    for (const workspace of registry.list()) {
      const path = relative(team, workspace.path).replaceAll('\\', '/')
      if (!legacyReviewWorkspace(path, workspace.title)) continue
      const fromWorld = relative(world, workspace.path)
      if (!fromWorld || (!isAbsolute(fromWorld) && !/^\.\.(?:[/\\]|$)/.test(fromWorld))) continue
      if (workspace.sessionIds.some(id => !archived.has(id))) continue
      // A loaded session may belong to a previous plugin instance during hot reload.
      if (ctx.sessions.list().some(session => session.header.cwd && !relative(workspace.path, session.header.cwd))) continue
      try { await registry.delete(workspace.id) }
      catch (error) { ctx.logger.warn('gamebot: could not remove empty review workspace %s: %s', workspace.path, String(error)) }
    }
  } catch (error) {
    ctx.logger.warn('gamebot: could not scan old review workspaces: %s', String(error))
  }
}

// dsh persists and deduplicates native workspaces by canonical path across restarts.
export type WorldWorkspace = Awaited<ReturnType<Context['workspaceRegistry']['create']>>
const worldWorkspaces = new WeakMap<Context['workspaceRegistry'], Map<string, Promise<WorldWorkspace>>>()

export async function worldWorkspace(ctx: Context, path: string, title = 'gamebot 世界'): Promise<WorldWorkspace> {
  await mkdir(path, { recursive: true })
  const root = await realpath(path)
  const registry = ctx.workspaceRegistry
  let worlds = worldWorkspaces.get(registry)
  if (!worlds) worldWorkspaces.set(registry, worlds = new Map())
  let workspace = worlds.get(root)
  if (!workspace) {
    workspace = registry.create(root, title).catch(error => { worlds.delete(root); throw error })
    worlds.set(root, workspace)
  }
  return workspace
}
