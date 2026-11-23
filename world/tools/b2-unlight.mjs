// 旁白只写「他做了什么」，不写「他注意到了什么」（a3/a2 的口径）。
// 把那些"替玩家打光"的旁白删成动作。
import { readFileSync, writeFileSync } from 'node:fs'

const edits = [
  ['behaviors/branch_deserter.json', '摸法跟刚才你的摸法不一样——他是横着摸的，一下一下，像在数。', '摸法跟刚才你的摸法不一样——他是横着摸的，一下一下。'],
  ['behaviors/branch_deserter.json', '让出一块地方——不是给你让的，是不想挨着。', '让出一块地方。'],
  ['behaviors/branch_deserter.json', '「比这儿强。」他说完自己愣了一下——他在这儿住了二十一年，说的是「比这儿强」。', '「比这儿强。」他说完自己愣了一下。'],
  ['behaviors/branch_deserter.json', '又在旁边重刻了一遍，写全了。刻的人怕过，后来又改了主意。', '又在旁边重刻了一遍，写全了。'],
  ['behaviors/branch_deserter.json', '（他大概每天按一下。）', '（那一小块比别处亮。）'],
  ['behaviors/branch_deserter.json', '横的末端往上挑——这个字是从上面起笔的。', '横的末端往上挑。'],
  ['behaviors/branch_deserter.json', '（他还是派人去了林口——只是不再让你知道结果。）', '（他还是派人去了林口。）'],
  ['rules/branch_deserter.json', '（他认出你了。他把脸转开，转得很慢，像怕动作大了会惊着谁。）', '（他把脸转开，转得很慢。）'],
]

for (const [file, from, to] of edits) {
  const text = readFileSync(file, 'utf8')
  if (!text.includes(from)) throw new Error(`没找到：${file} :: ${from}`)
  writeFileSync(file, text.replace(from, to), 'utf8')
}
console.log('改掉 ' + edits.length + ' 处旁白')
