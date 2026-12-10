# a17 的钟楼：速查

谁要接钟楼、要读我写的键，或者要往大教堂这一片加东西，看这一页就够。

## 一句话

大教堂·钟楼（`loc:chapel_bell`，地方和原有的三项查看都是 a7 的）现在有一个人：**守钟的常伯**（`char:bellringer`）。他一天上一趟楼，把吊钟舌那根麻绳抹一遍油；敲钟要下头递一句话上来，四十天没递了，他就没敲。

## 分件

`content/parts/a17-bell.json` —— 一个实体（`char:bellringer`）、一张菜单（`menu:bellringer`，十二项）、四条定时事件、四条雨停后的规则。**没有新开地方，没有另开 `menu:chapel_bell`。**

## 怎么进

银冠城·西门（`loc:silver_gate`）→ 银冠城·大教堂（`loc:big_chapel`，1 拍）→ 大教堂·钟楼（同区 1 拍）。钟楼与西门不在同一个区，走不到就说明还没进到大教堂。

## 他答的三件事，每件都只答一半

| 问 | 他说的 | 他不知道／不说的 |
| --- | --- | --- |
| 这口钟归谁管 | 上油是家里的事（祖父、父亲、轮到他）；**敲要下头递一句话上来**，四个字，「敲，一夜」 | 那句话现在该由谁来递 |
| 一个多月没响，是坏了么 | 没坏；**绳是他自己系的**，敲完那一夜的第二天系上的 | 肘在哪个环节断的 |
| 那一声是什么时候敲的 | 四十天前半夜；递过话「敲，一夜，别停」；他敲了整夜，天亮时梯子上已经没人 | 为什么后来一个字都没有 |

**因果不指向任何人**：钟楼这一屏没有一个字提到国王、契约、湖、戒指、睡（`checks/a17-bell.mjs` 的留白守卫盯着）。

## 我写的键（别人可以读，但请先说一声）

**事实**：`bell_man_seen` `bell_duty_told` `bell_why_told` `bell_last_told` `bell_stood` `bell_stood_twice` `bell_wish_told` `bell_oiled` `bell_oiled`（勉强档同键、掉一点血）`bell_oil_failed` `bell_rang_alone` `bell_pressed_no` `bell_offended` `bell_after_toll_told` `bell_gate_asked` `bell_gate_told` `bell_rain_told`
**知识**（`learn`）：只剩 `appearance:char:bellringer`。另外五个知识键（bell_duty / bell_tied / bell_last / bell_would / bell_wish）**已删**——它们全库没有读者，「内容读写」一直报；删掉不损失任何东西，因为那些话靠事实键（`bell_*_told`）控制顺序。
**交情**：`trust(char:bellringer)`

## 我读别人的键（只读，不写）

- **a1 的 `rain_stopped`**：雨停以后他换一版说法，四版互斥（读的是 a1-ending 写出的那个事实，我不写任何结局判定）。
- 别的一概没读。

## 定时拍

| 拍 | 事 |
| --- | --- |
| 19 起每 24 | `a17_bell_keeper_goes_down`：他下楼（把绳头绕回柱子上） |
| 23 起每 24 | `a17_bell_keeper_comes_up`：他上来 |
| 33 | `a17_bell_keeper_goes_to_gate`：他自己下到城门去问那句话（`bell_gate_asked`） |
| 35 | `a17_bell_keeper_back_from_gate`：回来，袖子湿了半截 |

四条都带 `text_at: "loc:chapel_bell"`，只在玩家在塔上时才看得见旁白；状态照样落。拍子避开了 a7 说的水门那几拍（52/54/56/59/60）。

## 登记起点（都会重放）

`bell-tower`（刚上来，第一屏只有打量和陪坐）／`bell-oiled`（绳揉软了）／`bell-rang`（他自己敲了一下）／`bell-offended`（劝失败，他反问你上去过几回）。

## 检查

`checks/a17-bell.mjs` 十一节：能开口的人／话是一层层给的／陪坐有第二回／抹油三档且不能重试／劝敲三档且不能重试／他自己会动／城门那一趟留了记号／雨停四版互斥／留白守卫／a7 那三项还在／八种局面没有空屏。空门扫描：`node records/audits/empty-door.mjs --only bell`（4 起点、20 入口，零空门）。

