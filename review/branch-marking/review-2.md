这批改动的主要问题是，`cases.mjs` 有时会把**两边条件都成立**，甚至**两边都没有触发目标规则**的局面登记为成对。这些案例会派给试玩员，也会进入作者标记对照。审查全程只读，未修改文件。

## 高严重度

1. **没布置也能触发的规则仍会派人。** [review/bench/cases.mjs:342](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:342) 用 `on === off` 区分「本来就成立」和「成对」。实测 `any(F, G)` 在原局面已有 `G` 时，布置仍添加 `F`，引擎两边都选中同一规则。另一个实测是开局 `hour(world) > 8`，布置把 8 改成 9，但两边触发时引擎都先把钟推进到 9。实现会为这些案例存快照、派人，并可能把多加的事实列成未标记影响。

2. **第二次触发可以把别人的台词认成目标规则。** [review/bench/cases.mjs:296](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:296)、[review/bench/cases.mjs:305](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:305)、[review/bench/cases.mjs:355](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:355) 在整段反馈里找最长文字片段的前 24 字，也接受同一拍里任意来源造成的事实变化。重试时没有重新核对目标规则的完整条件。最小复现中，首次抢答去掉了目标规则所需的 `F`，第二次另一人物说出匹配文字，`guess` 仍返回「成对」。保存的两个快照都已没有 `F`。`verify` 可以重现那段反馈，但重现成功也无法证明是哪条规则答的。

## 中严重度

3. **嵌套取反会撤销前面已经满足的条件。** [review/bench/cases.mjs:101](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:101) 对 `not(all(...))` 固定取反第一项。实测 `if: [F, not(all(F, G))]`，开局缺 `F` 和 `G`，实现先加 `F` 再删 `F`。只加 `F` 就能满足整条规则，生成的局面却无法触发它。同样的结构若第一项是已成立的 `at($self, …)`，还会误撞上禁止挪人物的保护。

4. **真实触发的物品 `saw` 规则会被当成触发不了。** [review/bench/cases.mjs:308](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:308) 要求规则所属对象的记忆里出现本拍的事件。在第 4 轮大教堂实做旧年志的「读上面的字」，确实出现「王祷于静湖」并写入 `you_read_about_the_kings_prayer(player)`，但旧年志的 `saw` 记忆是 0 条。这里会在核对台词和事实前丢掉有效触发，也会漏掉同样没有目击记忆的地点规则。

5. **花时间的 `saw` 动作会覆盖布置好的时辰。** [review/bench/cases.mjs:166](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:166) 只为 `heard` 和 `tick` 调整拍数。以开局 08:00 为例，给一个耗时动作的 `saw` 规则设 `hour(world) >= 20`，实现只把数值改成 20。动作触发规则前，引擎按第 1 拍重新算为 09:00。实际可在夜间触发的规则会被漏掉。

6. **首轮已被抢答，第二次无法重做时却归为「触发不了」。** [review/bench/cases.mjs:345](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:345)、[review/bench/cases.mjs:362](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:362) 可用一条让人物答完离场的开场规则复现。第一次话已说出口且已被另一条规则抢答，第二次打不开人物菜单，最终归类却是「触发不了」。修复者拿到的原因和实际发生的事不同。

7. **作者标记缺失时仍生成「没标但有差别」，物品也丢了编号。** [review/bench/cases.mjs:383](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:383)、[review/bench/cases.mjs:468](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:468) 第 4 轮没有 `story/consequences.json`，实测仍输出 249 项未标记影响，方案要求此时跳过对照。另外，`holder(item:torch, player)` 和 `holder(item:rope, player)` 的变化会合并为一项 `holder`，而作者说明要求用物品编号。修复者无法从这项清单区分究竟缺哪件物品的标记。

8. **物品预览漏掉同一菜单入口下的专门过法。** [review/bench/item-preview.mjs:6](E:/_workSpace/_Agents/gamebot/plugin/review/bench/item-preview.mjs:6)、[review/bench/item-preview.mjs:31](E:/_workSpace/_Agents/gamebot/plugin/review/bench/item-preview.mjs:31) 用选物菜单的父选项做去重。内存复现中，原先「选物品」下可以选绳子，临时加入火把后同一菜单增加火把专用结果，预览仍返回 `[]`。原局面的持有事实在这次复现中保持原样。

## 低严重度

