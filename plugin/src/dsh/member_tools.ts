/*
 * 注册成员的协作、支线提交和试玩工具，绑定当前会话。
 */
import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { BranchDestination } from '../team/types.ts'
import type { Team } from '../team/team.ts'
import { TOOL_TEXT } from '../team/prompts.ts'
import { agentPresetOf, MEMBER_PRESET } from './session_preset.ts'
import { bindSessionTools, sessionTool } from './session_tools.ts'

export interface MemberTools {
  id: string
  team: Team
}

export const memberTools = [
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
    name: 'player_reaction', description: TOOL_TEXT.player,
    parameters: { prompt: { type: 'string', required: true, description: TOOL_TEXT.playerPrompt }, samples: { type: 'number', description: TOOL_TEXT.playerSamples } },
    execute: ({ team }, { prompt, samples }, exec) => team.player(prompt, samples, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_playtest', description: TOOL_TEXT.playtest,
    parameters: {
      focus: { type: 'string', description: TOOL_TEXT.playtestFocus },
      players: { type: 'number', description: TOOL_TEXT.playtestPlayers },
      startId: { type: 'string', description: '可选，登记起点编号。' },
    },
    execute: ({ id, team }, { focus, players, startId }) => team.playtest(id, focus, players, startId),
  }),
  sessionTool('member', {
    name: 'team_submit_branch', description: TOOL_TEXT.submitBranch,
    parameters: {
      branchId: { type: 'string', description: TOOL_TEXT.branchId },
      title: { type: 'string', required: true, description: TOOL_TEXT.branchTitle },
      startId: { type: 'string', required: true, description: '入口起点编号，对应 records/starts/<编号>.json。' },
      entry: { type: 'string', required: true, description: TOOL_TEXT.branchEntry },
      destination: { type: 'string', required: true, description: TOOL_TEXT.branchDestination },
      impact: { type: 'string', description: TOOL_TEXT.branchImpact },
      involves: { type: 'string', required: true, description: TOOL_TEXT.branchInvolves },
      length: { type: 'string', required: true, description: TOOL_TEXT.branchLength },
      route: { type: 'string', required: true, description: TOOL_TEXT.branchRoute },
      pacing: { type: 'string', required: true, description: TOOL_TEXT.branchPacing },
      aftermath: { type: 'string', required: true, description: TOOL_TEXT.branchAftermath },
    },
    execute: ({ id, team }, args, exec) =>
      team.submitBranch(id, { ...args, destination: args.destination as BranchDestination }, exec.signal),
  }),
  sessionTool('member', {
    name: 'team_create_peer', description: TOOL_TEXT.createPeer,
    parameters: {
      brief: { type: 'string', required: true, description: TOOL_TEXT.peerBrief },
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
