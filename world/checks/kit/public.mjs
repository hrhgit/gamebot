/*
 * 公开接口的命令与回答校验，可接进程内或 JSON 行传输。
 */
import { speechFields } from '../lib/speech.mjs'
import { validPosition } from '../lib/starts.mjs'

export class ChoiceRefused extends Error {}
const positionFields = value => validPosition(value.position) ? { position: value.position } : {}

function checkedChoice({ id, kind, label, outcomes, disabled, reason }, mode) {
  const kinds = mode === 'walk' ? ['go', 'open'] : ['pick', 'cancel']
  if (typeof id !== 'string' || typeof label !== 'string' || !kinds.includes(kind)) throw new Error('公开选项格式有误')
  if (disabled !== undefined && (typeof disabled !== 'boolean' || kind !== 'pick' ||
      (disabled && (typeof reason !== 'string' || !reason.trim())))) throw new Error('不可选的菜单项要给出理由')
  const row = { id, kind, label, ...(disabled ? { disabled, reason } : {}) }
  if (outcomes === undefined) return row
  if (!['go', 'pick'].includes(kind) || !Array.isArray(outcomes) || !outcomes.length ||
      outcomes.some(row => typeof row?.id !== 'string' || !row.id.trim() ||
        typeof row.label !== 'string' || !row.label.trim()) ||
      new Set(outcomes.map(row => row.id)).size !== outcomes.length) throw new Error('公开选项的 outcomes 格式有误')
  return { ...row, outcomes: outcomes.map(({ id, label }) => ({ id, label })) }
}

export function gameApi(root, request) {
  async function ask(op, fields) {
    const answer = await request({ op, ...fields })
    if (!answer || typeof answer !== 'object' || Array.isArray(answer)) throw new Error('公开接口回答应为 JSON 对象')
    if ('error' in answer) throw new (op === 'choose' ? ChoiceRefused : Error)(`公开接口拒绝 ${op} · ${String(answer.error)}`)
    return answer
  }
  async function opening(seed) {
    const answer = await ask('new', { seed })
    if (typeof answer.state !== 'string') throw new Error('开局回答缺少 state')
    if (answer.text !== undefined && typeof answer.text !== 'string') throw new Error('开局 text 须为文字')
    return { state: answer.state, ...(answer.text !== undefined && { text: answer.text }), ...speechFields(answer) }
  }

  return {
    root,
    opening,
    async choices(state) {
      const answer = await ask('choices', { state })
      const { mode, choices } = answer
      if (!['walk', 'menu'].includes(mode) || !Array.isArray(choices) || choices.some(row => !row)) {
        throw new Error('公开接口的局面格式有误')
      }
      const visible = choices.map(choice => checkedChoice(choice, mode))
      if (new Set(visible.map(choice => choice.id)).size !== visible.length ||
          (mode === 'menu' && (visible.at(-1)?.kind !== 'cancel' || visible.slice(0, -1).some(c => c.kind === 'cancel')))) {
        throw new Error('公开接口的选项编号或取消位置有误')
      }
      const menu = { mode, choices: visible, ...positionFields(answer) }
      Object.defineProperty(menu, 'audit', { value: answer.audit })
      return menu
    },
    async content() { return ask('content', {}) },
    async choose(state, choice, want) {
      const answer = await ask('choose', {
        state, choice: choice.id, ...(want === undefined ? {} : { outcome: want }),
      })
      const { state: next, step, text, changes, outcome } = answer
      if (want !== undefined && want !== outcome) throw new ChoiceRefused('公开接口没有执行指定的判定结果')
      if (typeof next !== 'string' || typeof step !== 'boolean' || typeof text !== 'string' ||
          !Array.isArray(changes) || changes.some(value => typeof value !== 'string') ||
          (choice.outcomes ? !choice.outcomes.some(row => row.id === outcome) : outcome !== undefined)) {
        throw new Error('公开接口的选择回答或判定结果有误')
      }
      const result = { state: next, step, text, changes, ...speechFields(answer), outcome }
      Object.defineProperty(result, 'audit', { value: answer.audit })
      return result
    },
  }
}
