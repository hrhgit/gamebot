/*
 * 持久化和校验角色专用模型。
 */
import { readFileSync } from 'node:fs'
import { writeJSON } from '../review/files.ts'
import { isRoute, type ModelRoute, type PoolModel } from './pool.ts'

export const ROLE_MODEL_KEYS = ['reviewPlayer', 'reviewOrganizer', 'maintainer', 'branchReviewer', 'branchArbiter', 'memberPlaytest', 'digest', 'playerReaction'] as const
export type RoleModelKey = typeof ROLE_MODEL_KEYS[number]
type RoleModels = Record<Exclude<RoleModelKey, 'branchReviewer'>, PoolModel> & { branchReviewer: PoolModel | null }
type Overrides = Partial<RoleModels>
export interface RoleModelSettings {
  models: RoleModels
  overridden: RoleModelKey[]
}

const record = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value)
const isRole = (name: unknown): name is RoleModelKey => ROLE_MODEL_KEYS.some(key => key === name)

function parseRoute(role: RoleModelKey, value: unknown): PoolModel | null {
  if (role === 'branchReviewer' && value === null) return null
  if (!record(value) || !isRoute(value) || typeof value.effort !== 'string') throw new Error('请填写服务商和模型')
  // An empty effort tells dsh to use the adapter default, even when the profile sets a different effort.
  return { provider: value.provider.trim(), model: value.model.trim(), effort: value.effort.trim() }
}

export function openRoleModels(path: string, defaults: RoleModels, resolve: (route: ModelRoute) => Promise<readonly string[]>, note: (text: string) => void) {
  let overrides: Overrides = {}
  try {
    const data: unknown = JSON.parse(readFileSync(path, 'utf8').replace(/^\uFEFF/, ''))
    if (!record(data)) throw new Error('角色模型配置格式无效')
    const loaded: Overrides = {}
    for (const [key, value] of Object.entries(data)) {
      if (key === 'reviewFixer') continue
      if (!isRole(key)) throw new Error(`未知角色 ${key}`)
      const model = parseRoute(key, value)
      if (model) loaded[key] = model
      else loaded.branchReviewer = null
    }
    overrides = loaded
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') note(`Could not read role_models.json: ${String(error)}`)
  }

  const read = (): RoleModelSettings => ({
    models: { ...defaults, memberPlaytest: overrides.reviewPlayer ?? defaults.memberPlaytest, ...overrides },
    overridden: ROLE_MODEL_KEYS.filter(key => Object.hasOwn(overrides, key)),
  })

  return {
    read,
    async replace(input: unknown): Promise<RoleModelSettings> {
      if (!record(input) || !isRole(input.role)) throw new Error('请选择角色')
      const { role } = input
      const model = input.reset === true ? undefined : parseRoute(role, input.model)
      if (model) {
        const efforts = await resolve(model)
        if (model.effort && !efforts.includes(model.effort)) throw new Error(`该模型不支持思考强度 ${model.effort}`)
      }
      // Merge after the lookup so simultaneous saves for different roles keep both updates.
      const next = { ...overrides }
      if (model === undefined) delete next[role]
      else if (model) next[role] = model
      else next.branchReviewer = null
      writeJSON(path, next)
      overrides = next
      return read()
    },
  }
}