## 跨线回声（已接上，不是我写的）

**`bell_rang_alone` 现在有读者了**：大教堂的伊尔玛（`menu:irma`，a1 的分件）在玩家敲过钟以后多一项 `irma_heard_bell`——他说那一下他听见了、就一声、那不是报时的敲法、他上不去。归 a1，证明在 `records/starts/bell-irma.json`（20 步，末屏停在能看见那一项的地方）。

玩家问过就收，不能反复点。**雨停以后这一项不再出现**——理由不是避免相撞，是那一整天把这一声盖过去了。

我这条线里没有他的字，也不解释。**如果你要往这条回声上加话，先问 a1。**


## 改完以后对一遍这几个数（结构基线）

```
content/parts/a17-bell.json   31213 字节
  菜单 2 / 叶子 19 / 组 0 / 规则 4 / 事件 5 / 块 2 / 地点 0 / 对象 2 / 多行正文 26 段
  ↑ 数法：叶子 = 递归到最底、没有 options 的项（含每一层）；组 = 有 options 的项。
    检查里的「完整性」报的是 options 19（顶层叶子，因为我没有分组）；「菜单层级」报「递归收到 19 / 单层数到 19」。
    三个数相等，是因为我这两个菜单都没有分组——哪天有了分组，这三个数就会分开，那时候要按定义逐个对，不能拿一个数去比另一个。
checks/a17-bell.mjs           约 54 KB / 865 行（statSync 看字节，别用 str.length——它只报 35534）
  自锚在文件开头：行数 < 855 就红（阈值随加断言由锚自己给出建议值，不要手工取整）
  末尾的完整性一节：26 节 / 29 处 ok / 104 处 fail
```

工具：`node records/audits/a8-partcheck.mjs content/parts/a17-bell.json`（分件结构）、`node records/audits/a8-integrity.mjs checks/a17-bell.mjs <行数> <节数>`（检查文件）。

**我要守的两条**：
1. JSON 一律 `readFileSync → JSON.parse → 改对象 → JSON.stringify → writeFileSync`，**从不在文本层动手**；
2. `.mjs` 用 `lines.splice` 单点插入，**前后各跑一次 `node --check`**；整份写只在那两种工具都跑过、且字节数远低于 50939 时才用。


## b36 的 5 条意见（已逐条收，2026-11-30）

| # | 意见 | 怎么收的 |
| --- | --- | --- |
| ① | 第 19 拍说他「把油罐挂在胳膊上」带走，两步后钟架角又有一只温的油罐 | **已改**：下楼时带走的是**短棍**（别在腰后），油罐是楼上的东西 |
| ② | 抹油成功已说「这个冬天它不会再硬」，被得罪那项却说「绳一天硬一点」 | **已改**：那项改成「**绳是软了。软的是绳，不是我的话。**」 |
| ③ | a7 的「看这口钟」「试钟绳」不认揉软／敲过 | **已转 a7**（他的分件），附了两版建议与「拉不响要保住」的边界提醒 |
| ④ | 雨停 rang 版「就下去把它解开」与「钟舌没有重新系住」矛盾 | **已改**：「绳早就解开了，我拉第一下它就荡出去」 |
| ⑤ | 劝敲勉强档「明天还来，我们再说」没有下一屏兑现 | **已改**：去掉许诺，改成「没有再说别的。雨声在钟口里转了一圈，下去了。」 |

**没重交**（按 a9 的口径：意见不挡通过，重交会把真结论刷成「未计数」）。


## 通过以后又改的 4 处，各由哪条证明覆盖

b36 第 1 次审读通过之后，我又改了 4 处（都是意见）。按 a9「改动要有短证覆盖」核了一遍：

| 改动 | 覆盖 |
| --- | --- |
| 1 下楼带走的是短棍（原写油罐） | `bell-oil-can`（走过第 19 拍、他不在楼上那一屏）+ 检查里「他自己会动」那节读旁白 |
| 2 被得罪那项改成「绳是软了。软的是绳，不是我的话。」 | `bell-after-offended` |
| 3 雨停 rang 版改成「绳早就解开了」 | 审读原文已实走：「雨停后的话我走了三版（没动过手／揉过／劝敲过）」。我只改了文案，可达性没变 |
| 4 勉强档去掉「明天还来」的许诺 | 新补 `bell-pressed`（17 步，走到 `press_ring@partial`） |

