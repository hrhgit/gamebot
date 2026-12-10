# 交接：a6 这一片（银冠堡·后廊 / 柳渡·西野）

**来源**：本轮所有检查都是我自己跑的（五份 + 两条工具），没有沿用任何旧报告。

## 结论

```
checks/a6-watch.mjs          exit=0  52 节 / 115 叶
checks/a6-field.mjs          exit=0  45 节 / 56 条断言
checks/a6-ids.mjs            exit=0
checks/notes-refs.mjs        exit=0
records/notes/a6-replay-starts.mjs        24 / 24（我的 24 条，无时间预算，无「未覆盖」）
records/notes/a6-replay-starts.mjs --all   378 / 378（全库）
records/notes/a6-check-start-kinds.mjs     10 条证明型全有收场，0 条对不上
```

**而「378 / 378」这个数的分母是全库 378 条**，不是「已覆盖的那部分」——**这条工具没有时间预算，所以它没有「未覆盖」这一类。**

## 已证实的失败

```
我这一片：0 条。
```

## 未验的范围（这一节比上面的实走证据重要）

**① `player_reaction` 在本机始终失败**（我试了三次：长 prompt / 短 prompt / 一句话），
**所以本轮所有新写的正文，没有一份拿到过独立读者的反应。**

涉及的新正文（都只有我一个人读过）：

```
ask_after_all_rent / ask_after_land_settled / ask_after_land_taken_back   （压石三档）
ask_son_never_returned / ask_son_after_cart / ask_son_after_land_back     （草人三档）
ask_his_own_end / ask_his_own_end_after / ask_his_own_end_back            （他自己三档）
watch_him_weed          （看他蹲下去拔草）
see_backyard_from_kitchen（从厨房门口往回看院子）
tell_bei_en_land        （界桩与石灰）
```

**② 三条靠 `regent_sealed` 的叶子本地走不到**（`see_backyard_regent` / `look_roster_regent` / `see_watch_room_rain_regent`）：
`regent_sealed` 由 a1-castle 写，而我的 24 条起点没有一条走那条线。**它们在静态上是可达的（有写者），但本地没有实走证据。**

**③ 我这一片的台词账没有第二个人核过**：老简 59 叶 / 167 句，平均每叶 2.8 句；纯动作的 4 个。

## 这一轮改了什么（可重放）

```
content/parts/a6-field.json   9 条新叶子（三档 ×3 + watch_him_weed）
content/parts/a6-watch.json   1 条（see_backyard_from_kitchen）+ 1 条（tell_bei_en_land）
records/starts/               +3 条（west-cart-wait 68 步 / west-stone-why 21 步 / west-trust-two 20 步）
checks/a6-field.mjs           +3 节（§56 组入口 cover / §58 门槛事实全库有人写 / §59 引用叶子全库存在）
checks/a6-watch.mjs           起点指纹常量表 +3 条
```

## 支线

```
b15（watch-kept-proof）  已通过，本轮改内容后重核：走通 ✓，含 watch_name_kept
b19（west-field-fork-proof）已通过，本轮改内容后重核：走通 ✓，含 seed_kept
→ 两条都不需要重投
```

## 备份

```
records/notes/a6-backup.mjs --check → 13 份与当前文件逐字节一致，且应有的都在
（清单从目录扫描生成，不是写死的名字 —— 今晚新建的工具会自动进来）
```
