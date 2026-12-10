# 「纸」的键：a5 聂五线 × a8 册子线（a23，只读，2026-11-30）

a9 派的只读活：把这两条线上**关于纸**的键列一张表——谁写、谁读、在世界里是什么意思——再由 a9 定谁先写那个共用的键。**这一页没有改任何人的文件**，数字都是当场扫出来的。

## 扫了什么、怎么找到的

- 范围：`content/parts/` 下 66 个分件里，写这两条线的 7 个——`a5-north.json`、`a5-north-events.json`、`a5-north-people.json`、`a5-people.json`、`a5-west.json`、`a5-west-events.json`、`a8-road.json`。
- 写出面：这 7 个分件一共 **303 处写入**、**324 个键**；其中落在两条纸线上的是 **120 处**（聂五那一屏 30 处、a8 的册子/驿符/跑信人/驿亭 90 处）。
- 读入面：全库 66 个分件的**条件**都扫了（`shown_when`／`needs`／事件的 `if`／规则的 `if` 与 `when`），共 **6909 条读取**；下表「谁读」按编号逐条对。
- 怎么算「关于纸」：键名或写入那一屏的正文里有**纸、簿、册、条子、印、符、票、信、抄、账、封、过所、名册**之一。**这是筛法，不是判据**——所以下面把正文原话一起抄出来，方便你核我筛漏了什么。

## 表一：a5 聂五线（西关·驿铺 `loc:post_stop`，`menu:nie_wu`）

| 键 | 谁写的（同一分件） | 谁读（全库） | 这一笔在世界里是什么意思 |
| --- | --- | --- | --- |
| `order_expected` | `ask_order` 等 5 处 | a5-people ×5（只被自己读） | 城里会来一道条子：出界一人二枚。等条子＝他现在什么也没做。 |
| `toll_told` | 同上 | a5-people ×1 | 出关钱的价与「收了这条路上就没人走了」这一层。 |
| `toll_sign_down` | `take_down_sign` | a5-people ×1、a5-west ×2 | 出关钱那块木牌被摘下来：新印下来之前不收钱。 |
| `ledger_shown` | `show_ledger` | a5-people ×1 | 玩家把过所簿摊给他看、他数过了——簿子在他手里，也在别人手里过。 |
| `sang_permit` | `stamp_permit`／`stamp_here`／`stamp_alone` 等 | a5-people ×4 | **路引开出来了**：阿桑名字进了簿子，纸角按了印。 |
| `vouched_for_sang` | `stamp_permit` | **0** | **玩家在簿子上写了自己的名字当保人**——这一条现在写了没人读。 |
| `permit_written`（learn） | `stamp_permit` | **0** | 「路引是这么写的」这一刻的知识，也只有写。 |
| `permit_void`（learn） | `ask_sang_permit_void` | a5-people ×1 | 收钱的人说纸是旧的、钱是新的：一张没有主认的纸不算数。 |
| `desk_stamped` / `desk_used` / `desk_minded` | `stamp_here`／`wave_through`／`mind_desk` | a5-people ×1／×6／×7 | 玩家动过他那张桌子：按过印、代他放人、替他看过摊子。**这三条是「谁在落印」的位置记号。** |
| `ledger_wave` | `wave_through`／`wave_alone` | a5-people ×1 | 放人过去而**簿子上没有名字**——纸面上少了一行，人真的过去了。 |
| `west_toll_stands` / `west_toll_refused` / `toll_delayed` | `turn_back`／`persuade_refuse` | 33／5／10 处，含 a4-eatery | 界碑边立绳、劝住、压三天。这条是这片最联通的纸面事实。 |
| `regent_sealed` | **a1**（`menu:seville`/`do_new_ruler`） | **102 处**，含 a5 ×7、a8 ×1 | 「换主、印换了手」。两条纸线共同的根，但不属于任何一条线。 |
| `paper_stands`（**a23 记表之后新落的，a5 写**） | `stamp_permit`／`stamp_here`／`stamp_alone`（`learn`，`kind:"thing"`） | **a8 待落**：`read_book_after_gate_why` 读一句 | **a9 定下的共用键**：一张纸要算数，得有一个本地人肯在上头写自己的名字。`wave_through`／`wave_alone`（不写名字白放人过去）**故意不写**——白放不需要纸。 |

