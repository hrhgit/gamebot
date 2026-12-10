/*
 * 注册成员的协作、支线提交和试玩工具，绑定当前会话。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { BranchDestination } from '../team/types.ts'
import type { Team } from '../team/team.ts'
import { TOOL_TEXT } from '../team/prompts.ts'
import { longTaskHint } from '../team/task_results.ts'
import { isBranchResponse } from '../team/branch_review.ts'
import type { BranchResponses } from '../team/types.ts'
import { agentPresetOf, MEMBER_PRESET } from './session_preset.ts'
import { bindSessionTools, sessionTool } from './session_tools.ts'

export interface MemberTools {
  id: string
  team: Team
}

const longWait = '长时间等待时，给 run_code 传 timeoutMs: 7200000。'

export const memberTools = [
  sessionTool('member', {
    name: 'team_check', description: '在工作目录的沙箱运行基础检查和 checks/ 里的成员检查，返回结果摘要。',
    parameters: {},
    execute: ({ id, team }, _args, exec) => team.checkForMember(id, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_replay_branches', description: '重放已通过支线并等待结果。' + longWait + longTaskHint('replay'),
    parameters: {}, execute: ({ id, team }, _args, exec) => team.replayForMember(id, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_review', description: '发起整体试玩并等待报告。' + longWait + longTaskHint('review'),
    parameters: {}, execute: ({ id, team }, _args, exec) => team.reviewForMember(id, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_task_result', description: '取回本会话发起的任务。任务仍在运行时接着等。' + longWait,
    parameters: { kind: { type: 'string', required: true, description: 'playtest、review 或 replay。' } },
    execute: ({ id, team }, { kind }, exec) => team.taskResultFor(id, kind, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_branch_result', description: '按支线编号查验收结论，自己的验收尚在运行时可接着等。' + longWait,
    parameters: { branchId: { type: 'string', required: true } },
    execute: ({ id, team }, { branchId }, exec) => team.branchResultFor(id, branchId, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_links', description: '按大纲块编号查看相连的块、负责人和读写缺口。改块之前先查。',
    parameters: { block: { type: 'string', required: true }, offset: { type: 'number', description: '从结果提示的序号继续。' } },
    execute: ({ team }, { block, offset }) => team.links(block, offset),
  }),
  sessionTool('member', {
    name: 'team_list', description: TOOL_TEXT.list, parameters: {},
    execute: ({ id, team }) => team.list(id),
  }),
  sessionTool('member', {
    name: 'team_look', description: TOOL_TEXT.look,
    parameters: { agent: { type: 'string', required: true, description: TOOL_TEXT.lookAgent } },
    execute: ({ id, team }, { agent }) => team.look(id, agent),
  }),
  sessionTool('member', {
    name: 'team_tell', description: TOOL_TEXT.tell,
    parameters: { to: { type: 'string', required: true, description: TOOL_TEXT.tellTo }, text: { type: 'string', required: true, description: TOOL_TEXT.tellText } },
    execute: ({ id, team }, { to, text }) => team.tell(id, to, text),
  }),
  sessionTool('member', {
    name: 'team_wait', description: TOOL_TEXT.wait,
    parameters: { from: { type: 'string', required: true, description: TOOL_TEXT.waitFrom }, minutes: { type: 'number', description: TOOL_TEXT.waitMinutes } },
    execute: ({ id, team }, { from, minutes }, exec) => team.wait(id, from, minutes, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_resume', description: '被叫醒后恢复日常创作。',
    parameters: {}, execute: ({ id, team }) => team.resumeAuthor(id),
  }),
  sessionTool('member', {
    name: 'team_dispute', description: 'open 登记，reply 回应，rule 送裁定，status 查原因和结果。支线审读者已离开时，rule 可用支线 id 和硬伤 topic 送单条裁定。',
    parameters: { action: { type: 'string', required: true }, id: { type: 'string' }, to: { type: 'string' },
      topic: { type: 'string' }, text: { type: 'string' }, agreed: { type: 'boolean' } },
    execute: ({ id, team }, args) => team.dispute(id, args),
  }),
  sessionTool('member', {
    name: 'player_reaction', description: TOOL_TEXT.player,
    parameters: { prompt: { type: 'string', required: true, description: TOOL_TEXT.playerPrompt }, samples: { type: 'number', description: TOOL_TEXT.playerSamples } },
    execute: ({ team }, { prompt, samples }, exec) => team.player(prompt, samples, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_playtest', description: TOOL_TEXT.playtest + longWait + longTaskHint('playtest'),
    parameters: {
      focus: { type: 'string', description: TOOL_TEXT.playtestFocus },
      players: { type: 'number', description: TOOL_TEXT.playtestPlayers },
      startId: { type: 'string', description: '可选，登记起点编号。' },
    },
    execute: ({ id, team }, { focus, players, startId }, exec) => team.playtestAndWait(id, focus, players, startId, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_submit_branch', description: TOOL_TEXT.submitBranch + longWait + '等待中断后用 team_branch_result 查验收。',
    parameters: {
      branchId: { type: 'string', description: TOOL_TEXT.branchId },
      title: { type: 'string', required: true, description: TOOL_TEXT.branchTitle },
      startId: { type: 'string', required: true, description: '入口起点编号，对应 records/starts/<编号>.json。' },
      proofId: { type: 'string', required: true, description: '作者登记的从入口走到收场的路线编号。' },
      blockId: { type: 'string', required: true, description: '支线的大纲块编号。' },
      responses: { type: 'string', description: 'JSON 对象，键为硬伤编号，值为 {text,startId?,dispute?}。自动复查不了再填 startId；不同意修改填 dispute:true 并说明理由。' },
      entry: { type: 'string', required: true, description: TOOL_TEXT.branchEntry },
      destination: { type: 'string', required: true, description: TOOL_TEXT.branchDestination },
      impact: { type: 'string', description: TOOL_TEXT.branchImpact },
      involves: { type: 'string', required: true, description: TOOL_TEXT.branchInvolves },
      length: { type: 'string', required: true, description: TOOL_TEXT.branchLength },
      route: { type: 'string', required: true, description: TOOL_TEXT.branchRoute },
      pacing: { type: 'string', required: true, description: TOOL_TEXT.branchPacing },
      aftermath: { type: 'string', required: true, description: TOOL_TEXT.branchAftermath },
    },
    execute: ({ id, team }, args, exec) => {
      let responses: BranchResponses | undefined
      if (args.responses !== undefined) {
        try { responses = JSON.parse(args.responses) } catch { return 'responses 须为问题编号到回应的 JSON 对象。' }
        if (!responses || typeof responses !== 'object' || Array.isArray(responses) ||
            !Object.values(responses).every(isBranchResponse)) {
          return 'responses 须为硬伤编号到 {text,startId?,dispute?} 的 JSON 对象。'
        }
      }
      return team.submitBranchAndWait(id, { ...args, responses, destination: args.destination as BranchDestination }, exec.signal)
    },
  }),
  sessionTool('member', {
    name: 'team_create_peer', description: TOOL_TEXT.createPeer,
    parameters: {
      brief: { type: 'string', description: '可选的背景和线索，由新人自行选择。' },
      character: { type: 'string', description: TOOL_TEXT.peerCharacter },
    },
    execute: ({ id, team }, { brief, character }, exec) => team.createPeer(id, brief, character, exec.signal),
  }),
]

export function equipMemberTools(ctx: Context, agent: Agent, binding: MemberTools): () => void {
  const tools = agent.ctx.tools
  const preset = agentPresetOf(ctx, agent)
  // The preset's name alone is not enough: its tools row may be disabled, and then the tools are installed here.
  const inherited = (preset === undefined || preset === MEMBER_PRESET) && Boolean(tools.get('team_list', agent))
  const undo: Array<() => void> = []
  function cleanup() {
    for (const dispose of undo.splice(0).reverse()) dispose()
  }
  try {
    if (!inherited) for (const tool of memberTools) undo.push(tools.register(tool))
    undo.push(bindSessionTools(agent, 'member', binding))
    return cleanup
  } catch (error) {
    cleanup()
    throw error
  }
}
