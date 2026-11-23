// 洛可把别处发生的事编成歌。他一首一首唱，唱过的不再唱。
// 挂客栈这一格：玩家站在客栈里、洛可也在，就唱一首。每首一次性，锁在 minstrel_sang_* 上。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const path = 'rules/story_songs.json'
const file = existsSync(path)
  ? JSON.parse(readFileSync(path, 'utf8'))
  : { about: '洛可的歌：世界里发生过的事，从客栈的火塘边传出来。', rules: [] }

const songs = [
  {
    id: 'song_about_the_cart',
    fact: 'old_zhou_left_the_village(player)',
    lock: 'minstrel_sang_about_the_cart(player)',
    text: '（洛可把琴横在膝上，弹了两句，没唱，先念了词。）「车往北，绳朝南，压锅的那块石头还搁在门槛上。」（他按住弦。）押得不好。可这是真事。'
  },
  {
    id: 'song_about_the_counting',
    fact: 'knows_third_company_count(player)',
    lock: 'minstrel_sang_about_the_counting(player)',
    text: '（他一个音一个音地数着弹。）「一二三，数到七就忘；二十一道横，刻石头的人先走。」（他停下来。）荒丘那边的调子是散的，我给它配了个尾巴。'
  },
  {
    id: 'song_about_the_empty_granary',
    fact: 'city_learns_the_granary_is_empty(player)',
    lock: 'minstrel_sang_about_the_empty_granary(player)',
    text: '（他坐得低了些，声音也小。）「满仓满仓，画了三年的押；桶里没有粮，印还是红的。」（他往门口看了一眼。）今天来的客人点热的，没人点酒。'
  },
  {
    id: 'song_about_the_deserter',
    fact: 'captain_told_you_about_the_empty_search(player)',
    lock: 'minstrel_sang_about_the_deserter(player)',
    text: '（他只弹了四句，很短。）「林子里那个人，名字划掉一行；去找的人回来了，说里面没有人。」（他把手压在弦上。）队长爱听这个。他不承认。'
  },
  {
    id: 'song_about_the_fields',
    fact: 'tax_ledger_kept_the_fields(player)',
    lock: 'minstrel_sang_about_the_fields(player)',
    text: '（他换了根弦，调子亮一点。）「簿子摊开，印落下去；田还是那些田，人还是那些人。」（他笑了。）柳渡那边今年有歌唱了。'
  }
]

const have = new Set(file.rules.map(rule => rule.id))
for (const song of songs) {
  if (have.has(song.id)) continue
  file.rules.push({
    id: song.id,
    meaning: `洛可把这件事编成了歌（${song.fact}）`,
    who: 'loc:inn',
    when: { tick: true },
    if: [
      { fact: 'at(player, loc:inn)' },
      { fact: 'at(char:minstrel, loc:inn)' },
      { fact: song.fact },
      { fact: `not ${song.lock}` }
    ],
    then: [
      { say: '{tell: at(char:minstrel, loc:inn)}', to: 'player', narration: true, text: song.text },
      { now: song.lock }
    ]
  })
}

writeFileSync('tools/story_songs.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`草稿：${file.rules.length} 条`)
