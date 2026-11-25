# 洛恩（r5 的四条）：值夜开场分三档、手印落到本子上、天亮时门口那句话

作者：a1（这条线归我，r5 这批授权改 `rules/branch_watch.json`、`rules/branch_watch_paper.json`、`rules/gate_alternates.json`）。
来源：`records/review-2026-11-24-r5.md` 第 40–41 行（Ied0570ee、I2cd87140、Ic343fd87、I72486044、I6e133101）。

## 一、三档值夜开场（Ied0570ee、Ic343fd87）

原来有四条入口都汇到同一句话——`branch-notes/a1-watch.md` 自己写着「四条入口……都汇到同一句话：那一夜是我值的岗，门里有水声」。
其中三条各自都说一遍「那一夜是我值的岗……有人洗脸」。玩家进过寝宫、知道得更多、替他把纸那件事担下来了，再站到他面前，听到的还是那段。

**分层的门槛用的是「玩家已经知道什么／替他做过什么」，不是入口。** 每个人身上只留一条开口：

| 档 | 条件（就这一档成立） | 他说的东西 | 这一档的关键词 |
|---|---|---|---|
| 一·不知道 | `watchman_trusts_you` + `not watchman_told_you_the_water` | 那一夜他值的岗、门里的水声、屋子没有水、总管封层、他签了字 | 值的岗／洗脸 |
| 二·知道水声这件事 | `any(queen_told_you_about_the_night, knows(player, secret:water_sound))` + `not told` + `not watch_he_was_told_to_sign` + `at($self, loc:castle_outer)` | 「那我不用从头说」——簿子上第三个名字是他写的、御医的手令没有印 | 簿子上／第三个名字 |
| 三·知道他要按手印并替他担了 | `loren_kept_his_hand_off_the_paper` + `not loren_signed_the_paper` | 把那张对折的纸掏出来给你看：没按、上头要的是个手印、你替我去说过话了、檐沟是干的 | 手印／檐沟 |

写法上的三条：

1. **门槛都写「已经知道／已经做过」的既成事实**，不写入口（给面包 / 打量 / 王后的话）。入口只是怎么走到这一档，不是这一档本身。
2. **三档各有一套自己的词**（上表最后一列）。这不是修辞：检查就是按这一列判的——**每一档的关键词必须出现在自己那句里、而且不能出现在另外两档里**，光文本不相等不算。现在两两最长共用片段是 3 个字（「。）那」「。（他」「了。他」）。
3. 二档的 `if` 有 4 条条件（`any` 算一条），所以压得过一档那条 2 条的；三档靠 `loren_kept_his_hand_off_the_paper` 独占（两条条件，因为到这一步 `watchman_was_questioned` 已经成立，「你要拿这件事怎么办」那条不再抢）。**同一句话只能被一条规则说，所以分层靠条件互斥，不靠排版顺序。**

## 二、顺带挖出来的一个生成层的坑：`tell.know` 现在只给「玩家自己知道的」

改完一档的检查就红了：`a1-watch` 第二节报「说某人知不知情」这一型不在菜单里。
根因不在我的规则，在 r5 改过的语法（`grammar/talk.json` 的 `tell.know`，第二个空是 `knownSecret`，`grammar/talk.mjs:245` 只收 `knows(player, secret:*)` 的事实）：

- 洛恩开口说那一夜之后，**只落了 `watchman_told_you_the_water(player)`，没落 `knows(player, secret:water_sound)`**；
- 于是玩家「知道」了这件事，主观上却说不出口：`说给总管`、`说给队长` 这两条主线凭据从此点不出来——整条支线的后半段进不去。

**判断**：这不是语法该背的账。`watchman_told_you_the_water` 是「他告诉过你」的记账，`knows(player, secret:water_sound)` 是「你知道这件事」。他真开口的三条规则（一档、手按那一档、王后那档）现在都补了 `now knows(player, secret:water_sound)`。修完 `a1-watch` 立刻回绿（第二节、第三节都走通）。

**判据**：**改了「谁说得出口」的语法，等于改了所有「听过就该说得出」的支线。** 一条支线落了「他告诉过你」的记账，却忘了落「你知道」，在旧语法下是能玩的，在新语法下是断的，而且**断的位置离改动很远**（改在 grammar，断在 castle_outer 的菜单里）。

## 三、十拍后的手印落到具体东西上（I2cd87140）

原来 `watch_paper_he_signs_it_himself` 只落两个事实（`loren_signed_the_paper`、`the_hall_records_the_gutter`），一个字都不给玩家看：玩家走开十拍，回来只听到他改口。**那件事没有任何物质上的落点。**

现在三处看得见，而且有人读：

1. **他自己那句话**（`watch_paper_he_gave_his_hand_to_it`）：食指上一点红、袖口露出一角纸（折角磨白）。
2. **洛德把那一行抄进本子**（`watch_paper_the_captain_writes_the_print_into_his_book`）：`{greet}` + `loren_signed_the_paper` + 本子还没落这一笔 + 他和玩家同处一格 → 「檐沟。洛恩。」底下点一个记号，「手印我这儿不抄，只记在哪儿」，落 `the_captains_book_records_the_print(player)`。
3. **翻开队长的小本子看得见**（`watch_paper_the_book_carries_the_print`）：`who: item:order_book`，`saw: $who: read(on=$self)`，读 `loren_signed_the_paper` → 「那一行底下按着一个手印，红透到背面，连纸纹都印上了」，落 `you_saw_the_print_in_the_book(player)`。

