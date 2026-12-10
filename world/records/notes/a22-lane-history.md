# 金匠这条线：写的过程中留下的账

（大纲的 progress 只留当前状态；这里是过程，别再搬回大纲。）

内容已落（content/parts/a22-pawn.json，26.1KB / 697 行）：实体 char:pinner + item:pin_blank，菜单 menu:lane_pinner（18 项）、menu:lane_pin_pick、menu:lane_pin_take，两个定时事件（a22_pinner_at_work 到场一眼；a22_pins_ready 第 40 拍起每 24 拍）。五条收场各由不同选择写，各自带 block:branch:lane_pin。**换主扫描做了**：问铺子还开不开有两版（雨里／雨停），互斥且都在。**三条可见痕迹**：磨刀石上抹出来的浅色痕、矮台布底下换了缠法的铜丝、门槛上被脚跟蹭开的灰。检查 checks/a22-lane.mjs 52 条断言全过（含反事实、三向断言、结构锚、两条自锚：行数锚在文件开头、断言数锚在末尾）。
