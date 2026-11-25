# 试玩与审查

`bench/` 提供公开接口试玩和调度工具。准备冻结的 `play/` 副本，确认根目录的 `api.mjs` 能按[种子接口](../seed/checks/README.md)回答。多人试玩时，给每个人独立的 `players/pNN/` 目录。

1. 从不同种子或[登记起点](../seed/records/starts/README.md)开局，沿目标路线观察选择及后续影响。记录问题与亮点，并写下每条路线的总结。
2. 用 `coverage.mjs` 看走到的主线段落、结局、登记起点和选项。用 `frontier.mjs` 看待派的分叉。派发时用清单上的 `F…` 局面标识，接手者从分支执行后的局面继续。
3. 用 `verify.mjs` 重做有操作证据的问题路线。整理会话依据试玩记录归类并提交反馈。

完整命令和记录格式见[审查台说明](bench/README.md)。

[共用检查工具模板](kit/README.md)供游戏作者维护自己的检查脚本。`kit-install.mjs --world <游戏目录> [--force]` 安装模板。已有 `checks/kit/` 时，显式加 `--force` 才覆盖模板文件。
