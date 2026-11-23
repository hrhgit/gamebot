import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_songs.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'song_about_the_paper'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '洛可唱那张免赋的纸（a1 的 noble_left_the_castle）：城门口的事，客栈里先有了调子',
  who: 'loc:inn',
  when: { tick: true },
  if: [
    { fact: 'at(player, loc:inn)' },
    { fact: 'at(char:minstrel, loc:inn)' },
    { fact: 'noble_left_the_castle(player)' },
    { fact: 'not minstrel_sang_about_the_paper(player)' }
  ],
  then: [
    { say: '{tell: at(char:minstrel, loc:inn)}', to: 'player', narration: true, text: '（他弹得很轻，像怕人听见。）「一张纸，过了三道门；袖子里空着，人先走了。」（他按住弦。）城里传的。纸比人先走。' },
    { now: 'minstrel_sang_about_the_paper(player)' }
  ]
})
writeFileSync('tools/story_songs.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('草稿：' + file.rules.length + ' 条')