9. **案例界面隐藏了参与比较的描写。** [review/bench/case-session.mjs:29](E:/_workSpace/_Agents/gamebot/plugin/review/bench/case-session.mjs:29) 显示 `on`、`off`，但比较时也读 `onPrefixes`、`offPrefixes`。如果只有开菜单的描写不同，试玩员会看到两段相同的反馈，也看不到造成差异的原文。现有测试还明确断言这些描写不会显示。[review/bench/bench.test.mjs:816](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.test.mjs:816)

## 待确认的口径与行为

- [review/bench/cases.mjs:378](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:378) 一条成对案例两侧文字相同，另一条读取同一事实的规则被抢答，只要后者也留下两侧文字，就会输出「标了，两边没差别」。内存探针确认了行为。这里取决于「都试过了」是否允许把抢答的尝试计入，目标规则本身的差异在该尝试里仍未知。
- [review/bench/cases.mjs:254](E:/_workSpace/_Agents/gamebot/plugin/review/bench/cases.mjs:254) 有模板时直接走内部模板搜索，跳过方案指定的 `engine.searchSpeech`。没核实第 4 轮是否因此漏掉具体句子。缓存按基础局面、人物、触发和触发变量分隔，这次没找到跨局面误用的实例。
- [src/review/runner.ts:235](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:235)、[src/review/runner.ts:333](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:333) 已进入 `playing` 的旧轮续跑已有队列，不补排案例。新轮按开局、阶段、案例、分支的顺序从队列取人，案例计入上限。案例子进程失败或超时会记录警告并继续，整轮取消仍会中止。这里核对了代码和测试，未启动真实 dsh 验证取消与续跑。

## 实际验证

- 用 `node --input-type=module -` 在内存中调用 `cases()`，读取第 4 轮冻结副本和阶段报告，约 **304 秒**。共 2,285 条，成对 653、本来就成立 873、被抢答 256、触发不了 362、造不出 39、认不出 102。成对里有 66 组是第二次触发才认出。
- 五人的结果如下。按原方案的成对门槛，五人都未达标。把新拆出的「本来就成立」一并列出便于比较，旧试跑与本轮仍有归类口径差异。

  | 人物 | 成对 | 本来就成立 | 原方案门槛 |
  | --- | ---: | ---: | ---: |
  | 格里姆 | 16 | 21 | 29 |
  | 玛尔塔 | 16 | 21 | 46 |
  | 洛恩 | 39 | 14 | 44 |
  | 布兰 | 22 | 18 | 39 |
  | 戈姆 | 1 | 15 | 16 |

- 用内存记录调用 `caseNote` 和 `verify`，实测第 4 轮 `digger_after_the_man_has_a_stone` 的两侧。两条问题都保存了第一次触发之后、第二次触发之前的快照，`verify` 输出「相同 2 条，无法对比 0 条」。
- 只读调用 `frontier()` 重放第 4 轮记录，输出「待派 0 个局面，已派 129 个局面」，未报告回放错误。案例命令校验探针接受指定起点，拒绝换人物、换清单、传 `--from`、执行 `go`，参数解析也拒绝重复 `--who`。
- `node seed/checks/base.mjs --world ../team/review/r4/play --json --consequences-only` 正确报告缺少 `story/consequences.json`。用旧八项结果驱动 `runBase`，实测追加一次第 9 项调用，保留规则计数，并把总结果置为未通过。
- `git diff --check` 和 `node node_modules/typescript/bin/tsc --noEmit --incremental false` 通过。当前 shell 找不到 `pnpm`。完整 bench 和项目测试会写夹具与报告，本次只读审查没有运行这两套测试。

## 测试缺口

- **造局面与归类**缺少原局面已满足的 `any`、嵌套 `not/all/any`、多个事实可绑定同一变量、`remembers` 和 `not_remembers` 的 `earlier` 边界、耗时与不耗时 `saw` 的时辰条件，以及物品和地点规则。现有重试成功用例缺少抢答消掉条件、别人回同一句、第二次无法执行的反例。
- **标记与案例界面**缺少标记文件不存在、同一谓词涉及多个物品、还有规则未成功试出，以及仅描写不同的用例。
- **物品预览**缺少同一入口的新选物叶子、通用赠送与专门赠送的区别、检查模式下的非遭遇画面，以及预览前后完整状态一致的断言。
- **调度与基础检查**已有模拟超时、派发顺序与上限、旧八项补跑的用例。仍缺发布前后中断恢复、已有旧队列续跑、用真实案例清单和快照走完派发与记录，以及第 9 项补跑超时或返回坏结果的用例。现有派发测试直接写入已看完的 `session.json`，绕过了实际案例会话。

