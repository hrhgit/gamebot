# CODE_STRUCTURE

## dsh 会话与工具

- `plugin/patches/@deepseek-ai__dsh-agent@0.2.2-rc.5.patch` 在异步回合完成后释放对 Agent 的强引用，保留前台回合的发起者归属。
- `plugin/patches/@deepseek-ai__dsh-api-session-controller@0.2.2-rc.5.patch` 在首次快照结束时释放历史观察，限制 Web 订阅积压并复用历史重连。
- `plugin/patches/@deepseek-ai__dsh-session-persistence-jsonl@0.2.2-rc.5.patch` 限制解析日志的生命周期，并在正式归档确认提交后释放在线历史正文。
- `plugin/patches/@deepseek-ai__dsh-session-query@0.2.2-rc.5.patch` 按会话数和事件大小淘汰历史观察，保留已取得的读取切面。
- `plugin/patches/@deepseek-ai__dsh-session@0.2.2-rc.5.patch` 用匿名临时文件保存已落盘的事件正文，按需回读并保留事件的顺序、身份和模型上下文。
- `plugin/patches/@deepseek-ai__dsh-subprocess-local@0.2.2-rc.5.patch` 在 Windows Job runner 实际退出后释放宿主句柄和取消监听，保留进程树退出验证的原始错误。
- `plugin/patches/@deepseek-ai__dsh-tool-fs-search@0.2.2-rc.5.patch` 复制写入回放元数据的路径，释放搜索的原始输出。
- `plugin/src/dsh/http.ts` 提供队伍启停、查看、发消息、中止整体试玩及模型配置的接口。
- `plugin/src/dsh/session_preset.ts` 检查会话预设和恢复成员预设。
- `plugin/src/dsh/branch_reviewer.ts` 在冻结快照内预检入口、重放结论证据、接收笔记和执行裁定。
- `plugin/src/dsh/free_reader.ts` 给审读挂载成员预设、私有临时目录和结论工具，由宿主保存随结论提交的笔记。
- `plugin/src/dsh/reader_answer.ts` 声明审读结论、可选笔记与讨论回复格式。
- `plugin/src/dsh/reader_sessions.ts` 管理审读会话的一轮执行、取消及卸载。
- `plugin/src/dsh/review_kit.ts` 在宿主沙箱和只读 Node 权限下执行批量检查，传递预检错误分类。
- `plugin/src/dsh/check_runner.ts` 在沙箱内启动检查，转发基础检查协议并确认子进程退出，阻止采用清理失败的报告。
- `plugin/src/dsh/member_tools.ts` 注册成员协作、检查、验收和试玩工具，并提供长任务结果查询和等待时限说明。
- `plugin/src/dsh/owned_sessions.ts` 管理插件持有的会话句柄、预设组合、串行操作、冲突恢复和落盘卸载。
- `plugin/src/dsh/plugin.ts` 将状态固定在世界的 `.team/`，挂载队伍、审查服务和工具结果钩子，并清理旧审读工作区注册。
- `plugin/src/dsh/review_host.ts` 管理整体审读与整理会话，按会话 ID 恢复归属并收录结论。
- `plugin/src/dsh/review_workspaces.ts` 按世界根目录复用原生工作区，并注销符合旧路径和标题的空审读工作区注册。
- `plugin/src/dsh/playtest_player.ts` 把共用玩家输出写成成员试玩报告并清理临时会话。
- `plugin/src/dsh/session_tools.ts` 将成员工具绑定到活跃会话，并复制 read 预览和 pwsh 输出供回放记录使用。
- `plugin/src/dsh/team_host.ts` 管理队伍成员和维护者的独立会话、权限、渠道分配、消息与卸载，转交验收环境故障。
- `start-gamebot.cmd` 调用含锁定依赖安装、构建和档案准备的一键启动命令，并在失败时保留输出。

## 队伍调度

