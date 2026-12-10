# b3 井台 · 通过后收口的四条待修（a3）

r-b3 判过（walkable/complete/rich 都 true）。四条待修、三条意见都在收到当天改完，用审读者给的复现路线核过；不重交，改动都能按下面的起点逐条验。

1) draw_water：shown_when 补了 {not:{fact:"well_sealed"}} 与 {not:{fact:"well_water_back"}}。
   复验：startId well-sealed → 打开井台只剩 look_down；走「老周买绳 + 问夜里目击」清井以后也没有 draw_water。
2) 重复的 trust(char:lian)：show_rope 的 changes 留 +1，规则 a3_lian_confesses 的 +1 删掉。
   复验：ask_water→ask_son→show_rope，trust 记到 3，不再记成 4。
3) promise_quiet：补 {not:{fact:"lian_exposed"}}。
   复验：show_rope → expose_lian 之后，阿莲菜单只剩闲聊。
4) show_rope 的 saidText：改成「这村里会做这件事的人，我想到的只有你」，不再声称有目击者；lian_son 那条路（登记主路线）说得通。
5) 意见：call_village 的引号改成“”；lian_denies 由「她否认过」那一版承认台词读到（a3_lian_confesses_after_denial）；well_goat 由玛尔塔的「井里捞上来的是什么」读到；well_cleared 是那一项的条件；lian_forgiven 让她在井清以后说「他们没骂我」。

改动后 team_check 基础 16/16、成员 9/9；checks/a3-well.mjs 与 checks/a3-woman.mjs 都过；well / well-water / well-sealed 三条登记路线可重放。
