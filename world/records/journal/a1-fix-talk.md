# a1 第 9 轮：三条问句问题（问「知道」、指路甩名字、问「怕什么」）

2026-11-23 01:5x。只动了 `rules/talk_fallback.json`、`rules/who_knows_pointers.json`，没动
`characters.json`、`content/**`、`behaviors/**`、`engine/**`。三条都修好了，下面每一段都贴实测原文。

## 一、问「X 知道 Y 吗」：答案不再把问题改成陈述句

**现场**：问老鸦「水下的东西知道静湖畔的旧约？」，他答「水下的东西知道静湖畔的旧约。」

**根因（比记下来的多一层）**：
1. 兜底 `ask_knows_yes` / `ask_knows_no` 的 `say` 是 `{answer nod/frown: knows(...)}`，玩家看到的就是把谓词念一遍；
2. **真正说那句话的不是兜底**，是 `characters.json` 的 `person_who_knows_something_says_so`（`heard` 一样，
   多一条 `knows($self, $secret)`，所以压过兜底的 1 条条件）。那个文件不在我能改的范围里。

**改法**（`talk_fallback.json`）：
- `ask_knows_yes` / `ask_knows_no`：`say` 原样保留（`replies` 里仍然有 `knows(...)` / `not knows(...)`，
  事实没丢），加 `text`：「（点头）知道。」/「（摇头）不知道。」。
- 新加 `ask_knows_yes_i_know_it_too`：同一个触发、3 条条件（`knows($who,$secret)`、`knows($self,$secret)`、
  `at($who,$where)`），text 同上，外加 `characters.json` 那条原来就有的 `{lead: story:main}`——把它的
  两个条件原样接过来，再补一条 `at`（顺带挡住 `?`：问「谁知道」时 `?` 没有 at 事实，走不到这里），
  只是为了排在它前面、换掉措辞，话头照旧引到主线上。**它盖住了 `person_who_knows_something_says_so`**，
  这一条写在它的 `meaning` 里，见「留下的」第 1 条。

**实测（`node "$env:TEMP\probe-talk.mjs"`，走真实说话菜单，不是手拼句子）**：
```
你问老鸦：「水下的东西知道静湖畔的旧约？」
老鸦：「（点头）知道。」
老鸦（叹气）告诉你：「奥德里克睡着不醒。」
```
否定那一半（老鸦不知道这件内情，`ask_knows_no` 接住）：
```
你问老鸦：「水下的东西知道国王为什么不醒？」
老鸦：「（摇头）不知道。」
```
人物自己的规则仍然优先：问老鸦「你知道静湖畔的旧约？」，走的还是
`bargain_lake_keeper_tells_and_the_player_understands`，那段「那年秋天……」没被盖掉。

## 二、指路时甩出玩家还不认识的专名

**现场**：问老鸦「谁知道石桥的规矩？」，他答「戈姆知道石桥的规矩」——玩家还没见过戈姆。

**根因（两层）**：
1. `who_knows_pointers.json` 按 `content/people.json` 的 `knows` 生成，每个秘密指一个「知道得最少的人」；
   `secret:bridge_toll` 只由 `char:bridge_troll`（戈姆，`foe`）知道，于是指针点名一个怪；
2. **只删指针不够**。`talk_fallback` 的 `ask_open_who_knows` 写的是
   `if knows($who, $secret)`，而 `$who` 在 `heard`（`{ask: knows(?, $secret)}`）里根本没绑——
   它去事实里捞「随便哪个知道的人」，第一个捞到的就是戈姆。指针删干净之后，这句还是它说的（我实测过）。

**改法**：
- `who_knows_pointers.json` 按你给的保守判据（traits 同时含 `person`、不含 `foe`）删掉 2 条，**48 → 46**：
  | 删掉的规则 | 目标 | traits | 为什么 |
  |---|---|---|---|
  | `who_knows_bridge_toll_points_at_bridge_troll` | 戈姆 | `foe,person` | 怪；正是现场那句 |
  | `who_knows_kings_last_words_points_at_king` | 奥德里克 | `sleeper,noble` | 没有 `person`（睡着，问不了） |
