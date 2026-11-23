import { readFileSync, writeFileSync } from 'node:fs'
const file = 'content/places.json'
const data = JSON.parse(readFileSync(file, 'utf8'))
const edits = {
  'loc:inn_back': {
    first: '后堂比前面暗，摆着一张长桌。桌上有一只空碗，牌收在一块布里，没有系。窗户正对着河。',
    wait: ['包牌的布角松了，露出几张的背面，磨得起了毛。', '空碗底上留着一圈干了的痕迹，像盛过什么稠的东西。'],
  },
  'loc:willow_north_tip': {
    wait: ['脚下有几根被压断的柳条，断口是白的——断的时候不久。', '柳条上挂着一小撮芦苇绒，从别处带来的，不是这儿的。'],
  },
  'loc:square_center': {
    wait: ['石板上有一圈没扫干净的麦壳，被人围着踩过一遍。', '地面正中那块石头比旁边亮，磨的。'],
  },
}
let n = 0
for (const place of data.places) {
  const edit = edits[place.id]
  if (!edit) continue
  if (edit.first) {
    if (typeof place.desc === 'string') place.desc = { first: edit.first, night: place.desc }
    else place.desc = { ...place.desc, first: edit.first }
  }
  if (edit.wait) place.wait = [...(place.wait ?? []), ...edit.wait]
  n++
}
writeFileSync(file, JSON.stringify(data, null, 2) + '\n', 'utf8')
console.log(`改了 ${n} 处`)
