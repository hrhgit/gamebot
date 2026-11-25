# hunter-follow 走过的路

## 2026-11-24 16:55–17:50 图恩的三处试玩问题

按要求先读 `rules/README.md`（算分：`specificity*1000 + if 条数`，点名 +1000）、`checks/README.md`（「兜底的作用域」「按玩家默认的那一步验」「检查本身要能红」「别把东西挪过去」）、`records/decisions/a1.md` 最后 20 条（读了 a1-22x–a1-261 那一大段；**注意 read 默认只给 2000 行**，第一遍只读到 a1-51 就停了，重新按 offset 读才看全）。

### 先自己复现，不照抄根因

1. 整份读了 `rules/branch_hunter.json`（388 行 / 13 条）和 `checks/a1-hunter.mjs`（5 段）。
2. 用 `checks/kit` 的 `openGame` + `game.go` 走了一遍（`tools/a3-play.mjs` 也能走，营地这一路不挡，用它看了玩家实际看到的字）：从开局走到黑松林·猎人营地、打招呼、搭把手、下套子、走开再回来连等 5 拍——**5 拍里一个字都不是他说的**，只有「你换了个脚站着。／树上钉着一块木板……」。三处缺口全部复现：
   - 等：没有任何反应；而且 `hunter_nights` 是在**第一次聊狼**时开始数的，不是套子下好之后，所以「等几夜」本来就没有自己的钟。
   - 火把：先给火把（还没聊狼）→「嗯。记着。」；问「你想要什么」→ 生成的「火把。狼不怕刀，怕火。」
   - 灰狼：盯着它（失败，它扑上来）→ 回营地打招呼，第二次仍是那句笼统的「嘘。——你走你的，别往空地看。」
3. 顺手量了几件事实：`waited(loc:pinewood_camp)` 由 `doWait` 每拍加一；`hunter_nights` 满 8 才停；`hunter_the_snares_hold` 要 `hunter_nights >= 4` 且他人在营地（他是 `active`，所以在别处也会走这一拍）。

### 走错的一步：**远处标了 active 的人不当目击者**

我的第一版想给「玩家撞见灰狼」造一个事实：6 条 `who: char:hunter` 的 `saw` 规则（`player: stare_down(on=char:grey_wolf)` 这一族），理由是「他是这片林子的猎人，空地那边的事他听得见」，而且他 `active: true`。

结果一条都不响。查了 `engine/game.mjs` 的 `advance`：

```js
const order = [...presentAll]
...
const witnesses = new Set([...order, here])      // ← 1656：先造目击者
for (const person of this.world.people) {        // ← 1658：才把 active 的人加进 order
  if (active) order.push(person.id)
}
```

**`witnesses` 里没有远处那些 `active` 的人**，所以他们只跑 `tick`、不吃 `saw`。这其实是对的（「目击反应只在现场触发」）——错的是我以为 `active` 等于「他看得见」。那 6 条是死代码，删掉（`rules/branch_hunter.json` 从 27 条回到 21 条）。

改走「读已有事实」：`wolf_charged(player)`（它扑过你）或 `not blocking(char:grey_wolf)`（它已经不在路上）。**这是一个妥协，我写进了交付说明**：「慢慢退开」成功这一档（狼还在原地、也没扑人）读不出来，要彻底解决得让狼的 6 个对策各落一个事实，那是 `behaviors/foes_world.json`（a3 的），我没动，只把「文件 + 原文 + 建议」写在决定里。

### 三次踩在「同一拍只跑一条」上

