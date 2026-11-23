import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
let raw = readFileSync(path, 'utf8')
if (raw.includes('beg_queen_after_the_warning')) { console.log('已经改过了'); process.exit(0) }

// 1) 菜单里多一项：被赶开过之后还能再敲一次
const menuAnchor = '        {\n          "label": "提起她答应过的那一次",'
if (!raw.includes(menuAnchor)) throw new Error('找不到菜单锚点')
const menuItem = `        {
          "label": "再敲一次这道门",
          "does": "beg_queen_after_the_warning",
          "shown_when": {
            "all": [
              {
                "fact": "queen_had_you_watched($actor)"
              },
              {
                "fact": "not queen_lets_you_in($actor)"
              }
            ]
          }
        },
`
raw = raw.replace(menuAnchor, menuItem + menuAnchor)

// 2) 动作：她记得你，所以更难；三档都不把这道门关死
const actionAnchor = '    "wade": {'
if (!raw.includes(actionAnchor)) throw new Error('找不到动作锚点')
const action = `    "beg_queen_after_the_warning": {
      "meaning": "被赶开过一次之后再敲这道门（她记得你，所以更难；但门没有关死）",
      "needs": [],
      "changes": [],
      "event": "$actor: beg_queen(on=$target, result=$outcome)",
      "check": {
        "attribute": "charm",
        "difficulty": 11
      },
      "outcomes": {
        "success": {
          "text": "（你又站到门前。她认得你的脚步。）「……你又来了。」（她把门拉开一条缝，只够一个人侧身。）「说。就一句。」（她侧过身去。）",
          "changes": [
            {
              "now": "queen_lets_you_in(player)"
            }
          ]
        },
        "partial": {
          "text": "（门里没有开。）「我知道你还在。」（有东西擦过地板，慢，像有人在门后坐下了。）「今天不行。」",
          "changes": [
            {
              "now": "queen_will_hear_you_again(player)"
            }
          ]
        },
        "failure": {
          "text": "「莉。」（她连你叫什么都没问。）「让他站在门外。」（走廊尽头有人走过来，脚步很稳。）",
          "changes": []
        }
      },
      "shown_when": {
        "all": [
          {
            "fact": "queen_had_you_watched(player)"
          },
          {
            "fact": "not queen_lets_you_in(player)"
          }
        ]
      }
    },
`
raw = raw.replace(actionAnchor, action + actionAnchor)
writeFileSync(path, raw, 'utf8')
const check = JSON.parse(raw)
console.log('改好：' + Object.keys(check.actions).filter(name => name.includes('beg_queen')).join(', '))
