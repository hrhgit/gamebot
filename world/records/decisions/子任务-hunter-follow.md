# hunter-follow 的决定（图恩那三处试玩问题）

这个文件只有 hunter-follow 写，别的成员只读。来源：`records/review-2026-11-24-r5.md` 第 58 行（Ia376e32e、I62eddb8b、I2fd167da）。
只动了 `rules/branch_hunter.json`（13 条 → 21 条）和 `checks/a1-hunter.mjs`（5 段 → 8 段）；`behaviors/branch_hunter.json` 一个字没改，`rules/characters.json`、`content/**` 一个字没改。要落盘的建议在最后一节。

## hunter-follow-1 回来「等」：一条 wait 触发 + 一个自带上限的计数，不靠位移

原来的样子（自己复现过）：套子下好之后 `trapper` 菜单里的「跟他搭把手」收起了（那条断言保留），玩家回到营地连点「在这儿站一会儿」，屏幕上只有「你换了个脚站着。」——**他一个字都不说**。

定了两拍，都挂在 `when.saw: "player: wait(at=loc:pinewood_camp)"` 上（引擎 `doWait` 每拍发这个事件，且**不是走路那一拍**，所以台词不会被 `travelling` 吞掉）：

| 规则 | if | 说什么 |
|---|---|---|
| `hunter_tells_you_the_snares_are_still_out` | 套子下成了、他讲过狼、没套住、没进村、**没说过这条**、`hunter_nights < 8`（6 条） | 「套子还在。两个都在，土没翻。……前半夜有东西从更里面过来。它走到套子跟前，停了很久。没进去。」 |
| `hunter_finds_one_snare_sprung` | 上面那条说过了、没踩开过、没套住、没进村、`hunter_nights >= 3`、`< 8`、`waited(loc:pinewood_camp) >= 2`（8 条） | 一个套子被踩开了（铁弯了）；「今夜这个不下了。还有一个原样没动。……没有就再等一夜——狼不差一夜。营地那支火把还立着」 |

三条要点：

1. **两拍各自带自己的上限**（`hunter_told_you_the_snares_are_waiting`、`a_snare_was_sprung`），所以不会每拍都念，也不会把后面的 tick 永久挡住（a1-247 那条「同一拍只跑最高的一条」）。
2. **两拍各加一夜**（`add hunter_nights +1`）：他说话的那一拍，钟不能白走。这样「套子下好 → 回来等」的节奏是：等 1 拍听「套子还在」→（安静一拍）→ 等 3 拍听「套子被踩开」→ 再等就 `hunter_the_snares_hold` 套住。原来 `a1-hunter` 的「四夜套住」一条没动。
3. **失败不是死路**：套子被踩开之后，原来那条 `hunter_the_snares_hold` 依旧会在第四夜套住；同时那句话把他手上有的东西说出来（营地那支火把），给他火把走 `hunter_you_give_him_a_torch` 那条现成的路。**没有新写「第二条成功路」**，用的是文件里已有的那条。

顺带补了一条可重复的短答复 `hunter_answers_how_the_snares_are_doing`（`{greet}`，4 条条件）：套子还在的时候打招呼，不再掉到生成的「嘘。——你走你的，别往空地看。」。这条**故意没有上限**：它是「现在怎样」的答复，玩家再问一次就该再答一次。

## hunter-follow-2 火把：用途要先说出来，而且先给火把的人也该听到

两个口子，都是「为什么需要火把」缺的那半句：

- **给火把**（`hunter_you_give_him_a_torch`，改了）：原来条件里有一条 `hunter_told_you_about_the_wolves(player)`——**先给火把的人掉进生成的 `thanks_hunter_in_own_words`（「嗯。记着。」）**，这就是 review 说的「只有通用道谢」。现在那条条件去掉了，`text` 里补上用途：「夜里林子里只有两样东西自己会亮——狼的眼睛，和那个白的。狼的眼睛见了火就退。那个白的，火一近也退。」
- **问「你想要什么」**（`hunter_says_what_the_torch_is_for`，新）：`when: "{ask: wants($self, ?)}"`（specificity −1，和生成的 `voice_hunter_wants` 同分）+ **3 条条件**（`wants($self, $want)` 用来绑变量、`at($self, loc:pinewood_camp)`、`not hunter_told_you_why_he_wants_fire(player)`）→ 3 > 2，压过生成那两句「火把。狼不怕刀，怕火。」。第二次问回到生成那句（上限就是第三条）。
- **给别的东西不抢这句**：火把那条 `when` 里写死了 `thing=item:torch`（specificity 比生成的 thanks 高 2000），给面包/猎刀只会落到 `thanks_hunter_in_own_words`。另外补了 `hunter_says_what_the_bread_is_for`（点名 `item:bread`，specificity 0 > 通配那条的 −1）：玩家点名问面包时，他答面包，不把火把那段再念一遍——不然「点火把」的回答会盖住他真正的第二个 want。

