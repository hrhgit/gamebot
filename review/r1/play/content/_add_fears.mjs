import { readFileSync, writeFileSync } from 'node:fs'

// a1 扫出来的：`fears(...)` 从来没被设过，所以 42 个人的"问怕什么"一次都不会触发。
// 修法（我选的那条）：加 `fears` 字段，词表新开一类 `dread:`——**怕的是事，不是心情**。
// 「我怕他醒过来」和「我怕」不是一回事；照 mood 绑会说出「他怕<心情>」这种不准确的话。

const dreads = {
  'dread:son_unrecognized': '儿子回来时认不出自己',
  'dread:letter_never_written': '那封信根本没人写',
  'dread:facing_the_king': '去见他',
  'dread:bridge_collapse': '桥塌了',
  'dread:he_wakes': '他醒过来，发现这些日子是别人替他过的',
  'dread:loose_ends': '账上有一笔对不上',
  'dread:wrong_orders': '自己记的东西是错的',
  'dread:no_answer': '查不出所以然',
  'dread:road_closed': '路断在自己手上',
  'dread:dismissed': '被赶走',
  'dread:paper_void': '那张纸作废',
  'dread:not_enough_food': '人来了饭菜不够',
  'dread:the_lake_collects': '有一天湖来收她的东西',
  'dread:it_counts_me': '它开始数自己',
  'dread:forgotten': '没有人记得他的名字',
  'dread:another_war': '再来一场仗',
  'dread:being_found': '被人找到',
  'dread:empty_shelves': '药架上什么都没有了',
  'dread:wolves_in_village': '狼进村',
  'dread:river_dry': '河干了',
  'dread:father_stays': '她爹一直不出来',
  'dread:home_untended': '家里的事一直没人管',
  'dread:fields_lost': '田归到别人名下',
  'dread:those_months': '有人来问那三个月',
  'dread:gate_closes_early': '城门关太早，家里人进不来',
  'dread:the_back_table': '最里面那张桌子',
  'dread:the_horse_question': '有人来问那匹马',
  'dread:the_dream': '又梦见湖边跪着的人',
  'dread:inspection': '官府来查货',
  'dread:someone_faster': '有人比他快一步',
  'dread:winter': '冬天',
  'dread:silence_in_the_room': '唱完了没有人出声',
  'dread:rain': '下雨',
  'dread:erased': '话没说完就有人替他说完',
  'dread:the_tree_again': '再看见那棵树',
  'dread:nothing_to_hold': '日子空得连桶都不用装',
  'dread:serving_them': '继续给那些人送肉',
  'dread:standing_up': '站起来',
  'dread:another_empty_day': '今天也白等',
  'dread:nothing_at_all': '什么都没有',
}

const fears = {
  'char:ferryman': 'dread:river_dry',
  'char:smith': 'dread:son_unrecognized',
  'char:innkeeper': 'dread:letter_never_written',
  'char:old_priest': 'dread:facing_the_king',
  'char:child_ti': 'dread:nothing_at_all',
  'char:old_soldier': 'dread:another_war',
  'char:watchman': 'dread:home_untended',
  'char:bridge_troll': 'dread:bridge_collapse',
  'char:queen': 'dread:he_wakes',
  'char:steward': 'dread:loose_ends',
  'char:royal_healer': 'dread:no_answer',
  'char:captain': 'dread:wrong_orders',
  'char:caravan_master': 'dread:road_closed',
  'char:herb_woman': 'dread:empty_shelves',
  'char:witch': 'dread:the_lake_collects',
  'char:lake_keeper': 'dread:it_counts_me',
  'char:lake_spirit': 'dread:nothing_at_all',
  'char:ghost_soldier': 'dread:forgotten',
  'char:kitchen_girl': 'dread:not_enough_food',
  'char:tax_collector': 'dread:fields_lost',
  'char:cathedral_monk': 'dread:those_months',
  'char:city_child': 'dread:gate_closes_early',
  'char:tavern_boy': 'dread:the_back_table',
  'char:stable_hand': 'dread:the_horse_question',
  'char:hunter': 'dread:wolves_in_village',
  'char:swamp_frog': 'dread:nothing_at_all',
  'char:grave_digger': 'dread:the_dream',
  'char:lake_girl': 'dread:father_stays',
  'char:iron_monger': 'dread:inspection',
  'char:message_runner': 'dread:someone_faster',
  'char:fisherman': 'dread:river_dry',
  'char:flower_girl': 'dread:winter',
  'char:deserter': 'dread:being_found',
  'char:minstrel': 'dread:silence_in_the_room',
  'char:beggar': 'dread:rain',
  'char:king_courier': 'dread:erased',
  'char:noble': 'dread:paper_void',
  'char:maid': 'dread:dismissed',
  'char:lost_traveler': 'dread:the_tree_again',
  'char:cooper': 'dread:nothing_to_hold',
  'char:butcher': 'dread:serving_them',
  'char:border_guard': 'dread:nothing_at_all',
  'char:pilgrim': 'dread:standing_up',
  'char:patient': 'dread:another_empty_day',
}

// 1) 词表
const namesPath = 'content/names.json'
const names = JSON.parse(readFileSync(namesPath, 'utf8'))
for (const [id, name] of Object.entries(dreads)) names.names[id] = name
const namesText = JSON.stringify(names, null, 2)
JSON.parse(namesText)
writeFileSync(namesPath, namesText + '\n', 'utf8')

// 2) 每个人加 fears
const peoplePath = 'content/people.json'
const people = JSON.parse(readFileSync(peoplePath, 'utf8'))
for (const person of people.people) {
  const fear = fears[person.id]
  if (!fear) continue
  person.fears = [fear]
}
const peopleText = JSON.stringify(people, null, 2)
JSON.parse(peopleText)
writeFileSync(peoplePath, peopleText + '\n', 'utf8')

const without = Object.keys(fears).length
console.log(`dread 词条 ${Object.keys(dreads).length} 个，给 ${without} 个人加上了 fears`)
