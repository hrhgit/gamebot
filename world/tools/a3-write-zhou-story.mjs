import { writeFileSync } from 'node:fs'
const rules = {
  about: '老周要走：儿子在城里做工、三个月没来信。玩家可以让他知道"城里封了"，他就把包袱放下等开春——他留下这件事会被人看见。',
  rules: [
    {
      id: 'zhou_says_why_he_is_leaving',
      meaning: '打量老周：第一次把他要走的原因说清',
      who: 'char:leaving_man',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'at($self, loc:village_road_north)' },
        { fact: 'not told_zhou_reason($self)' },
      ],
      then: [
        { say: '{tell: wants($self, at(char:zhou_son, loc:capital))}', to: 'player', text: '（他把包袱换了个肩膀。）我儿子在城里做工，三个月没来信。（他看着北边。）我进去看看。看一眼就回来。' },
        { now: 'told_zhou_reason($self)' },
      ],
    },
    {
      id: 'zhou_hears_the_castle_is_sealed',
      meaning: '玩家知道城堡封了一层，说给老周听：他第一次犹豫',
      who: 'char:leaving_man',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'at($self, loc:village_road_north)' },
        { fact: 'knows(player, secret:castle_sealed)' },
        { fact: 'not told_zhou_sealed($self)' },
      ],
      then: [
        { say: '{tell: fears($self, secret:castle_sealed)}', to: 'player', text: '（他听完，把包袱从肩上放下来，拎在手里。）封了一层？（他往北边看了一眼。）那我去了也进不去。（他把包袱放在脚边，没有走。）' },
        { now: 'told_zhou_sealed($self)' },
        { now: 'knows(player, secret:zhou_waiting)' },
      ],
    },
    {
      id: 'zhou_decides_to_wait_for_the_thaw',
      meaning: '知道城里封了，过一会儿再看老周：他把包袱放下了',
      who: 'char:leaving_man',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'at($self, loc:village_road_north)' },
        { fact: 'told_zhou_sealed($self)' },
        { fact: 'not told_zhou_stays($self)' },
      ],
      then: [
        { say: '{tell: feels($self, mood:patient)}', to: 'player', text: '（他蹲下来，把包袱重新系了一遍，系完没有站起来。）那就等开春。（他抬头。）开春路通了，我再走。这几天我帮人扛东西。' },
        { now: 'told_zhou_stays($self)' },
        { now: 'old_zhou_stayed(player)' },
      ],
    },
    {
      id: 'marta_mentions_zhou_is_still_here',
      meaning: '老周留下之后，客栈里有人提起这件事',
      who: 'char:innkeeper',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'at($self, loc:inn)' },
        { fact: 'old_zhou_stayed(player)' },
        { fact: 'not told_zhou_stayed_marta($self)' },
      ],
      then: [
        { say: '{tell: is(char:leaving_man, ?)}', to: 'player', text: '（她往门外看了一眼。）老周还没走。天天在岔口帮人扛东西，扛完就坐那儿。（她把抹布搭在肩上。）他说等开春。开春路通不通，谁知道。' },
        { now: 'told_zhou_stayed_marta($self)' },
      ],
    },
  ],
}
writeFileSync('rules/story_zhou.json', JSON.stringify(rules, null, 2) + '\n', 'utf8')
console.log(`${rules.rules.length} 条`)
