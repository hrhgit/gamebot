# CODE_STRUCTURE

## dsh 会话与工具

- `plugin/src/dsh/http.ts` 提供队伍控制、检查、整体试玩和模型配置的接口。
- `plugin/src/dsh/session_preset.ts` 检查会话预设和恢复成员预设。
- `plugin/src/dsh/branch_reviewer.ts` 用受限审查台预检登记入口。走通后启动支线玩家，断路时直接保存退回意见。
- `plugin/src/dsh/check_runner.ts` 在沙箱内启动检查和游戏 API，转发登记起点重放及其他审查台请求并收尾子进程。
- `plugin/src/dsh/member_tools.ts` 注册成员的协作、支线提交和试玩工具，绑定当前会话。
- `plugin/src/dsh/owned_sessions.ts` 管理插件持有的会话句柄、预设组合、串行操作、冲突恢复和落盘卸载。
- `plugin/src/dsh/player_tools.ts` 向三类玩家提供同一组工具，约束为已分配的局面并转交结论。
- `plugin/src/dsh/plugin.ts` 定义 dsh 插件配置并挂载队伍和审查服务。
- `plugin/src/dsh/review_host.ts` 管理后台试玩与只读整理会话的运行、恢复、工具权限和停止。
- `plugin/src/dsh/bench_player.ts` 提供三类玩家共用的受限工作进程和工具绑定，并管理一次性会话及记录。
- `plugin/src/dsh/playtest_player.ts` 把共用玩家输出写成成员试玩报告并清理临时会话。
- `plugin/src/dsh/session_tools.ts` 将成员和玩家工具绑定到活跃会话。
- `plugin/src/dsh/team_host.ts` 管理队伍成员和维护者的独立会话、权限、模型分配、消息与卸载。

## 队伍调度

- `plugin/src/team/checks.ts` 运行维护者的基础检查、成员检查和规则统计，并用种子版补齐缺项。
- `plugin/src/team/role_models.ts` 持久化并校验角色专用模型。
- `plugin/src/team/branch_review.ts` 校验支线提交与结论，核对源目录和副本指纹，拒绝不一致的快照。
- `plugin/src/team/playtest_prompt.ts` 维护成员试玩的目标和报告格式。
- `plugin/src/team/playtests.ts` 调度成员试玩和登记开局，保存并回投报告。
- `plugin/src/team/prompts.ts` 维护成员和维护者提示、工具说明和支线验收消息。
- `plugin/src/team/records.ts` 维护成员记录、决定索引和自动生成的支线清单，清单记录登记入口。
- `plugin/src/team/team.ts` 负责普通成员和支线试玩的共用名额、维护者独立唤醒、支线验收和后台试玩反馈分发。
- `plugin/src/team/types.ts` 定义队伍状态、调度请求及会话宿主接口。

## 面板与全队审查

- `plugin/src/dsh/client/TeamPanel.tsx` 显示成员分工、共用名额与维护者固定名额、支线试玩、审查进度和队伍配置。
- `plugin/src/review/feedback.ts` 冻结试玩证据，把登记断路和其他问题按责任归类。
- `plugin/src/review/files.ts` 提供整体试玩的安全路径解析、原子写入与锁清理。
- `plugin/src/review/prompts.ts` 维护后台试玩和只读整理的提示。
- `plugin/src/review/runner.ts` 冻结世界并派发开局种子、登记起点和实际分叉，把断路反馈交给登记者。
- `plugin/src/review/player_start.ts` 提供共用的开局参数、预检诊断与试玩时限。
- `plugin/src/review/types.ts` 定义整体试玩的配置、会话、进度和宿主接口。

## 公开接口与试玩审查台

- `plugin/review/bench/api.mjs` 连接世界的公开 JSON 行接口，校验局面和选择的回答并读取位置标识。
- `plugin/review/bench/bench.mjs` 处理开局、当前选项、试演、重放、问题记录和起点导出。
- `plugin/review/bench/coverage.mjs` 汇总走到的主线段落、结局、登记起点以及公开选择和判定。
- `plugin/review/bench/files.mjs` 校验文件路径和锁，写入会话与报告。
- `plugin/review/bench/frontier.mjs` 从公开路线重放分叉、去重和派发。
- `plugin/review/bench/records.mjs` 保存问题、亮点、分叉及对应的重放证据。
- `plugin/review/bench/serve.mjs` 按序执行工作进程中的审查台命令，接收宿主转发的游戏回答。
- `plugin/review/bench/session.mjs` 保存有序选择和公开证据，从种子或登记路线重建会话。
- `plugin/review/bench/verify.mjs` 在目标版重做路线并对照公开反馈。
- `plugin/seed/checks/base.mjs` 通过公开接口抽查世界和位置标识，重放登记起点并检查选项后果和指定判定。
- `plugin/seed/checks/lib/starts.mjs` 为基础检查和审查台提供登记文件读取、断路诊断和位置标识校验。
- `plugin/seed/checks/lib/starts.d.mts` 定义整体试玩调度器读取登记文件时使用的类型。

## 测试

- `plugin/review/bench/bench.test.mjs` 用公开接口世界验证试玩、试演、起点导出、断路诊断、派发和对照。
- `plugin/test/bench.test.ts` 从常规测试入口加载独立 CLI 回归测试。
- `plugin/test/bench_worker.test.ts` 验证工作进程排队、异常恢复和宿主 API 转发。
- `plugin/test/checks.test.ts` 验证基础检查及其受限传输、规则计数、判定覆盖、位置标识和登记路线。
- `plugin/test/fixtures/bench_world.mjs` 提供只实现公开接口的三档关口测试世界。
- `plugin/test/fixtures/check_world.mjs` 提供可配置的基础检查测试世界。
- `plugin/test/review.test.ts` 验证后台试玩调度、恢复、分叉和按责任分派反馈。
- `plugin/test/review_fixture.test.ts` 验证种子世界全轮公开试玩、登记起点覆盖与断路反馈。
- `plugin/test/review_verify.test.ts` 验证公开接口重放对旧内部状态格式的提示。
- `plugin/test/review_tools.test.ts` 验证审查工具命令权限与会话生命周期。
- `plugin/test/session_preset.test.ts` 验证 dsh 会话预设、继承工具注册和会话工具隔离。
- `plugin/test/agent_fixture.ts` 以 dsh 的事件顺序模拟 agent 的发布和卸载。
- `plugin/test/bench_lifecycle_fixture.ts` 模拟 bench 玩家完成、模型失败和取消时的会话生命周期。
- `plugin/test/team_host.test.ts` 验证队伍 dsh 适配器、独立邀请、支线断路直接退回和试玩工具隔离。
- `plugin/test/branch_review.test.ts` 验证分支审查快照一致性与玩家会话清理。
- `plugin/test/playtests.test.ts` 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
- `plugin/test/team_review.test.ts` 验证整体试玩与创作并行、维护者名额和反馈分发，以及支线验收恢复。
