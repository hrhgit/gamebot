import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const bell = file.traits.bell
if (!bell.menu.some(item => item.does === 'look_at_the_scraped_line')) {
  bell.menu.push({
    label: '凑近看被刮掉的那行',
    does: 'look_at_the_scraped_line',
    shown_when: { fact: 'at($target, loc:castle_tower_top)' }
  })
}
file.actions.look_at_the_scraped_line = {
  meaning: '就着光看钟身上被凿掉的那一行（只看得见剩下的笔画）',
  needs: [],
  changes: [],
  text: '（你把脸凑近钟身，就着天光看那几个剩下的笔画。）被凿过的地方比别处低下去一层，起着毛刺。笔画只剩下两横和一点，横的两头有一个是回锋。（你退开半步再看，还是认不出。钟身上有一层薄灰，只有那一片被摸得只剩下铜色。）'
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('钟多了一个动作')
