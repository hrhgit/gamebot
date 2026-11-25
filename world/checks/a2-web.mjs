// a2 的检查：网页那套代码在没有浏览器的环境里能不能跑起来。
//
// 用最小的 DOM 假件把 web/app.mjs 跑一遍：开局、点选项、点一串对话、按方向键、
// 看日志有没有真的长出来。抓的是“浏览器里才会炸”的错误（拼错的 id、没定义的函数、
// world-data.js 和引擎版本对不上之类），不是画面。

class Element {
  constructor(tag = 'div') {
    this.tag = tag
    this.textContent = ''
    this.className = ''
    this.children = []
    this.listeners = {}
    this.style = {}
    this.parent = null
  }
  appendChild(child) {
    child.parent = this
    this.children.push(child)
    return child
  }
  remove() {
    if (!this.parent) return
    this.parent.children = this.parent.children.filter(item => item !== this)
    this.parent = null
  }
  replaceChildren(...nodes) {
    for (const node of this.children) node.parent = null
    this.children = []
    for (const node of nodes) this.appendChild(node)
  }
  get firstChild() { return this.children[0] ?? null }
  addEventListener(type, handler) { this.listeners[type] = handler }
  querySelectorAll() { return [] }
}

const ids = ['place', 'step', 'status', 'scene', 'map', 'log', 'prompt', 'choices']
const elements = new Map(ids.map(id => [id, new Element(id)]))
const keyHandlers = []

globalThis.document = {
  getElementById: id => elements.get(id) ?? null,
  createElement: tag => new Element(tag),
  createTextNode: text => Object.assign(new Element('text'), { textContent: text }),
  addEventListener: (type, handler) => { if (type === 'keydown') keyHandlers.push(handler) },
}
globalThis.location = { search: '' }

const problems = []
const problem = text => { if (problems.length < 20) problems.push(text) }

const log = elements.get('log')
const choices = elements.get('choices')

const text = element => element.textContent + element.children.map(child => child.textContent).join('')
// 按钮的文字有一部分在子节点里（数字键的 span 和文字节点），拼起来才是看得见的标签。
const labelOf = element => element.textContent + element.children.map(child => child.textContent).join('')
const logText = () => log.children.map(child => child.textContent).join('\n')
const buttons = () => choices.children
const press = key => { for (const handler of keyHandlers) handler({ key, preventDefault() {} }) }

