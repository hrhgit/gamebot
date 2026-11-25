# 日志 · 洛恩 r5（值夜开场三档 / 手印 / 天亮下塔）

## 读了什么

1. `rules/README.md`（175 行，全文）——算分、生成物与手写物的边界、`?/$var` 那一节。
2. `records/decisions/a1.md` 最后 25 条（3728–3928）——尤其 a1-364「检查两头都要验」、a1-371「假绿比假红更坏」、a1-369「检查跑在方便构造的状态上」。
3. `records/review-2026-11-24-r5.md` 第 40–41 行原文；三个问题号在库里只有这两处（第 41 行的两句 + `b2.md:263` 的转述），**没有更细的原始记录**，所以「同上那一段里的一处」（Ic343fd87）按原文定位成：**玩家进去过、知道得更多那一条入口（王后那条）说的还是同一段值夜开场**。
4. `rules/branch_watch.json`（779 行）、`rules/branch_watch_paper.json`（368 行）、`rules/gate_alternates.json`（80 行）、`checks/a1-watch.mjs`、`checks/a1-paper.mjs`、`records/branch-notes/a1-watch.md`（它自己写着「四条入口都汇到同一句话」，正是这一条要拆的东西）。
5. 用到手的数据：`data/world/10_locations.json`（塔梯/外庭的 gate、`castle_gate_passed`）、`data/world/30_items.json`（`item:order_book` 有 readable）、`data/world/20_characters.json`（洛德在 `loc:castle_outer`）、`grammar/talk.json`+`grammar/talk.mjs`（`tell.know` 的第二个空现在是 `knownSecret`）。

## 动过的东西

| 文件 | 改了什么 |
|---|---|
| `rules/branch_watch.json` | 一档（面包那条）补 `knows(player, secret:water_sound)`；手抖那条改口成短的一句、也补 knows；王后那条重写成二档（4 条条件 + `any`，整段换掉） |
| `rules/branch_watch_paper.json` | 「他没按」那条改成三档的话；「他按了」那条补上袖口那角纸；新增两条：洛德把那一行抄进本子、翻开本子看得见手印 |
| `rules/gate_alternates.json` | 新增一条：白天从值夜室下来、没本子时，长凳说「天黑才搬」 |
| `checks/a1-watch.mjs` | 新增第十三节（三档）、第十四节（天亮下来）；只加没删 |
| `checks/a1-paper.mjs` | `travel` 加「三拍没挪窝就报」，新增 `passTheGate`（门房放行），第一节补三档判据，新增第五节（手印落在本子上）；只加没删 |

## 跑出来的数（最后一次全跑）

```
node rules/match.mjs --check rules/branch_watch.json       28 条规则，0 个问题。  EXIT=0
node rules/match.mjs --check rules/branch_watch_paper.json 15 条规则，0 个问题。  EXIT=0
node rules/match.mjs --check rules/gate_alternates.json     4 条规则，0 个问题。  EXIT=0
node checks/a2-lint.mjs                        没有发现问题（40 条提醒）         EXIT=0
node checks/a1-watch.mjs                       十四个走法都走得通                  EXIT=0
node checks/a1-paper.mjs                       五种走法都走得通                    EXIT=0
node checks/a1-story.mjs                       走了 197 拍、记了 49 行；主线这一段是通的  EXIT=0
node checks/a1-facts.mjs                       设了 1596 种、读了 1789 种；没有「设了但没人读」  EXIT=0
node checks/a1-layers.mjs                      0 句没有规则说                         EXIT=0
node checks/a1-say.mjs / a1-brackets / a1-ways / a1-pronoun   全 0                     EXIT=0
node build/bundle.mjs                          2420 条规则、1630 KB                EXIT=0
```

三档那句的长度和共用的字（a1-watch 自己打出来的）：一档 98 字、二档 133 字、三档 128 字；**两两最长共用片段 3 个字**（「。）那」「。（他」「了。他」）。

## 路上踩到的三件事

1. **一上来 `a1-watch` 就是红的（不是我改坏的）**：`p:tell.know` 不在菜单里。查下去是 r5 改过的语法：`tell.know` 第二个空只收 `knows(player, secret:*)`。而洛恩开口那条只落了「他告诉过你」的记账，没落「你知道」。补上 `knows(player, secret:water_sound)` 之后两节立刻回绿。**这条比 r5 那四条更严重**：它让整条线的后半段（说给总管、说给队长）在菜单里点不出来，而报错的位置离改动很远。
2. **`a1-paper` 退出码 2**：不是检查写错，是外庭往北的出口现在要 `castle_gate_passed`（门房放行），而它原本翻墙进去就直接往北走。给它补了 `passTheGate`（退到教堂门前找门房，`a1-watch` 第十二节验的那一关）。顺带给 `travel` 加了「三拍没挪窝就报出来」——**不然「被拦住」会静默地空转 600 拍然后返回原地**，下一次坏的就不是这里了。
3. **我自己的假绿（当场抓到）**：第十四节第一版只断言整屏里有「天黑」。把规则里那句改成「这张凳入夜才搬」，检查**还是绿的**——同一段旁白后面还有「等天黑透了再来」。改成「整屏里有 `这张凳子` 和 `天黑`，而且 `the_bench_told_you_to_wait` 落了」才红。**整屏当证据就是 a1-371 那个病换了个地方。**

## 没做 / 留给下一个人

- 他按了手印、纸还没处理的那几拍，跟他打招呼会落到通用问候（中间那一档没有专门的开口）。
- 洛德那条新规则和另外两条 4 条件 `{greet}` 同分（a2-lint 提醒「确认一下」），现在靠状态互斥；谁改那两条的状态条件，先看 `records/decisions/a1-watch-r5.md` 第七节。
- `branch_watch` 里「拖着不管、十二拍换岗」那一档和三档开场没有直接关系，没动。它和 `watch_paper_the_clerk_left_him_one` 的 `not watchman_transferred` 是同一个人的两条闸门，**以后要写「换了岗之后那张纸谁转交」时从这里接**（`branch-notes/a1-watch.md` 里本来就记着这是设想）。