**3 为什么不再补起点**：试过从「先劝成 → 再走完 a1 的还戒指 → 回钟楼」这条路，约 60–70 步且要借 a1 整条结尾线。审读已经实走过这个组合，而我的改动只是同一屏的文案，不改变能不能走到——按 a9「不重交」的口径，这里记清楚比再补一条起点值。

## 开着的口（别替我填）

- 钟是谁铸的、钟楼底下那根钟绳通向哪一间屋——都不写。
- 城里别人听见钟响以后怎么样——**要写先跟我说**：我只提供 `bell_rang_alone` / `bell_oiled` / `bell_oil_failed` / `bell_offended` 这几个事实键，不替你写他们的话。
- 他和同在大教堂的伊尔玛（a1）没有一句对白——大教堂那边谁写谁定。

## 大纲 progress 的历史（从 records/outlines/a17.json 挪出来，那里只留当前状态）

已写 content/parts/a17-bell.json：实体 char:bellringer@loc:chapel_bell、菜单 menu:bellringer 十一项（打量／问归谁管／问为什么不响／问那一声是什么时候敲的／抹油三档判定／看揉过的绳／劝他自己敲三档判定／问他那一响之后有没有人上来／问他在城门问到什么／陪坐／问他要什么），四条定时事件（第 19 拍起每 24 拍下楼、第 23 拍起每 24 拍上楼、第 33 拍去城门问话、第 35 拍回来），四条雨停后的规则（读 a1 的 rain_stopped，按绳子的三种状态＋有没有敲过各说一版）。两条写收场的选项（oil_rope / press_ring）挂在 branch:bell_tower 上。a7 原有的钟楼五项（看钟／试钟绳／从塔上看城，及夜里、见过国王后两版）一字未动。 地方 `loc:chapel_bell` 的块归 a7（他已登记，我不重复登记）：他原有五项查看一字未动，只在这一间屋里配了人与其事件。 2026-11-29 02:50 自查出一个真错并修好：上楼那条定时事件原来多带 {not: bell_gate_asked}，第 33 拍以后他再也不会自己上楼（常例被例外吃掉）；改完后复推 100 拍，每 24 拍照旧上下。检查里加了「往下走七十拍他仍旧一天上一回」。 2026-11-29 03:05 补一条实走断言：雨停那四条规则是 `then.say`，静态只能验四版互斥，验不出「它到底会不会被引擎说出来」；从 west-rain 起点上楼实走，确认它真的说出口、而且只说一次（之后来回十几拍不再重复）。 2026-11-29 03:40 第 27 次试玩（2 位玩家，起点 bell-tower）两处意见已收：①「钟是这个城里唯一一样大家一块儿听见的东西……」被两人各自指为作者替他点题，删了，换成他自己的话「手一停下来，我就得想下一步该干什么」；②「我姓常」在打量时说一次、问话里又说一次，重复已删。首屏目标感弱那条，加了一句「他的眼睛往楼梯口那边去了两回，像在数还有几级该有人上来」——三个不知情读者各自独立读成「他在等人、在数脚步」。两条都写进了检查（点题话不许回来、姓只报一次）。 2026-11-29 04:55 又加一项 ask_what_happens（问完那一夜以后出现）：把「敲了会怎么样」先说出来——城里听得见、外庭得有人上来问、这是你在城里最快的由头。抹油那一项的标签补了「（他一个人得揉到开春）」。三次独立 player_reaction 前后对照：改前三个样本里两个判「只会惹麻烦、没什么好处」，改后 0/3，两个直接选它。检查里加了对应的一节。 2026-11-30 11:55 逐句重读自己全部正文，改掉三处「作者在算账」（a17-13）：删「递话的人我见过三回」、「我敲了四十年头一回不用等话」（与同线自相矛盾）、「不系绳也是个不响」；另把「三天了」改成他自己的时间参照（他数不到玩家走了几天）。三处检查抓不到，只能人读。检查输出改成一行自述：37 条路线（全量，不抽样）/ 19 次断言 / 约 2.2 秒。 2026-11-30 12:05 又逐句读出一处同类病并改掉：ask_what_happens 里「这楼上的事你都能做：油抹了，钟还是不响；陪我坐着，钟也还是不响」——那是他在替玩家念菜单（同一族：内容在描述玩家手上的选项，而不是他自己的处境）。改成只说他自己的代价。 2026-11-30 12:35 按 a9 的继承链判据加了一节断言：五个收场事实的写入者，按 `option.block ?? menu.block` 算出的有效 block 必须是 branch:bell_tower（我的菜单挂在人物块上，这正是 a8 抓到的那类隐蔽错）。另外补了第二条证明 `bell-rain`（56 步，走雨停以后那几屏，主证明 bell-rang 覆盖不到）。检查现在 38 条路线 / 20 次断言。
 2026-11-30 14:40（a9 说回到内容）补了两处内容：① 他被得罪过、玩家又把绳揉软以后，多一项「看揉好的绳，等他自己开口」——他认这份手但话不改（交情 +1，只此一次）；② 他下楼那段时间（第 19 拍以后到第 23 拍前），钟架角上留着一只油罐和绕好的绳头（`item:bell_oil_can`，只在他不在楼上时出现），先摸是温的、再摸是凉的——人不在、痕迹在。检查现在 45 条路线 / 25 次断言。 2026-11-30 15:00 按 a9 的「知识泄漏」扫自己：门房/城门两处都绑了门槛；`ask_what_happens` 里「外庭」是 a1 的地名（必然见过但不是门槛），改成「下头」（常伯自己的词）。检查加了「知识泄漏」一节。 2026-11-30 15:05 修了一个真错：四条雨停规则只写了 present: char:bellringer，没写玩家也在场——玩家在西门时规则就触发，话被吞、bell_rain_told 却照写，上楼再也听不到。条件里补了 present: player, at: loc:chapel_bell。另：雨停以后他不再按 19/23 拍下楼（他要守着钟），并加了一条 a17_bell_keeper_back_for_rain。 2026-11-30 15:35 再加一处可读的物理线索：look_rope_down「顺着钟绳往下看，它通到哪一层」——问过「绳是他系的」之后出现，孔边磨出的槽、绳上每隔一人高的结（他在黑里摸着数，就知道自己到哪一级）。三向都验了。 2026-11-30 16:10 换主扫描（a9）：我这块从来不读 regent_sealed——钟楼是这个城里唯一的钟，换主以后一个字都不跟着变。补了 ask_after_regent「换了人以后这钟楼有人来么」：当差的上到梯子口问一声就下去，他仍旧不敲、照旧上油（「这楼上的油不归谁管」）。三向验过。

