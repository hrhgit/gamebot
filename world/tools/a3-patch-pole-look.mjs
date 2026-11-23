// 抬头看过那根空杆子，就该能挂旗：小蒂那句话已经把"以前有旗"说出口了，
// 菜单却还卡在"要知道旗是被摘的"这个事实上。补一条，把看见变成知道。
import { readFileSync, writeFileSync } from 'node:fs'

const path = 'rules/story_flag.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const id = 'flag_looking_up_at_the_empty_pole_is_knowing'
file.rules = file.rules.filter(rule => rule.id !== id)
file.rules.push({
  id,
  meaning: '抬头看空杆子：小蒂说出旗是被摘的，这一眼就算知道了（挂旗的菜单跟着开）',
  who: 'char:child_ti',
  when: { saw: 'player: look_up(at=item:village_flagpole)' },
  if: [{ fact: 'not knows(player, secret:flag_taken)' }],
  then: [
    {
      say: '{tell: not open(item:village_notice)}',
      to: 'player',
      text: '以前有旗的。收税的那天摘的，我看见了。（她也仰头看了一会儿。）杆上空了三天。'
    },
    { now: 'knows(player, secret:flag_taken)' }
  ]
})
writeFileSync('tools/story_flag.draft.json', JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log(`草稿：${file.rules.length} 条`)
