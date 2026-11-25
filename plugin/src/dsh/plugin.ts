import { PtcExecutor } from '@deepseek-ai/dsh-tool-executor-ptc'
import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-client-connection'
import { isAbsolute, join, resolve } from 'node:path'
import { mkdirSync } from 'node:fs'
import { DEFAULT_TEAM_OPTIONS } from '../team/index.ts'
import { modelKey as routeKey } from '../team/pool.ts'
import { registerHttp } from './http.ts'
import { mountTeam } from './team_host.ts'
import type { MountedTeam } from './team_host.ts'
import { createReviewRunner } from '../review/runner.ts'
import { abortable, DEFAULT_REVIEW_OPTIONS } from '../review/types.ts'
import { sandboxedChecks } from './check_runner.ts'
import { createReviewHost, grantReviewWorkspace } from './review_host.ts'

export const name = 'dsh-gamebot-growth'
export const inject = ['webServer', 'connection', 'llm', 'agents', 'sessions', 'sessionController', 'workspaceRegistry', 'tools', 'systemPrompt', 'ptcRuntime', 'workingDirectory', 'sandboxPolicy']

export type Config = Schemastery.TypeT<typeof Config>

const modelKey = z.union([z.const('glm'), z.const('hy4')])
const reviewModel = () => z.object({ provider: z.string().required(), model: z.string().required(), effort: z.string() })