- `talk_fallback.json` 的 `ask_open_who_knows`：`if` 改成 `knows($self, $secret)`，`say` 改成
  `{tell: knows($self, $secret)}`——**它只回答「我自己知道」**，不再替全世界点名。这样：
  听者不知道、又有「是人」的指针 → 指针那 2 条条件赢，说出人名；
  听者不知道、没有指针 → 落 `ask_open_who_knows_nobody`；
  听者自己知道 → 「我知道 X」。

**实测**：
```
你问老鸦：「谁知道石桥的规矩？」
老鸦：「这事儿没人知道。（他把声音压低了。）问了也白问。」
```
别的秘密没受影响：问玛尔塔「谁知道静湖畔的旧约」→「一个没有名字的兵知道静湖畔的旧约。」
（指针还在，只是挑的人不是老鸦——那条属于 a1-255 的「知道得最少的人」启发式，这轮不动）；
问伊瑟「谁知道国王睡下前的交代」→「我知道国王睡下前的交代。」

**两条副作用，写在这里**（都不在验收里，但该有人知道）：
- `secret:kings_last_words` 除了奥德里克，还有伊瑟和莉知道。指针删掉后落成「这事儿没人知道」，
  **不实**——但它比「奥德里克知道」好不了多少（他睡着）。如果更看重这条线索，把那条指针改指
  **莉**（`char:maid`，是人、不是 foe）就行，一行改动；我按你写的「删」字面做了。
- `secret:bridge_toll` 的「没人知道」也是不实的（戈姆知道）。你接受这个兜底，我照办；
  如果哪天想让它诚实又不点名，得给这类「只有不能问的人知道」的秘密单独写一句。
- 保守判据保留了几条边角目标：`char:ghost_soldier`（一个没有名字的兵，`person,spirit`，2 条指针）、
  `char:lake_spirit`（水下的东西，`person,spirit,ritual`）、`char:swamp_frog`（老呱，`person,animal`）——
  traits 里有人、没有 foe，而且都能说话。要连「不是活人／不是人」的一起删，**42 条**；
  只删水下的东西和老呱，**44 条**。我按你给的保守判据停在 46。

## 三、问「账上有一笔对不上」：否认时不再复述

**现场**：问玛尔塔「你怕账上有一笔对不上？」，她答「我不怕账上有一笔对不上。」

**根因**：`ask_fears_no` 的 `say` 是 `{answer frown: not fears($who, $fear)}`，把问句改成否定句念回来。
（这里问的是她自己，`$who` 就是 `$self`；顺带发现问「谁怕 X」时 `$who` 绑成 `?`，句子渲染不出来，
玩家什么都看不到——现在有 `text` 就不会静默了。）

**改法**（`talk_fallback.json`，拆三条）：
- `ask_fears_no_names_the_real_one`：`{ask: fears($self, $fear)}` + `if fears($self, $actual)` →
  「（摇头）我怕的不是这个。」接着 `{tell: fears($self, $actual)}` 把自己真正怕的那件说出来；
- `ask_fears_no`：同一个触发、没有 `if`，只说「（摇头）我怕的不是这个。」（给以后没有 `fears` 的人兜底）；
- `ask_fears_no_about_another`：`$who` 是别人时（第三人称问法），「（摇头）不是这个。」

**实测**：
```
你问玛尔塔：「你怕账上有一笔对不上？」
玛尔塔：「（摇头）我怕的不是这个。」
玛尔塔告诉你：「我怕那封信根本没人写。」
```
第三人称（问老鸦「玛尔塔怕账上有一笔对不上？」）：`老鸦：「（摇头）不是这个。」`
（`replies` 里仍然有 `not fears(char:innkeeper, dread:loose_ends)`，事实照记。）

## 四、验收数字（2026-11-23 01:5x 实跑）

| 命令 | 结果 |
|---|---|
| `node rules/match.mjs --check rules/talk_fallback.json` | **63 条规则，0 个问题**，exit 0 |
| `node rules/match.mjs --check rules/who_knows_pointers.json` | **46 条规则，0 个问题**，exit 0 |
| `node checks/a1-say.mjs` | **0 问题**，说法 198 句、规则接住 198 句，exit 0 |
| `node checks/a1-slots.mjs` | exit 0（52 句走通；「空不够」9 处，见下，不是我的） |
| `node checks/a1-facts.mjs` | **exit 0**，没有「设了但没人读」；「读了但没人设」只有 `wait`（见下） |
| `node checks/world.mjs` | **0 个问题，4 条提醒**（4 条都是旧提醒），exit 0 |

