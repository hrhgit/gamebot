// 兜底回答里的 `unknown`：**别把“不知道”塞进句子的名词位**。
//
// 原来是这样渲染的：
//   “半截蜡烛在不知道手上。”、“阿尔玛想要不知道。”、“提姆知道不知道。”
//
// 这些句子的结构没错，是**把“不知道”当成了一个东西**。兜底该说的是一句人话。
//
//   node tools/fix-unknown-answers.mjs
import { readFileSync, writeFileSync } from 'node:fs'

const path = new URL('../rules/talk_fallback.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const LINES = {
  ask_open_at_unknown: '（他想了想。）这我说不上来。',
  ask_open_wants_unknown: '他想要什么，我可不清楚。',
  ask_open_feels_unknown: '他心里怎么想，我说不准。',
  ask_open_is_unknown: '他是干什么的，我还真说不上。',
  ask_open_likes_unknown: '他喜欢什么，我没听人说过。',
  ask_open_knows_nothing: '他知道什么，我不敢替他讲。',
  ask_open_who_knows_nobody: '这事儿没人知道。（他把声音压低了。）问了也白问。',
}

let fixed = 0
for (const rule of doc.rules ?? []) {
  const line = LINES[rule.id]
  if (!line) continue
  // 句子本身不念出来，只留一句人话：`unknown` 一进句子就是“在不知道手上”
  rule.then = [{ say: '{answer nod: $what}', to: '$speaker', text: line }]
  fixed++
}

// 上面那句还引用了 $what，但没有 `$what` 绑定 → 换成不引用的形状
for (const rule of doc.rules ?? []) {
  if (!LINES[rule.id]) continue
  rule.then = [{ say: '{answer nod: is($self, $role)}', to: '$speaker', text: LINES[rule.id] }]
}

writeFileSync(path, JSON.stringify(doc, null, 2) + '\n')
console.log(`兜底回答改成一句人话：${fixed} 条`)
