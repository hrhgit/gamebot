# 支线「数到二十一」——荒丘·乱葬那个没有名字的兵

b6 写的。荒丘那一片只有这一条线，没有动别人的地方。

## 起因：玩家为什么碰上他

他在 `loc:barrow_graves`（荒丘·乱葬）已经站了二十一年岗。玩家本来就会走到这儿——旧壕有人骨、地洞刻着七个随王者、乱葬的土堆数得清、`item:tally_stone`（记数石）就丢在这一格。

他问「口令」。他也在问「第三营还在不在」「打完了没有」。**他不缺一个跑腿的，他缺的是记性**：石头上刻着二十一道横杠，他数到七就忘。

题眼是引擎里早就有的一句话（`char:ghost_soldier.text`）：
> 他数数的声音没有停：八、九、十。数到第八的时候他会顿一下，像忘了后面是什么，然后才接着数。数到二十一，又从头开始。

## 经过：三站

**第一站：陪他数**（`count_beside_him`，在乱葬这一格的菜单里）
- 考的是**玩家自己的记性**（`wits` 7），不是他的：他数到七会停，你得接下去。
- 成：数到十，记 `counted_with_him` + `counted_with_him_twice`
- 勉强：数到七就断了，只记 `counted_with_him`
- 没成：你碰动了土，他连口令都忘了；**你自己也数乱了**（`you_lost_count_yourself`），下次再来 +1——失败是学费，不是白掷。

**第二站：问他最后那一道**（`ask_about_the_last_mark`，`charm` 12）
- 成：**他自己说出来**——「二十一个都在这儿。第三营二十二个，少一个。……最后那一道是我的。我没刻完。」记 `asked_about_the_last_mark` + `knows_third_company_count`
- 勉强：只说「这一道不是我刻的」，你得另找一条路（问老柯）
- 没成：他往后退半步，把石头挡在身后（`he_pulled_away`）——**代价落在另一条路上**：再去陪他数，+2。

**第三条知道的路（没有独木桥）**：陪他数满两回之后，问他在荒丘那一夜的事，他会说漏（`he_lets_slip_that_the_last_mark_is_himself`）。
**第四条**：老柯（`char:old_soldier`）会给你数一遍，而且把账说圆：「这儿埋着二十一个。第三营二十二个——少一个，少的那个跑了，名册上写着『已殁』。」（这一句和 b2 的逃兵线对过：沃就是那个「少一个」。）

**第三站：刻，然后把石头怎么办**（`finish_the_mark`，`strength` 12）
- 手里有刀/短刃 +4、有骨头 +2、陪他数过两回 +1、问过那一道 +1、刻不动过一次 +2。
- 成/勉强：最后一道刻上了（`you_finished_his_mark`）；勉强那一档的痕是歪的。
- 没成：石头一点没动，指甲翻了（`the_mark_would_not_bite`）——**这是失败路线**：去找一把刀再来。

## 三种收场（都是可查的世界状态）

1. **刻完还给他**（`give_back_the_finished_stone`）→ `counted_to_twentyone(char:ghost_soldier)`
   他第一次数到二十一：「行了。有人在岗上了。」之后他的招呼换了一句（`saluting_you_when_the_count_is_finished`），「蹲下来数」这一项从菜单里消失。
   **回声**：老柯下一句先说荒丘安静了——「有个数数声在那儿响了二十年，我说了没人信。你也听不见了吧？」
2. **刻完自己留着**（`keep_the_finished_stone`）→ `kept_the_mark(player)`，石头在玩家手上
   他不讨，只在你袖子上摸了一下：「石头呢。……在你那儿。行。」
   **回声**：老柯认出石头上那道新痕（「刻的人手在抖」）。
3. **不管**（玩家走开、站着等）——世界自己走：
   `him_counting_by_himself_when_you_just_watch` 每拍给他加一（**上限 `his_count < 7`，到了就停，不会挡住别的规则**）；
   到七，`him_stuck_at_seven_again` 播一次「他数到七就停了，手指按在第七道上」，记 `he_forgets_at_seven`。
   **没有惩罚，只有声音**。

## 失败路线

手里什么都没有就去刻：石头不动，`the_mark_would_not_bite` 落地；下一次 +2。另外两个失败的代价都落在别的路上（`you_lost_count_yourself` → 陪数 +1；`he_pulled_away` → 陪数 +2），不是"原地重掷"。

## 文件

- `behaviors/zz_branch_soldier.json` —— **重写了 `tally_stone` 这个 place trait**（原样抄回「把它抱起来」，新增五项）。
  - **为什么文件名是 `zz_` 开头**：`behaviors/*.json` 按文件名排序合并，`Object.assign` 是整体覆盖。叫 `branch_soldier.json` 时它排在 `world_props.json` 前面，**被覆盖掉了，菜单里一项都不出现**——这就是 a2-outcomes 报「没有挂在任何地方」的原因。改成 `zz_` 之后排在最后，才生效。
  - **交接事项（a3 说好要搬）**：这五项现在只活在我的文件里。a3 收工时把「在他旁边蹲下来数 / 问他最后那一道 / 照着最后一道再刻一遍 / 把刻完的石头递给他 / 把刻完的石头收进怀里」搬进 `behaviors/world_props.json` 的 `tally_stone`，我这边删掉整块覆盖即可。**在那之前，谁改 `world_props.json` 里的 `tally_stone` 都不会生效**（会被我这份静默冲掉）。
- `rules/branch_soldier.json` —— 9 条规则：一只计数钟（有上限）、三句招呼变体、两条知识路、两条老柯的回声。
- `checks/b6-soldier.mjs` —— 从开局真走路（不瞬移）到乱葬，三种收场 + 一条失败路线。

## 跑过的

```
node checks/b6-soldier.mjs     三种收场与失败路线都走得通
node rules/match.mjs --check rules/branch_soldier.json   9 条规则 0 问题
node content/build.mjs         零处自检
node checks/world.mjs          0 问题 / 4 条提醒
node checks/a1-facts.mjs       exit 0（我设的每个事实都有人读，且读者在 behaviors 里，因为它不扫我的 rules 文件）
node checks/a1-quests.mjs      8/8 收场 + 8/8 回声
node checks/a2-lint.mjs        0 问题（36 条提醒）
```

## 还剩什么

1. **`a2-outcomes` 报 `finish_the_mark`「到了荒丘·乱葬，菜单里却没有它」**——这不是 bug，是知识闸门：它要求先知道「最后那一道是他自己的」，而那道闸门在 `shown_when` 里，走查从开局直着走过来当然看不到。试过把它改成 `needs` + `blocked_text`（能点、但点了说"你还不知道这一道是谁的"），a2-outcomes 的报错变成「undefined 这一档之后世界没变」——一样红。**这一条留给 a2 定口径**：要么这种"知识闸门"不算缺菜单，要么给 blocked 档一个后果。
2. a3 搬完五项、我删覆盖之后，要再跑一遍 `b6-soldier` 和 `world`。
3. 这条线和 b2 的逃兵线共用「第三营二十二个、少一个」这个数，两边已经对过；以后谁动数字（二十一/二十二），两边都得动。