1. **套子那边的钟**：第一版给「等」加了一个自己的计数 tick 规则——立刻踩到 a1-247 那条：同一拍只会跑最高的一条 tick 规则，我的比 `hunter_the_nights_count` 条件多，于是**全局那 8 夜再也不走**（「都不做 → 狼进村」那条永久失效）。最后改成**两拍都是 `saw: player: wait(... )` 规则**（`saw` 和 `tick` 不互相抢，且 `saw` 先跑），并在两拍里各 `add hunter_nights +1`，把「他说话的这一拍」补回来。
2. **两拍之间的「若干拍」**：一开始用 `hunter_nights >= 2`，但第一拍自己就把夜加了一，第二拍紧接着就来了（等于连着两拍）。改成 `>= 3` + `waited(loc:pinewood_camp) >= 2`（后者是真的「你又站了一次」，不是保险条件）。
3. **greet 上的优先级**：先给「见过/没见过狼」那两条写了 5/6 条条件，结果第二次回归把 `a1-hunter` 的两条老断言弄红了——**半张狼皮那三条和「下错地方之后他给火把」那条都被我压下去了**。这两条要的是「谁都抢不过时我才说」，所以 `if` 收到 2 个元素（全部塞进一个 `all`），并且排在 `hunter_after_the_snare_had_to_be_redone` **前面**（那条可重复、同分，谁排在它后面就永远轮不到）。

### a1-facts 红了一次，是我的形状错了，不是世界错了

两条上限事实（`hunter_heard_about_your_wolf`、`hunter_told_you_where_the_wolf_waits`）第一版嵌在 `all` 里。`checks/a1-facts.mjs` 读条件时只看顶层 `fact` 和 `condition.any`（第 124–128 行），**不扫 `all`**，于是报「设了但没人读」。lead 也把这两条红转给我了。

修法不是加兜底，是把上限**提成顶层 `if` 元素**（`all` 一个 + 上限一个 = 2 条条件），语义一点没变。这条限制（a1-facts 不扫 `all`）我没去动别人的检查，写进了交付说明——它是「**嵌套会藏起读数**」的又一个例子，和 checks/README 里「看不见的放行等于没有这条判据」是同一族。

### 检查本身也验了会红（四次临时坏，都还原了）

| 临时改的 | 期望 | 实际 |
|---|---|---|
| 删掉 `hunter_tells_you_the_snares_are_still_out` | 六红 | 「六：回来等的时候他没有说套子现在什么样（只有这一格的描写）：……火堆里的灰是白的……」 ✓ |
| 给火把的 `text` 换成「嗯。记着。」 | 七红 | 「七：给了火把，他没有说火是干什么用的」 ✓ |
| 把「见过狼」的 any 两条改成一个永不成立的事实 | 八红 | 「八：见过狼和没见过狼，他回的是同一句」 ✓ |
| 拿掉 `trapper` 菜单里 `not the_player_set_the_snares_with_him` | 三红（老断言） | 「三：套子已经下好了，等狼入套时还能再下」 ✓ |

四次都是先用 `fs.readFile` 存原样、`try/finally` 写回，最后核了字节数一致。

### 工具欠的那一层（记下来，别再被骗）

`tools/a3-play.mjs` 的 `goto:` 在**遭遇战菜单开着的时候**出不去（它只在走路/菜单里找 cancel，`strategies` 那一帧的 `cancel` 走完还在原地）。我手玩「盯着它 → 回营地」那一路时，`goto:loc:pinewood_camp` 静默不动，后面每一句都变成「这一屏没有它」。**这不是世界坏了**。检查里走的 `toWalk()`（一直按 cancel 直到 `mode === 'walk'`）是好的，所以 `a1-hunter` 第八段能走通。

### 跑过的数

```
node rules/match.mjs --check rules/branch_hunter.json   → 21 条规则，0 个问题
node checks/a1-hunter.mjs                              → 八条走法全通，退出 0
node checks/a1-facts.mjs                               → 1596 种设了、1790 种读了；没有「设了但没人读」；退出 0（这两千多个数会跟着别人的文件动，看的是那行结论）
node checks/a1-layers.mjs                              → 比对 385 句，0 句没规则接
node checks/a1-say.mjs                                 → 0 问题（45 人全量）
node checks/a1-text.mjs                                → 2213 行，0 问题
node checks/a1-brackets.mjs                            → 2587 段括号都收好
node checks/a1-orphans.mjs                             → 孤儿 0、走不到的兜底 5（都是原有的通用兜底）
node checks/a2-lint.mjs                                → 没有发现问题（40 条提醒，和改之前同样 40 条）
node build/bundle.mjs                                  → web/world-data.js，2420 条规则
```
