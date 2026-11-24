# a1-repair：试玩 r3 那几条（1–4、6–9；10 作废）

只改了 `rules/characters.json`、`rules/branch_runner.json`、`rules/branch_fisher.json`。
**没跑任何生成器**（`content/build.mjs`、`tools/gen-*.mjs` 一次都没跑）。`branch_hunter.json`、`branch_stable.json`、`content/read_reactions.json`、`talk_fallback.json` 最后都是原样（中途加过、又删了，见下）。

## 每一节

### 1. 图恩当面被拿走猎刀 —— **别人已经收了，我没留下规则**

- 先复现：`goto:loc:pinewood_camp → open:item:hunting_knife → m:0`，屏幕只有「你拿起了猎刀。」。
- 我加了一条 `hunter_watches_you_take_his_knife`（`saw` + 0 条件）并验通。
- 随后 `rules/story_hunter_knife.json` 的 `the_hunter_lets_you_take_the_knife`（同一触发、2 个条件）落地，它压过我那条（条件多者胜）。它写的正是要的东西：「（他看着你把刀拿起来，没有动。）刀是钝的……你要拿就拿。别拿它去砍活的东西。」
- 所以我把自己的删了——留着只会是一条永远不响的同触发规则。`branch_hunter.json` 恢复原样（13 条）。

### 2. 黄狗：跟了多远 + 撞见狼 + 松脂

- **松脂那半条**：`rules/story_dog.json` 的 `the_dog_keeps_the_resin` 在我动手前后已经出现，它比我写的多一个 `if`，同触发上它赢。实跑现在是「（它没有吃。它用鼻子把松脂拱到两只前爪中间，趴下来压住，然后抬头看你。）」。我把自己的 `dog_carries_the_resin_off` 删了。
- **「跟着走」这半条**，试出两条引擎事实：
  1. 走路那一拍调的是 `advance(state, { events })`，**没有 `from`**（`engine/game.mjs:707`），所以 `onDeparture = []`——**留在出发地的角色看不见这一步**。`saw: "player: move(to=$where)"` 的跟随永远不会响。
  2. `do: "$self: move(to=…)"` 只要落在玩家这一格就一定会念一行「渡口的狗走到了黑松林·X。」（`takeEffect` 的可见判据），一步一行。改 `now` 改事实就没有那行字（`branch_lake.json` 的 `she_comes_in_behind_you_at_the_inn` 就这么写）。
- 于是：`dog_comes_as_far_as_the_wood`（`tick`；`follows` + `at(player,$where)` + 十二条 `at(player, loc:pinewood_*)` 的 `any` + `not at($self,$where)` + `at($self,$old)`；`then` 里 `not at($self,$old)` + `at($self,$where)`）。玩家走出林子时它留在林口（实测 `at(char:dog, loc:pinewood_mouth)`）。
- **撞见狼那一拍不是「走进老树」**：狼挡的是「空地」的入口，玩家真正看见它是**往东走被挡住**那一下——那一下不发事件、不走拍。所以只能用 `tick`：`dog_growls_at_the_treeline`（`follows` + `at(player, loc:pinewood_old)` + `at($self, loc:pinewood_old)` + `not dog_saw_the_wolf(player)`），退半步、低吼、回头看玩家，只响一次。**它不读 `blocking`**：玩家第一手「盯着它」成功时规则跑到时 `blocking` 已被动作撤掉，加了反而漏。
- 面包那句（`quest_dog_is_done`）改成「……跟着你走了几步。它跟得不远——只跟到林子那一带；出了林子，它就在原地等。」

### 3. 马厩麻绳 —— **不用修，底稿已经变了**

- 我按「规则里补一句」写了 `the_rope_in_the_stables_is_hay_rope`，跑出来发现 `content/items.json` 的那句已经改成「够从梁上垂到地上，再绕两圈」——路线提示没了。我那条还在引用「够从塔顶垂到二层」，**删掉**。`branch_stable.json` 一个字节没动。

### 4. 南门告示那段旁白

- spec（`content/read_reactions.json`）里开头**已经有人**从「（他往门洞那边看了一眼…）」改成了「（坐在门口的那个人往门洞那边看了一眼…）」，但生成到 `characters.json` 的 `read_reaction_south_gate_notices.text` 还是旧的。
- 按 lead 的要求**不跑生成器**，只把生成物那一条 `text` 手动跟 spec 对齐。下次重生成得到同一句。

