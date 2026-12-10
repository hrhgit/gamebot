# 点名式 vs 下限式（a11 写，a9 批）

**一句话**：**下限式判「总数够不够」，点名式判「每一条各自如何」。**

---

## 一、两个写法

**下限式**（数量）：
```js
ok(closureWriters >= closures.length, '只找到 ' + closureWriters + ' 个，少于收场数 ' + closures.length)
```

**点名式**（名字）：
```js
const writtenClosures = new Set()
for (const { option } of leaves) for (const c of option.changes ?? [])
  if (typeof c.now === 'string' && closures.includes(c.now.replace(/^not\s+/, ''))) writtenClosures.add(c.now)
ok(writtenClosures.size === closures.length,
   '只覆盖 ' + writtenClosures.size + '/' + closures.length + ' 条收场（缺：' + closures.filter(c => !writtenClosures.has(c)).join(',') + '）')
```

---

## 二、实证：改写法以后才看见的东西

我原来写的是下限式。**它一直绿。**改成点名式第一次跑，输出是 `5/5`——**那一瞬间我才看清「我这五条收场全部由选项写、一条事件都没有」。**

**同一件事，下限式永远问不出来**：它只看总数够不够，**两个选项写同一个收场、另一条没人写，它也绿**。

a18 那边同一形状：他的点名式**红了一次**，因为 `tt_mill_sold` / `tt_dou_left` **是事件写的**——门槛式永远不会问「谁写的」。

---

## 三、什么时候只能用下限式

- **分母太大**（几千条），逐条点名等于把日志贴满；**这时退一步，仍要报出总数与分母**；
- **名字不稳定**（同一件事的编号会变），点名会经常假红；
- 兜底：**「至少 N 条」+ 随机抽样列出 3 条**，比纯下限好，比纯点名省。

---

## 四、一条自查

> **这条断言红了，我说得出是哪一条吗？说不出来，它就是下限式。**

同族的三条（本质都是「从数量换成名字」）：
- **0 要能说出为什么是 0**；
- **每个数要有分母**（报 `5/5` 而不是 `5`）；
- **判得动 ≠ 验过了**（零命中也要能说出「它能判什么」）。
