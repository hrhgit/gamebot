import { parse, type Expression } from 'acorn'
import type { ToolGuard } from '@deepseek-ai/dsh-tools'

// Reviewers may compose SDK calls, but their program must not acquire Node's filesystem
// or process capabilities. Accept only local JSON data and the explicitly registered bindings.
export function benchProgramAllowed(code: string, tools: ReadonlySet<string>): boolean {
  if (code.length > 128_000) return false
  try {
    const program = parse(code, { ecmaVersion: 'latest', allowAwaitOutsideFunction: true, allowReturnOutsideFunction: true })
    const locals = new Set<string>()
    function value(expr: Expression): boolean {
      switch (expr.type) {
        case 'Literal': return !('regex' in expr) && !('bigint' in expr)
        case 'Identifier': return locals.has(expr.name)
        case 'UnaryExpression': return expr.operator === '!' && value(expr.argument)
        case 'CallExpression': {
          const target = expr.callee
          return !expr.optional && target.type === 'MemberExpression' && !target.computed && !target.optional &&
            target.object.type === 'Identifier' && locals.has(target.object.name) && target.property.type === 'Identifier' &&
            ['includes', 'startsWith', 'endsWith'].includes(target.property.name) &&
            expr.arguments.length === 1 && expr.arguments[0].type === 'Literal' && typeof expr.arguments[0].value === 'string'
        }
        case 'ArrayExpression': return expr.elements.every(item => item && item.type !== 'SpreadElement' && value(item))
        case 'ObjectExpression': return expr.properties.every(prop =>
          prop.type === 'Property' && !prop.computed && !prop.method && prop.kind === 'init' &&
          (prop.key.type === 'Identifier' || prop.key.type === 'Literal') &&
          value(prop.value))
        case 'AwaitExpression': {
          const call = expr.argument
          if (call.type !== 'CallExpression' || call.optional || call.callee.type !== 'MemberExpression') return false
          const target = call.callee
          return !target.optional && !target.computed && target.object.type === 'Identifier' &&
            target.object.name === 'tools' && target.property.type === 'Identifier' && tools.has(target.property.name) &&
            call.arguments.length === 1 && call.arguments[0].type === 'ObjectExpression' && value(call.arguments[0])
        }
        default: return false
      }
    }
    function statement(stmt: (typeof program.body)[number]): boolean {
      if (stmt.type === 'IfStatement') return value(stmt.test) && stmt.consequent.type === 'ReturnStatement' && statement(stmt.consequent) && !stmt.alternate
      if (stmt.type === 'EmptyStatement') return true
      if (stmt.type === 'ExpressionStatement') return value(stmt.expression)
      if (stmt.type === 'ReturnStatement') return !stmt.argument || value(stmt.argument)
      if (stmt.type !== 'VariableDeclaration' || stmt.kind !== 'const') return false
      return stmt.declarations.every(decl => {
        if (decl.id.type !== 'Identifier' || decl.id.name === 'tools' || !decl.init || !value(decl.init)) return false
        locals.add(decl.id.name)
        return true
      })
    }
    return program.body.every(statement)
  } catch { return false }
}

export const benchInstructions = {
  name: 'gamebot-bench-program', order: 5010, interpolate: false,
  text: '试玩时用 run_code。把同一屏上已决定的记录和行动按顺序写进一次调用。用 await tools.工具名({...}) 调用试玩工具，可用 const 保存结果，用 return 返回需要看的结果或数组。参数使用普通值、数组、对象或已保存的结果。命令有依赖时可用 if (!r.startsWith("退出码 0")) return r 提前返回（按实际工具的输出格式判断）。需要根据新画面做决定时，返回画面。',
} as const

export function benchGuard(names: ReadonlySet<string>): ToolGuard {
  return exec => {
    if (exec.name !== 'run_code') return names.has(exec.name) ? undefined : '这个工具在这里不可用。'
    const args = exec.arguments as { code?: unknown; sandbox_permissions?: unknown } | null
    if (args?.sandbox_permissions && args.sandbox_permissions !== 'use_default') return '试玩程序只使用当前会话权限。'
    return typeof args?.code === 'string' && benchProgramAllowed(args.code, names) ? undefined
      : '试玩程序请用 const 保存结果，按顺序 await tools.工具名({...})，用 return 返回结果。'
  }
}
