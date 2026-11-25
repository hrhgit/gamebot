
import fs from 'node:fs'
const p = 'behaviors/world_props.json'
const doc = JSON.parse(fs.readFileSync(p, 'utf8'))
const w = doc.actions.wade
w.outcomes.success.text = '水到腰，底下的石头滑。你一步一步挪，找着每一块能踩住的。（走到一半，手里那点水早漏光了。）等你踏上干地，腿已经不是自己的了。'
w.outcomes.success.changes = [
  { set: 'at', of: '$actor', to: 'loc:lake_island' },
  { set: 'holder', of: 'item:lake_water', to: null },
  ...w.outcomes.success.changes.filter(c => !(c.set === 'at' || c.now === 'waded_to_island(player)'))
]
w.outcomes.partial.text = '你蹚过去了，可是在最后一步踩空了，整个人湿到胸口。（手里的水也在那一下没了——你已经分不清哪一点是湖里的，哪一点是手里的。）水面上有一点动静，像是有什么翻了个身。'
w.outcomes.partial.changes = [
  { set: 'at', of: '$actor', to: 'loc:lake_island' },
  { set: 'holder', of: 'item:lake_water', to: null },
  ...w.outcomes.partial.changes.filter(c => !(c.set === 'at' || c.now === 'waded_to_island(player)'))
]
// 新动作：老鸦指过之后照着走，不掷骰
doc.actions.follow_the_stretch_he_pointed_at = {
  meaning: '守湖人指过那一段之后，照着他指的地方一步一步走过去（不用再掷一次）',
  needs: [],
  changes: [],
  event: '$actor: follow_the_stretch_he_pointed_at()',
  text: '（你盯着他刚才用脚尖点过的那块石头，一块一块往前挪。）水到腰，底下的石头比刚才稳——不是你走得比刚才好，是这一段本来就好走。（他没有下水，站在岸上，一直看着你到干地。）',
  outcomes: undefined
}
delete doc.actions.follow_the_stretch_he_pointed_at.outcomes
doc.actions.follow_the_stretch_he_pointed_at.changes = [
  { set: 'at', of: '$actor', to: 'loc:lake_island' },
  { set: 'holder', of: 'item:lake_water', to: null },
  { now: 'waded_to_island(player)' }
]
fs.writeFileSync(p, JSON.stringify(doc, null, 2) + '\n')
console.log('wade ok', JSON.stringify(doc.actions.wade.outcomes.success.changes))
console.log('new', JSON.stringify(doc.actions.follow_the_stretch_he_pointed_at.changes))
