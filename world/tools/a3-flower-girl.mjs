import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/people.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const girl = file.characters.find(person => person.id === 'char:flower_girl')
if (!girl) throw new Error('找不到妮')
// 原来写"花是从路边采的"，和她的 persona（从城外一个老婆子那儿进的）打架；
// 而且 a1 那条小事件里篮子里只剩一枝白花，留给喷泉边那个孩子。第二眼该先看见它。
girl.desc = '一个十七八岁的姑娘，篮子里只剩几枝过了时候的花。最里面那枝是白的，还立着。她的手指是冷的。'
girl.text = '篮子里的花茎都剪过两回：一回在底下，剪得齐；一回在离花头一寸的地方，剪歪了。她隔一会儿把最蔫的那枝往下压一压，把最里面那枝白花往上提一点。'
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(girl.desc)
console.log(girl.text)
