// 渡口两个人不在了之后，格里姆会问一句。不是评价玩家，是他自己发现少了一个。
import { readFileSync, writeFileSync, existsSync } from 'node:fs'

const path = 'rules/story_ferry_echoes.json'
const file = existsSync(path)
  ? JSON.parse(readFileSync(path, 'utf8'))
  : { about: '渡口的回声：格里姆注意到等他船的人少了。', rules: [] }

const echoes = [
  {
    id: 'ferryman_noticed_the_woman_stopped_coming',
    fact: 'gave_up(char:waiting_woman)',
    lock: 'ferryman_said_she_stopped_coming(player)',
    text: '（他把船绳绕好，抬头往对岸看了一眼。）那边那个女人……今天没来。（停了一下。）她来了三年，天天早起。船停了以后也来。（他把绳子松开又绕紧。）'
  },
  {
    id: 'ferryman_noticed_the_dog_left',
    fact: 'left_the_wharf(char:dog)',
    lock: 'ferryman_said_the_dog_left(player)',
    text: '（他往栈桥上看了看。）狗呢。（他问自己。）昨天还趴在那儿。（他把手在裤子上擦了擦。）它自己会找吃的，饿不死。'
  }
]

const have = new Set(file.rules.map(rule => rule.id))
for (const echo of echoes) {
  if (have.has(echo.id)) continue
  file.rules.push({
    id: echo.id,
    meaning: `格里姆注意到${echo.fact}`,
    who: 'char:ferryman',
    when: { saw: '$who: look(on=$self)' },
    if: [
      { fact: echo.fact },
      { fact: 'at($self, loc:wharf_jetty)' },
      { fact: `not ${echo.lock}` }
    ],
    then: [
      { say: '{tell: at($self, loc:wharf_jetty)}', to: 'player', text: echo.text },
      { now: echo.lock }
    ]
  })
}

writeFileSync('tools/story_ferry_echoes.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`草稿：${file.rules.length} 条`)
