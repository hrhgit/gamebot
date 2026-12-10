# 交接：登记起点可重放（a9 · 2026-12-04）

**来源**：`records/checks.md`（沿用已有报告，未新跑、未召集成员重扫）。

## 结论
```
登记起点可重放（已覆盖 262/378 条 · 其中实际失败 0 条 · 超时未覆盖 116 条）
其中实际失败：0 条——没有任何已证实的路线失败需要保留。
超时未覆盖：116 条（全部是「基础检查总时限到达」，不是失败）。
```

## 中断位置（为什么这一轮停在半路）
```
records/starts/regent-salt.json · 起点 JSON 对象指纹 c3712e3a346c（序列化后 SHA-256 前 12 位） · 起点 regent-salt 第 40 / 78 步：基础检查总时限到达，剩余内容未覆盖。当时选项：看看这间屋子（look_room）、走近，看清床上那个人（look_king）、取消（back）
```
**它不是缺陷**：那是 120 秒总时限到达时正在走的那一条，报告写明「剩余内容未覆盖」。

## 超时未覆盖的清单（116 条，按报告原样）

1. `regent-salt`
2. `rent-entry`
3. `rent-proof`
4. `river-camp`
5. `river-found`
6. `river-freed`
7. `river-hidden`
8. `roster-price`
9. `salt-gone`
10. `salt-night`
11. `salt-press-lose`
12. `salt-press-win`
13. `salt-weigh`
14. `secret-sold-high`
15. `secret-sold`
16. `shrine-entry`
17. `shrine-kept`
18. `shrine-lamp-out`
19. `shrine-vigil-left`
20. `slab-bran`
21. `south-road`
22. `south-tang-armed`
23. `south-tang-entry`
24. `south-tang-fed`
25. `south-tang-lamb`
26. `south-tang-lost`
27. `south-tang-proof`
28. `south-tang-seen`
29. `south-tang-told-after`
30. `south-tang-told`
31. `square-after-left`
32. `square-blind`
33. `square-left`
34. `square-missed`
35. `square-needle`
36. `square-pedlar-missed`
37. `square-pedlar-told`
38. `square-pedlar`
39. `square-proof-pedlar`
40. `square-proof-second`
41. `square-proof-told-well`
42. `square-proof`
43. `square-quiet`
44. `square-said-king`
45. `square-second-end`
46. `square-second-left`
47. `square-second-missed`
48. `square-second`
49. `tow-entry`
50. `tow-line-gone`
51. `tow-pulled`
52. `tow-sent-home`
53. `tow-taken`
54. `tt-both-proof`
55. `tt-both`
56. `tt-entry`
57. `tt-field`
58. `tt-gate`
59. `tt-mill`
60. `tt-sold`
61. `walked-away`
62. `watch-after-rain`
63. `watch-and-field`
64. `watch-backyard`
65. `watch-bowl`
66. `watch-kept-proof`
67. `watch-kept`
68. `watch-key`
69. `watch-left-proof`
70. `watch-sold-proof`
71. `watch-struck-proof`
72. `watch-told-proof`
73. `watergate-rooms`
74. `weir-box-honest`
75. `weir-box-reported`
76. `weir-box-seen`
77. `weir-box-taken`
78. `weir-broken`
79. `weir-down`
80. `weir-entry`
81. `weir-proof`
82. `well-sealed`
83. `well-water`
84. `well`
85. `west-boy`
86. `west-cart-wait`
87. `west-field-buried`
88. `west-field-fork-proof`
89. `west-field-fork`
90. `west-field-handed`
91. `west-field-hidden`
92. `west-field-kept`
93. `west-field-paid`
94. `west-field`
95. `west-order`
96. `west-permit-proof`
97. `west-rain`
98. `west-road`
99. `west-stone-why`
100. `west-stopped`
101. `west-toll`
102. `west-trust-two`
103. `whistle-blown`
104. `whistle-ground`
105. `whistle-hold`
106. `whistle-quiet-ground`
107. `whistle-quiet`
108. `wo-back-court`
109. `wo-back`
110. `wo-slab`
111. `wo-taken`
112. `woman-proof`
113. `woman`
114. `wreck-hold`
115. `wreck-left`
116. `wreck-taken`

## 读数

**已覆盖与超时未覆盖的分母**：`已覆盖 = 通过 + 实际失败`；`未得出结果 = 超时未覆盖`。
**所以「0 条实际失败」只说「已覆盖的那 262 条全过」，不说「全部 378 条全过」。**
**要看「全部过没过」，得看完整入口的报告（进程内 broker 跑到 378/378 的那一份），而不是面板这一份。**

## 未验的范围

```
1. 上面那 116 条起点：本轮没有任何一次完整重放记录
2. 我自己的四条起点（castle-hall 27 / -seal 32 / -king 34 / -wine 39）：由 checks/a9-hall.mjs 独立重放，面板覆盖与否都不影响这四条的证据
3. 支线 b50（a12）/ b52（a11）：材料齐、断言过，但提交被「验收快照含 records/checks.md」挡住，maintainer 已定性（maintainer-4）并决定「保留材料、不盲重投」
```

## 本轮我改了什么（只有一处，且已验证）

**`checks/a9-hall.mjs`：加两条「读路自检」**（`arrival.menu.choices` 通不通 / `arrival.record` 在不在）。
```
实走证据：25 条断言全过、exit=0；红测（把 arrival 换成 arrival?.nope）→ 两条都响、exit=1
```
**它守的是「兜空的 `??`」那一类：路径读错时，下面 4 处 `?? []` / `?? ''` 会把「读不到」静默成「空」。**
**未验的范围**：这条自检只覆盖 `arrival` 这一处读路；另外 3 处 `??` 没有等价前置（它们是「字段本身可空」，不是读路径）。

### 我依赖的引擎形状（量出来的，14 处）

```
.record     6 处   ← 已验存在性（读路自检），未验 .changes 是否数组 / .text 是否字符串
.choices    3 处   ← 未验形状
position    3 处   ← 未验形状（注意：position 是 {stage, ending}，不是「我在哪一屏」）
menu.choices 2 处  ← 已验存在性（读路自检）
```

**已验**：`arrival.menu.choices` / `arrival.record` 两条读路自检（红测两条都响）。
**未验**：上面其余的形状假设——**本轮只写进交接，不加断言**（按收尾口径：断言分类、分母、脚本清扫、新增覆盖不再展开）。

## 收住的部分（按本轮安排，不再展开）

```
跨成员断言分类讨论：已收在 records/decisions/a9.md 的 a9-401…a9-453（「恒不触发」六类、
  「兜空的 ??」三问、「默认值不能和真值同形」、「补兜底项的三条约束」等），本轮不再新增分类
分母/脚本清扫/新增覆盖：停止
手动整套检查与邀请成员：未做
```