**为什么挂在 `read` 上而不是 `look` 上**：本子是 `readable` 的（`data/world/30_items.json`），玩家拿到它的理由也是「读」（`characters.json` 已经有 `read_reaction_order_book` 这条对着 `read(on=item:order_book)` 的反应）。观察动作（打量）在这条线上已经有别的用途，别再挤。

**一个刻意的取舍**：按手印那一拍**不往玩家屏幕上打字**（那条是 `tick`，玩家可能正在大厅里）。a2-lint 3d 也要求「人开口的 tick 规则必须钉住玩家在场」——把台词加进 `tick` 会逼着我加 `at(player, …)`，那样玩家不在外庭他就不按了，而 `a1-paper` 第三节验的正是「玩家走开，世界自己往前走」。**所以落点放在玩家回来能看到的东西上：他的话、洛德的本子、本子翻开的那一页。**

## 四、天亮下来被长凳挡住（I72486044、I6e133101）

两半都要有能读的话：

- **削木头的人为什么查本子**：b4 写在 `branch_queen.json` 的 `branch_queen_the_whittler_says_why_day_stops_you`（不归我，我没动，也验过它在，且是 `tick` + `at(player, loc:castle_tower_stairs)` + 白天 + 没本子 + 一次性）。
- **从门口就知道「等到夜里就能上去」**：我加在 `gate_alternates.json`：`who: loc:castle_tower_stairs`，`saw: player: move(to=loc:castle_tower_stairs)`，条件 = 没本子 + 6≤时<20 + 一次性 → 「这张凳子天黑才搬……你要往上走，等天黑透了再来」，落 `the_bench_told_you_to_wait(player)`。

**为什么挂 `saw` 而不是 `tick`**：挂 `tick` 会和 b4 那条抢同一拍（同一个地方两条 tick，谁的条件多谁先），我这条会等一拍才轮到；挂 `saw` 是**从楼上下来那一步当场**说，正好是审查描述的那个瞬间（「值夜室下楼到塔梯后，天已亮」）。两条各说一件事：他说「这事要等天黑」，b4 说「白天为什么得拿本子」。

## 五、检查两头的验法（a1-364 那次立的规矩，这次照做）

新增的断言都能红，也都验过会红：

| 断言 | 怎么临时弄坏它 | 结果 |
|---|---|---|
| 三档关键词各在各家 | 二档正文里「簿子上」→「账页上」 | 红：`二档那句里没有自己的关键词「簿子上」` |
| 二档那句话真的发得出来 | 二档的 `at($self, loc:castle_outer)` → `loc:king_chamber` | 红：二档那句只剩 3 个字，两个关键词都缺 |
| 手印落在本子上（事实链） | 洛德那条的 `now` 事实名改一个字母 | 红：`他按了手印，洛德的本子上没有落这一笔` |
| 本子上看得见手印 | 本子那句的「手印」→「记号」 | 红：`本子上那一行没有说出「手印」` |
| 天亮时门口那句话 | 长凳那句「这张凳子天黑才搬」→「这张凳入夜才搬」 | 红：`屏幕上没说清「这张凳子天黑才搬」` |

**顺手抓到一次我自己的假绿**：`十四` 第一版只断言整屏里有「天黑」——把句子改成「入夜」它还是绿的，因为同一段旁白后面还有「等天黑透了再来」。改成「整屏里有 `这张凳子` 和 `天黑` **并且** `the_bench_told_you_to_wait` 落了」才红。**整屏当证据 = 假绿**（和 a1-371 那条「打出的数不是 0」是同一种病）。

## 六、`a1-paper` 的走法修了一次（不是规则的账）

`a1-paper` 进大厅那一段原本是「翻墙进外庭 → 直接往北进大厅」。现在外庭往北的出口要 `castle_gate_passed(player)`（门房放行，`data/world/10_locations.json`），于是它停在「被拦住」，`tellKnow` 那一步在总管身上炸成退出码 2。

修法：`travel` 加了「连续三拍没挪窝就报出来」的保护；新增 `passTheGate`——没放行就先退到教堂门前找门房说一声（`a1-watch` 第十二节验的就是那关，三档都放人）。**走的是玩家真会走的那条路，没有瞬移。**

## 七、还欠着的（我没做，留给下一个人）

- **他按了手印之后、纸还没处理的那几拍**，跟他打招呼会落到通用问候（`watch_paper_the_clerk_left_him_one` 有 `not watch_he_was_told_to_sign`，一次性，说了就不再响）。这一档现在只有「他按了」和「他没按」两个收场有话，**中间那段没有专门的开口**。
- **王后那条路的第三档**：`watch_paper_the_queen_already_spoke_for_him` 只在当面说一次（5 条条件，落 `loren_kept_his_hand_off_the_paper`），之后由第三档接手——两条的话不冲突，但**如果以后有人给王后那条加第二层，得先看这里**。
- **`watch_paper_the_captain_writes_the_print_into_his_book` 和另外两条 4 条条件的 `{greet}`（`captain_when_he_walked_in_himself`、`captain_after_his_men_found_him`）同分**：a2-lint 报了「确认一下是不是想要的」。现在它们互斥（那两条要人不在岗／被找到），但**谁改了那两条的状态条件，先看这里**。
