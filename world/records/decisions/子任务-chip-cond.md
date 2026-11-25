# chip-cond 的决定（奇普那三处试玩问题）

这个文件只有 chip-cond 写，别的成员只读。来源：`records/review-2026-11-24-r5.md` 第 30 行（Ib52c9cbd、I0f001fb9、If9d304e9）。
只动了 `rules/branch_chip.json` 和 `checks/a1-chip.mjs`；`rules/characters.json`、`content/**` 一个字没改，要落盘的写在最后。

## chip-cond-1 「玩家知不知道那张桌子」只认一个事实，而且由他说出它的那一拍落下（2026-11-24 17:20）

定了：**`knows(player, secret:steward_watcher)`** 是这条线唯一的判据。落在 `chip_tells_you_about_the_back_table`（他第一次说那张桌子）的 `then` 里，和原来的 `chip_told_you_about_the_back_table(player)` 一起设。

原来的错不在「哪条规则读错了字」，而在**没有这个事实可读**：全库 146 处 `knows(player, secret:…)` 里没有这一条，于是「玩家听过那张桌子」只能用 `{greet}` 那一条的私有事实近似；而**别的路径（问「你知道那件事吗」时他答的那条 `tavern_boy_whispers_about_the_corner_table`）根本落不下任何东西**。私有事实只能回答「他说过没有」，回答不了「玩家知不知道」。

判据（下一次写别的角色也照这个）：**「玩家知道了」是一种世界状态，不是某条规则的副产品。** 说出它的那一拍把它落下来，之后所有反应只读这一个名字。

## chip-cond-2 同一个「给东西」上四条变体，靠 `if` 条数分，不靠文件顺序（2026-11-24 17:22）

```
when 全是 $who: give(to=$self, thing=item:coin)   → specificity = -3（三个变量）
  ① chip_heard_what_the_man_asked       if[knows, not 说过] = 2 条 → 1e6-2998  那句话（点到那张桌子）
  ② chip_says_it_again_when_paid_again   if[knows, 说过]     = 2 条 → 1e6-2998  再说一遍（②排在①后面）
  ③ chip_thanks_you_before_the_table     if[not knows]       = 1 条 → 1e6-2999  只说谢，不提桌子
  ④ thanks_tavern_boy_in_own_words（characters.json 生成物）  = 0 条 → 1e6-3000
```

原来玩家第一次给铜板听见「谢了。你要是问最里面那张桌子，我什么都没看见。」——那是 ④，**0 条条件、没人压得住**。现在 ③ 比它多一条，先赢；听过之后 ① / ② 比 ③ 多一条，先赢。

三条给自己的规矩：
- **① 的 text 里要有「那张桌子」**：玩家已经听过它，他却像第一次见面，就是这次试玩的第二个症状（「知道桌子后他反而只说『他问过我一句话』」）。现在那句开头就是「最里面那张桌子上的人」。
- **② 是「能被重复回来」**：第二次给铜板不许掉回 ④ 或者别的闲聊，还是那句话。
- **③ 一个字都不许提那张桌子**：`a1-chip` 断言的就是这个。

## chip-cond-3 告辞同理：两条，`{farewell: $what}` 上 1 条条件压过 0 条的生成物（2026-11-24 17:24）

`farewell_tavern_boy_in_own_words`（生成物）说的是「走了？走快点，别回头看里面那张桌子。」——同样没有条件。补 `chip_farewell_before_the_table`（`not knows`：只提醒路上别停下来答）和 `chip_farewell_after_the_table`（`knows`：才提「别看那儿」）。

顺便：`a1-chip` 现在断言这两句**不是同一句**——只断言「听之前不提桌子」的话，一条永远说同一句的规则也能骗过去。

## chip-cond-4 报巴托所在：点名 `loc:city_inn`，不靠「条件更多」（2026-11-24 17:26）

玩家说「巴托在金鹿客栈」发出去的是 `at(char:caravan_master, loc:city_inn)`，原来落到 `does_not_care_tavern_boy_in_own_words`（`{tell: $what}`，specificity -1，0 条）→「要点什么？快点说，我这儿忙。」

`{tell: at(char:caravan_master, loc:city_inn)}` 的 specificity 是 **+2**（两个写死的 id），比它高 2000——**这一栏根本不用凑条件**。两条变体（`knows` / `not knows`）都用这一句 when；听过之后那条把巴托接到最里面那张桌子上（「最里面那张桌子的人，等的就是他这种人」），没听过那条只承认人在哪儿。

另补 `chip_corrects_the_place`：when `{tell: at(char:caravan_master, $place)}`（specificity 0，也比 -1 高 1000），`if[not at(char:caravan_master, $place)]` → 玩家报错了地方他摇头。**故意没留「报对了别的地方」那条**：巴托的位置全库只在一处（`loc:city_inn`），那种规则的 when 只能靠再点名压过我那两条点名规则，**永远不生效**——死规则比没有规则更坏（a1-48）。

