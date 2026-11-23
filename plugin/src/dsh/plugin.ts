import type { Context } from '@deepseek-ai/cordis'
import z from '@deepseek-ai/schemastery'
import type {} from '@deepseek-ai/dsh-host-webserver'
import type {} from '@deepseek-ai/dsh-client-connection'
import { BlockAssembler, ReasoningEffortId, createUserMessage } from '@deepseek-ai/dsh-llm'
import { dirname, isAbsolute, join } from 'node:path'
import { mkdirSync } from 'node:fs'
import { DEFAULT_OPTIONS, Scheduler } from '../core/scheduler.ts'
import type { ModelCall, RoleName } from '../core/types.ts'
import { DEFAULT_TEAM_OPTIONS } from '../team/index.ts'
import { registerHttp } from './http.ts'
import { mountTeam } from './team_host.ts'
import type { MountedTeam } from './team_host.ts'
import { createReviewRunner } from '../review/runner.ts'
import { abortable, DEFAULT_REVIEW_OPTIONS } from '../review/types.ts'
import { sandboxedChecks } from './check_runner.ts'
import { createReviewHost, grantReviewWorkspace } from './review_host.ts'

export const name = 'dsh-gamebot-growth'
export const inject = ['webServer', 'connection', 'llm', 'agents', 'sessions', 'sessionController', 'workspaceRegistry', 'tools', 'systemPrompt']

export type Config = Schemastery.TypeT<typeof Config>

const modelKey = z.union([z.const('glm'), z.const('hy4')])
const reviewModel = () => z.object({ provider: z.string().required(), model: z.string().required(), effort: z.string() })

