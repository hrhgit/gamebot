# 修改与验证

## 恢复作者原文与生成一致性

| 原文 | 恢复位置（相对于 `fix/`） |
| --- | --- |
| 戈姆坐在桥中央的描写 | `content/people.json`、`data/world/20_characters.json`、`web/world-data.js`。保留 `greeting_when`。 |
| 布兰的「你确定你要听？」 | `content/voice_examples.json`、`rules/characters.json` 的 `voice_old_priest_request` 文本、`web/world-data.js`。 |
| 小蒂的「（说完就咬了一口）」 | `content/voice_examples.json`、`rules/characters.json` 的 `thanks_child_ti_in_own_words` 的 `meaning` 和 `text`、`web/world-data.js`。规则匹配逻辑沿用上一轮。 |
| 亡兵的「上面刻了七道。」 | `content/voice_examples.json`、`rules/characters.json` 的 `wants_ghost_soldier_about_tally_stone` 的 `meaning` 和 `text`、`web/world-data.js`。 |
| 窄巷夜景的烟斗去向 | `content/places.json`、`data/world/10_locations.json`、`web/world-data.js` 的 `loc:east_lane_south.desc.night`。保留 `afterFirstNight`。 |
| 祭坛的「两根蜡烛都短了一截。」 | `content/places.json`、`data/world/10_locations.json`、`web/world-data.js` 的 `loc:chapel_altar.wait[0]`。保留 `afterFirstNight`。 |
| 大厅出现拿酒杯的人 | `content/places.json`、`data/world/10_locations.json`、`web/world-data.js` 的 `loc:castle_hall.desc.after`。 |
| 卖秘密结局的完整正文 | `story/base.json` 和 `web/world-data.js` 的 `secret_kept`。核对了 `content/story.json` 中已有的完整原文。 |

生成器 `content/build.mjs` 现在从源条目传递地点的 `afterFirstNight` 和角色的 `greeting_when`。对岸渡口的 `links.west` 已在 `content/places.json` 中携带 `ferry`，生成器按对象原样写入出口。起始事实生成保留原有未上锁容器的设置，并排除锁着的城堡侧门和封门，因此重建后两个 `open` 事实仍不存在。

已将完整 `fix/` 复制到临时子目录，依次运行 `node content/build.mjs` 和 `node build/bundle.mjs`，再以字节比较文件内容。七个文件全数相同，临时副本已删除。

| 文件 | 字节数 | 比对 |
| --- | ---: | --- |
| `data/world/05_intro.json` | 924 | 相同 |
| `data/world/10_locations.json` | 91,208 | 相同 |
| `data/world/20_characters.json` | 65,515 | 相同 |
| `data/world/30_items.json` | 23,696 | 相同 |
| `data/world/40_names.json` | 10,229 | 相同 |
| `data/world/50_state.json` | 5,211 | 相同 |
| `web/world-data.js` | 652,383 | 相同 |

本轮十三项脚本的退出码均为 `0`。按 `base.mjs` 的 JSON 判定，只有新增项 `dialogue` 为红。恢复的布兰警告以「你确定你要听？」结尾，在九个请求样本中触发「回复要求确认，却没有可选的确认项」。重放向布兰索要银戒指的路径，随后菜单为「说话、给东西、打量、取消」。这一处留给内容作者，检查保持原样。

## `fix/` 文件

| 文件 | 改动 |
| --- | --- |
| `engine/game.mjs` | 统一堆叠物品的菜单、转交和回执，保留多位持有者，记录落地数量。修正容器取物目标、空用物菜单、条件失败偷走一拍和失效菜单。就地查看可标记为不走拍。抚摸及检查动作报真实对象。移动描写读抵达时天色，渡水动作结算到达和目击，昏倒前伤害与醒来生命分开显示。 |
| `engine/model.mjs` | 支持已配置场景在第一夜过后沿用已经发生的环境变化。 |
| `engine/map.mjs` | 夜间字符地图用地点标记覆盖远处角色标记。 |
| `engine/render.mjs`、`engine/rules.mjs` | 在规则回复里保留承诺、提议和还价的未来时态，直接显示承诺内容。无从知道的事实按自然的未知答案渲染。 |
| `grammar/talk.mjs`、`grammar/talk.json` | 用实际名称构造地点、内情等词池，标明开放问句，按对象能力筛选开合、开锁、撞开等词，修正德性词池及挡路者顺序。 |
| `behaviors/world_props.json` | 实现消耗、点亮、蜡烛摆放和越水位移。删除现场无法兑现的动作入口，查看类动作使用现成文字。校正判定对白标点。 |
| `behaviors/foes_world.json` | 逃跑时移除狼的在场事实，补全火把、食物和退开效果。调整猜谜失败的菜单去向。 |
| `rules/characters.json`、`rules/talk_fallback.json` | 退礼执行返还，按礼物匹配道谢，保留时态正确的复述，并为没有记录的开放恐惧问句加未知答案。 |
| `data/world/10_locations.json`、`content/places.json` | 同步更新渡口方向、船的位置归属、祭坛和巷口的一夜后状态。修正替玩家坐下或停留的描写。 |
| `data/world/20_characters.json`、`content/people.json` | 保留戈姆的招呼条件，明确等船人所说的船与方向。 |
| `content/build.mjs` | 生成世界数据时保留地点和角色的新增字段，并排除上锁物品的自动打开事实。 |
| `data/world/50_state.json` | 清除锁着的侧门与封门同时开放的初始事实。 |
| `content/voice_examples.json` | 恢复布兰、小蒂和亡兵的原文，并与运行时规则同步。 |
| `story/base.json` | 删去擅自停留的前缀，让阶段说明依赖已发生的事件和已获得的物品，保留卖秘密结算的完整正文。 |
| `checks/base.mjs` | 保持六项原有检查和 JSON 外层结构。追加八项，仅通过 JSON 行协议操作，每项报告 `seen`，无样本失败。 |
| `web/world-data.js` | 由作者检查的打包步骤重建，浏览器使用相同规则和数据。 |

