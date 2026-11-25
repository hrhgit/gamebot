# CODE_STRUCTURE

## dsh 会话与工具

- `plugin/src/dsh/owned_sessions.ts` 管理插件持有的会话句柄、预设组合、串行操作、冲突恢复和落盘卸载。
- `plugin/src/dsh/review_host.ts` 管理审查会话的运行、恢复、工具防护和停止。
- `plugin/src/dsh/bench_player.ts` 管理分支审查和成员试玩的一次性受限会话、工作进程、记录和清理。
- `plugin/src/dsh/team_host.ts` 管理队伍成员的会话、预设、工具、模型分配、派生、消息和卸载。

## 队伍调度

- `plugin/src/team/team.ts` 调度队伍成员、分支休息、审查轮和交回。
- `plugin/src/team/types.ts` 定义队伍状态、调度请求及会话宿主接口。

## 测试

- `plugin/test/agent_fixture.ts` 以 dsh 的事件顺序模拟 agent 的发布和卸载。
- `plugin/test/bench_lifecycle_fixture.ts` 模拟 bench 玩家完成、模型失败和取消时的会话生命周期。
- `plugin/test/team_host.test.ts` 验证队伍 dsh 适配器、成员持有、分支派生和试玩工具隔离。
- `plugin/test/branch_review.test.ts` 验证分支审查快照一致性与玩家会话清理。
- `plugin/test/playtests.test.ts` 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
- `plugin/test/team_review.test.ts` 验证队伍审查阶段、分支休息、压缩、会话释放和交回。
