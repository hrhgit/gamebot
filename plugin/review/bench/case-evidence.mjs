// 案例工具只在内存里观察本次动作读到的规则和实际执行的反应。
import { execute } from './actions.mjs'

export const caseEvidenceWarning = '检查工具挂不上游戏引擎，这一轮的案例都认不出是哪条规则答的'

const writable = (object, key) => {
  const descriptor = Object.getOwnPropertyDescriptor(object, key)
  return descriptor ? descriptor.writable : Object.isExtensible(object)
}

export function caseEvidence(engine, Game) {
  let game, turn
  const prototype = Game?.prototype
  const handle = prototype?.handle
  let opened
  if (typeof handle === 'function' && writable(prototype, 'handle')) {
    prototype.handle = function (...args) { game = this; return handle.apply(this, args) }
    try { opened = engine.start(1).state } finally { prototype.handle = handle }
  } else opened = engine.start(1).state
  const rules = game?.compiled?.rules
  const attached = Array.isArray(rules) && typeof game.advance === 'function' && typeof game.takeEffect === 'function' &&
    writable(game, 'advance') && writable(game, 'takeEffect') && rules.every(rule => rule &&
      typeof rule.id === 'string' && Object.getOwnPropertyDescriptor(rule, 'then')?.configurable && Array.isArray(rule.then))
  if (attached) {
    // The engine reads the chosen rule's effects only after resolving precedence.
    for (const rule of rules) {
      const effects = rule.then
      Object.defineProperty(rule, 'then', { configurable: true, enumerable: true, get() {
        if (turn) turn.rule = rule.id
        return effects
      } })
    }
    const advance = game.advance, effect = game.takeEffect
    game.advance = function (state, request) {
      if (turn) Object.assign(turn, { events: [...(request?.events ?? [])], said: request?.said,
        tick: !request?.noClock, reacted: [] })
      return advance.call(this, state, request)
    }
    game.takeEffect = function (state, current, owner, context) {
      if (!turn?.reacted || turn.owner !== owner || context.depth) return effect.call(this, state, current, owner, context)
      const id = turn.rule, lines = context.lines.length, replies = context.replies.length
      const fact = current.kind === 'now' ? current.fact.replace(/^not\s+/, '') : null
      const before = fact && state.facts.includes(fact)
      const result = effect.call(this, state, current, owner, context)
      turn.reacted.push({ id, owner, evident: (current.kind === 'say' && current.text &&
        (context.lines.length > lines || context.replies.length > replies)) ||
        (fact && state.facts.includes(fact) !== before) })
      return result
    }
  }
  return { opened, game, attached, run(state, option, owner) {
    turn = { owner }
    try { return { ...execute(engine, state, option), turn } } finally { turn = undefined }
  } }
}