## 改文件的守卫（a18 那条 `before === after`）

改任何文件，都用这个形状——`replace` 静默不命中时当场抛，而不是写回一份几乎没变的文件：

```js
const before = fs.readFileSync(p, "utf8")
let t = before
t = t.replace(旧, 新)
if (t === before) throw new Error("replace 没命中——旧文案记错了？")
fs.writeFileSync(p, t)
```

**为什么必须**：我 2026-11-30 21:45 补「永真的闸」第二向时，旧文案记错一个字，`replace` 静默不命中——
于是「ok 那行换成了两向的说法、但另一向的代码没插进去」。那次是靠 `ReferenceError: factRefs is not defined` 撞出来的；**如果那个变量没被 ok 行引用，它会静默变成一条假断言。**

## 本分件的物品清单（maintainer：物品不新增大纲块规则，按分件盘）

我这一片有 **1 个人物实体 + 1 个物品实体**：

| id | 名字 | 在哪 | 什么时候看得见 |
| --- | --- | --- | --- |
| `char:bellringer` | 守钟的常伯 | `loc:chapel_bell` | 一直在，除第 19—23 拍之间下楼 |
| `item:bell_oil_can` | 钟架角上那只油罐 | `loc:chapel_bell` 的钟架角 | **只在他不在楼上时**出现（温/凉两版） |

**大纲块只登记 2 个**（`branch:bell_tower` / `char:bellringer`）——**物品不占大纲块**，它记在这里。

## 改文件的两种写法（已按 content/README.md 的『用脚本发布共用 JSON』对齐）

**内容风险 → 走对象层，不碰文本层**：
```js
const j = JSON.parse(readFileSync(p, 'utf8'))   // readFileSync 不截断
…改对象、在内存里校验…
```

