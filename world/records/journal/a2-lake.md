# b1 走的路：静湖支线「石滩上的名字」

我的文件是 `rules/branch_lake.json`、`checks/a2-lake.mjs`、`records/branches/lake-names.md`。这一页记我试过什么、哪里不通，给以后接手的人省时间。

## 先看的东西（谁已经有了什么）

- 静湖这一片的零件本来就在，而且互相不认：女孩 `char:lake_girl`（`persona` 里写着「我等了九年」）、守湖人 `char:lake_keeper`、水里的东西 `char:lake_spirit`、发带 `item:wet_ribbon`（没有 `text`）、银戒指 `item:silver_ring`（内壁「埃德」）、平石 `item:lake_flat_stone`（trait `altar`）、石阶刻字 `item:lake_steps_stone`。
- `content/story.json` 里已经写定：戒指是王子生下来那年打的、押在湖底；`secret:keeper_gift` 是「九年前守湖人给出去的东西」，holders 是女孩和老鸦。我照这个写，没有另起一套真相。
- `char:lake_girl` **本来就有**规则（`characters.json` 里二十来条，包括 `lake_girl_still_wants_to_rest` 和一组生成的 `voice_lake_girl_*`）。我第一次 grep 漏了她，写完之后才发现自己的规则被「写死了 id」的那条压住——教训记在下面第 2 条。

## 试过、不通、绕过去的三件事

1. **`free` 的动作没有一拍。** `kneel`、`touch_stone` 在 `behaviors/world_props.json` 里是 `"free": true`；`engine/game.mjs:762` 对 `free` 直接 `return note(outcome.text)`，不 `advance`，所以规则收不到 `kneel(...)` 这个事件。我先写了两条「跪下/摸石面 → 旁白」的规则，跑下来什么也没发生。改成「站到祭台那一拍把两个窝说出来」（`the_altar_answers_who_knelt_here`，事实 `saw_the_two_hollows`）。要真正让跪有回应，得让这两个动作不 `free`。
2. **规则被同分但更具体的那条压住。** 我写 `{ask: knows($self, secret:keeper_gift)}`，`characters.json` 里写的是 `{ask: knows(char:lake_girl, secret:keeper_gift)}`——写死 id 比 `$self` 具体，分更高，我的规则永远轮不到（玩家听到的是旧那句「他给了。那天他牵着我的手走到水边」，而且 `knows` 没落）。把 `$self` 改成写死的 id、再加一条条件之后才轮到。**同一件事上，写死 > 变量；条件多 > 条件少。**
3. **走开的时候，留下的人不跑规则。** `engine/game.mjs:657` 的走路只 `advance({ events: [move] })`，没传 `from`，所以 `presentAll` 里没有「你离开的那个地方的人」——我写的「你走开时她问你会不会回来」永远不触发。绕法：把那一拍挪到**到达的邻格**（北岸、祭台），用那个地方的 tick 规则说「背后那个声音」。两处各一份，因为从石滩能往两个方向走。

## 也是绕不开的：`do` 的施动者永远是规则的主人

`engine/game.mjs:1521`：`do` 用 `this.executeAction(state, self, ...)`，写 `"do": "char:lake_girl: move(to=loc:inn)"` 不会让她动——动的是规则的主人（如果是地方，什么也不会发生）。要挪一个人，用成对的 `now`：`not at(...a...)` + `at(...b...)`。

## 检查怎么写的

`checks/a2-lake.mjs` 四条走法，都从 `game.start(1)` 开始，靠 `kit` 的 `go`/`objectMenu`/`select`，没有瞬移：
- 每条走法自己找菜单（按显示文字），找不到就报问题（「菜单里没有 X，现在是 …」），不会静默跳过。
- 断言落在**事实**上（`knows(player, secret:keeper_gift)`、`keeper_said_the_name`、`rests_in_the_water`、`at(char:lake_girl, loc:inn)`、`went_into_the_water`），不落在文案上——文案可以改，事实是世界的状态。
- 失败路线不是「掷骰全输」，而是**选错的做法**：当着他的面拿走戒指、把铜币交给水里的东西，然后仍然要能走到收场一。走不通就红。

## 留给后面的人

- 引擎两处小改能让这类设计不用绕：`advance` 接 `from`（走开的人能被听见）、`free` 的动作至少发事件。
- 老鸦第三次被问名字会掉回旧口径；发带交给湖之后女孩没有一句反应。这两处都是「再加一条带条件的规则」就够，但我不想在没有检查覆盖的地方加话。