## 作者检查

- `a2-play.mjs` 的 `walked.ticks` 每发出一次选择就加一。打开菜单、选词和取消也被计入，输出的拍数实际是选择数。游戏 API 已给出 `answer.step`，可用来统计真实走拍。
- `a2-lint.mjs` 的静态连通性把有条件的出口也当作可通行边，验的是出口图。保留作者现有检查及四条既有提醒。
- 曾试用 `desc` 内的新字段存一夜后的说明，被 `a2-lint` 的字段白名单拦下。最终把独立时段字段放到地点条目，原有十三项继续通过。
- 分组的十三项运行记录在 [check-runs](check-runs/)。退场检查也用种子 2、7 验证。用户种子没有掷出退场结果时，补跑固定种子 1 取得样本。

## API 的观察边界

- `choices` 只有模式、槽位和选项，没有当前地点、时钟、生命、地图或已生成的完整场景。新增检查用选择回执和选项变化观察跨水、退场和昼夜切换。字符地图、精确时辰、转场前后的全局状态需要定向工具验证。
- 清单能显示玩家手中的数，API 没有通用物品数量、地面堆或其他持有者的快照。赠礼检查可以比对玩家持有量，无法证明每位接收者和每处地面的总量守恒。
- API 没有选项对应的结构化效果、互动对象类型、容器内容状态、场景道具的持久状态或正文的说话/旁白类型。检查只能从公开选项和文字验证可观测的部分。作者添加新路线或改标签后，需依据新入口更新走查路径。
- `base.mjs` 的原有 CLI 退出行为保留。使用 `--json` 时，消费者须读取 `ok` 和每一项的 `ok`。[base-play.json](base-play.json) 和 [base-fix.json](base-fix.json) 保存恢复原文之前的对照，本轮读数见上文。

## 复跑

```powershell
node sol/tools/walk.mjs --world play --out sol/walk-before.json
node sol/tools/walk.mjs --world fix --out sol/walk-fix.json
node fix/checks/base.mjs --world play --json
node fix/checks/base.mjs --world fix --json
node sol/tools/checks.mjs sol/checks-last.json
node kit/turn.mjs sol/replays/after-wolf-revisit.json --replay --world fix
node sol/tools/endings.mjs --world play --out sol/endings-play.json
node sol/tools/endings.mjs --world fix --out sol/endings-fix.json
```

每轮的新记录用 `node sol/tools/records.mjs` 列出并重放。已处理清单按试玩员和行号索引，记录内容的摘要用于发现原行被替换。

## L19 结局追加复核

使用 `luna/L19/log.json` 的原始编号重放至第 342 选，从同一终点复制引用分叉。修订版对旧快照照常执行选择，结局字段由引擎在生成新快照时同步。每个分支的实际动作和编号都已保存。

- 新结局用已有单值事实写法覆盖旧结局。若玩家已经在末阶段，变化仍会报告正文，同一结果下一拍不会重报。卖秘密验证玩家真知道并只结算一次，实付以游戏现有的一叠铜币为单位。到界碑的无作为结局只在还没有结算时触发。
- `ending_flow` 从 API 开局，走到界碑后折返，再出卖真相，检查两次正文、实付和避免重报。API 未公开 `state.stage`、`state.ending` 和对应事实，四分支工具用于直接比对这些快照字段。
- 作者的两项主线检查只验结局事实及阶段，没有比对 `state.ending`。`a2-play.mjs` 只在各自的新局验证结局，旧代码进入末段后无声触发另一个结局也可以通过。四种结局仍按现有剧情数据结算。
