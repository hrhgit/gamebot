# 前端试做：柳渡村子中心

目的：给「柳渡 · 一个沉睡的国王」试三种画面风格（ASCII / 传统 RPG / 纸艺立体书），看哪种合适。只是试做，不改引擎、不改 `world/` 下任何文件。

## 区域

`area: "village"` 里 `x 2–8, y 0–4` 的那些格子（约 32 格），开局点 `loc:village_road_fork`（柳渡·岔口，x5 y1）就在里面。

```
y\x   2          3            4            5            6            7            8
0                村道北口      村道·中段     村道东边
1                村道·南头     村道·东头     柳渡·岔口★   北野·田埂     北野          北野·靠河
2   铁匠铺       铁匠铺·炉边   广场·北边     广场·井台     广场·东头     柳渡·东街     柳渡·埠头
3   铁匠铺门口   广场·西头     柳渡·广场     广场·中央     广场·南头     东街·南段     埠头·栈桥
4   南街·北段    南街·哭声     小礼拜堂      小礼拜堂·祭坛 南街·东段     三只鸦客栈    客栈·后堂
```

开局在这片里的人：小蒂（岔口）、艾达（井台）、阿禾（广场北边）、伊沃（田埂）、阿尔玛（铁匠铺）、玛尔塔和洛可（客栈）、老柯（后堂）、布兰（祭坛）、格里姆（栈桥）、渡口的狗（埠头）、老周（村道北口）。东西有旗杆、井、井桶、告示板、炉子、祭坛、渡船、蜡烛、炖菜、酒等。
地图只讲关系：格子相邻不等于连通，**连通看每个地方的 `exits`**（有墙、有门）。`x/y` 只用来摆位置，不必画成严格网格。

## 引擎（直接用真的）

浏览器里能直接跑引擎，现成的字符版网页是最好的样板：`world/web/app.mjs`（约 200 行，读一遍就懂）。要点：

```js
import { Game } from '../../world/engine/game.mjs'
import { whereIs, thingsAt, heldBy, exitList, descOf, PLAYER } from '../../world/engine/model.mjs'
import { parts } from '../../world/web/world-data.js'   // 1.5 MB 打包好的世界
const game = new Game(parts); await game.useExternalTalk()
let { state: id, text } = game.handle({ op: 'new', seed: 1 })
game.handle({ op: 'choices', state: id })   // {mode:'walk'|'menu'|'talk', choices:[{id,label,kind}]}
game.handle({ op: 'choose', state: id, choice: 'move:north' })  // {state, text}
game.get(id)          // 状态快照：facts（"at(char:x, loc:y)"…）、numbers（health、hour）
game.world.places / game.world.things.get(id) / game.world.name(id) / isCharacter / isPerson
game.timeWord(state); facts 里有 "night(world)" 表示夜里
```

- 所有游戏内容（描述、对话、反应）都来自引擎返回的文字，前端只负责呈现，不自己编剧情。
- 菜单/说话是多层选项（`mode: 'menu' | 'talk'`，`kind: 'cancel'` 是返回），照 `app.mjs` 的做法接上即可。
- 玩家走出这片区域时，前端不用画外面，给个简单的提示/退化显示就行，游戏照常能玩。

## 运行

`node prototypes/serve.mjs`（在 `gamebot/` 下运行）→ `http://127.0.0.1:8130/prototypes/<风格>/`。服务根目录是 `gamebot/`。
