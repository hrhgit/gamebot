/*
 * 定义 dsh 插件配置，挂载队伍、审查服务和工具结果钩子，并清理旧审读工作区注册。
 */
import { PtcExecutor } from '@deepseek-ai/dsh-tool-executor-ptc'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-client-connection'
import { isAbsolute, join, resolve } from 'node:path'
import { existsSync, mkdirSync, realpathSync } from 'node:fs'
import { DEFAULT_TEAM_OPTIONS } from '../team/index.ts'
import { modelKey as routeKey } from '../team/pool.ts'
import { registerHttp } from './http.ts'
import { mountTeam } from './team_host.ts'
import type { MountedTeam } from './team_host.ts'
import { createReviewRunner } from '../review/runner.ts'
import { abortable, DEFAULT_REVIEW_OPTIONS } from '../review/types.ts'
import { sandboxedChecks } from './check_runner.ts'
import { checkReaderRunnerResult, probeReaderRunner, readerRunner } from './reader_runner.ts'
import type { ReviewRunner } from '../team/types.ts'
import { createReviewHost, grantReviewWorkspace } from './review_host.ts'
import { cleanupLegacyReviewWorkspaces } from './review_workspaces.ts'
import { copyReplayToolResults } from './session_tools.ts'

export const name = 'dsh-gamebot-growth'
export const inject = ['webServer', 'connection', 'llm', 'agents', 'sessions', 'sessionController', 'workspaceRegistry', 'tools', 'systemPrompt', 'ptcRuntime', 'workingDirectory', 'sandboxPolicy']

export type Config = Schemastery.TypeT<typeof Config>

const modelKey = z.union([z.const('glm'), z.const('hy4')])
const reviewModel = () => z.object({ provider: z.string().required(), model: z.string().required(), effort: z.string() })

