# CODE_STRUCTURE

## dsh 会话与工具

- `plugin/src/dsh/member_tools.ts` 注册成员的协作、支线提交和试玩工具，绑定当前会话。
- `plugin/src/dsh/owned_sessions.ts` 管理插件持有的会话句柄、预设组合、串行操作、冲突恢复和落盘卸载。
- `plugin/src/dsh/plugin.ts` 定义 dsh 插件配置并挂载队伍和审查服务。
- `plugin/src/dsh/review_host.ts` 管理审查会话的运行、恢复、工具防护和停止。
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
- `plugin/src/review/prompts.ts` 维护审查试玩、修复和关口反馈的提示。

## 测试

- `plugin/test/review.test.ts` 验证全队审查调度、重放、合并和按支线编号返回的反馈。
- `plugin/test/review_fixture.test.ts` 用历史审查副本验证审查台、重放和合并。
- `plugin/test/session_preset.test.ts` 验证 dsh 会话预设、继承工具注册和会话工具隔离。
- `plugin/test/agent_fixture.ts` 以 dsh 的事件顺序模拟 agent 的发布和卸载。
- `plugin/test/bench_lifecycle_fixture.ts` 模拟 bench 玩家完成、模型失败和取消时的会话生命周期。
- `plugin/test/team_host.test.ts` 验证队伍 dsh 适配器、成员持有、独立邀请和试玩工具隔离。
- `plugin/test/branch_review.test.ts` 验证分支审查快照一致性与玩家会话清理。
- `plugin/test/playtests.test.ts` 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
- `plugin/test/team_review.test.ts` 验证队伍审查、支线验收队列、成员分工、压缩和反馈交回。