export const Config = z.object({
  mode: z.union([z.const('team'), z.const('pipeline')]).default('team').description('team：几个对等的智能体自由协作；pipeline：早先那条固定分工的流水线'),
  workDir: z.string().default('').description('队伍共用的工作目录的绝对路径；留空则用仓库目录旁边的 world'),
  teamDir: z.string().default('').description('队伍自身状态（成员、摘要、通讯记录）的目录；留空则用仓库目录旁边的 team'),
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
  maxSteps: z.number().default(DEFAULT_TEAM_OPTIONS.maxSteps).description('每次启动后全队最多走多少步模型调用；0 表示不限'),
  checkEverySteps: z.natural().default(DEFAULT_TEAM_OPTIONS.checkEverySteps).description('全队每走多少步就查看工作目录是否有变化，有变化时运行检查；0 表示关闭按步检查'),
  maxRules: z.natural().default(DEFAULT_TEAM_OPTIONS.maxRules).description('有效规则达到多少条时停止队伍，种子示例不计；0 表示不限'),
  lightEveryRules: z.natural().default(DEFAULT_TEAM_OPTIONS.lightEveryRules).description('有效规则每多出这么多条，提醒成员对照一次 LIGHT；0 表示不提醒'),
  reviewEverySteps: z.natural().default(DEFAULT_TEAM_OPTIONS.reviewEverySteps).description('从上一轮交回算起，触发审查所需的全队步数，0 表示关闭'),
  reviewEveryRules: z.natural().default(DEFAULT_TEAM_OPTIONS.reviewEveryRules).description('从上一轮交回算起，触发审查所需的有效规则增量，0 表示关闭'),
  reviewSettleMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.reviewSettleMinutes).description('审查前最多收尾多久，单位为分钟'),
  reviewCommit: z.boolean().default(DEFAULT_TEAM_OPTIONS.reviewCommit).description('每轮复制审查快照前提交工作目录的改动'),
  reviewParallel: z.natural().min(1).default(DEFAULT_REVIEW_OPTIONS.reviewParallel).description('同时运行的试玩会话上限'),
  reviewMaxPlayers: z.natural().min(1).default(DEFAULT_REVIEW_OPTIONS.reviewMaxPlayers).description('一轮累计派发的试玩会话上限'),
  reviewMaxHours: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewMaxHours).description('一轮试玩的时间上限，单位为小时'),
  reviewFixMinutes: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewFixMinutes).description('修复及补交的累计分钟上限'),
  reviewGateRetries: z.natural().default(DEFAULT_REVIEW_OPTIONS.reviewGateRetries).description('关口发现问题后最多退回重做的次数'),
  reviewStopSeconds: z.number().min(0).default(DEFAULT_REVIEW_OPTIONS.reviewStopSeconds).description('等待审查会话停止的秒数上限'),
  reviewPlayerBudget: z.natural().min(1).default(DEFAULT_REVIEW_OPTIONS.reviewPlayerBudget).description('一个试玩会话的互动预算'),
  reviewFixer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewFixer).description('修复者的模型'),
  reviewPlayer: reviewModel().default(DEFAULT_REVIEW_OPTIONS.reviewPlayer).description('试玩者的模型'),
  maxAwake: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.maxAwake).description('普通成员、醒着的分身和临时审查的合计上限'),
  maxPlaytestPlayers: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.maxPlaytestPlayers).description('一次成员试玩最多派出几位玩家'),
  playtestParallel: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.playtestParallel).description('全队进行中的试玩玩家数上限'),
  playtestMinutes: z.number().min(0).default(DEFAULT_TEAM_OPTIONS.playtestMinutes).description('每位玩家的试玩时限，单位为分钟'),
  playtestPerHour: z.natural().min(1).default(DEFAULT_TEAM_OPTIONS.playtestPerHour).description('每位成员每小时最多发起几次试玩'),
  compactOnReview: z.boolean().default(DEFAULT_TEAM_OPTIONS.compactOnReview).description('交给审查时自动压缩主成员的上下文'),
  compactOnRest: z.boolean().default(DEFAULT_TEAM_OPTIONS.compactOnRest).description('分身通过支线审查后自动压缩上下文'),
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
  repoDir: z.string().required().description('仓库目录的绝对路径：语法、判例、每批的工作条目和调用记录都存在这里'),
  poolPath: z.string().required().description('原料池文件的绝对路径（LIGHT 对话，每行一段，由 tools/export_light_pool.py 导出）'),
  provider: z.string().default('magpie').description('两个模型所在的 provider'),
  glmModel: z.string().default('opencode-go/glm-5.3').description('GLM 的模型名：裁决组、提案者、管理员使用'),
  hy4Model: z.string().default('opencode-go/hy4-flash-free').description('HY4 的模型名：标注员、出题者、预期者、检验员使用'),
  reasoningEffort: z.string().default('high').description('两个模型的思考强度'),
  checkerModel: modelKey.default('glm').description('核对员用哪个模型'),
  autoStart: z.boolean().default(false).description('dsh 启动后自动开始：队伍开工，或流水线开始跑批'),
  maxBatches: z.number().default(0).description('每次启动最多跑几批；0 表示一直跑到手动停止或原料用完'),
  episodesPerBatch: z.number().default(DEFAULT_OPTIONS.episodesPerBatch).description('每批取几段没见过的对话'),
  concurrency: z.number().default(DEFAULT_OPTIONS.concurrency).description('同时进行的模型调用数'),
  questionsPerCall: z.number().default(DEFAULT_OPTIONS.questionsPerCall).description('核对员和裁决席每次调用回答几个问题'),
  proposalsPerBatch: z.number().default(DEFAULT_OPTIONS.proposalsPerBatch).description('每批最多写几个补丁（语法补丁和规则补丁合计，按两边待办的多少自动分配）'),
  stepsPerEpisode: z.number().default(DEFAULT_OPTIONS.stepsPerEpisode).description('每段对话取几步作为规则题目'),
  imaginedPerBatch: z.number().default(DEFAULT_OPTIONS.imaginedPerBatch).description('每批由出题者设想几个新场景'),
  adoptThreshold: z.number().default(DEFAULT_OPTIONS.adoptThreshold).description('补丁通过所需：缺口轮次重新标注后用到新条目的比例'),
  upholdThreshold: z.number().default(DEFAULT_OPTIONS.upholdThreshold).description('补丁通过所需：核对员认可新写法的比例'),
  managerEvery: z.number().default(DEFAULT_OPTIONS.managerEvery).description('每隔几批让管理员整理语法并重裁旧判例'),
  callTimeoutMs: z.number().default(600_000).description('单次模型调用的超时（毫秒）'),
  retries: z.number().default(DEFAULT_OPTIONS.retries).description('模型调用失败后的重试次数'),
  maxTokens: z.number().default(0).description('单次调用的输出上限；0 表示用 provider 的默认值'),
})

