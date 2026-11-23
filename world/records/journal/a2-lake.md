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

`checks/a2-lake.mjs` 八组走法（四种收场、另一条顺序、三处旧细节、两次跪下），都从 `game.start(1)` 开始，靠 `kit` 的 `go`/`objectMenu`/`select`，没有瞬移：
- 每条走法自己找菜单（按显示文字），找不到就报问题（「菜单里没有 X，现在是 …」），不会静默跳过。
- 断言落在**事实**上（`knows(player, secret:keeper_gift)`、`keeper_said_the_name`、`rests_in_the_water`、`at(char:lake_girl, loc:inn)`、`went_into_the_water`），不落在文案上——文案可以改，事实是世界的状态。
- 失败路线不是「掷骰全输」，而是**选错的做法**：当着他的面拿走戒指、把铜币交给水里的东西，然后仍然要能走到收场一。走不通就红。

## 第四轮：让「把戒指还回去」真的有个收场

1. **`drop` 是有事件的，而且地方能接。** 引擎自带的「放下」发 `player: drop(thing=item:silver_ring)`（`engine/game.mjs:974`），而且玩家脚下那一格算目击者，所以 `who: "loc:lake_altar"` + `when.saw` 就能接住。要注意的是 `characters.json:14256` 已经有一条 `ring_left_on_the_lake_altar`（`$who: drop(...)`，两个条件），分比我低（写死 `player` 比 `$who` 具体），所以我的规则先响、那条不会同时响。`rules/ending_bargain_cancelled.json` 用的是同一个事件、五个条件——**我在规则里加了 `not knows(player, secret:ritual_cure)`**，玩家知道解约规矩时让那条主线结局照旧接管，两条不抢。
2. **同一拍里，一个目击者只跑一条规则；人排在地方前面。** 我先让「他下来叫那一声」挂在 `loc:lake_shingle` 的 tick 上，结果她自己的「听到名字就歇了」（`char:lake_girl` 的 tick）先响：她先歇了，地方那条再轮到时 `not rests_in_the_water` 已经不成立，于是永远轮不到。修法不是加条件，而是让两条**互斥**：她那条加 `not ring_laid_on_the_stone`，地方那条专管「戒指还回去了」的版本。**同一个动作有两个可能的说话人时，先问「谁先被处理」，再问条件。**
3. **同分规则的先后要靠条件条数或写死 id，且要留出「不抢」的出口。** 我的两条收场规则一度同分（8 条条件），lint 提醒「可能一半永远不生效」；给后一条加 `not keeper_going_down` 之后，两条各管一条顺序，提醒消失。**「互斥」比「谁先谁赢」清楚。**
4. **「什么都不做」的结局会误伤正在做事的玩家。** 原来只要没问过「给出去的是我」、又在祭台/北岸各走开一次，她就自己走进水里——我拿着戒指在湖边跑腿时被测出来了。四条「走开」规则都补了「手上没有戒指 / 戒指没还回去 / 不知道『禾』 / 老鸦没说名字」这几个条件。**失败路线要只在「真的什么都没做」时成立。**
5. **一个事件只有一条规则能接时，先想清楚「我是不是想独占」。** 关掉她那条（加 `not ring_laid_on_the_stone`）比让两条同分抢更可靠。

## 留给后面的人

- 引擎两处小改能让这类设计不用绕：`advance` 接 `from`（走开的人能被听见）、`free` 的动作至少发事件。
- 老鸦第三次被问名字会掉回旧口径；发带交给湖之后女孩没有一句反应。这两处都是「再加一条带条件的规则」就够，但我不想在没有检查覆盖的地方加话。

