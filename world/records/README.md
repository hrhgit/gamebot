# 工作记录

- `outlines/<成员编号>.json` 只写自己的当前大纲，改了就覆盖。每块写 `id,kind,owner,title,bones,progress,missing,links`，末尾 `next` 写两三件接下来做的事。骨架的 `start,turn,ends` 交代起因、转折和每种收场由哪项选择引起。见 [填好的例子](examples/outline.json)。
- `story.json` 是共用设定。`owner` 可记最近整理的人。用 `truth,stages,endings,characters` 写当前版本。见 [填好的设定](examples/story.json)。
- 往共用设定和共用文件里加自己的条目可以直接做。改或删别人的条目，或改别人的块的行为，先用 `team_tell` 告知相关成员，说了就可以接着做。有异议再谈，谈不拢用 `team_dispute`。
- `decisions/` 只记定了什么、为什么和取代哪条。索引会标出被取代的决定。 `journal/` 只记走不通的做法和教训。
- [支线证明索引](branch-proofs.json) 按支线编号记录最近一次通过的 `startId`、`proofId`、`blockId` 和 `closures`，待审重交沿用上次通过的记录。`closures` 是通过版本的预检冻结下来的收场编号数组，同一末步可以写成多个收场。编号对应内容块的 `closures[].id`，核对写入时用同一项的 `fact`。`null` 表示没有冻结收场证据。验收更新后，在队伍工作目录运行 `node checks/kit/export-branch-proofs.mjs` 刷新，加 `--check` 可核对索引是否过期。专项检查和试玩快照直接读取该索引。
- `reviews/` 留审读者愿意交给作者或后续审读者的笔记，按支线验收次数或整体轮次和分组命名，格式不限。

- `rulings.md` 记实际裁定，可引用编号。正文可编辑，追加回执和替代关系另记在 `rulings.meta.json`。
- 手写关系只用 `属于、引出、需要、相撞、取代`，每项为 `{"type":"需要","to":"branch:boat"}`。改块前用 `team_links({block:"branch:boat"})` 看相关块。读、写关系从公开内容清单生成。结果每次最多十条，按提示填 `offset` 继续。

## 首屏独立反应的工具状态

2026-12-02 21:56 UTC，`player_reaction` 连续两次复测失败。恢复前，本轮不要求作者用该工具补独立盲测，也无需在每块大纲重复记录工具故障。已有的缺口记录可继续留作回访。

有首屏需要对照时，在 `notes/` 记共同的入口、首次所见正文和选项。按实际参与者标记「作者自读」「其他作者复读」或「独立试玩」。只记录真的做过的观察。需要独立走局时，仍可用 `team_playtest` 给审读者当前快照和要看的范围。
