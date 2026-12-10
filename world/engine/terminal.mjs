import { createInterface } from 'node:readline'
import { feedbackLines } from '../checks/lib/speech.mjs'

export async function playTerminal(respond, seed) {
  const opening = respond({ op: 'new', seed })
  const fail = error => { console.error(error); process.exitCode = 1 }
  if (opening.error) return fail(opening.error)

  const map = respond({ op: 'map' })
  if (map.error) return fail(map.error)
  const places = new Map(map.places.map(place => [place.id, place.name]))
  const input = createInterface({ input: process.stdin, output: process.stdout, terminal: Boolean(process.stdin.isTTY) })
  const lines = input[Symbol.asyncIterator]()

  async function select(choices) {
    choices.forEach(({ label, reason }, index) => console.log('  ' + (index + 1) + '  ' + label + (reason ? '（' + reason + '）' : '')))
    console.log('  0  离开游戏')
    for (;;) {
      if (process.stdin.isTTY) process.stdout.write('> ')
      const { value, done } = await lines.next()
      if (done || value.trim() === '0') return undefined
      const index = /^\d+$/.test(value.trim()) ? Number(value) - 1 : -1
      const choice = choices[index]
      if (choice && !choice.disabled) return choice
      console.log(choice?.reason ?? '请输入上面列出的一个编号。')
    }
  }

  let current = opening
  try {
    for (;;) {
      for (const text of feedbackLines(current)) console.log(text)
      const screen = respond({ op: 'choices', state: current.state })
      if (screen.error) return fail(screen.error)
      const { choices, position } = screen
      if (position.ending) console.log('结局 · ' + position.ending.name)
      if (!choices.length) return

      let primary = choices
      const shortcuts = []
      if (screen.mode === 'walk') {
        const positions = screen.audit.view.places
        console.log('\n' + places.get(positions.player))
        const routes = []
        const nearby = []
        for (const choice of choices) {
          const target = choice.id.startsWith('go:') ? choice.id.slice(3) : null
          const destination = target && !places.has(target) ? places.get(positions[target]) : undefined
          if (choice.kind === 'open') nearby.push(choice)
          else if (destination) {
            const label = choice.customLabel ? choice.label
              : '去' + destination + choice.label.replace(/^去找/, '找').replace(/^走到(.+)跟前$/, '看$1')
            shortcuts.push({ ...choice, label })
          } else routes.push(choice)
        }
        primary = [...routes, ...nearby]
      }

      const expand = { label: '列出这一带的人和东西' }
      const back = { label: '返回去处列表' }
      if (shortcuts.length) primary = [...primary, expand]
      let displayed = primary
      for (;;) {
        const choice = await select(displayed)
        if (!choice) return
        if (choice === expand) { displayed = [...shortcuts, back]; continue }
        if (choice === back) { displayed = primary; continue }
        const answer = respond({ op: 'choose', state: current.state, choice: choice.id })
        if (answer.error) { console.log(answer.error); continue }
        current = answer
        break
      }
    }
  } finally {
    input.close()
  }
}
