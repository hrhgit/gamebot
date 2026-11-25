### P1

1. **试演报错会让有效的 `do` 无法提交。** 实际动作已经执行，但关闭选项的试演和 `echo` 都在 `recordStep()` 之前同步运行，任何一次试演抛异常都会中止命令。我用 r4 的 p02 第 310 步注入了一次 `echo` 异常，确认实际选择正常返回且校验值吻合，但步骤没有提交，下一屏也没有显示。如果前面的分支已写快照，还会留下没有登记记录的快照。 [bench.mjs:193](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.mjs:193) · [actions.mjs:124](E:/_workSpace/_Agents/gamebot/plugin/review/bench/actions.mjs:124) · [records.mjs:130](E:/_workSpace/_Agents/gamebot/plugin/review/bench/records.mjs:130)

2. **从遭遇的子菜单落子，会漏掉上一级被关掉的过法。** 例如先选付费，再用一次 `do` 选铜币。此时 `branchActions()` 只展开当前选物菜单，随后直接退到走路菜单，跳过仍可返回的遭遇菜单。重放 r4 的 p01 第 160 步和 p31 第 2 步，在原局面先取消到上一级再自然执行「硬闯」，两次都分到 `place`，但当前实现都没有登记。若本轮没有别处登记这条过法，就不会派人去走。 [actions.mjs:71](E:/_workSpace/_Agents/gamebot/plugin/review/bench/actions.mjs:71) · [actions.mjs:124](E:/_workSpace/_Agents/gamebot/plugin/review/bench/actions.mjs:124) · [引擎的菜单回退](E:/_workSpace/_Agents/gamebot/team/review/r4/play/checks/kit/engine.mjs:476)

3. **同一步合并效果时丢掉了其他待派键，随后会被「已经走过」整组扣掉。** r4 的 p22 第 2 步「请他开口」，失败和勉强都属于 `stage`，效果键相同，反馈文字不同。代码失败优先，只登记失败。全轮记录里失败已经有人走过，勉强无人走过。待派清单会扣掉失败，这次发现的勉强也就没有候选记录。相同问题也会发生在效果相同、稳定标识不同的两个关闭选项上。 [actions.mjs:64](E:/_workSpace/_Agents/gamebot/plugin/review/bench/actions.mjs:64) · [actions.mjs:113](E:/_workSpace/_Agents/gamebot/plugin/review/bench/actions.mjs:113) · [bench.mjs:212](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.mjs:212) · [frontier.mjs:51](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:51)

### P2

4. **清单条目失效会被调度器当成试玩失败再试一次。** 列表生成后，如果另一位试玩员先走到同键，`--assign` 会拒绝原条目。续跑旧轮时也有同样的问题，清单刷新为 V4 键，但已保存、尚无 `session.json` 的待启动项和没有起点快照的重试项仍持有 V3 标识。调度器会给同一个失效标识再建一个试玩员记录，消耗派发名额。若启用了派发上限，真正可派的分支可能因此留在清单里。r4 的 129 条旧派发均使用 V3 标识，重算后归入 70 个 V4 键。 [frontier.mjs:121](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:121) · [runner.ts:449](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:449) · [runner.ts:576](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:576) · [runner.ts:635](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:635)

5. **续跑旧轮时，每派一条都可能重放全轮分支日志。** 只要还有一条旧版派发记录，索引就不会使用，而重放会发生在筛选目标标识之前。即使全是 V4，索引命中但分支刚被别人走过，也会回退去扫全轮。r4 的 3,461 条分支记录做一次只读全扫实测约 39 秒。调度器逐条等待派发，单次限时 60 秒，旧轮的空闲席位可能长时间补不上，日志再大时还可能因重放超时而派发失败。 [frontier.mjs:32](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:32) · [frontier.mjs:90](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:90) · [runner.ts:468](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:468) · [runner.ts:587](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:587)

