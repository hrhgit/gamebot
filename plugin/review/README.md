# 游戏审查调度

`bench/` 提供试玩命令和调度工具。`kit/` 是游戏检查工具模板，由游戏作者随引擎维护。`kit-install.mjs` 将模板装到所选游戏的 `checks/kit/`。该目录已存在时，只有加 `--force` 才覆盖模板文件。

## 一轮怎么跑

1. 选一份游戏，安装 kit，进入游戏目录运行 `node checks/kit/selftest.mjs`。本轮所有人都用这一份冻结游戏。游戏的修改放在另一份副本。若插件需要为开局指定阶段，先跑 `stages.mjs`。
2. 在轮目录建立 `players/<名字>/`，名字各不相同。让每位试玩者在自己的目录运行 `bench.mjs start`，必要时用 `--from` 指定起点。轮目录可以放 `confirmed.jsonl`。
3. 中途用 `coverage.mjs` 看覆盖，用 `frontier.mjs` 查看待派局面。派发使用原清单上的 `F…` 局面标识。已派的玩家目录从该分支执行后的状态开局。
4. 拿原版和修改版运行 `verify.mjs`、`guard.mjs`。查看报告及退出码。可在结束时重新统计覆盖。

以下命令以 `node <plugin/review>/` 为共同前缀。会话和报告放在游戏目录之外。引擎工具默认从当前游戏的 `checks/kit/index.mjs` 加载，需要同目录有 `selftest.mjs`。必要时用 `--kit <另一份 kit 的目录>` 指定入口，实际游戏数据仍来自 `--world` 或会话保存的游戏路径。

| 命令 | 退出码和产物 |
| --- | --- |
| `kit-install.mjs --world <游戏目录> [--force]` | 0 已安装到游戏的 `checks/kit/`。非 0 表示目标已存在或安装失败。 |
| `bench/stages.mjs --world <冻结游戏> --out <目录> [--kit <目录>] [--fail-all]` | 0 写出 `stages.json` 和找到的各阶段快照与路线。指定 `--fail-all` 时，每次玩家判定尝试失败，掷不出失败则记下最差可达分档。找到实际结局时另写 `ending.json`。阶段或结局未找到会写明，非 0 表示命令未正常完成。 |
| `bench/bench.mjs start --world <冻结游戏> [--kit <目录>] [--from <起点>]` | 0 在当前玩家目录建立 `session.json` 和 `checkpoints/`。接续时保留指定骰子的来源。 |
| `bench/bench.mjs scene`、`expand`、`do`、`go`、`find` | 0 表示命令执行成功。赶路正常停下也返回 0。会话记录写入本玩家目录，黑板确认在输出后写入。 |
| `bench/bench.mjs note` | 0 记录成功。根据类型产出 `issues.jsonl`、`good.jsonl`、`branches.jsonl`、`snapshots/` 或 `summary.md`。以上玩家命令非 0 表示参数、场景、会话或引擎操作出错。 |
| `bench/frontier.mjs --round <轮目录> [--assign <局面标识> <名字>] [--kit <目录>]` | 0 打印待派及不一致记录，或成功派发并写 `assigned.json` 和新玩家会话。非 0 表示命令或指定派发失败。 |
| `bench/coverage.mjs --round <轮目录> [--world <冻结游戏>] [--kit <目录>]` | 0 输出地点、人物、动作和判定覆盖。传 `--world` 可以检查空轮。非 0 表示加载或汇总失败。 |
| `bench/verify.mjs --round <轮目录> --world <修改版> [--kit <目录>]` | 0 写出 `verify.md`、`verify.json`。报告分开计反馈或状态差异、只有菜单或骰点的差异、相同和无法对比。非 0 表示未能生成报告。 |
| `bench/guard.mjs --base <冻结游戏> --world <修改版>` | 当前目录生成 `guard.md` 和 `guard.json`。0 表示生成一致。生成脚本失败或生成结果不一致时，仍写报告并退出 1。其他执行错误也返回非 0。 |

试玩时的完整命令见 [bench/README.md](bench/README.md)，游戏内公用函数见 [kit/README.md](kit/README.md)。
