# CODE_STRUCTURE

## dsh 会话与工具

- `plugin/src/dsh/check_runner.ts` 在沙箱内启动检查和游戏 API，转发审查台的 JSON 行并收尾子进程。
- `plugin/src/dsh/member_tools.ts` 注册成员的协作、支线提交和试玩工具，绑定当前会话。
- `plugin/src/dsh/owned_sessions.ts` 管理插件持有的会话句柄、预设组合、串行操作、冲突恢复和落盘卸载。
- `plugin/src/dsh/player_tools.ts` 绑定公开接口的试玩命令，限制审查员的开局来源。
- `plugin/src/dsh/plugin.ts` 定义 dsh 插件配置并挂载队伍和审查服务。
- `plugin/src/dsh/review_host.ts` 管理审查会话的运行、恢复、工具防护、停止及修复版对照。
- `plugin/src/dsh/bench_player.ts` 管理分支审查和成员试玩的一次性受限会话、工作进程、记录和清理。
- `plugin/src/dsh/team_host.ts` 管理队伍成员的独立会话、预设、工具、模型分配、消息和卸载。

## 队伍调度

- `plugin/src/team/branch_review.ts` 校验支线提交与结论，准备隔离的试玩快照。
- `plugin/src/team/prompts.ts` 维护成员系统提示、工具说明和支线验收消息。
- `plugin/src/team/records.ts` 维护成员记录、决定索引和自动生成的支线清单。
- `plugin/src/team/team.ts` 负责成员调度、支线验收队列、审查轮和反馈交回。
- `plugin/src/team/types.ts` 定义队伍状态、调度请求及会话宿主接口。

## 面板与全队审查

- `plugin/src/dsh/client/TeamPanel.tsx` 显示成员分工、支线试玩、审查进度和队伍配置。
- `plugin/src/review/gate.ts` 复核检查回归、生成产物、可见文字和公开路线证据。
- `plugin/src/review/prompts.ts` 维护审查试玩、修复和关口反馈的提示。
- `plugin/src/review/runner.ts` 冻结世界，调度开局和公开分叉，汇总结果并处理修复。
- `plugin/src/review/types.ts` 定义全队审查的会话、调度、进度及宿主接口。

## 公开接口与试玩审查台

- `plugin/review/bench/api.mjs` 连接世界的公开 JSON 行接口，校验局面和选择的回答。
- `plugin/review/bench/bench.mjs` 处理开局、当前选项、试演、重放和问题记录。
- `plugin/review/bench/coverage.mjs` 汇总各条路线走过的选项和试演过的判定。
- `plugin/review/bench/files.mjs` 校验文件路径和锁，写入会话与报告。
- `plugin/review/bench/frontier.mjs` 从公开路线重放分叉、去重和派发。
- `plugin/review/bench/records.mjs` 保存问题、亮点、分叉及对应的重放证据。
- `plugin/review/bench/serve.mjs` 按序执行工作进程中的审查台命令，接收宿主转发的游戏回答。
- `plugin/review/bench/session.mjs` 保存有序选择和公开证据，从种子重建会话。
- `plugin/review/bench/verify.mjs` 在目标版重做路线并对照公开反馈。
- `plugin/seed/checks/base.mjs` 通过公开接口抽查世界、重放、选项后果和指定判定结果。

## 测试

- `plugin/review/bench/bench.test.mjs` 从无 kit 的公开接口世界验证试玩、试演、重放、派发和对照。
- `plugin/test/bench.test.ts` 从常规测试入口加载独立 CLI 回归测试。
- `plugin/test/bench_worker.test.ts` 验证工作进程排队、异常恢复和宿主 API 转发。
- `plugin/test/checks.test.ts` 验证基础检查及其受限传输、规则计数和判定覆盖。
- `plugin/test/fixtures/bench_world.mjs` 提供只实现公开接口的三档关口测试世界。
- `plugin/test/fixtures/check_world.mjs` 提供可配置的基础检查测试世界。
- `plugin/test/review.test.ts` 验证全队审查调度、重放、合并和按支线编号返回的反馈。
- `plugin/test/review_archive.test.ts` 验证审查存档和冻结副本的顺序。
- `plugin/test/review_fixture.test.ts` 验证种子世界全轮公开路线复核和合并，并可选重跑历史关口。
- `plugin/test/review_guard.test.ts` 验证生成产物、可见文字与旧快照复核边界。
- `plugin/test/review_tools.test.ts` 验证审查工具命令权限与会话生命周期。
- `plugin/test/session_preset.test.ts` 验证 dsh 会话预设、继承工具注册和会话工具隔离。
- `plugin/test/agent_fixture.ts` 以 dsh 的事件顺序模拟 agent 的发布和卸载。
- `plugin/test/bench_lifecycle_fixture.ts` 模拟 bench 玩家完成、模型失败和取消时的会话生命周期。
- `plugin/test/team_host.test.ts` 验证队伍 dsh 适配器、成员持有、独立邀请和试玩工具隔离。
- `plugin/test/branch_review.test.ts` 验证分支审查快照一致性与玩家会话清理。
- `plugin/test/playtests.test.ts` 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
- `plugin/test/team_review.test.ts` 验证队伍审查、支线验收队列、成员分工、压缩和反馈交回。
