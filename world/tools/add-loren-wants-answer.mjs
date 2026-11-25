// 复核：「追问洛恩所得回答笼统且由莉代答」——**「洛恩想要安稳。」** 泛泛，也没说和主线的哪一处连着。
//
// 这一条比那句通用回答更具体（它写明问的是谁），所以会先赢：
// **莉说的不是"他想要安稳"，而是"安稳"在这个人身上长什么样。**
//
//   node tools/add-loren-wants-answer.mjs
import { readFileSync } from 'node:fs'
import { writeJsonAtomic } from './write-json.mjs'

const path = new URL('../rules/characters.json', import.meta.url)
const doc = JSON.parse(readFileSync(path, 'utf8'))

const rule = {
  id: 'maid_says_what_loren_wants_in_particular',
  meaning: '问莉「洛恩想要什么」：她不说"安稳"那两个字，她说的是安稳在西关值夜的人身上长什么样',
  who: 'char:maid',
  when: { heard: '{ask: wants(char:watchman, $what)}' },
  if: [{ fact: 'not told_about_loren(char:maid)' }],
  then: [
    {
      say: '{answer: wants(char:watchman, $what)}',
      text: '他不想要什么。（她想了一下。）他想要的是不用再守那一夜。西关值夜的人三年换一批，他值了五年，没跟人提过。',
    },
    { now: 'told_about_loren(char:maid)' },
  ],
}

const index = doc.rules.findIndex(item => item.id === rule.id)
if (index >= 0) doc.rules[index] = rule
else doc.rules.push(rule)

writeJsonAtomic(path, doc)
console.log(`莉关于洛恩的回答改具体了（共 ${doc.rules.length} 条）`)
