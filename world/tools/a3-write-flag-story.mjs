import { writeFileSync } from 'node:fs'
const rules = {
  about: '村口的旗：谁摘的、为什么摘、挂不挂回去。三件小事串成一条村里的线——它不解决主线，但它让村子有态度，而且玩家的选择留在世界里。',
  rules: [
    {
      id: 'flag_ti_saw_who_took_it_down',
      meaning: '打量小蒂，她已经知道旗的事被捅开了：说看见谁扛的梯子',
      who: 'char:child_ti',
      when: { saw: '$who: look(on=$self)' },
      if: [{ fact: 'not told_flag_witness($self)' }],
      then: [
        { say: '{tell: fears($self, char:steward)}', to: 'player', text: '（她把声音压得很低。）我看见了。天没亮，恩德扛着梯子往岔口走。（她往箍桶铺那边瞟了一眼。）他摘下来折了四折，抱回去了。' },
        { now: 'told_flag_witness($self)' },
        { now: 'knows(player, secret:flag_taken)' },
      ],
    },
    {
      id: 'flag_cooper_admits_he_has_it',
      meaning: '恩德承认旗在他那儿，并说出为什么摘',
      who: 'char:cooper',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'knows(player, secret:flag_taken)' },
        { fact: 'not told_flag_reason($self)' },
      ],
      then: [
        { say: '{tell: fears($self, char:steward)}', to: 'player', text: '（他把手里的桶箍放下，手在围裙上擦了两下。）旗在我这儿。……你别嚷嚷。挂着旗，全村就是替城里作了保。王上不出面，谁作保谁倒霉——我不替七十户人作保。' },
        { now: 'told_flag_reason($self)' },
      ],
    },
    {
      id: 'flag_marta_has_another_version',
      meaning: '玛尔塔说旗不是恩德自己要摘的：是城里来的人让他摘的',
      who: 'char:innkeeper',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'knows(player, secret:flag_taken)' },
        { fact: 'not told_flag_other_version($self)' },
      ],
      then: [
        { say: '{tell: knows($self, ?)}', to: 'player', text: '（她把手里的碗放下。）恩德？他那个人连梯子都扛不利索。（她压低声音。）是城里来的人让他摘的。他替人顶着——顶得还挺高兴，因为能跟人说“是我摘的”。' },
        { now: 'told_flag_other_version($self)' },
        { now: 'knows(player, secret:flag_other_version)' },
      ],
    },
    {
      id: 'flag_ti_when_it_is_back_up',
      meaning: '旗挂回去之后，小蒂抬头看了',
      who: 'char:child_ti',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'hoisted_the_flag(player)' },
        { fact: 'not told_flag_relief($self)' },
      ],
      then: [
        { say: '{tell: feels($self, mood:relieved)}', to: 'player', text: '（她抬头看了一眼，很快又低下来。）旗回去了。（她踢了一下地上的石子。）我娘说别抬头看。我抬头了。' },
        { now: 'told_flag_relief($self)' },
      ],
    },
    {
      id: 'flag_cooper_after_it_is_back_up',
      meaning: '旗挂回去之后，恩德什么都不说，把桶箍敲紧一圈',
      who: 'char:cooper',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'hoisted_the_flag(player)' },
        { fact: 'not told_flag_after($self)' },
      ],
      then: [
        { say: '{tell: feels($self, mood:ashamed)}', to: 'player', text: '（他往岔口那边看了一眼，没有抬头看杆顶。）……风大。（他把桶箍又敲紧了一圈，敲得很轻，怕它裂。）' },
        { now: 'told_flag_after($self)' },
      ],
    },
    {
      id: 'flag_marta_after_it_stays_bare',
      meaning: '杆子空着走了，玛尔塔只在收拾桌子时提一句',
      who: 'char:innkeeper',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'left_the_pole_down(player)' },
        { fact: 'not told_flag_bare($self)' },
      ],
      then: [
        { say: '{tell: fears($self, char:steward)}', to: 'player', text: '（她擦着桌子，没抬头。）杆子还空着。（抹布停了一下。）也好。风大，旗挂不住。' },
        { now: 'told_flag_bare($self)' },
      ],
    },
    {
      id: 'flag_leaving_man_waits_one_more_day',
      meaning: '旗挂回去了，老周决定再等一天',
      who: 'char:leaving_man',
      when: { saw: '$who: look(on=$self)' },
      if: [
        { fact: 'hoisted_the_flag(player)' },
        { fact: 'not told_flag_wait($self)' },
      ],
      then: [
        { say: '{tell: wants($self, mood:patience)}', to: 'player', text: '（他把包袱往肩上提了提，又放下。）旗回去了。（他看着杆子。）那我再等一天。一天。' },
        { now: 'told_flag_wait($self)' },
      ],
    },
  ],
}
writeFileSync('rules/story_flag.json', JSON.stringify(rules, null, 2) + '\n', 'utf8')
console.log(`${rules.rules.length} 条`)
