import { readFileSync, writeFileSync } from 'node:fs'

// 1) 祭台平石那段 history 自相矛盾，而且和 b1 那条线（两个窝＝两个人）打架。
const placesPath = 'content/places.json'
const places = JSON.parse(readFileSync(placesPath, 'utf8'))
const altar = places.places.find(place => place.id === 'loc:lake_altar')
if (!altar) throw new Error('找不到祭台')
const before = altar.desc?.history ?? ''
altar.desc.history = '这块平石在湖边上，比村子老得多。石面上那两个窝，跪出来的年头不一样：一个跪下去就起来了，另一个在同一个地方跪了很多年，一年一次。'
places.places.find(place => place.id === 'loc:lake_altar').desc.history = altar.desc.history
writeFileSync(placesPath, JSON.stringify(places, null, 2) + '\n', 'utf8')

// 2) 湿衣服的女孩说「他就在屋里」——世界里没有叫「屋」的那一格。
const peoplePath = 'content/people.json'
const people = JSON.parse(readFileSync(peoplePath, 'utf8'))
const girl = people.characters.find(person => person.id === 'char:lake_girl')
if (!girl) throw new Error('找不到那个女孩')
const oldGreeting = girl.greeting
girl.greeting = '（她没有回头，先说了话。）你从窗户底下过的时候，看见我爹了吗？他就在水那边那间小屋里。我叫他，他不出来。'
writeFileSync(peoplePath, JSON.stringify(people, null, 2) + '\n', 'utf8')

console.log('祭台 history 旧：' + before)
console.log('祭台 history 新：' + altar.desc.history)
console.log('女孩 greeting 旧：' + oldGreeting)
console.log('女孩 greeting 新：' + girl.greeting)