export const Config = z.object({
  workDir: z.string().default('').description('队伍共用的工作目录的绝对路径；留空则用项目下的 world'),
  teamDir: z.string().default('').description('队伍自身状态（成员、摘要、通讯记录）的目录；留空则用项目下的 team'),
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
  lightEveryRules: z.natural().default(DEFAULT_TEAM_OPTIONS.lightEveryRules).description('有效规则每多出这么多条，提醒成员对照一次 LIGHT；0 表示不提醒'),
  reviewEveryRules: z.natural().default(DEFAULT_TEAM_OPTIONS.reviewEveryRules).description('从上一轮交回算起，触发审查所需的有效规则增量，0 表示关闭'),
  reviewSettleMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.reviewSettleMinutes).description('审查前最多收尾多久，单位为分钟'),
  reviewCommit: z.boolean().default(DEFAULT_TEAM_OPTIONS.reviewCommit).description('每轮复制审查快照前提交工作目录的改动'),
  reviewParallel: z.natural().min(1).default(DEFAULT_REVIEW_OPTIONS.reviewParallel).description('同时运行的试玩会话上限'),
  reviewMaxPlayers: z.natural().default(DEFAULT_REVIEW_OPTIONS.reviewMaxPlayers).description('一轮累计派发的试玩会话上限，0 为不限'),
  reviewMaxHours: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewMaxHours).description('一轮试玩的时间上限，单位为小时，0 为不限'),
  reviewRouteBatchSize: z.natural().min(1).default(DEFAULT_REVIEW_OPTIONS.reviewRouteBatchSize).description('每完成多少条试玩路线通知一次修复者'),
  reviewFixMinutes: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewFixMinutes).description('修复及补交的累计分钟上限，0 为不限'),
  reviewGateRetries: z.natural().default(DEFAULT_REVIEW_OPTIONS.reviewGateRetries).description('关口发现问题后最多退回重做的次数'),
  reviewStopSeconds: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewStopSeconds).description('等待审查会话停止的秒数上限'),
  reviewFixer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewFixer).description('修复者的模型'),
  reviewPlayer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewPlayer).description('试玩者的模型'),
  maxAwake: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.maxAwake).description('普通成员、醒着的分身和临时审查的合计上限'),
  maxPlaytestPlayers: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.maxPlaytestPlayers).description('一次成员试玩最多派出几位玩家'),
  playtestParallel: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.playtestParallel).description('全队进行中的试玩玩家数上限'),
  playtestMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.playtestMinutes).description('每位玩家的试玩时限，单位为分钟'),
  playtestPerHour: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.playtestPerHour).description('每位成员每小时最多发起几次试玩'),
  compactOnReview: z.boolean().default(DEFAULT_TEAM_OPTIONS.compactOnReview).description('交给审查时自动压缩主成员的上下文'),
  compactOnRest: z.boolean().default(DEFAULT_TEAM_OPTIONS.compactOnRest).description('分身通过支线审查后自动压缩上下文'),
  compactIdleMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.compactIdleMinutes).description('成员连续空闲多少分钟后自动压缩上下文，0 关闭'),
  compactMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.compactMinutes).description('每次自动压缩上下文的时限，单位为分钟'),
  branchReviewMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.branchReviewMinutes).description('每次临时支线审查的超时分钟数'),
  branchReviewer: z.union([z.object({
    provider: z.string().required(), model: z.string().required(), effort: z.string(),
  }), z.const(null)]).description('临时支线审查用的模型，留空则使用成员模型池'),
  maxHours: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.maxHours).description('一次运行最多多少小时，从启动算起，中途重启程序也接着算；0 表示不限'),
  stallMinutes: z.natural().default(DEFAULT_TEAM_OPTIONS.stallMinutes).description('工作目录连续多少分钟没有任何文件变化就停止队伍；0 表示不按这个停'),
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
  const workDir = config.workDir || join(base, 'world')
  const teamDir = config.teamDir || join(base, 'team')
  if (!isAbsolute(workDir) || !isAbsolute(teamDir)) throw new Error('gamebot workDir and teamDir must be absolute paths')
  mkdirSync(workDir, { recursive: true })
  const agentEffort = config.agentEffort || config.reasoningEffort
  const agentPool = config.agentPool.length ? config.agentPool : [{
    provider: config.agentProvider || config.provider, model: config.agentModel || config.glmModel, effort: agentEffort,
  }]
  const reviewOptions = {
    reviewParallel: config.reviewParallel, reviewMaxPlayers: config.reviewMaxPlayers, reviewMaxHours: config.reviewMaxHours,
    reviewFixMinutes: config.reviewFixMinutes, reviewStopSeconds: config.reviewStopSeconds,
    reviewGateRetries: config.reviewGateRetries, reviewRouteBatchSize: config.reviewRouteBatchSize,
    reviewFixer: config.reviewFixer, reviewPlayer: config.reviewPlayer,
  }
  const check = sandboxedChecks(ctx)
  const run = sandboxedChecks(ctx, [], { outputLimit: 256 * 1024 })
  const executor = new PtcExecutor(ctx)
  const review = createReviewRunner(() => {
    const { reviewFixer, reviewPlayer } = mounted.roleModels.read().models
    return { ...reviewOptions, reviewFixer, reviewPlayer }
  }, {
    host: createReviewHost(ctx, reviewOptions, agentPool, config.fallbackRestMinutes * 60_000, teamDir, config.hiddenTools, executor),
    prepareWorkspace: grantReviewWorkspace,
    check, run,
    selftest: (args, cwd, reports, signal) =>
      sandboxedChecks(ctx, [], { workspaceRoot: reports, outputLimit: 256 * 1024 })(args, cwd, 60_000, signal, false),
    privateLabels: async pinned => {
      const roles = mounted.roleModels.read().models
      const allRoutes = [...agentPool, pinned.reviewFixer, pinned.reviewPlayer,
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
  const mounted: MountedTeam = await mountTeam(ctx, {
    executor,
    provider: config.provider, agentPool, agentEffort,
    digestModel: config.digestModel === 'glm' ? config.glmModel : config.hy4Model, playerModel: config.hy4Model, toolEffort: config.reasoningEffort,
    fallbackRestMs: config.fallbackRestMinutes * 60_000,
    permission: config.permission, hiddenTools: config.hiddenTools, workspaceTitle: 'gamebot 世界', callTimeoutMs: config.callTimeoutMs, maxTokens: config.maxTokens,
  }, {
    dir: teamDir, workDir, initialAgents: config.initialAgents, waitMaxMinutes: config.waitMaxMinutes,
    maxRules: config.maxRules, lightEveryRules: config.lightEveryRules, maxHours: config.maxHours, stallMinutes: config.stallMinutes,
    nudgeSeconds: config.nudgeSeconds, nudgeMaxSeconds: config.nudgeMaxSeconds, digestChars: config.digestChars,
    keepLines: DEFAULT_TEAM_OPTIONS.keepLines, maxSamples: DEFAULT_TEAM_OPTIONS.maxSamples,
    reviewEveryRules: config.reviewEveryRules, reviewSettleMinutes: config.reviewSettleMinutes,
    reviewCommit: config.reviewCommit,
    maxAwake: config.maxAwake, branchReviewMinutes: config.branchReviewMinutes, branchReviewer: config.branchReviewer ?? undefined,
    maxPlaytestPlayers: config.maxPlaytestPlayers, playtestParallel: config.playtestParallel,
    playtestMinutes: config.playtestMinutes, playtestPerHour: config.playtestPerHour,
    compactOnReview: config.compactOnReview, compactOnRest: config.compactOnRest,
    compactIdleMinutes: config.compactIdleMinutes, compactMinutes: config.compactMinutes,
    ...reviewOptions,
  }, review)
  ctx.effect(() => registerHttp(ctx.webServer, request => ctx.connection.requestRejection(request), mounted), 'gamebot: authenticated API')
  const { team } = mounted
  ctx.logger.info('gamebot team ready: %s members, working in %s', team.status().members.length, team.options.workDir)
  if ((config.autoStart || team.shouldResume) && team.status().reason !== '合并出错，等待主人处理') {
    void team.start()
    ctx.logger.info('gamebot team: started automatically')
  }
}
