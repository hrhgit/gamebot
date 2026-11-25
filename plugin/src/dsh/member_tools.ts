import type { Context } from '@deepseek-ai/cordis'
import type { Agent } from '@deepseek-ai/dsh-agent'
import type { BranchDestination } from '../team/types.ts'
import type { Team } from '../team/team.ts'
import { TOOL_TEXT } from '../team/prompts.ts'
import { agentPresetOf, MEMBER_PRESET } from './session_preset.ts'
import { bindSessionTools, sessionTool, toolUnavailable } from './session_tools.ts'

export interface MemberTools {
  id: string
  parent?: string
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
    },
    execute: ({ id, team }, { focus, players }) => team.playtest(id, focus, players),
  }),
  sessionTool('member', {
    name: 'team_rest', description: TOOL_TEXT.rest,
    parameters: {
      entry: { type: 'string', required: true, description: TOOL_TEXT.restEntry },
      destination: { type: 'string', required: true, description: TOOL_TEXT.restDestination },
      impact: { type: 'string', description: TOOL_TEXT.restImpact },
      involves: { type: 'string', required: true, description: TOOL_TEXT.restInvolves },
      length: { type: 'string', required: true, description: TOOL_TEXT.restLength },
      route: { type: 'string', required: true, description: TOOL_TEXT.restRoute },
      pacing: { type: 'string', required: true, description: TOOL_TEXT.restPacing },
      aftermath: { type: 'string', required: true, description: TOOL_TEXT.restAftermath },
    },
    execute: ({ id, parent, team }, args, exec) => parent
      ? team.rest(id, { ...args, destination: args.destination as BranchDestination }, exec.signal) : toolUnavailable,
  }),
  sessionTool('member', {
    name: 'team_fork', description: TOOL_TEXT.fork,
    parameters: { brief: { type: 'string', required: true, description: TOOL_TEXT.forkBrief } },
    execute: ({ id, parent, team }, { brief }) => parent ? toolUnavailable : team.fork(id, brief),
  }),
  sessionTool('member', {
    name: 'team_create_peer', description: TOOL_TEXT.createPeer,
    parameters: { brief: { type: 'string', required: true, description: TOOL_TEXT.peerBrief } },
    execute: ({ id, parent, team }, { brief }, exec) => parent ? toolUnavailable : team.createPeer(id, brief, exec.signal),
  }),
]

export function equipMemberTools(ctx: Context, agent: Agent, binding: MemberTools): () => void {
  const tools = agent.ctx.tools
  const preset = agentPresetOf(ctx, agent)
  // The preset's name alone is not enough: its tools row may be disabled, and then the tools are installed here.
  const inherited = (preset === undefined || preset === MEMBER_PRESET) && Boolean(tools.get('team_list', agent))
  const denied = binding.parent ? ['team_fork', 'team_create_peer'] : ['team_rest']
  const undo: Array<() => void> = []
  function cleanup() {
    for (const dispose of undo.splice(0).reverse()) dispose()
  }
  try {
    if (inherited) undo.push(tools.restrict({ deny: denied }))
    else for (const tool of memberTools) if (!denied.includes(tool.name)) undo.push(tools.register(tool))
    undo.push(bindSessionTools(agent, 'member', binding))
    return cleanup
  } catch (error) {
    cleanup()
    throw error
  }
}