另外顺手跑的（都不在验收里）：`a1-text` 0 问题；`a1-orphans` 0 孤儿（6 条「走不到的兜底」是旧的）；
`a2-lint` 0 问题、40 条提醒，**没有一条提到我改的规则**；`a2-play` exit 0（主线走到「断约」结局）。

**红的说明（都不是我改出来的）**：
- `a1-facts` 我开工时（01:3x）就是红的，exit 1：
  ```
  设了但没人读的：1 种
    · =saw_how_the_small_line_was_made(player)（the_steps_say_something_else_the_second_time）
  读了但没人设的：1 种（wait）
  ```
  现在我这边收工时它是绿的（exit 0）——不是我修的，是同一个工作区里别人在补
  `branch_lost` / `granary` 的读者（我中途还撞到过一次它读到的规则文件正被写到一半、`JSON.parse` 报错）。
  我的改动只加规则、没加 `now`，也没有往任何地方种事实。
- `a1-slots` 那 9 处「空不够」（小蒂/玛尔塔/格里姆的许诺、道谢、提议、还价各有 1 个空只有 2 个词）
  在我动手之前就有，逐条和基线一样；它 exit 0，不挡路。
- `world` 的 4 条提醒（东岸码头 west、两处走不回来的路）也是旧的。

## 五、判据（这一轮学到的）

1. **删一条规则不等于删一句话。** 指针删干净了，「戈姆」还在，因为 `ask_open_who_knows` 会从事实里
   自己捞一个知道的人。改「谁会赢」之前先把**所有**能接住这句话的规则按引擎的分数排一遍
   （这次的三条候选：`person_who_knows_something_says_so` −1998、`ask_knows_yes` −1999、
   `ask_knows_no` −1999；只删指针，−1998 那条还在，问题 1 也是它）。
2. **文件之间的「谁赢」也是内容。** `talk_fallback` 里的规则被 `characters.json` 一条更具体的规则
   压着时，只改兜底，玩家一个字都看不到。反过来，兜底用「多一条条件」盖住别人，是能用的，
   但必须写在 `meaning` 里、并且在记录里留下拆除的办法。
3. **`text` 是玩家看到的字，`say` 是引擎记的事实**——这一轮三条都只换 `text`、留 `say`，
   所以 `replies` 里的 `knows(...)` / `not fears(...)` 一条没少（可用 `grep records` 复查）。

## 六、留下的

1. **建议把 `text` 补进 `characters.json` 的 `person_who_knows_something_says_so`**（一行），
   然后删掉我加的 `ask_knows_yes_i_know_it_too`（它在兜底里盖住那条，只是权宜）。
   那个文件这轮归别人改，我没碰。
2. 见「二」的两条副作用：`kings_last_words` 的指针可以改指 `莉`；`bridge_toll` 的「没人知道」
   是否要换一句诚实的话，由主人定。
3. `ask_fears_no`（没有 `fears` 的兜底）今天走不到——47 个能说话的人全有 `fears`。
   留着是给以后新加、还没写 `fears` 的人，不是死代码但确实暂时用不上。
4. 探针是临时文件（`%TEMP%\probe-talk.mjs`），**不在仓库里**；要复现，按下面这段搭：
   ```js
   const game = await createGame()
   // 走到人跟前 → open:<人> → 说话 → t:ask → p:ask.know/p:ask.fear/p:ask.who_knows → w0:… → w1:…
   // 一步一个 game.handle({op:'choose', state, choice})，最后 result.text / result.replies
   ```

**一句总结**：三条问句现在都是人话了——「（点头）知道。」「（摇头）不知道。」「（摇头）我怕的不是这个」，
指路不再点怪名；真正修好它们的不是那两处明显的 `{answer: knows/fears(...)}`，而是先找出**最后是谁在说话**。