6. **对象多的场景里，`echo` 会明显拉长 `do`。** 每个 `facts` 候选都重新执行实际侧和备选侧的所有可探测动作，实际侧的结果在候选之间也会重算。r4 的 p02 第 310 步有两个 `facts` 候选，共试演 216 条动作路径。该步的分支分析在同一局面重复测得约 0.51–0.59 秒，计时只包含内存里的分支分析。 [bench.mjs:200](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.mjs:200) · [actions.mjs:135](E:/_workSpace/_Agents/gamebot/plugin/review/bench/actions.mjs:135)

7. **可重放的旧选项标识可能无法抵扣新版待派键。** 清单用重放后规范化的末项标识生成候选键，却用会话里原样保存的标识生成已走键。我在石桥局面用引擎支持的 `identity: 3` 格式重放选铜币，反馈和局面校验值都一致，但两个末项标识不同。仅有这种旧格式的实际走法时，同一个关闭选项仍可能被派出去。本地 r1–r4 的步骤都使用 `identity: 4`，此项用内存构造的旧记录验证。 [frontier.mjs:51](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:51) · [frontier.mjs:78](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:78) · [engine.mjs:332](E:/_workSpace/_Agents/gamebot/plugin/review/kit/engine.mjs:332)

8. **关口报告会漏掉已提交的分支，也可能指向失败的试玩员。** 若进程在保存 `session.json` 后、写入 `branches.jsonl` 前被中止，待派清单仍能读取 `pendingBranches`，但 `writeGateOutcomes()` 仅读日志，整组结果或其中的 `facts`、`echo` 可能缺失。另一个触发条件是已开走的分支失败后从 `retry-*.json` 重试，报告仍把后续指向 `assigned.json` 中的原试玩员，重试会话的首次 `scene` 也拿不到原来的 `origin.why`。 [bench.mjs:49](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.mjs:49) · [records.mjs:25](E:/_workSpace/_Agents/gamebot/plugin/review/bench/records.mjs:25) · [runner.ts:535](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:535) · [runner.ts:641](E:/_workSpace/_Agents/gamebot/plugin/src/review/runner.ts:641) · [session.mjs:58](E:/_workSpace/_Agents/gamebot/plugin/review/bench/session.mjs:58)

### 拿不准

- **同一动作路径内有两次标识相同的判定时，可能相互抵扣。** 引擎用 `pathIndex` 区分判定，但 `diceSite()` 省略了它。若同一条多级菜单路径的两段恰好触发相同的角色、动作、目标、选物及 `occurrence`，第一段的结果就可能抵扣第二段。方案明确沿用 `diceSite`，且 r4 没有单步含两次玩家判定的记录，所以只能确认键会碰撞，尚未确认现有游戏能触发。 [session.mjs:148](E:/_workSpace/_Agents/gamebot/plugin/review/bench/session.mjs:148) · [frontier.mjs:82](E:/_workSpace/_Agents/gamebot/plugin/review/bench/frontier.mjs:82) · [engine.mjs:16](E:/_workSpace/_Agents/gamebot/plugin/review/kit/engine.mjs:16)

### 测试缺口

- 石桥用例把选过法和选物放在同一个 `do`，缺少进入子菜单后再落子的用例。还缺少「同效果、不同待派键，其中一项已走」和「试演抛错时仍提交实际动作」的用例。 [bench.test.mjs:542](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.test.mjs:542) · [bench.test.mjs:584](E:/_workSpace/_Agents/gamebot/plugin/review/bench/bench.test.mjs:584)
- 调度测试的 `--assign` 替身总是成功，续跑测试走的是普通开局。缺少清单刷新后条目失效、V3 待派项续跑，以及报告读取仅保存在 `pendingBranches` 中的结果和重试归属这几种联动场景。 [test/review.test.ts:138](E:/_workSpace/_Agents/gamebot/plugin/test/review.test.ts:138) · [test/review.test.ts:192](E:/_workSpace/_Agents/gamebot/plugin/test/review.test.ts:192) · [test/review.test.ts:598](E:/_workSpace/_Agents/gamebot/plugin/test/review.test.ts:598)

本次只读核对了代码，重放了 r4 的 10,717 步，并做了内存故障注入和计时。未修改文件，未运行会写入临时文件的测试套件。