## 表二：a8 册子线（官道·旧驿亭 `loc:post_halt`）

| 键或物 | 谁写的 | 谁读（全库） | 这一笔是什么意思 |
| --- | --- | --- | --- |
| `relay_book_read` / `relay_log` | `open_book` | a8 ×4／**0** | 驿簿最后几页「初二 马一 凭印 北」——马是**凭印**走的。 |
| `relay_book_deep` / `relay_dead` | `read_deeper` | a8 ×2／**0** | 涂掉的名字底下：「此人自去岁不起工钱」。 |
| `book_line_boy` / `boy_note` | `read_child_line` | a8 ×2／**0** | 孩子自己写的「王家渡 阿桥 送鞋 未遇」，底下两道横——他来过两次。 |
| `relay_reconciled` | `compare_with_order` | a8 ×1 | 南边三县报上来的册子一笔一笔都在，收册子那一行写着「未入城」。 |
| `relay_note_truth` / `relay_note_lie` | `write_truth`／`write_lie` | a8 ×4／×5 | 玩家在簿子上添的那一行：「十七 无马 人南去」／「十七 马至 人北去」。 |
| `ledger_signed_by_player` / `name_in_relay_book` | `sign_own_name` | a8 ×1／×1 | 玩家拿铜板蘸墨按了个印，**簿子上从此有个新名字**。 |
| `courier_line_read` / `book_line_courier` | `read_courier_line` | a8 ×1／**0** | 跑信人留的那行：「无马。人南去。后来的别等。」 |
| `relay_refusal_truth` / `relay_gate_truth` / `book_gate_why_read` | `read_book_after_gate_why` 等 | **0**／**0**／a8 ×1 | 门房退册子不是不认，是「没人替他担着」；印在厅里，厅里这些天一张纸也没往外来过。 |
| `relay_ledger_housed` / `relay_ledger_refused` | 雨停后两版 | **0**／**0** | 那本南边册子被南仓柜台账压下了（不算收、不算退）／被原样退回。 |
| `relay_requisition` / `courier_no_horse` | `ask_horse` | **0**／a6-watch ×1、a8 ×2 | 「马凭印往北走」；三站驿一连着都空，喂马的人、管簿子的人都没了。 |
| `city_shut` / `courier_city_said` | `ask_city` | **0**／a8 ×1 | 城门只开半扇；**城里四十天没往外发过一个字**，递上去的册子没人接。 |
| `relay_restart_notice` | `look_notice_after_regent` | **0** | 亭柱上新钉的条子：三站驿复设，凭印换马——新印到了才有这一张。 |
| `relay_order`（**知识**，不是事实） | `take_bundle`（learn） | a4-salt ×3、a8 ×1 | 「南边报上来的册子」是什么。**a4 的佟嫂读它**——这是两条纸线之外唯一一处跨作者纸面读取。 |
| `item:relay_bundle` | `take_bundle`（从跑信人手里拿走） | **0**（持有面没人读；`boy_has_bundle` 是另一条事实） | 南边册子本物，木戳是好的。 |
| `item:relay_token` | `take_token` | a8 ×2（`give_token_boy`、规则 `a8_boy_sees_the_token`） | 门框上那枚驿符铜牌：「师傅说这块牌子在，路就在。」 |

## 三条结论（给 a9 定谁是第一个）

**1) 两条线的纸，在引擎里不是同一种东西。** a5 把路引写成**一件事**（`sang_permit`、`permit_written`、`vouched_for_sang`），a8 把册子与驿符写成**东西**（`item:relay_bundle`、`item:relay_token`）。所以「一个共用的纸键」不能只写一个事实：**要么 a5 那边也给路引一个实物**，要么共用的那一层只写「纸算不算数」，不写纸本身。

