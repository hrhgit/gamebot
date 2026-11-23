import { readFileSync, writeFileSync } from 'node:fs'

// 1) 给恩德加一个 trait（他自己身上的菜单）
const peoplePath = 'content/people.json'
const people = JSON.parse(readFileSync(peoplePath, 'utf8'))
const cooper = people.characters.find(person => person.id === 'char:cooper')
if (!cooper) throw new Error('找不到恩德')
cooper.traits = Array.from(new Set([...(cooper.traits ?? []), 'cooper_at_the_pole']))
writeFileSync(peoplePath, JSON.stringify(people, null, 2) + '\n', 'utf8')

// 2) 他身上的两个动词：拔，还是别拔
const behavior = {
  about: '恩德被城里来的人逼着拔旗杆：他问玩家，是因为他不想自己拿主意。',
  traits: {
    cooper_at_the_pole: {
      meaning: '手里拿着桶箍、心里拿不定主意的箍桶匠',
      menu: [
        {
          label: '让他别拔',
          does: 'keep_the_pole_standing',
          shown_when: { all: [{ fact: 'the_man_asked_to_pull_the_pole($actor)' }, { fact: 'not the_pole_stays_up($actor)' }, { fact: 'not the_pole_comes_down($actor)' }] }
        },
        {
          label: '让他拔了吧',
          does: 'let_him_pull_the_pole',
          shown_when: { all: [{ fact: 'the_man_asked_to_pull_the_pole($actor)' }, { fact: 'not the_pole_stays_up($actor)' }, { fact: 'not the_pole_comes_down($actor)' }] }
        }
      ]
    }
  },
  actions: {
    keep_the_pole_standing: {
      meaning: '让恩德顶着不拔',
      needs: [],
      changes: [{ now: 'the_pole_stays_up(player)' }],
      text: '（你说了一句。他把桶箍又拿起来，指头在篾条上压了压。）我就说这杆子不是我的。（停了一下。）他说他会再来。'
    },
    let_him_pull_the_pole: {
      meaning: '让恩德把杆子拔了',
      needs: [],
      changes: [{ now: 'the_pole_comes_down(player)' }],
      text: '（他点点头，没有问为什么。）他拔的时候一句话都没说，拔完把土回填了，填得比原来平。'
    }
  }
}
writeFileSync('behaviors/story_flag_pole.json', JSON.stringify(behavior, null, 2) + '\n', 'utf8')
console.log('恩德多了「让他别拔 / 让他拔了吧」')