### 5. 确认式恐惧 —— **`?` 通配修好之后自己好了，`talk_fallback.json` 一个字没动**

真问（`a3-play`，不是读规则）：

- 门口的人：「你怕下雨？」→「怕下雨。下雨没人出门，我就没得吃。」
- 格蕾塔：「你怕继续给那些人送肉？」→「不怕。就是不服气——城堡照样每天要肉，一分不少。」
- 老柯：「你怕再来一场仗？」→「怕安静。安静的时候我就听见那晚上的水声。」

都不是复述，也没有「我不觉得担心」。

### 6. 卡尔报塞维尔的来源

- 复现：风口问「塞维尔是做什么的？」→「塞维尔是总管。」+「塞维尔在银冠堡·大厅。」（`ask_open_is_found` / `ask_open_at_found` 的 `trait:person` 兜底）。
- 加两条写死 `char:message_runner` + `char:steward` 的规则压过去，带来源（信是城堡里递出来的、他在门洞底下等蜡封时听守门的说的；位置那条明说「我没进去过」）。没有新增人物事实。

### 7. 河滩等船人的湿袖子 / 老塞

- `she_turns_the_wet_sleeve_over`（`char:waiting_woman`，`saw give thing=item:torn_sleeve`）：她捻那道缝，说上游的人才这么缝、她等的船不是这一截袖子上的、可她还是留着。
- `fisher_you_already_know_who_knows`（`char:fisherman`，`heard "{ask: knows(?, $secret)}"`，条件 `holder(item:torn_sleeve,$self)` + `priest_held_the_sleeve(char:old_priest)`）：他不把玩家指回布兰，说「你比我清楚——教堂里那个老头子认的是针脚」，并说他拿这截袖子去渡口问摆渡的。
- 库里没有 `char:fisher`，老塞是 `char:fisherman`。「他知道了」用的是引擎给东西时自己记的 `holder`，没新造标记。

### 8. 国王的睫毛

- 第一段是 `behaviors/world_props.json` 的 `peer_face` 动作文字（只读）。**别人已经把它改成不再提睫毛**（现在是「眼皮下面的眼球在动…（他呼出来的气很轻，落到你手背上，是温的。）」）。
- 我先把 `king_answers_peer_face.text` 里的「他的睫毛是湿的」删了——两段一对照，**睫毛整个消失了**，只剩「这间屋子没有这么潮」没有指的东西。所以恢复成「凑近了才看见：他的睫毛是湿的。这间屋子没有这么潮。」：现在全篇只有一处提睫毛（第二段），第二段的发现也在。
- **给 lead 的一条提醒**：这条的正确状态取决于 `behavior` 那一段；如果那一段改回提要睫毛，这一条就要重新删一次（两边只能有一处）。

### 9. 老柯的戒指 / 酒 / 威胁

- **戒指那半条别人已经收了**：`branch_lake.json` 的 `old_soldier_recognizes_the_ring_and_sends_it_back_to_the_stone` 让他把戒指推回来（「二十一年前，那个夜里往湖边走的人，手上有一枚这样的……拿回湖边。搁在祭台那块平石上」）。他根本不收，所以「卡在客栈」「再给酒也不还」两条前提都不成立。我先写的三条（收戒指 / 酒换戒指 / 有戒指时的威胁）**全删**。
- **威胁那半条还在**，我收：复现「我就和你动手」→「我打过仗。你打过吗。」。加 `old_soldier_shrugs_off_the_threat`，条件用 `is($self, role:soldier)`（他有这个事实；多一条条件就压过生成的那条，不必靠文件顺序），话里说清为什么没用：「你威胁一个已经什么都没剩下的人……腿，那年冬天就没了。酒一直有，因为有人愿意给。你手上有什么，是我怕丢的？」

### 10. 作废

lead 用 `rules/story_seal_echo.json` 收了，我没动 `after_new_ruler_*`。

## 检查（最后一轮，全绿）

见交付消息。

## 两条给后面的人的判据

1. **「撞见挡路的敌人」不是「走进它旁边那一格」。** 它挡的是下一格的入口，真正看见它是**走被挡住**那一下，而那一下不发事件、不走拍——所以「第一次看见它」的反应只能挂 `tick`（+ 位置条件），而且不能依赖 `blocking`（玩家的第一个应对动作可能当场就把它撤了）。
2. **走路那一拍没有 `from`**：留在出发地的角色收不到 `move` 事件。想让谁「跟上来」，只有 `tick` 或菜单动作的 `saw`。