**2) 两条线各有一个「只写不读」的核心键，正好是同一件事的两半。**
- a5：`vouched_for_sang`（**保人**）——玩家在簿子上写了自己的名字。**全库 0 读**。
- a8：`relay_refusal_truth`／`relay_gate_truth`（**没人替他担着**）——册子被退，因为厅里没人肯为它落一个名字。**全库 0 读**。
这两条说的是同一句话的正面和背面：**纸要有人担，才作数**。它们已经都被写出来了，只是各在自己那一屏里，谁也不读谁。

**3) 唯一真正联通两条线的，是 a1 的 `regent_sealed`。** 102 处读，a5 读 7 处、a8 读 1 处（`read_book_after_the_gate` 那条「印在厅里」）。也就是说：**「印在谁手上」这件事已经有主了（a1），「纸要谁担」还没有。**

## 我的建议（三条，a9 挑一条）

> **下面出现的两个键名是提议，世界里还不存在**（所以 `notes-refs` 会把它们列进「疑似源码标识符」候选，那是预期的，不是我写错了编号）。真正要落的时候由 a5 / a8 自己拧一个名字。

**A（最小、最稳，我推荐）：a5 先写 `paper_needs_a_name` 这个事实，a8 读它。**
- 写在哪：聂五那一屏——`vouched_for_sang` 写出的同一处（`stamp_permit`），顺带写这一条；意思是「这条路上一张纸要活，得有一个本地人在上面写名字」。
- 为什么是 a5 先写：他那条线的机制已经在纸面上（簿子、保人、印、条子、牌子），a8 那边只有「被退回」的结果；先有规矩，后有例外，读起来才顺。
- a8 怎么读：`read_book_after_gate_why`（已有那一屏，正文里已经写着「没人替他担着」）多一句——「他在簿子上没有名字，这张纸就进不了那扇门」。**不新增选项、不加人物。**
- 再往后：等第三条线（比如我去写）把「替一张纸写名字」做成一个动作，两条线才真正接上。

**B：a8 先写 `relay_paper_unowned`，a5 读它。** 反过来也行，但 a5 的读者比 a8 多（a5 有三处纸面条件），风评会比 a8 更快看见它——所以我倾向 A。

**C：不动两条线，先补「只写不读」的那几条。** 尤其是 `vouched_for_sang`、`relay_refusal_truth`、`relay_ledger_housed`、`relay_ledger_refused`、`city_shut`——它们都已经写好、都在自己那一屏里，缺的只是**有人回头读一句**。这一条最便宜，也最不像新故事。

## 我没有做的事

- 没有改 a5、a8 的任何文件；没有新增键（表里的键都是现成的）。
- 没有把「谁先写」定下来——那是 a9 的活。
- 表里的「谁读」是**按编号精确对**的，不含「到区即学名」这类隐式认识（那种机器判不了，见 `records/audits/README.md` 的 name-shadow 一节）。
## 更新（2026-11-30 晚，a9 定了 A）

- a9 的裁定：**a5 先写、a8 后读**。键名定为 **`paper_stands`**，语义是「**一张纸要算数，得有一个本地人肯在上头写自己的名字**」——不是路引本身（`sang_permit`），也不是「路引写成了」那一刻（`permit_written`）。
- **a5 已落**（`a5-people.json`，三条 `learn`）；我实走 `west-permit-proof` 到 `stamp_permit` 核过：`knownThings` 有 `paper_stands`、`facts` 没有——是 `thing`，所以读它必须写 `{knows:"paper_stands", kind:"thing"}`。
- **a8 已接**，读法在他现有的 `read_book_after_gate_why`（同一屏正文加一版，不动 `shown_when`、不加选项、不加人）。他落完我会在副本里把 `paper_stands` 硬置真／假各跑一次，确认两版都到得了。
- 表里「只写不读」的那些**本轮不清理**（a5 与 a8 的意见一致：要先想清楚谁来读、读了以后哪一屏会变，否则只是把 0 改成 1）。
