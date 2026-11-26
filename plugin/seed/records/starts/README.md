# 登记试玩起点

每个自己负责的分叉口在 `records/starts/<编号>.json` 登记一条。编号最长 64 字符，从小写字母或数字开始，可含 `-` 和 `_`。前面的内容改了就更新走法。

```json
{
  "name": "渡口交涉",
  "why": "这里可以拿信物谈条件，也可以翻脸离开。",
  "author": "a1",
  "seed": 1,
  "actions": [
    {"choice": "go_dock"},
    {"choice": "ask_guard", "outcome": "success"}
  ],
  "expect": "玩家在渡口，手里有信物，知道守卫正在等人。"
}
```

`author` 填实际试玩人的成员编号，`seed` 填 1 至 4294967295 的整数。按顺序写公开选项 ID。指定判定填 `outcome`，自然判定可用 `actualOutcome` 记录实际结果。用 `node checks/kit/cli.mjs export` 导出后放到这里。支线提交时用 `startId` 引用文件名的编号。
