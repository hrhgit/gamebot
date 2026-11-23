import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/people.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
for (const person of data.characters) {
  if (person.id !== 'char:captain') continue
  person.greeting = '外庭受管。你要往哪儿去，说一句，我记下来。（他把本子翻到空着的那一页。）'
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log('洛德只许诺他能做到的：记"你往哪儿去"')
