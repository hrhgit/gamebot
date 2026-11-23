import { readFileSync, writeFileSync } from 'node:fs'
const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'laoke_knows_what_a_full_axle_means'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '老周走了之后，老柯在客栈里说一句——他认得"给车轴上足了油"是什么意思',
  who: 'char:old_soldier',
  when: { saw: '$who: look(on=$self)' },
  if: [
    { fact: 'old_zhou_left_the_village(player)' },
    { fact: 'at($self, loc:inn)' },
    { fact: 'not laoke_said_about_the_axle(player)' }
  ],
  then: [
    {
      say: '{tell: at($self, loc:inn)}',
      to: 'player',
      text: '（老柯把杯子往桌子里推了推。）走了？（他没等你答。）三十七年。我在这儿三十一年。（他抬了抬下巴，朝北边。）他走以前把车轴上足了油。上那么足，是要走远路。'
    },
    { now: 'laoke_said_about_the_axle(player)' }
  ]
})
writeFileSync('tools/story_flag.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('草稿：' + file.rules.length + ' 条')