export const Config = z.object({
  workDir: z.string().default('').description('队伍共用的工作目录的绝对路径；留空则用项目下的 world'),
  agentProvider: z.string().default('').description('agentPool 留空时，初始模型所在的 provider；留空则用 provider'),
  agentModel: z.string().default('opencode-go/deepseek-v4.1-flash').description('agentPool 留空时用的初始模型；留空则用 glmModel'),
  agentEffort: z.string().default('').description('队伍成员的思考强度；留空则用 reasoningEffort'),
  agentPool: z.array(z.object({
    provider: z.string().required(), model: z.string().required(), effort: z.string(), enabled: z.boolean(),
  })).default([]).description('models.json 尚未建立时使用的初始模型池；运行中在队伍面板或 models.json 里编辑'),
  digestModel: modelKey.default('hy4').description('维护成员工作摘要用哪个模型'),
  fallbackRestMinutes: z.number().default(30).description('额度用完的模型隔多少分钟再试一次'),
  permission: z.string().default('workspace-write').description('队伍成员的权限档：workspace-write 只能写工作目录'),
  hiddenTools: z.array(z.string()).default(['ask_user_question', 'plugin_manager', 'working_directory', 'schedule_create', 'schedule_edit', 'schedule_list', 'schedule_view']).description('不给队伍成员的 dsh 工具：要等人回答的，和会改到工作目录之外的'),
  initialAgents: z.number().default(DEFAULT_TEAM_OPTIONS.initialAgents).description('队伍第一次启动时的成员数'),
  waitMaxMinutes: z.number().default(DEFAULT_TEAM_OPTIONS.waitMaxMinutes).description('成员用 team_wait 等别人回话时最多等多少分钟'),
  maxRules: z.natural().default(DEFAULT_TEAM_OPTIONS.maxRules).description('有效规则达到多少条时停止队伍，种子示例不计；0 表示不限'),
  reviewParallel: z.natural().min(1).default(DEFAULT_REVIEW_OPTIONS.reviewParallel).description('同时运行的试玩会话上限'),
  reviewMaxPlayers: z.natural().default(DEFAULT_REVIEW_OPTIONS.reviewMaxPlayers).description('一轮累计派发的试玩会话上限，0 为不限'),
  reviewMaxHours: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewMaxHours).description('一轮试玩的时间上限，单位为小时，0 为不限'),
  reviewStopSeconds: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewStopSeconds).description('等待审查会话停止的秒数上限'),
  cleanupReviewWorkspaces: z.boolean().default(true).description('验收和试玩结束后清理世界副本及临时目录，关闭可保留排查'),
  maintainer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewOrganizer).description('共用逻辑维护者的独立模型'),
  reviewOrganizer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewOrganizer).description('试玩整理会话的模型'),
  reviewPlayer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewPlayer).description('试玩者的模型'),
  maxAwake: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.maxAwake).description('普通成员和支线试玩的合计名额，至少按 2 算，留一个给支线验收'),
  maxPlaytestPlayers: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.maxPlaytestPlayers).description('一次成员试玩最多派出几位玩家'),
  playtestParallel: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.playtestParallel).description('全队进行中的试玩玩家数上限'),
  playtestMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.playtestMinutes).description('每位玩家的试玩时限，单位为分钟'),
  playtestPerHour: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.playtestPerHour).description('每位成员每小时最多发起几次试玩'),
  compactIdleMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.compactIdleMinutes).description('成员连续空闲多少分钟后自动压缩上下文，0 关闭'),
  compactMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.compactMinutes).description('每次自动压缩上下文的时限，单位为分钟'),
  branchReviewMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.branchReviewMinutes).description('每次临时支线审查的超时分钟数'),
  newcomerIdleWakes: z.natural().min(1).default(3).description('成员连续几次程序唤醒没有新产出后休眠'),
  recruitAfterSleep: z.boolean().default(true).description('成员因连续无产出休眠后是否自动补人'),
  newcomersPerTrigger: z.natural().min(1).default(1).description('每次补入的新人数量，受名额限制'),
  newcomerStallMinutes: z.number().min(0).default(20).description('全队多久没有新产出会补入新人，0 关闭'),
  newcomerCooldownMinutes: z.number().min(0).default(5).description('两次自动补人最短间隔（分钟）'),
  maxTeamAuthors: z.natural().default(50).description('累计普通成员上限，0 为不限'),
  memberDisputeMinutes: z.number().min(1).default(15).description('改动提议等待回应的分钟数'),
  precedentLimit: z.natural().default(30).description('现行判例超过此数时请裁定者顺带整理'),
  branchReviewer: z.union([z.object({
    provider: z.string().required(), model: z.string().required(), effort: z.string(),
  }), z.const(null)]).description('临时支线审查用的模型，留空则使用成员模型池'),
  maxHours: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.maxHours).description('一次运行最多多少小时，从启动算起，中途重启程序也接着算；0 表示不限'),
  stallMinutes: z.natural().default(DEFAULT_TEAM_OPTIONS.stallMinutes).description('工作目录连续多少分钟没有任何文件变化就停止队伍；0 表示不按这个停'),
  nudgeIdleMembers: z.boolean().default(DEFAULT_TEAM_OPTIONS.nudgeIdleMembers ?? true).description('是否定时叫起刚完成一轮的空闲成员。点名与验收反馈仍可叫起成员'),
  nudgeSeconds: z.number().default(DEFAULT_TEAM_OPTIONS.nudgeSeconds).description('成员停下后隔多少秒再叫起它'),
  nudgeMaxSeconds: z.number().default(DEFAULT_TEAM_OPTIONS.nudgeMaxSeconds).description('成员连续空转时，叫起的间隔逐次加倍，最长到多少秒'),
  digestChars: z.number().default(DEFAULT_TEAM_OPTIONS.digestChars).description('成员未进摘要的活动记录超过多少字就压进摘要'),
  provider: z.string().default('magpie').description('成员种子模型和辅助模型的默认服务商'),
  glmModel: z.string().default('opencode-go/glm-5.3').description('摘要用 GLM 时的模型名，也是成员种子模型的备选'),
  hy4Model: z.string().default('opencode-go/hy4-flash-free').description('默认玩家反应模型，也是摘要的默认模型'),
  reasoningEffort: z.string().default('high').description('成员和辅助模型的默认思考强度'),
  autoStart: z.boolean().default(false).description('dsh 启动后自动启动队伍'),
  callTimeoutMs: z.number().default(600_000).description('单次模型调用的超时（毫秒）'),
  maxTokens: z.number().default(0).description('单次调用的输出上限；0 表示用 provider 的默认值'),
})

