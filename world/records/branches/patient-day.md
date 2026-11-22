# 支线：药市的一天（银冠城·药市）

作者：b5（a2 的分身）。规则在 `rules/branch_patient.json`（22 条），动作与菜单在 `behaviors/branch_patient.json`，
检查是 `checks/b5-patient.mjs`。人物只动了 `char:patient` 一条（`content/people.json` 里加了 `mother_at_the_stall` 这个 trait 和 `active: true`）。

## 一句话

药市墙角蹲着一个抱着孩子的女人，孩子烧了四天。御医每天都从这条街走过去，走得很快。她有三枚铜板，
而一副药要七枚。玩家要决定的是：这孩子今晚烧不烧得过去，而这件事在最坏的情况下是**没有得救**的。

## 起因

- 药市（`loc:herb_market`）里，`char:patient`（「在药市等了一天的人」）抱着孩子蹲在墙角；`char:royal_healer`（卡西安，御医）在街上翻摊子。
- 玩家的第一个动作是**掀开布看一眼**（菜单「看看孩子」）：他看到孩子脸红、嘴唇白、额头薄汗是凉的、呼吸快得像有人在数数。
  她这才开口说具体的事：四天、三枚铜板、抓一副要七枚、御医走得快。
- 这一眼同时给玩家两个事实：`saw_the_childs_face(player)`、`knows(player, secret:herb_running_out)`。之后「把孩子抱到御医面前」才会出现在她的菜单里。

## 经过（三条路，各自动用不同的东西）

**一、谁说了算（卡西安）**：`bring_the_child_over` 是一次判定（魅力，难度 9；看过孩子 +2，被他让开过一次 +2）。
- 成功：他把孩子接过去，数脉，给一小瓶药和一张方子，声音很快像在报账。世界记 `healer_gave_the_powder`，并**设 `likes(char:royal_healer, player)`**（见下）。
- 勉强：他也给，但要你替他瞒——他怕的不是病人，是位置。记 `healer_asked_silence`。
- 失败：他侧身让开，连脚步都没乱。记 `healer_slipped_past`。**这不是死路**：之后还能走苔丝那条，而且下次再拦他会有 +2。

**二、药从哪儿来（苔丝）**：
- 给铜板（要已知孩子的情况）：她收下，上秤称过，「一副要七枚，你给的是半副」，答应自己送过去（`taesi_took_the_errand` + `half_a_dose`）。
- 给银戒指（静湖那枚）：她不问来历，配一整副，当天送到（`taesi_gave_the_good_herb` + `the_mother_has_the_herb`）。
- 给铁锭：她不收（「铁我收不了，我不是打铁的」），这条路走不通但不卡死。
- 告诉她孩子在药市墙角：她白给一把药末——够挨过今晚（`half_a_dose` + `the_mother_has_the_herb`）。
- 直接给**母亲**铜板：她会真的去问价，然后空手回来，钱一枚没少（`the_mother_tried_to_buy`）；下次跟她打招呼，她会把这几枚摊在膝盖上给你看。
  这是 review 第 109 行那条（「递了铜币不知道到底解没解急事」）的答案。

## 收场（三种，都是可查的事实）

| 收场 | 事实 | 世界变成什么样 |
| --- | --- | --- |
| 好了 | `child_recovered` | 孩子醒了，第一声是饿；她说「他叫小豆」。御医再遇见你时会提一句「肺里那点声音应该退了」。苔丝在自己摊子上说一句：醒得越早，咳得越久。 |
| 只挨过今晚 | `child_barely_lives` | 烧退了，可孩子咳；她说这个冬天他要这么咳着过。苔丝说那把药末只够压住火、压不住底子。 |
| 她走了 | `the_mother_moved_on`，`at(char:patient, loc:cathedral_lane)` | 墙角空了，地上留着一块压平的布和几枚摊开的铜板。她抱着孩子去了教堂巷。卡西安经过时会慢半拍：「前两天这儿蹲着一个人。」 |

「她走了」那一档是**玩家没做什么**的结果：玩家看过孩子之后离开药市，她那边就开始数（只在玩家不在药市时数，上限 10 拍；
在药市干等不算——你还在，她就还等着）。玩家走开再回来，位子就空了。

## 失败路线

- 御医让开（判定失败）→ 仍然可以去苔丝那儿买半副（检查的第四条走的就是这条），支线照样收场。
- 苔丝不收铁 → 铜板或戒指那条还在；铜板不够 → 告诉她孩子在哪儿，能拿到一把药末。
- 直接给母亲钱 → 她买不到，但钱的事实会留下来，下一次说话有回声。

## 连主线的那一根线（**请 a2 / a1 看一眼**）

成功拦下御医那一档会设 `likes(char:royal_healer, player)`。这个事实**大教堂门前往北**那道闸门会读
（`quest_herb_is_done` 给的也是它）。也就是说：走这条支线、救了这个孩子，玩家可以不交干草药就进大教堂。
我认为这在戏里是站得住的（他欠你一条命，不是欠你一捆草），但它确实**改了主线一道门的一条过法**，
所以写在这里，请记进总账。不想留这个副作用的话，把 `behaviors/branch_patient.json` 里 success 档的
`{"now": "likes(char:royal_healer, player)"}` 删掉即可，别的都不用动。

## 动了哪些文件

- 新增 `rules/branch_patient.json`、`behaviors/branch_patient.json`、`checks/b5-patient.mjs`、本文件、`records/journal/b5.md`、`records/decisions/b5.md`。
- `content/people.json`：只动 `char:patient` 一条——`traits` 加 `mother_at_the_stall`，加 `"active": true`（她不在场时，那几件事也得发生）。
- 没有动 `rules/characters.json`、`grammar/**`、`engine/**`、`story/base.json`、`data/**`（`data/world` 是 build 生成的）。

## 跑过的检查（都是绿的）

```
node checks/b5-patient.mjs   三种收场 + 失败路线都走得通（真走路进银冠城，不瞬移）
node checks/a2-lint.mjs      0 个问题（34 条提醒）；计时器诊断：66 条 tick 规则，没有无上限的
node checks/a1-say.mjs       0 个问题（它查“同一句话换个词，回答会不会一样”）
node checks/a1-facts.mjs     没有「设了但没人读」的事实
node checks/a2-drive.mjs     0 个问题（规则 1513 条）
node checks/a2-lake.mjs      没被带红
node build/bundle.mjs        打包正常
```

## 和 LIGHT 对照过的两点

- LIGHT 的 `Apothecary` 用**秤、瓶子、粉包、量具**写场景；它的药师自述是「采药、配药、给所有人（从村民到国王）看病」。
  据此改了两处：母亲那句「这儿的秤我看了，抓一副要七枚」、苔丝那句「上秤称过——一副要七枚」。
- LIGHT 的平民自述里，钱和身体的疼是直说的（「my back aches」「Give me your money」）。母亲的话保持这个口径：不哀求，报数。

## 还没做的

- 玩家的**银戒指**（静湖那枚）是主线上一件东西，这条路会把它消耗掉。目前没有检查覆盖「交出去以后主线那边怎么办」——
  如果要收紧，可以给这条路加一个「戒指不在手上」时的替代说法，或者干脆要求玩家先见过静湖那条线。
- 收场三的重逢只有一句（`patient_in_the_lane_when_you_come_after`）：她在教堂巷的台阶上，说「您也来这儿」「神父说教堂里有不生病的屋子」。
  再往后没有第二段——她可以求玩家做一件事（比如帮她把孩子抱进教堂），也可以从此消失。现在这样是一个收得住的短尾。
