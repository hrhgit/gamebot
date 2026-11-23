import { readFileSync, writeFileSync } from 'node:fs'
const path = 'behaviors/world_props.json'
let raw = readFileSync(path, 'utf8')

// 1) 撤掉刚才那套「再敲一次这道门」（多一个动词只会让门口更挤）
const menuStart = raw.indexOf('        {\n          "label": "再敲一次这道门",')
const menuEnd = raw.indexOf('        {\n          "label": "提起她答应过的那一次",')
if (menuStart < 0 || menuEnd < 0) throw new Error('菜单块找不到')
raw = raw.slice(0, menuStart) + raw.slice(menuEnd)

const actStart = raw.indexOf('    "beg_queen_after_the_warning": {')
const actEnd = raw.indexOf('    "wade": {')
if (actStart < 0 || actEnd < 0) throw new Error('动作块找不到')
raw = raw.slice(0, actStart) + raw.slice(actEnd)

// 2) 真正的修：失败不该把这道门永久关上。同一个动词，被赶开过就更难敲。
const oldShown = `      "shown_when": {
        "all": [
          {
            "fact": "not queen_had_you_watched(player)"
          },
          {
            "fact": "not queen_lets_you_in(player)"
          }
        ]
      }
    },
    "wade": {`
const newShown = `      "shown_when": {
        "fact": "not queen_lets_you_in(player)"
      }
    },
    "wade": {`
if (!raw.includes(oldShown)) throw new Error('beg_queen 的 shown_when 找不到')
raw = raw.replace(oldShown, newShown)

// 3) 被赶开过的人再敲，难度加两级（不是关死，是更难）
const oldBonus = `        "bonus": [
          {
            "when": {
              "fact": "queen_knows_you_carry_nothing(player)"
            },
            "add": 1
          }
        ],`
const newBonus = `        "bonus": [
          {
            "when": {
              "fact": "queen_knows_you_carry_nothing(player)"
            },
            "add": 1
          },
          {
            "when": {
              "fact": "queen_had_you_watched(player)"
            },
            "add": -2
          }
        ],`
if (!raw.includes(oldBonus)) throw new Error('beg_queen 的 bonus 找不到')
raw = raw.replace(oldBonus, newBonus)

writeFileSync(path, raw, 'utf8')
const check = JSON.parse(raw)
const action = check.actions.beg_queen
console.log('beg_queen.shown_when = ' + JSON.stringify(action.shown_when))
console.log('beg_queen.bonus = ' + JSON.stringify(action.check.bonus))
console.log('还有 beg_queen_after_the_warning 吗：' + Object.keys(check.actions).some(n => n.includes('after_the_warning')))