- `plugin/src/team/checks.ts` 运行基础检查、成员检查和规则统计，保存报告和清理失败原因，计算内容版本时排除 `.team/`。
- `plugin/src/team/role_models.ts` 持久化并校验角色专用模型。
- `plugin/src/team/branch_review.ts` 校验支线提交和硬伤，管理世界副本与可重放证据，并定义验收故障类型。
- `plugin/src/team/playtest_prompt.ts` 维护成员试玩的目标和报告格式。
- `plugin/src/team/playtests.ts` 调度成员试玩和登记开局，交付已完成报告并清理试玩副本。
- `plugin/src/team/pool.ts` 校验模型池，识别 Magpie 上游，跟踪路由可用状态，并按成员渠道和分配人数选择路由。
- `plugin/src/team/pool_file.ts` 热加载模型池，保存已应用的成员分配供重启恢复。
- `plugin/src/team/task_results.ts` 在派发前保存任务编号，按发起会话恢复匹配的报告或中断状态。
- `plugin/src/dsh/reader_runner.ts` 监测插件发起的审读会话和沙箱命令，提供同 runner 的受限探测。
- `plugin/src/review/runner_health.ts` 在 runner 故障时暂停派发、合并探测并重试已有任务。
- `plugin/src/team/prompts.ts` 维护成员协作规则、工具反馈、唤醒提示及验收结论，首次提交支线时附 LIGHT 对照提醒。
- `plugin/src/team/records.ts` 维护记录、当前决定文件问题和已提交块清单，写入裁定范围并转交样板材料。
- `plugin/src/team/outlines.ts` 分页查询大纲关系和读写缺口。
- `plugin/src/team/precedents.ts` 追加裁定判例，并用单独元数据记录回执及合并关系。
- `plugin/src/team/team.ts` 调度支线验收、手动争执裁定和长任务，接续工具等待，保留排队版本和延后读取的成员消息。
- `plugin/src/team/types.ts` 定义队伍状态、验收重试、调度请求及会话宿主接口，包括模型池冷却时的可恢复状态。

## 面板与全队审查

- `plugin/src/dsh/client/TeamPanel.tsx` 显示成员分工、共用名额与维护者固定名额、支线试玩、审查进度和模型渠道配置。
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

- `plugin/test/check_runner.test.ts` 模拟基础检查协议，验证子进程异步退出失败、槽位复用、失败回执和报告失效。
- `plugin/test/checks.test.ts` 验证基础检查、清理失败的报告、受限传输、主动查询、静默保存和支线预检的错误分类。
- `plugin/test/fixtures/check_world.mjs` 提供可配置的基础检查测试世界。
- `plugin/test/review.test.ts` 验证后台试玩调度、恢复、分叉和按责任分派反馈。
- `plugin/test/review_fixture.test.ts` 用公开接口验证全局与分组派发、范围准备重试和待修回执。
- `plugin/test/review_tools.test.ts` 验证审查工具命令权限与会话生命周期。
- `plugin/test/review_workspaces.test.ts` 验证共用世界工作区和旧审读工作区清理的边界。
- `plugin/test/runner_health.test.ts` 验证沙箱故障后暂停、合并探测和恢复重试。
- `plugin/test/rules_seed.test.ts` 验证规则、行为和主线种子使用相同的条件和后果。
- `plugin/test/session_preset.test.ts` 验证 dsh 会话预设、工具隔离和回放用工具结果的复制。
- `plugin/test/session_retention.test.ts` 验证旧会话和已落盘正文可回收，覆盖临时文件部分写入故障、回放、分叉及原会话续写。
- `plugin/test/agent_fixture.ts` 以 dsh 的事件顺序模拟 agent 的发布和卸载。
- `plugin/test/pool.test.ts` 验证 Magpie 上游分组、成员渠道绑定、切换、池热加载和分配恢复。
- `plugin/test/team_host.test.ts` 验证队伍 dsh 适配器、渠道分配、独立邀请、预检故障传递和审读写入边界。
- `plugin/test/branch_review.test.ts` 验证分支审查快照一致性与玩家会话清理。
- `plugin/test/playtests.test.ts` 验证成员试玩调度、结果交付、恢复及玩家会话的清理顺序。
- `plugin/test/team_review.test.ts` 验证整体试玩、成员唤醒、支线提交反馈、旧配置兼容和验收恢复。
- `plugin/test/windows_job_cleanup.test.ts` 在 Windows Job 和 ACL 沙箱内验证断管及并发关闭时的所有权回收、取消监听和错误保留。
- `plugin/test/outlines.test.ts` 验证查块结果、跨成员依赖变更通知和队伍巡检。
- `plugin/test/records.test.ts` 验证大纲、决定索引、旧通知清理和手动检查返回的个人问题。
- `plugin/seed/checks/lib/production.mjs` 经基础检查入口读取产出，固定验收走法并批量复查已通过的收场。
- `plugin/test/production_audit.test.ts` 用渡口样板验证统计与重放回归。
