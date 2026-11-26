# CODE_STRUCTURE

## dsh 会话与工具

- `plugin/src/dsh/http.ts` 提供队伍控制、检查、整体试玩和模型配置的接口。
- `plugin/src/dsh/session_preset.ts` 检查会话预设和恢复成员预设。
- `plugin/src/dsh/branch_reviewer.ts` 在冻结快照内预检入口、重放结论证据和执行裁定。
- `plugin/src/dsh/free_reader.ts` 给三类审读挂载成员预设、私有临时目录和结论工具；支线和整体审读可在真实世界的记录目录留笔记。
- `plugin/src/dsh/reader_answer.ts` 声明审读结论与讨论回复格式。
- `plugin/src/dsh/reader_sessions.ts` 管理审读会话的一轮执行、取消及卸载。
- `plugin/src/dsh/review_kit.ts` 在宿主沙箱和只读 Node 权限下执行批量检查，传递预检错误分类。
- `plugin/src/dsh/check_runner.ts` 在沙箱内启动检查，转发基础检查 API 请求并收尾子进程。
- `plugin/src/dsh/member_tools.ts` 注册成员的协作、宿主代跑检查、支线提交和试玩工具。
- `plugin/src/dsh/owned_sessions.ts` 管理插件持有的会话句柄、预设组合、串行操作、冲突恢复和落盘卸载。
- `plugin/src/dsh/plugin.ts` 定义 dsh 插件配置并挂载队伍和审查服务。
- `plugin/src/dsh/review_host.ts` 管理后台试玩与只读整理会话的运行、恢复、工具权限和停止。
- `plugin/src/dsh/playtest_player.ts` 把共用玩家输出写成成员试玩报告并清理临时会话。
- `plugin/src/dsh/session_tools.ts` 将成员和玩家工具绑定到活跃会话。
- `plugin/src/dsh/team_host.ts` 管理队伍成员和维护者的独立会话、权限、模型分配、消息与卸载，转交验收环境故障。

## 队伍调度

- `plugin/src/team/checks.ts` 运行基础检查、成员检查和规则统计，保存报告与主动查询结果，并计算产出巡检版本。
- `plugin/src/team/role_models.ts` 持久化并校验角色专用模型。
- `plugin/src/team/branch_review.ts` 校验支线提交和硬伤，管理世界副本与可重放证据，并定义验收故障类型。
- `plugin/src/team/playtest_prompt.ts` 维护成员试玩的目标和报告格式。
- `plugin/src/team/playtests.ts` 调度成员试玩和登记开局，保存并回投报告，清理试玩副本。
- `plugin/src/team/prompts.ts` 维护成员协作规则、工具反馈、唤醒提示及验收通知，首次提交支线时附 LIGHT 对照提醒。
- `plugin/src/team/records.ts` 维护记录、当前决定文件问题和已提交块清单，写入裁定范围并转交样板材料。
- `plugin/src/team/outlines.ts` 分页查询大纲关系，按实际变动的依赖通知受影响的其他成员。
- `plugin/src/team/precedents.ts` 追加裁定判例，并用单独元数据记录回执及合并关系。
- `plugin/src/team/team.ts` 调度支线和成员争执，返回提交与检查反馈，并管理产出、唤醒和新人派发。
- `plugin/src/team/types.ts` 定义队伍状态、验收重试、调度请求及会话宿主接口。

## 面板与全队审查

- `plugin/src/dsh/client/TeamPanel.tsx` 显示成员分工、共用名额与维护者固定名额、支线试玩、审查进度和队伍配置。
- `plugin/src/review/feedback.ts` 冻结试玩证据，提取摘要里的明确问题，按责任归类整理反馈。
- `plugin/src/review/files.ts` 提供整体试玩的安全路径解析、原子写入与锁清理。
- `plugin/src/review/prompts.ts` 维护后台试玩和只读整理的提示。
- `plugin/src/review/runner.ts` 冻结世界，派发全局和分组审读，检查完成范围，汇总反馈并在缺笔记时保存摘要。
- `plugin/src/review/player_start.ts` 提供共用的开局参数、预检诊断与试玩时限。
- `plugin/src/review/types.ts` 定义整体试玩的配置、会话、进度和宿主接口。

## 公开接口与批量审读