try {
  await import('../web/app.mjs')

  if (!log.children.length) problem('开局日志是空的：开局白没有被写进去')
  if (!elements.get('place').textContent) problem('没显示玩家在哪儿')
  if (!elements.get('status').textContent.includes('生命')) problem('状态栏没有生命')
  if (!buttons().length) problem('开局没有任何选项')
  if (!text(elements.get('map')).trim()) problem('小地图是空的')

  // ---- 顶栏那一格“主线”：名字要来自故事数据，不能是网页里手抄的一份 ----
  // （以前手抄过一次 `STAGE_CN`，加了阶段就对不上：试玩 33 屏幕写「拿戒指」，玩家早该去还了。）
  const { parts: bundled } = await import('../web/world-data.js')
  const stageNames = (bundled.story?.stages ?? []).map(stage => stage.name).filter(Boolean)
  const stepLabel = elements.get('step').textContent
  if (!stepLabel.startsWith('主线：')) problem('顶栏没显示主线这一段：玩家不知道自己在办哪件事')
  else if (stageNames.length && !stageNames.some(name => stepLabel.includes(name))) {
    problem(`顶栏的主线名「${stepLabel}」不在 story/base.json 的阶段名里（${stageNames.join('、')}）`)
  }
  // 按 ? 要把这一段要做的事说出来
  press('?')
  if (!logText().includes('主线 ·')) problem('按 ? 没有把这一段的目标说出来')
  else {
    // 屏幕上给玩家看的话里不能出现“玩家/格/拍”这种做游戏的人才用的词。
    const goalLine = logText().split('\n').filter(line => line.includes('主线 ·')).at(-1) ?? ''
    if (/玩家|属性点|[0-9]拍|一格/.test(goalLine)) problem(`按 ? 出来的那句话里有机制词：${goalLine.slice(0, 80)}`)
  }

  const first = logText()

  // 走一步：按方向键
  press('ArrowDown')
  if (logText() === first) problem('按方向键没有任何新的日志')

  const click = button => button.listeners.click()
  // 按钮的文字有一部分在子节点里（数字键的 span 和文字节点），拼起来才是看得见的标签。
  const label = button => button.textContent + button.children.map(child => child.textContent).join('')

  // 网页里能说话的人叫什么名字，从打包好的数据里拿
  const { parts } = await import('../web/world-data.js')
  const personNames = new Set(Object.values(parts.data.characters ?? {}).map(person => person.name).filter(Boolean))
  const isPerson = button => [...personNames].some(name => label(button).endsWith(name))

  // 专门去跟人说话：先点开一个人、点“说话”，然后在句型里连点——
  // **“说话”又出现在按钮里 = 一句说完了**（引擎的约定：说完回人物菜单）。
  let talked = false
  let entered = false
  for (let round = 0; round < 60 && !entered; round++) {
    const list = buttons()
    if (!list.length) break
    const talk = list.find(button => label(button).includes('说话'))
    const person = list.find(isPerson)
    if (talk) { click(talk); entered = true }
    else if (person) click(person)
    else press('ArrowDown')
  }
  for (let round = 0; round < 24 && entered && !talked; round++) {
    const list = buttons()
    if (!list.length) break
    if (list.some(button => label(button).includes('说话'))) { talked = true; break }
    const cancel = list.find(button => label(button).includes('取消'))
    click(list.find(button => button !== cancel) ?? list[0])
  }
  if (!entered) problem('网页上找不到“说话”这一项：打开人的菜单里没有它（说话这条路可能断了）')
  else if (!talked) problem('进了说话之后 24 拍还没回到人物菜单：一句话要么说不完，要么说完没回菜单')

  // 按一串数字和 Esc，模拟玩家乱点
  for (const key of ['1', '2', '3', '4', 'Escape', '5', 'f', '1']) press(key)

  // ---- 一屏放不下时网页这一层要分页 ----
  // 引擎的 `choices` 是给全的（基础检查按 id 点路），所以“一屏放几行”只能在这里做。
  // 找一个词特别多的空：小蒂 → 说话 → 问一问 → 问某人是什么身份 → 小蒂（身份词无需先见过）。
  press('n')
  const clickLabel = wanted => {
    const found = buttons().find(button => labelOf(button).includes(wanted))
    if (!found) return false
    click(found)
    return true
  }
  let opened = false
  for (let round = 0; round < 30 && !opened; round++) {
    if (!clickLabel('小蒂')) { press('ArrowDown'); continue }
    opened = true
  }
  if (!opened) problem('重开一局之后点不到小蒂：网页的开局和引擎的对不上')
  else if (!clickLabel('说话')) problem('小蒂的菜单里没有“说话”')
  else if (!clickLabel('问一问')) problem('进去之后没有“问一问”这种句型')
  else if (!clickLabel('问某人是什么身份') || !clickLabel('小蒂')) {
    console.log('DEBUG buttons:', buttons().map(labelOf).join(' | '))
    problem('没有打开小蒂的身份词池')
  }
  else {
    const pager = () => buttons().find(button => /换一批（第/.test(labelOf(button)))
    const labelNow = () => buttons().map(labelOf).join('｜')
    if (!pager()) problem('超过九个词的空没有出现“换一批”：网页会一次糊一堵墙')
    else {
      const shown = buttons().filter(button => !/换一批（第|取消/.test(labelOf(button)))
      if (shown.length > 9) problem(`一屏放了 ${shown.length} 个词，比 9 多`)
      const before = labelNow()
      click(pager())
      if (!/换一批（第 2\//.test(labelOf(pager() ?? new Element()))) problem('点了“换一批”，页码没变')
      if (labelNow() === before) problem('点了“换一批”，这一屏一个字没变')
      if (!/取消/.test(labelOf(buttons().at(-1) ?? new Element()))) problem('翻页之后“取消”不在最后一项')
    }
  }

  if (log.children.length < 3) problem('玩了几十步，日志还是只有几行')
  if (log.children.length > 200) problem(`日志没有裁剪，已经有 ${log.children.length} 行`)
} catch (error) {
  problem(`网页代码抛错：${error?.stack ?? error}`)
}

console.log(`网页假件跑了一遍：日志 ${log.children.length} 行、最后一屏 ${buttons().length} 个选项。`)
for (const text of problems) console.log(`- ${text}`)
console.log(problems.length ? `${problems.length} 个问题。` : '没有发现问题。')

// node checks/a2-web.mjs --dump：把这台机器上看不见的那一屏打出来（没有浏览器时靠它看版面）。
if (process.argv.includes('--dump')) {
  console.log('\n=== 现在这一屏 ===')
  console.log(`〔${elements.get('place').textContent}〕 ${elements.get('status').textContent}`)
  console.log(elements.get('scene').textContent)
  console.log('—— 地图 ——')
  console.log(elements.get('map').textContent)
  if (elements.get('prompt').textContent) console.log(elements.get('prompt').textContent)
  console.log('—— 选项 ——')
  console.log(buttons().map((button, index) => `${index + 1}. ${labelOf(button)}`).join('\n'))
  console.log('—— 日志最后几行 ——')
  console.log(log.children.slice(-8).map(child => child.textContent).join('\n'))
}
process.exitCode = problems.length ? 1 : 0
