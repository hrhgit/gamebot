// JSON-lines test world. The caller prepends a config literal to exercise
// bad replies, replay divergence, short sentences and invalid rules.
import { createInterface } from 'node:readline'
import { randomUUID } from 'node:crypto'

if (process.argv[1]?.endsWith('selftest.mjs')) {
  console.log(config.kitFailure ?? '检查工具可用')
  process.exit(config.kitFailure ? 1 : 0)
}

const random = config.random ? randomUUID() : ''
const choice = (id, label, kind) => ({ id, label, kind })
const cancel = choice('cancel', '取消', 'cancel')
const names = { child_ti: '小堤', ferryman: '船夫', old_priest: '老祭司', steward: '管家' }
const directions = { north: [0, -1], south: [0, 1], east: [1, 0], west: [-1, 0] }
const rules = [
  { id: 'ferryman_gives_oar_when_paid', problems: [] },
  { id: 'new_rule', problems: [] },
  { id: 'test_rule', problems: config.ruleProblems ?? (config.badRule ? ['缺少条件'] : []) },
]
const defaultMap = {
  start: 'loc:a',
  places: [
    { id: 'loc:a', name: '南头', area: '对岸' },
    { id: 'loc:b', name: '东门', area: '银冠城' },
  ],
  ways: [
    { from: 'loc:a', to: 'loc:b', dir: 'east', how: 'walk', length: 6 },
    { from: 'loc:b', to: 'loc:a', dir: 'west', how: 'walk' },
  ],
}
const start = { x: 0, y: 0, screen: 'walk', coin: true, reward: false, torched: false }
const at = (s, x, y) => s.x === x && s.y === y
const pick = (id, label = id) => choice(id, label, 'pick')
const open = (id, label) => choice('open:' + id, label, 'open')
const word = (id, label) => choice(id, label, 'word')
const menu = choices => ({ mode: 'menu', choices: [...choices, cancel] })
const talk = (index, choices) => ({ mode: 'talk', slot: { index, name: '词' }, choices: [...choices, cancel] })
const choicesFor = s => {
  switch (s.screen) {
    case 'walk': {
      const surface = [open('char:child_ti', names.child_ti + random)]
      if (at(s, 3, 2)) surface.push(open('char:ferryman', names.ferryman), open('item:ferry_boat', '小船'))
      if (at(s, 0, 3) || at(s, 2, 3)) surface.push(open('char:old_priest', names.old_priest))
      if (at(s, 4, 3)) surface.push(open('char:steward', names.steward))
      if (at(s, 2, -1) && !s.torched) surface.push(open('item:torch', '火把'))
      surface.push(open('player', `行囊（${1 + Number(s.coin) + Number(s.reward)} 件）`))
      surface.push(...Object.keys(directions).map(id => choice('move:' + id, id, 'move')))
      surface.push(choice('wait', '等一会儿', 'move'))
      if (at(s, 4, 2)) surface.push(choice('bank', '走上堤', 'move'))
      if (at(s, 7, 4)) surface.push(choice('wade', '蹚过去', 'move'))
      return { mode: 'walk', choices: surface }
    }
    case 'char': return menu([
      pick('talk', '试说一句'), pick('types', '说话'), ...(s.coin ? [pick('give', '给东西')] : []), pick('touch', '摸一摸'),
    ])
    case 'bag': return menu([pick('bread', '面包'), ...(s.coin ? [pick('coin', '铜币')] : []), ...(s.reward ? [pick('reward', '一袋钱')] : [])])
    case 'held': return menu([pick('count', '数一数')])
    case 'give': return menu([pick('pick:item:coin', '铜币')])
    case 'boat': return menu([pick('row', '自己划过去')])
    case 'torch': return menu([pick('take', '拿起')])
    case 'retreat': return menu([pick('scare', '吓退')])
    case 'types': return menu([pick('t:ask'), pick('t:request'), pick('t:tell')])
    case 'templates':
      if (s.type === 't:ask') return menu([pick('p:ask.fear'), pick('p:ask.know')])
      if (s.type === 't:request') return menu([pick('p:request.force', '请他撞开')])
      return menu([pick('p:tell.know')])
    case 'classic':
      return talk(s.words.length, Array.from({ length: config.words ?? 3 }, (_, i) => word(String(i), '词' + i)))
    case 'words':
      if (s.template === 'p:request.force') return talk(0, [word('door', '木门'), word('gate', '铁闸'), word('box', '木箱')])
      if (s.words.length === 0) return talk(0, [word('w0:player', '我'), word('w0:char:old_priest', '老祭司'), word('w0:child', '小堤')])
      return talk(1, [
        word('w1:?', '直接问「你知道什么」'), word('w1:secret:lake_bargain', '湖里的交易'), word('w1:secret:kings_sleep', '国王的沉睡'),
      ])
  }
}