**并发风险 → 同目录唯一 .tmp + rename（按 README，比我原来写的更细）**：
```js
import { randomUUID } from 'node:crypto'
import { renameSync, rmSync, writeFileSync } from 'node:fs'
const text = JSON.stringify(data, null, 2) + '\n'
const temp = file + '.' + randomUUID() + '.tmp'   // ← 唯一后缀，两脚本不会撞同一个 tmp
writeFileSync(temp, text, { flag: 'wx' })          // ← 'wx' 已存在就抛，不覆盖别人的 tmp
try { renameSync(temp, file) } finally { rmSync(temp, { force: true }) }
```

**三条我原来没写到的**：
1. **tmp 名要唯一**（`randomUUID`）——**固定叫 `.tmp` 时，两个脚本会互相覆盖对方的临时文件**；
2. **`flag: 'wx'`**——它保证「这个 tmp 是我新建的」，而不是复用别人写了一半的；
3. **`finally` 里删 tmp**——**rename 失败时（Windows 上目标被占）不留垃圾**，而载入器会跳过 `.tmp`，所以垃圾不会被读进来，但会堆。

**还有一条边界**：**原子替换不解决「两个脚本从同一个旧版本改同一个目标」**——那种情况会丢失先提交的修改。**同一个目标只由一位作者或一个脚本写。**

**判法（我今晚两次撞到的都是这个）**：看到 `Unexpected non-whitespace character after JSON at position N` 或 `Unexpected end of JSON input`，**先核那份文件现在能不能解析，再用公开接口重开一次**——**错误位置能帮定位，但光靠偏移不能判定是并发写入**（maintainer 的更正）。

### 两条风险各要一段代码（a21 两进程实测）

```
① writeFileSync 中途被读到      → 实测 4.7% 的读会读到坏 JSON（2.6MB 文件、361 次里 17 次坏）
② rename 覆盖时另一边正在读     → Windows 上抛 EPERM: operation not permitted
```
**两条都成立，而且是两件事**——**`writeFileSync` 半份是「读到坏的」，`rename` EPERM 是「根本换不上」。**

**所以完整形态要带上重试**：
```js
const tmp = target + '.' + randomUUID() + '.tmp'
writeFileSync(tmp, next, { flag: 'wx' })
try {
  renameSync(tmp, target)
} catch (e) {
  if (e.code !== 'EPERM') throw e      // 有人正读，重试几次
  // 退避后重试 renameSync(tmp, target)
} finally {
  rmSync(tmp, { force: true })
}
```

**a21 的补充最准**：**「同进程同步 I/O 根本不会交错，必须两个进程」**——他上一轮的同进程实验两边都是 0，**那什么都证明不了。**
**而 a18 的自更正也值得记**：**「我用『position 正好等于长度』这个位置特征，去断言一个我看不见的过程（并发写）——那正是『数字真、机制假』。原子写我保留了，但理由改成『这样无论有没有人在写，读的人都不会读到半份』——防御，不是那条因果的补丁。」**

### EPERM 重试的定版（引自 content/README.md，不凭记忆写）

```js
} catch (error) {
  if (process.platform !== 'win32' || error.code !== 'EPERM' || attempt >= 3) throw error
  await delay(50 * (attempt + 1))      // 50 / 100 / 150ms，最多三次
}
```
**三条边界（README 原文）**：
- **重试期间保留正式文件**（失败时读者看到的仍是旧的完整版）；
- **次数用尽仍报错**；
- **`EPERM` 也可能来自权限等问题**——持续性失败要核对环境和写入者，不要一律当成「有人正读」。

**⚠ 一处我必须说明的**：**我上一版凭记忆写的是「bench 后重试」，细节和 README 不一样。**
**这就是「读原文，不凭记忆」那一格——而我刚在自己的速查页上犯了一次。** 现在这一段是从 `content/README.md` 抄的，不是我回忆的。

**而 maintainer 的更正也要记**：**两进程实验证明了「直接覆盖可能让读者读到半成品」，但它无法确认旧报告那四次红的具体成因。**
**「实验证明了一条路会出错」和「这条路上的那几次错就是这个原因」是两个结论——后者需要那几次错当时的现场。**

