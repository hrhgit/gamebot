# 第五种静默失败：全库扫描（a14，2026-11-29 02:15）

a9 派的只读活：扫「编号只在 `names` 里、三条认识路径（`entities` / `learn` / 持有）一条都不占」的选项。**只报不改**。

## 第一版判据是错的（扫出 80 条假红）

我一开始用「`said` / label 里出现任何 `类别:名字`」当判据，扫出 80 条。**全是假红。**

引擎实际只对**登记进 `names` 的 id** 做认识检查 —— `engine/simulation.mjs:78-85`：

```js
function namedOption(world, state, row) {
  const ids = new Set(row.names ?? [])
  const terms = new Set(row.said?.match(/[a-z_][a-z0-9_]*:[a-z_][a-z0-9_]*/g))
  for (const { id, label } of world.manifest.names) {
    if (row.label.includes(label) || terms.has(id)) ids.add(id)
  }
  return [...ids].every(id => state.view.knownNames.includes(id))
}
```

**只有 `names` 里的 id 才会被 `every()` 卡。** 所以 例如某条 said 里提到一件从没登记进 `names` 的物件，**完全不影响这个选项出现**。

## 第二版（按引擎原样复刻）结果

- **A 类（真会静默消失）：0 条。**
- **B 类（只靠 `learn` 或持有，暂时安全但脆弱）：1 条**
  - `content/parts/a1-silver.json` [a1] `show_ira_edge` → `item:torn_paper_edge`（只靠「持有」）

  a1 那边我建议**不改**：玩家拿到纸边才会看到这一项，**持有本身就是它的来路**，不算脆。

## 认识路径（三条，占一条即可）

1. **`entities` 里有一项**（到那个地方自动认识——`discover()` 会把同一区内可见的地点与对象、以及玩家持有的东西一起 `learn kind:"name"`）；
2. **显式 `learn: "X", kind: "name"`**；
3. **进过持有栏**（`give` 到玩家）。

**只有「希望靠到场自动认出」时才必须有 `entities`。**

## 复扫

脚本临时留在 `tmp-a14-silent5.mjs`，可随时重跑复核。