## chip-cond-5 「马草闲聊」那半句：不是规则的错，是那一拍只有它在说话（2026-11-24 17:28）

review 说「也可能只听见两人的马草闲聊」。查了：`content/chatter.json` 第 22–27 行，金鹿客栈里巴托和奇普的背景音（「我的马喂过了吗？」「喂了。它嫌草不好，踢了我一下。」）。它是**设计好的背景音**（那份文件自己写着「不是内容，是背景音」），不是错。玩家会觉得「只听见它」，是因为**回话本来是空的**（通用话）。chip-cond-4 之后那一拍有真正的回话，背景音就退回背景。

## chip-cond-6 检查要两头都验，而且要能红（2026-11-24 17:35）

`checks/a1-chip.mjs` 原来只走「先打招呼、再给铜板」一条路——**正好绕开了两个 bug**：第一次给铜板（没打过招呼）和报巴托所在，它一条都没验。

现在七段：① 没听过就给铜板（断言回话里**没有**「那张桌子」，且世界没落下 `knows`）② 打招呼听桌子 ③ 听过之后给铜板（断言**有**「那张桌子」+「南边路口」，且落下了「说过那句话」）④ 再给一枚（断言还是那句话，不是通用话）⑤ 报巴托在金鹿客栈（断言**不是**「要点什么？快点说」，且回话里有巴托、有那张桌子）⑥ 告辞听过之后提桌子、没听过不提，且两句不同。

反证跑了三遍（都是临时改、跑、还原，最后 `node rules/match.mjs --check` 9 条 0 问题确认还原）：
- 把 ③ 的条件改成「听过之后才成立」→ ① 红：一：玩家还没听过那张桌子，他先提起来了：奇普：「谢了。你要是问最里面那张桌子，我什么都没看见。」
- 删掉两条 `at(char:caravan_master, loc:city_inn)` → ⑤ 红：五：报巴托所在，只听见那句通用话：奇普：「要点什么？快点说，我这儿忙。」
- 拿掉「说出桌子那一拍」的 `knows` → ②③④⑤⑥ 一起红（第二条就写着「他说了那张桌子，却没有落下 knows(player, secret:steward_watcher)」）。

**第三条是这次最值钱的一条**：它证明整条线真的挂在那个事实上，而不是挂在我脑子里的「应该挂了」。

## chip-cond-7 要你落盘的两句话（`content/voice_examples.json` → 生成 `rules/characters.json`）

我不动 `content/**` 和生成物。两句的原文、来源、建议新文案：

| 生成出来的规则 | 原文 | 数据源 | 建议新文案 |
|---|---|---|---|
| `thanks_tavern_boy_in_own_words`（`rules/characters.json`，本文件里的行号只是当时的快照——它每跑一次生成器就挪一次；查的时候按 id grep） | 谢了。你要是问最里面那张桌子，我什么都没看见。 | `content/voice_examples.json:2603`（`thanks` → `char:tavern_boy`） | （他把东西收进围裙，掂了一下。）谢了。（他往门口看了一眼。）炉子还等着我。 |
| `farewell_tavern_boy_in_own_words`（同上） | 走了？走快点，别回头看里面那张桌子。 | `content/voice_examples.json:1380`（奇普 `lines` 里 `shape` 为「告辞」那条的 `says`） | 走吧。这几天路上问话的多，有人叫你，别停下来答。 |

**现在不落盘也不会再漏**（我那两条 1 条条件的规则在给东西和告辞上都压着它们），但它们是**生成层的原话**，换个说话的人、换条触发就会再漏一次——这两句的毛病是「对还没听过桌子的人提桌子」，不是「这一条规则写错了」。

顺带一句给写生成器的人：告辞那条的 `line` 现在是 `{tell: is(char:tavern_boy, role:tavern_boy)}`（说身份），生成器只取 `says` 所以没露出来；一旦有人按 `line` 去接，就会变成「被问身份时回答『走了？走快点』」。

## chip-cond-8 没做、留给下一个人（2026-11-24 17:40）

- **「问『你知道那件事吗』学到那张桌子」这条路不落 `knows(player, …)`**：`tavern_boy_whispers_about_the_corner_table` 是生成物（`rules/characters.json:3316`），它只 `say` 不 `now`。要彻底自洽得让它也落 `knows(player, secret:steward_watcher)`；两条改法都要动别人的东西，所以没做：(a) 在那条生成规则里补一个 `now`（改数据源或生成器）；(b) 我在自己文件里写一条同触发、条件多一条的版本来接管它——那等于我重写这个人的一句台词，a2-lint 还会记一条同分，不值得。
- **给非铜板的东西（面包等）在「已经听过」之后**仍走生成的那句 `thanks`（会提桌子，但玩家已经知道，不算漏）。