export async function apply(ctx: Context, config: Config): Promise<void> {
  const base = resolve(import.meta.dirname, import.meta.url.endsWith('.ts') ? '../../..' : '../..')
  const configuredWorld = config.workDir || join(base, 'world')
  if (!isAbsolute(configuredWorld)) throw new Error('gamebot workDir must be an absolute path')
  mkdirSync(configuredWorld, { recursive: true })
  const workDir = realpathSync(configuredWorld)
  const teamDir = join(workDir, '.team')
  mkdirSync(teamDir, { recursive: true })
  if (realpathSync(teamDir) !== teamDir) throw new Error('gamebot .team must be a directory inside workDir')
  const agentEffort = config.agentEffort || config.reasoningEffort
  const agentPool = config.agentPool.length ? config.agentPool : [{
    provider: config.agentProvider || config.provider, model: config.agentModel || config.glmModel, effort: agentEffort,
  }]
  const reviewOptions = {
    cleanupReviewWorkspaces: config.cleanupReviewWorkspaces,
    reviewParallel: config.reviewParallel, reviewMaxPlayers: config.reviewMaxPlayers, reviewMaxHours: config.reviewMaxHours,
    reviewStopSeconds: config.reviewStopSeconds,
    reviewOrganizer: config.reviewOrganizer, reviewPlayer: config.reviewPlayer,
  }
  const check = sandboxedChecks(ctx)
  const runSandbox = sandboxedChecks(ctx, [], { outputLimit: 256 * 1024 })
  const run: typeof runSandbox = async (...args) => checkReaderRunnerResult(await runSandbox(...args))
  copyReplayToolResults(ctx)
  const executor = new PtcExecutor(ctx)
  const runReview = createReviewRunner(() => {
    const { reviewOrganizer, reviewPlayer } = mounted.roleModels.read().models
    return { ...reviewOptions, reviewOrganizer, reviewPlayer }
  }, {
    host: createReviewHost(ctx, reviewOptions, agentPool, config.fallbackRestMinutes * 60_000, teamDir, workDir, executor),
    prepareWorkspace: grantReviewWorkspace,
    check, run,
    privateLabels: async pinned => {
      const roles = mounted.roleModels.read().models
      const allRoutes = [...agentPool, pinned.reviewOrganizer, pinned.reviewPlayer,
        { provider: config.provider, model: config.glmModel }, { provider: config.provider, model: config.hy4Model },
        ...(config.branchReviewer ? [config.branchReviewer] : []),
        ...Object.values(roles).filter(route => route !== null),
        ...((await mounted.readModels().catch(() => undefined))?.models ?? [])]
      const routes = [...new Map(allRoutes.map(route => [routeKey(route), route])).values()]
      const providers = new Set([config.provider, config.agentProvider, ...routes.map(route => route.provider)])
      const names = await Promise.allSettled(routes.map(route => {
        const deadline = AbortSignal.timeout(10_000)
        return abortable(ctx.llm.resolveModelInfo(route.provider, route.model, deadline), deadline)
      }))
      return [...providers, config.agentModel, ...routes.map(route => route.model),
        ...ctx.llm.listProviders().filter(item => providers.has(item.id)).map(item => item.name),
        ...names.flatMap(result => result.status === 'fulfilled' ? [result.value.name] : [])]
    },
  })
  const probe = probeReaderRunner(ctx, workDir)
  const review: ReviewRunner = request => readerRunner(ctx).run(request.signal, probe, () => runReview(request))
  const mounted: MountedTeam = await mountTeam(ctx, {
    executor,
    provider: config.provider, agentPool, agentEffort,
    digestModel: config.digestModel === 'glm' ? config.glmModel : config.hy4Model, playerModel: config.hy4Model, toolEffort: config.reasoningEffort,
    fallbackRestMs: config.fallbackRestMinutes * 60_000,
    permission: config.permission, hiddenTools: config.hiddenTools, workspaceTitle: 'gamebot 世界', callTimeoutMs: config.callTimeoutMs, maxTokens: config.maxTokens,
  }, {
    dir: teamDir, workDir, initialAgents: config.initialAgents, waitMaxMinutes: config.waitMaxMinutes,
    maxRules: config.maxRules, maxHours: config.maxHours, stallMinutes: config.stallMinutes,
    nudgeIdleMembers: config.nudgeIdleMembers, nudgeSeconds: config.nudgeSeconds, nudgeMaxSeconds: config.nudgeMaxSeconds, digestChars: config.digestChars,
    keepLines: DEFAULT_TEAM_OPTIONS.keepLines, maxSamples: DEFAULT_TEAM_OPTIONS.maxSamples,
    maintainer: config.maintainer,
    maxAwake: config.maxAwake, branchReviewMinutes: config.branchReviewMinutes, branchReviewer: config.branchReviewer ?? undefined,
    newcomerIdleWakes: config.newcomerIdleWakes, newcomersPerTrigger: config.newcomersPerTrigger,
    recruitAfterSleep: config.recruitAfterSleep,
    newcomerStallMinutes: config.newcomerStallMinutes, memberDisputeMinutes: config.memberDisputeMinutes, precedentLimit: config.precedentLimit,
    newcomerCooldownMinutes: config.newcomerCooldownMinutes, maxTeamAuthors: config.maxTeamAuthors,
    maxPlaytestPlayers: config.maxPlaytestPlayers, playtestParallel: config.playtestParallel,
    playtestMinutes: config.playtestMinutes, playtestPerHour: config.playtestPerHour,
    compactIdleMinutes: config.compactIdleMinutes, compactMinutes: config.compactMinutes,
    ...reviewOptions,
  }, review)
  const legacyTeam = Reflect.get(config, 'teamDir') as unknown
  for (const oldDir of new Set([join(base, 'team'), ...(typeof legacyTeam === 'string' && isAbsolute(legacyTeam) ? [legacyTeam] : [])]))
    if (existsSync(oldDir)) await cleanupLegacyReviewWorkspaces(ctx, oldDir, workDir)
  ctx.effect(() => registerHttp(ctx.webServer, request => ctx.connection.requestRejection(request), mounted), 'gamebot: authenticated API')
  const { team } = mounted
  ctx.logger.info('gamebot team ready: %s members, working in %s', team.status().members.length, team.options.workDir)
  if (config.autoStart || team.shouldResume) {
    void team.start()
    ctx.logger.info('gamebot team: started automatically')
  }
}
