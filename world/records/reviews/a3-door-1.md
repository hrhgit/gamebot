# b5 南街的门 · 通过（第 4 次验收）

walkable/complete/rich 全 true。r4 只剩一条待修（迟到撬门后她在客栈，menu 仍出屋里的打量与闲聊）和三条意见，收到当天改完：

- 屋里的 look_inside / sit_inside / ask_opened_after 都加了 {not:{fact:"liu_gone"}}，她在客栈时不会出现两个「打量她」。
- loc:liu_room 有了自己的菜单「环顾屋里」（door_opened 可见），撬门以后不再是空屋。
- open_door 的正文改成站在门口往里看、把纸念出来，不再写玩家已经在屋里。
- 她进门后多出「问她门开了以后打算怎么办」（一次），她说那张纸是怕她拦他才写的。
- checks/a3-door.mjs 补了「开门后她应在 loc:liu_room」「屋里只有屋里那句闲聊」等断言；team_check 16/16、成员 11/11。

不重交：r4-h1 落在迟到撬门的岔路现场，审读者按 P-002 记待修、不挡通过；改完的现场仍可按旧走法逐条复验。
