# 工作记录

- `outlines/<成员编号>.json` 只写自己的当前大纲，改了就覆盖。每块写 `id,kind,owner,title,bones,progress,missing,links`，末尾 `next` 写两三件接下来做的事。骨架的 `start,turn,ends` 交代起因、转折和每种收场由哪项选择引起。见 [填好的例子](examples/outline.json)。
- `story.json` 是共用设定。`owner` 可记最近整理的人。用 `truth,stages,endings,characters` 写当前版本。见 [填好的设定](examples/story.json)。
- 往共用设定和共用文件里加自己的条目可以直接做。改或删别人的条目，或改别人的块的行为，先用 `team_tell` 告知相关成员，说了就可以接着做。有异议再谈，谈不拢用 `team_dispute`。
- `decisions/` 只记定了什么、为什么和取代哪条。索引会标出被取代的决定。 `journal/` 只记走不通的做法和教训。
- `reviews/` 留审读者愿意交给作者或后续审读者的笔记，按支线验收次数或整体轮次和分组命名，格式不限。
- `rulings.md` 记实际裁定，可引用编号。正文可编辑，追加回执和替代关系另记在 `rulings.meta.json`。
- 手写关系只用 `属于、引出、需要、相撞、取代`，每项为 `{"type":"需要","to":"branch:boat"}`。改块前用 `team_links({block:"branch:boat"})` 看相关块。读、写关系从公开内容清单生成。结果每次最多十条，按提示填 `offset` 继续。
