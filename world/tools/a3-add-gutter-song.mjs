import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_songs.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'song_about_the_gutter'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '洛可把城里那句「檐沟」编成了歌（a1 的 the_hall_records_the_gutter）',
  who: 'loc:inn',
  when: { tick: true },
  if: [
    { fact: 'at(player, loc:inn)' },
    { fact: 'at(char:minstrel, loc:inn)' },
    { fact: 'the_hall_records_the_gutter(player)' },
    { fact: 'not minstrel_sang_about_the_gutter(player)' }
  ],
  then: [
    { say: '{tell: at(char:minstrel, loc:inn)}', to: 'player', narration: true, text: '（他压着弦唱，声音很轻。）「檐沟漏水，漏了三夜；册子上写着一行，比水还干。」（他抬眼看门口。）城里来的客人说，现在什么都叫檐沟。' },
    { now: 'minstrel_sang_about_the_gutter(player)' }
  ]
})
writeFileSync('tools/story_songs.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('草稿：' + file.rules.length + ' 条')