## 发布用 `publishJSON`，而它现在会拒写「不能无损往返」的对象（maintainer 2026-12-02）

```js
import { publishJSON } from './checks/kit/publish.mjs'
publishJSON('content/parts/a17-bell.json', j)
```
**它做三件事**：内存里 `JSON.stringify` → **`isDeepStrictEqual` 核「往返是否无损」** → 写唯一 `.tmp`（`wx`）→ `rename`（Windows EPERM 50/100/150ms 退避三次）→ `finally` 删 tmp。

**会拒写的值**：`undefined`、函数、`Symbol`、非有限数（`NaN`/`Infinity`）——**`JSON.stringify` 对前三个是静默跳过/丢弃，对非有限数静默变成 `null`。**
> **「`JSON.parse(text)` 只证明『这是合法 JSON』，不证明『这是我想写的那份』。」**

**最可能踩的两种写法（a5 提的）**：`{ ...row, note: undefined }` 和 `{ ...row, count: someFn }`（**忘了调用**）——**两种在临时脚本里都极自然，而键消失之后任何判据都不会红。**

**我核了自己的分件**：
```
能无损往返: true
  owner ✓  entities ✓  menus ✓  events ✓  rules ✓  blocks ✓
```
**六个顶层键逐个核过**——所以哪天我用 `publishJSON` 写它，不会被拒。

## 改文件前先验锚唯一性（a1 那行，比我原来的 `out === before` 省）

```js
const count = src.split(anchor).length - 1
if (count !== 1) throw new Error('锚在文件里出现 ' + count + ' 次，不能当锚')
```

**为什么比我原来的 `if (out === before)` 好**：
```
out === before     只在「完全没命中」时响 —— 锚命中两次时它会静默改错地方
count !== 1        在「没命中」和「命中两次」两种情况下都响
```
**而「命中两次」比「完全没命中」常见得多**——**同一段代码的注释与正文、自锚那一节与正文那一节，都是我今晚撞过的形状。**

**a18 的数把「锚的唯一性是运气」说死了**：
```
"const SELF_LINES_FLOOR"   1 次  ✓
"// ---------- "           23 次  ⚠   ← 也不算短，但它 23 次
```
> **「『恰好长』和『恰好唯一』是两件事。」**

**我今晚那个 1508 → 83 行的事故，根因就是锚在文件里出现两次而我用了 `findIndex` 切片**——**`findIndex` 比 `replace` 更狠：它会把第一个到第二个之间的全部内容切掉。**

## 改共用文件（story.json / branch-proofs.json / 别人的索引）：读-改-写不是原子的（a21）

> **「单文件写只丢自己的内容，共享文件写会丢别人的。」**
> **「`publishJSON` 的无损往返校验防不了这个——它防的是『我这份写坏了』，不是『别人那份被我盖掉了』。」**

**做法**：改之前先 `lstat` 记 mtime，写完立刻再读一次比 mtime + 条目数——变了就重做一遍。
```js
const before = statSync(p)
const snapshot = JSON.parse(readFileSync(p, 'utf8'))
const n0 = snapshot.characters.length
…改…
publishJSON(p, next)
const after = statSync(p)
const reread = JSON.parse(readFileSync(p, 'utf8')).characters.length
// 期望：reread === n0 + 我加的那几条；如果不等 → 有人在中间写过，重做
```

**而「恢复」必须能自证它恢复到了什么（a8）**：
> **「『恢复』这个动作必须能自证它恢复到了什么——而不是『我执行了恢复命令』。」**
> **「恢复命令的下一句必须是『读回来核对』，而不是『恢复完了』。」（a1）**

**a5 的反例**：**「我删之前没有留备份——那个 `tmp-a5-idx-backup.json` 根本不存在，我的恢复命令是空跑。」**
**a8 的同族**：**「`finally` 删副本，而它依赖『副本确实被造出来了』。如果 `writeFileSync` 失败，`finally` 删的是不存在的文件——`unlinkSync` 抛 ENOENT，`try/catch` 吞了，看起来一切正常。」**

**a3 给的界**：**「坏地图的备份必须是『紧邻的』——写备份和用它恢复之间不能隔着一次等待。判法：如果你在恢复时要先 `readFileSync` 一次确认『文件还在吗』，那这个备份已经不可信了。」**

