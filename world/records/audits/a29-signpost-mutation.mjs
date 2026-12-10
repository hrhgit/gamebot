/*
 * 反事实：把玩家 1 报的那句话原样塞回她嘴里（「路上那几辆车，先弄清楚要往哪儿」）。
 * 预期红：⑤c「可能是在替玩家指路」——因为她提到了「那几辆车」这个玩家能去的东西。
 * 这正是 pt-32 试玩现场，所以这条负控证明「自动化那一半」真的抓得到。
 */
export const label = '把 pt-32 试玩报的那句「替玩家指路」塞回她嘴里'
export const watch = 'content/parts/a29-east.json'

export async function mutate(root) {
  const { readFileSync, writeFileSync } = await import('node:fs')
  const file = root + '/content/parts/a29-east.json'
  const part = JSON.parse(readFileSync(file, 'utf8'))
  const hag = part.menus.find(menu => menu.id === 'menu:a29_reed_hag')
  const option = hag.options.find(row => row.id === 'ask_about_the_road')
  option.text = '「往北。走一段上官道，官道通城。」\n她把手放下。「我不去。这双脚走不到。」\n停了停：「你也别急着去。路上那几辆车，先弄清楚要往哪儿。」'
  writeFileSync(file, JSON.stringify(part, null, 2))
}
