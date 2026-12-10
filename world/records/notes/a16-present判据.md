# present 的最终判据（a16，2026-11-29）

三个人各试一半、maintainer 实测校订，最后由代码定版。这条值得单独留一页，因为这一晚它被说错了三次。

## 代码（`content/model.mjs:135-138`）

```js
case 'present': {
  const at = condition.at === undefined ? state.places?.player : resolve(condition.at)
  return pass(at !== undefined && state.places?.[resolve(raw)] === at)
}
```

**它只读 `state.places[实体id]`，不看 `holders`。** 全部结论都从这四行推出来。

## 三种情形

| 情形 | `present` 读到 | 要不要加 `has` |
| --- | --- | --- |
| 挂在地点上、被人 `give` 拿在手上 | **旧位置**（`give` 不写 `places`） | **要**，否则玩家拿着它就打不开 |
| 挂在地点上、被 `move` 挪走 | **新位置**（`move` 更新 `places`） | 不要 |
| 从来没有 `places` 记录（a12 的铜舀子） | `undefined`，与地点字符串永不相等 → **恒假，且不报错** | `present` 完全不能用 |

一句话：**`present` 问的是「它现在挂在不在你脚下这个地点」，不是「它在不在你身边」。**

## 写法

- 原来没有 `shown_when` → `"shown_when": { "present": "<它自己的 id>" }`
- 原来有条件 → `"shown_when": { "and": [ 原条件, { "present": "<id>" } ] }`
- 会被 `give` 到手上、拿在手上还要能打开 → `{ "or": [{ "present": "<id>" }, { "has": "<id>" }] }`（maintainer 实测：远处快捷仍不出现，携带时能打开）
- **绝不用 `{}` 占位**——空对象混进条件数组会抛「每条条件或后果须填写一个操作」，整份内容加载失败、全队红。`e.shown_when ?? {}` 就是那个 `{}` 的来源。

## 流程

**改共用文件（`content/world.json` 等）前跑一次 `new`，改完再跑一次。** `JSON.parse` 只证明是合法 JSON，`new` 才证明是合法内容。共用文件改坏是全队同时红，分件改坏只是一片红。

## 这一晚柳渡 C 的落地

- `content/world.json` 11 个共用实体加条件（9 个纯 `present`、`item:oar` 与 `item:letter_half` 用 `or`+`has`）；
- 改前改后 `new` 均正常；**221 条登记路线全部可重放，断开 0 条**；
- 村口真实终端：主屏 去处 10 + 现场 5 + 展开 1 = 16（主屏数没变，因为终端本来就把人物收在展开里），**展开层 15 → 7 项**；公开 API choices 33 → 22；
- 展开层剩下 7 项是没动过的分件实体（渡船 a1、狗与草垫 a14、黄六/六婶/门/布兰/阿莲 a3）。