import { readFileSync, writeFileSync } from 'node:fs'
const peopleFile = 'content/people.json'
const people = JSON.parse(readFileSync(peopleFile, 'utf8'))
for (const person of people.characters) {
  if (person.greeting === '现在不是见客的时候。有事请到前庭登记。') {
    person.greeting = '现在不是见客的时候。（他把手里的纸翻过来压住。）你有什么事，说给我听，我记下来。'
  }
}
writeFileSync(peopleFile, JSON.stringify(people, null, 2) + '\n', 'utf8')
console.log('塞维尔改成"说给我听，我记下来"')