const ROLE_MODEL: Record<Exclude<RoleName, 'checker'>, 'glm' | 'hy4'> = { annotator: 'hy4', arbiter: 'glm', proposer: 'glm', manager: 'glm', poser: 'hy4', predictor: 'hy4', tester: 'hy4' }

export async function apply(ctx: Context, config: Config): Promise<void> {
  if (!isAbsolute(config.repoDir)) throw new Error('gamebot repoDir must be an absolute path')
  if (!isAbsolute(config.poolPath)) throw new Error('gamebot poolPath must be an absolute path')
  const effort = ReasoningEffortId(config.reasoningEffort)

  /** One call is one fresh conversation: a system text, one user message, no tools, no history. */
  async function callModel(call: ModelCall, signal: AbortSignal): Promise<string> {
    const which = call.role === 'checker' ? config.checkerModel : ROLE_MODEL[call.role]
    const timeout = AbortSignal.timeout(config.callTimeoutMs)
    const assembler = new BlockAssembler()
    const messages = [createUserMessage({ content: [{ type: 'text', text: call.prompt }], source: { kind: 'user' } })]
    for await (const chunk of ctx.llm.stream({
      provider: config.provider, model: which === 'glm' ? config.glmModel : config.hy4Model, reasoningEffort: effort,
      messages, system: call.system, signal: AbortSignal.any([signal, timeout]),
      ...(config.maxTokens > 0 ? { maxTokens: config.maxTokens } : {}),
    })) assembler.push(chunk)
    const finish = assembler.finish as { kind: string; failure?: { message?: string; code?: string } }
    if (finish.kind === 'error' || finish.kind === 'aborted') {
      if (timeout.aborted && !signal.aborted) throw new Error(`the call took longer than ${config.callTimeoutMs} ms`)
      throw new Error(finish.failure?.message ? `${finish.failure.code ?? 'error'}: ${finish.failure.message}` : `the call ended with "${finish.kind}"`)
    }
    const text = assembler.blocks().filter(block => block.type === 'text').map(block => (block as { text: string }).text).join('')
    if (finish.kind === 'max-tokens') throw new Error('the reply was cut off at the output limit')
    return text
  }

  const scheduler = new Scheduler({
    repoDir: config.repoDir, poolPath: config.poolPath, episodesPerBatch: config.episodesPerBatch, maxBatches: config.maxBatches,
    concurrency: config.concurrency, questionsPerCall: config.questionsPerCall, proposalsPerBatch: config.proposalsPerBatch,
    stepsPerEpisode: config.stepsPerEpisode, imaginedPerBatch: config.imaginedPerBatch,
    adoptThreshold: config.adoptThreshold, upholdThreshold: config.upholdThreshold, managerEvery: config.managerEvery,
    plantedPerBatch: DEFAULT_OPTIONS.plantedPerBatch, retries: config.retries,
  }, callModel)
  let mounted: MountedTeam | undefined
  if (config.mode === 'team') {
    const base = dirname(config.repoDir)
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
      reviewGateRetries: config.reviewGateRetries,
      reviewPlayerBudget: config.reviewPlayerBudget, reviewFixer: config.reviewFixer, reviewPlayer: config.reviewPlayer,
    }
    const check = sandboxedChecks(ctx)
    const run = sandboxedChecks(ctx, [], { outputLimit: 256 * 1024 })
    const review = createReviewRunner(reviewOptions, {
      host: createReviewHost(ctx, reviewOptions, agentPool, config.fallbackRestMinutes * 60_000, teamDir, config.hiddenTools),
      prepareWorkspace: grantReviewWorkspace,
      check, run,
      selftest: (args, cwd, reports, signal) =>
        sandboxedChecks(ctx, [], { workspaceRoot: reports, outputLimit: 256 * 1024 })(args, cwd, 60_000, signal, false),
      privateLabels: async () => {
        const routes = [...agentPool, reviewOptions.reviewFixer, reviewOptions.reviewPlayer,
          { provider: config.provider, model: config.glmModel }, { provider: config.provider, model: config.hy4Model },
          ...(config.branchReviewer ? [config.branchReviewer] : []),
          ...((await mounted?.readModels().catch(() => undefined))?.models ?? [])]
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
    mounted = await mountTeam(ctx, {
      provider: config.provider, agentPool, agentEffort,
      digestModel: config.digestModel === 'glm' ? config.glmModel : config.hy4Model, playerModel: config.hy4Model, toolEffort: config.reasoningEffort,
      fallbackRestMs: config.fallbackRestMinutes * 60_000,
      permission: config.permission, hiddenTools: config.hiddenTools, workspaceTitle: 'gamebot 世界', callTimeoutMs: config.callTimeoutMs, maxTokens: config.maxTokens,
    }, {
      dir: teamDir, workDir, initialAgents: config.initialAgents, waitMaxMinutes: config.waitMaxMinutes, maxSteps: config.maxSteps,
      checkEverySteps: config.checkEverySteps, maxRules: config.maxRules, lightEveryRules: config.lightEveryRules, maxHours: config.maxHours, stallMinutes: config.stallMinutes,
      nudgeSeconds: config.nudgeSeconds, nudgeMaxSeconds: config.nudgeMaxSeconds, digestChars: config.digestChars,
      keepLines: DEFAULT_TEAM_OPTIONS.keepLines, maxSamples: DEFAULT_TEAM_OPTIONS.maxSamples,
      reviewEverySteps: config.reviewEverySteps, reviewEveryRules: config.reviewEveryRules, reviewSettleMinutes: config.reviewSettleMinutes,
      reviewCommit: config.reviewCommit,
      maxAwake: config.maxAwake, branchReviewMinutes: config.branchReviewMinutes, branchReviewer: config.branchReviewer ?? undefined,
      maxPlaytestPlayers: config.maxPlaytestPlayers, playtestParallel: config.playtestParallel,
      playtestMinutes: config.playtestMinutes, playtestPerHour: config.playtestPerHour,
      compactOnReview: config.compactOnReview, compactOnRest: config.compactOnRest,
      compactMinutes: config.compactMinutes,
      ...reviewOptions,
    }, review)
  }
  const models = { provider: config.provider, glm: config.glmModel, hy4: config.hy4Model, reasoningEffort: config.reasoningEffort, roles: { ...ROLE_MODEL, checker: config.checkerModel } }
  ctx.effect(() => async () => { scheduler.stop(true); await scheduler.idle() }, 'gamebot: scheduler')
  ctx.effect(() => registerHttp(ctx.webServer, scheduler, request => ctx.connection.requestRejection(request), { repoDir: config.repoDir, poolPath: config.poolPath, models, mode: config.mode, playerModel: config.hy4Model }, mounted), 'gamebot: authenticated API')
  const status = scheduler.status()
  ctx.logger.info('gamebot growth ready: grammar v%s, %s batches done, %s episodes left', status.grammar.version, status.lastBatch, status.poolLeft ?? '?')
  if (config.mode === 'pipeline' && config.autoStart) { scheduler.start(); ctx.logger.info('gamebot growth: started automatically') }
  if (mounted) {
    const { team } = mounted
    ctx.logger.info('gamebot team ready: %s members, working in %s', team.status().members.length, team.options.workDir)
    if ((config.autoStart || team.shouldResume) && team.status().reason !== '合并出错，等待主人处理') {
      void team.start()
      ctx.logger.info('gamebot team: started automatically')
    }
  }
}