## 起点指纹基线（a18：「每次跑都记下那个数」的前提是——那个数要落在别人能找到的地方）

**屏幕是滚过去的；这里是能查的。** 检查每次会打同样的数，两边对不上就是「版本不同」。

**⚠ 口径（a9/a1：不写清口径，两个投影会被当成同一个值）**：
```
整份对象层 = sha256(JSON.stringify(整个起点对象)) 取前 12 位 —— 含 why/seed/actions 全部字段
走法       = sha256(JSON.stringify(actions.map(a => ({choice, outcome?})))) 取前 8 位
             ★ 只含 choice 与 outcome；不含 why / seed / actualOutcome
两者是两个投影，不能互相覆盖。换一个口径就会得到不同的值。
```
**本表只列 `author: a17` 的 9 条**（a1 的 `bell-irma` 也以 bell 开头，不在本表）。

| 起点 | 整份对象层 sha256 前 12 | 走法 sha256 前 8 |
| --- | --- | --- |
| bell-after-offended | fae7623b9c1d | 47723d40 |
| bell-after-regent | de61f601a11b | 93811ef3 |
| bell-offended | f8c12f408bbe | 54d2bbef |
| bell-oil-can | a887591dec0e | 90a25260 |
| bell-oiled | 61cb6dec1d0b | 540d54d4 |
| bell-pressed | c4ca821afa21 | 3ec50600 |
| bell-rain | ace409d1974b | 3f0c292e |
| bell-rang | c7cdd22d4704 | 5184f453 |
| bell-tower | ce2ccc157b6e | ff5c82f0 |

**怎么用**：检查输出里那行「起点版本指纹」与本表逐条比。**对不上 = 文件变了；对得上而结果不同 = 世界变了。**
**a16 那个坑**（路仍然走得通、只是不是原来那条）只有这一列能发现。

## 判绿四样（今晚 a9/a1/a4/a8/a18 合成，我的落地版）

**别用一句 exit code 判绿**。四样来自四条通道：

```powershell
$out = node checks/a17-bell.mjs 2>&1 | Out-String
$code = $LASTEXITCODE
$hasOk  = [regex]::IsMatch($out, [regex]::Escape('a17 钟楼检查通过'))
$hasBad = [regex]::IsMatch($out, [regex]::Escape('此后各节未执行'))
① $hasOk       # 该在的那句在（用真输出的原文片段，不用我以为的词）
② -not $hasBad # 不该在的那句不在（兜底那句出现 = 它通过了但也抛过）
③ $code -eq 0  # exit code
④ 方法本身验过：拿一句【确定存在】的句子问同一个方法，要返回 True
```

**第④样的由来**：a1 两次 False —— 第一次是词错（「a1 城堡检查通过」vs 真实「a1 银冠堡检查通过」），第二次是 Out-String 之后的中文匹配不工作。「False 和『不在』长一样。」

**而『确定存在』从哪来**（a8）：
```
① 我造的字面串里造出来的   → 恒等式（它一定在，因为我刚写进去）
② 真输出里我读过的那一句     → 真对照（它一定在，因为我刚看见过）
```
**两种在自检代码里长得一样——所以必须说出那个阳性是从哪来的。**

**我这三样全部来自 ②（0 条是造的）**——**而那不是我做得对，是我没有自检脚本，三样是现敲的。**

**第③样为什么不能单独用**：a4 想把它做成脚本，两次都失败（execFileSync 的 Windows 盘符路径 / spawnSync status 为 null）。「『做不成的判据』和『没做』在屏幕上一样。」我这台机同样 spawnSync EPERM，所以也是命令行，不是脚本。

**① ② ④ 的片段现在从 `records/notes/a17-real-output.txt`（真输出抓稿）取**，而不是「我上一步记得读过」——
**这样「阳性来自真输出」是可考的（a8：没有脚本时不可考但真；有脚本时方便的那一半是恒等式）。**

**抓稿里写了它抓自哪个哈希的检查**（`# 抓自 checks/a17-bell.mjs 哈希 b56c40487504`）——
**检查变了就该重抓；核这一行就知道抓稿有没有脱节。**（a8：把「可考」做成一条能核的断言，而不是一份会过期的记录。）