function respond({ op, state, choice: id }) {
  if (op === 'rules') return config.rulesUnavailable ? { error: '规则暂时不可用' } : { rules }
  if (op === 'map') {
    if (config.mapMissing) return { error: '未知请求：map' }
    return Object.hasOwn(config, 'map') ? config.map : defaultMap
  }
  if (op === 'new') return { state: JSON.stringify(start) }
  const s = JSON.parse(state)
  if (op === 'choices') return choicesFor(s)
  const next = (patch, text = '你看了一眼。', step = false) => ({ state: JSON.stringify({ ...s, ...patch }), text, step })
  const walk = (text, patch = {}, step = false) => next({ ...patch, screen: 'walk' }, text, step)
  const speech = (words, text = '说完了。\n对方回答了。', patch = {}) => {
    const said = '{tell: is(char:' + words[0] + ', role:' + words.slice(1).join('_') + ')}'
    return { ...walk(text, patch, true), said, replies: [{ by: 'char:listener', sentence: config.sameReply ? '{thank: $what}' : said }] }
  }
  if (id === 'cancel') return walk('收起菜单。')
  if (id === 'open:player') return next({ screen: 'bag' })
  if (id.startsWith('open:char:')) return next({ screen: 'char', person: id.slice(10) })
  if (id === 'open:item:ferry_boat') return next({ screen: 'boat' })
  if (id === 'open:item:torch') return next({ screen: 'torch' })
  if (id.startsWith('move:')) {
    const [dx, dy] = directions[id.slice(5)]
    const position = { x: s.x + dx, y: s.y + dy }
    if (s.torched && !s.scared && at(position, 1, -3)) return next({ ...position, screen: 'retreat' }, '被野狗挡住了。', true)
    return walk(at(position, 1, 10) ? '界碑在这儿。' : '你走到了路上。', position, true)
  }
  switch (s.screen) {
    case 'walk':
      if (id === 'wade') return walk('你蹚过去了。你到了石岸。', { x: 8 }, true)
      return walk('你等了一会儿。', {}, true)
    case 'char':
      if (id === 'talk') return next({ screen: 'classic', words: [] })
      if (id === 'types' || id === 'give') return next({ screen: id })
      return walk('你摸了摸' + names[s.person] + '。')
    case 'bag': return next({ screen: 'held', item: { bread: '面包', coin: '铜币', reward: '一袋钱' }[id] })
    case 'held': return next({}, s.item + '×1')
    case 'give': return next({ coin: false, screen: 'char' }, '你给了对方一枚铜币。', true)
    case 'boat': return walk('你划过去了。你到了对岸。', { x: 4, y: 2 }, true)
    case 'torch': return walk('你拿起火把。', { torched: true }, true)
    case 'retreat': return walk('野狗转身进了草里。', { scared: true }, true)
    case 'types': return next({ screen: 'templates', type: id })
    case 'templates': return next({ screen: 'words', template: id, words: [] })
    case 'classic': {
      const words = [...s.words, id]
      return words.length >= (config.slots ?? 3) ? speech(words) : next({ words }, '选词。')
    }
    case 'words': {
      const words = [...s.words, id]
      if (s.template === 'p:request.force') return speech(words)
      if (words.length < 2) return next({ words })
      if (s.person === 'steward' && id === 'w1:secret:kings_sleep') return speech(words, '手上多了一袋钱。', { reward: true })
      return speech(words)
    }
  }
}

for await (const line of createInterface({ input: process.stdin })) {
  const request = JSON.parse(line)
  console.log(config.brokenNew && request.op === 'new' ? '非 JSON' : config.output ?? JSON.stringify(respond(request)))
}