## hunter-follow-3 撞见灰狼：读玩家身上**真实存在**的两条事实，不新造记账

**这一条我改过一次做法，前半截写在 journal 里**：第一版写了 6 条 `who: char:hunter` 的 `saw` 规则，想在玩家和狼对峙时落一个 `you_have_faced_the_grey_wolf(player)`。跑起来一条都不响——原因在引擎：`advance` 里 `witnesses` 是在**把 `active` 的人加进 `order` 之前**造好的（`engine/game.mjs:1656`），所以「标了 active 的远处角色」只跑 `tick`，**不当目击者**。那 6 条是死代码，已删。

改成读**世界里已经有的事实**（都是玩家侧的）：

- 见过：`{"any": [{"fact": "wolf_charged(player)"}, {"fact": "not blocking(char:grey_wolf)"}]}`
  —— 它扑过你（`foes_world.json` 的「盯着它」失败档落的），或者它已经不在路上（被你吓退/打退/引走）。
- 没见过：`blocking(char:grey_wolf)` 且 `not wolf_charged(player)`。

两句不一样，而且都说只有他知道的事：

- `hunter_knows_you_have_met_the_wolf`：「你从林子那头过来的。……你碰上它了。它左耳缺一块，去年冬天被夹的。所以它认得铁。……你在它跟前站着，它就站着。你一转身，它才动。」
- `hunter_tells_you_where_the_wolf_waits`：「你还没碰上它。它就在空地那一圈里，白天也站着。……走到那两棵松中间，它会站到路当中。别绕。绕开的那一步，它先动。」（「那两棵松」是套子那一句里出现过的同一处，不是新地名。）

**算分的坑（这次踩了两次）**：这两条要「谁的台词都不抢，只在他没别的可说时才开口」，所以 `if` 只有 **2 个元素**——里面全部塞进一个 `{"all": [...]}`（这一个元素算 1 条条件），外面只留一个「没说过」的上限。原因：`hunter_after_the_snare_had_to_be_redone` 是**可重复**的 2 条件 greet 规则，谁排在它后面又和它同分，就**永远轮不到**（a1-247 那条同形）。现在这两条排在它**前面**，且比 `hunter_he_tells_you_the_wolves_are_one_fewer`（半张狼皮）、`..._got_into_the_village`（两只羊）、`..._what_he_saw`（白的东西）都**少条件或同分但在后面**，所以那三句该响的时候照样先响。

**一个连带发现（值得告诉检查的作者）**：`checks/a1-facts.mjs` 读条件时只看顶层 `fact` 和 `condition.any`（`checks/a1-facts.mjs:124-128`），**不看嵌套在 `all` 里的 fact**。我第一版把上限 `not X(player)` 塞进 `all`，于是 a1-facts 判「设了但没人读」。修法不是加兜底，是把上限提成顶层 `if` 元素（现在是 2 个元素：`all` + 上限）。**这条限制本身还没补**——要不要让 a1-facts 也扫 `all`，是 lead 的决定，我没动别人的检查。

## 需要你落盘的

- **`rules/characters.json`：没有。** 我没有新增生成物里的规则，也没有改生成规则；`about` 之外一个字没碰。
- **`content/**`：没有。**
- **一条建议（要 a3 或你决定，我没动）**：`behaviors/foes_world.json` 里灰狼那 6 个对策（`scare_off` / `lure_away` / `fight` / `back_away` / `stare_down` / `grapple`）的 `outcomes.*.changes` 里，各加 `{"now": "you_faced_the_grey_wolf(player)"}` 最干净——那样「撞见」不再需要从 `wolf_charged` / `not blocking(...)` 反推，**「慢慢退开」成功**这一类（狼还在原地、也没扑人）今天读不出来。原文与建议见下：

```
文件：behaviors/foes_world.json（char:grey_wolf 的 6 个 strategy）
每个 outcome 的 changes 末尾加一行（六个对策 × 三档各一次，共 18 处）：

  {
    "set": "blocking", ... （原有）
  },
+ {
+   "now": "you_faced_the_grey_wolf(player)"
+ }

然后 rules/branch_hunter.json 的两条把 any 换成这一条事实即可。
```

- **另一条（设计选择，我保留了现状）**：套子下好之后再给他火把，**两件事都会发生**（他会去林口蹲到白东西，四夜后套子照样套住一头）。文件开头 `about` 写的是「两件事只有一件能成」。要互斥的话，给 `hunter_the_snares_hold` 的 `if` 加一条 `{"fact": "not he_went_out_with_the_torch(player)"}` 就行——**我没有加**，因为那是改这条线原来的语义，不是修这句话。现在 `about` 里补了一句解释「等」的三拍，没有改「只有一件能成」那句。
