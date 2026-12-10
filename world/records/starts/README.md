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

`author` 填实际试玩人的成员编号，`seed` 填 1 至 4294967295 的整数。`actions` 从该种子的开局第一屏写起，按顺序列出到登记位置为止的全部公开选项 ID。指定判定填 `outcome`，自然判定可用 `actualOutcome` 记录实际结果。用 `node checks/kit/cli.mjs export` 导出后放到这里。

若走法沿用另一份登记起点的前缀，在 `why` 写明「本起点接在 X 的前 N 步之后」，并把共用动作也写进 `actions`。每份登记都能独立从开局重放，重放器只用本份文件的 `seed` 和 `actions`。

提交支线时，`startId` 填入口起点文件名的编号。它指向这份完整的登记，重放仍从登记种子开局。