- `plugin/seed/checks/kit/cli.mjs` 提供无会话的命令行参数和输出。
- `plugin/seed/checks/kit/host.mjs` 提供预检、证据重放和分组的宿主入口，区分内容错误与环境故障。
- `plugin/seed/checks/kit/inspect.mjs` 批量走路、展开、找路、比较和查引用。
- `plugin/src/team/reader_verdict.ts` 合并复验和裁定，核对通过观察、重现的公开现场和旧问题处理依据。

- `plugin/seed/checks/base.mjs` 通过公开接口抽查世界和位置标识，重放登记起点并检查选项后果和指定判定。
- `plugin/seed/checks/kit/index.mjs` 从进程内公开 API 开局、加载登记起点、读写路线并提供探索入口。
- `plugin/seed/checks/kit/graph.mjs` 按大纲关系取材分组，重放已知路线，定向补探收场和条件，并核实查询现场。
- `plugin/seed/checks/kit/public.mjs` 校验公开接口请求与回答，供检查和审读共享。
- `plugin/seed/checks/kit/routes.mjs` 执行动作、展开判定、重放路线并报告断点。
- `plugin/seed/checks/kit/selftest.mjs` 验证共用路线工具和指定判定。
- `plugin/seed/checks/lib/speech.mjs` 校验公开对话字段并格式化具名对白。
- `plugin/seed/checks/lib/starts.mjs` 校验登记文件和位置标识，转出共用路线重放函数。
- `plugin/seed/checks/lib/starts.d.mts` 定义整体试玩调度器读取登记文件时使用的类型。
- `plugin/seed/content/model.mjs` 统一行为、规则和定时事件的条件、后果及静态读写。
- `plugin/seed/checks/lib/content.mjs` 从公开内容清单检查后果、条件、陌生名字和人物计划。
- `plugin/seed/checks/lib/outlines.mjs` 读取大纲文件并和公开块登记、内容依赖核对。
- `plugin/seed/checks/lib/outlines.d.mts` 定义基础检查与成员工具共享的大纲关系图。
- `plugin/seed/checks/lib/branch.mjs` 重放实走证据，核对收场与相连块的读取，保留阻止预检的原始错误。
- `plugin/seed/checks/lib/branch.d.mts` 声明队伍提交工具使用的作者路线校验。
- `plugin/seed/records/examples/sample/api.mjs` 提供可提交的渡口样板公开接口，演示用共用内容驱动菜单和定时事件。
- `plugin/seed/records/examples/sample/checks/ferry.mjs` 用共用检查工具从渡口入口走到收场。
- `plugin/seed/rules/match.mjs` 绑定沟通变量，交由共用解释器判断条件，展开规则反应。

## 测试

- `plugin/test/reader_kit.test.ts` 验证批量命令、独立结论、不可重放证据和试跑裁定。
- `plugin/test/reader_lifecycle_fixture.ts` 模拟通用审读会话的完成、失败、取消和卸载。

- `plugin/test/checks.test.ts` 验证基础检查、受限传输、主动查询、静默保存和支线预检的错误分类。
- `plugin/test/fixtures/check_world.mjs` 提供可配置的基础检查测试世界。
- `plugin/test/review.test.ts` 验证后台试玩调度、恢复、分叉和按责任分派反馈。
- `plugin/test/review_fixture.test.ts` 用公开接口验证全局与分组派发、范围准备重试和待修回执。
- `plugin/test/review_tools.test.ts` 验证审查工具命令权限与会话生命周期。
- `plugin/test/rules_seed.test.ts` 验证规则、行为和主线种子使用相同的条件和后果。
- `plugin/test/session_preset.test.ts` 验证 dsh 会话预设、继承工具注册和会话工具隔离。
- `plugin/test/agent_fixture.ts` 以 dsh 的事件顺序模拟 agent 的发布和卸载。
- `plugin/test/team_host.test.ts` 验证队伍 dsh 适配器、独立邀请、预检故障传递和试玩工具隔离。
- `plugin/test/branch_review.test.ts` 验证分支审查快照一致性与玩家会话清理。
- `plugin/test/playtests.test.ts` 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
- `plugin/test/team_review.test.ts` 验证整体试玩、成员唤醒、支线提交反馈、旧配置兼容和验收恢复。
- `plugin/test/outlines.test.ts` 验证查块结果、跨成员依赖变更通知和队伍巡检。
- `plugin/test/records.test.ts` 验证大纲、待修镜像、决定索引和主动检查返回的个人问题。
- `plugin/seed/checks/lib/production.mjs` 经基础检查入口读取产出，固定验收走法并批量复查已通过的收场。
- `plugin/test/production_audit.test.ts` 用渡口样板验证统计与重放回归。
