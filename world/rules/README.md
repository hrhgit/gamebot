# 规则和记忆

`base.json` 是规则和记忆的基础：时间怎么走，角色记住什么，一件事发生或一句话说出来之后角色怎么反应。`match.mjs` 是照着它写的参考程序，能检查规则、能试着跑规则。

## 时间

没有真实时间。玩家每做成一件事（走一格、在菜单里做成一件事、说一句话），世界走一拍。玩家不动，世界也不动。

一拍里的顺序：玩家的事生效 → 在场的角色记下来 → 在场的每个角色按规则反应，最多用一条 → 没反应过的角色再看一遍 `tick` 规则。
顺序要固定，这样同样的种子、同样的一串行为，结果完全一样。

## 记忆

每个角色有自己的一份记忆，是一条条按时间排的记录，只有两种：

```
{ "step": 14, "saw": "player: give(to=char:ferryman, thing=item:coin)" }
{ "step": 15, "said": "{promise: player: give(to=char:ferryman, thing=item:coin)}", "by": "player", "to": "char:ferryman" }
```

`saw` 是看见的一件事，就是 `behaviors/` 里那件事记下来的 event。`said` 是一句说出来的话，按 `grammar/` 的语法写。
角色只记它在场时看见、听见的，和自己做过、说过的。不在场的事它不知道，除非有人告诉它。

## 规则

一条规则写四样：是谁的（`who`）、什么时候看（`when`）、还要满足什么（`if`）、怎么反应（`then`）。

```json
{
  "id": "ferryman_gives_oar_when_paid",
  "who": "char:ferryman",
  "when": { "heard": "{request: $self: give(to=$speaker, thing=item:oar)}" },
  "if": [
    { "fact": "holder(item:oar, $self)" },
    { "remembers": "$speaker: give(to=$self, thing=item:coin)" }
  ],
  "then": [
    { "say": "{agree nod: $self: give(to=$speaker, thing=item:oar)}" },
    { "do": "$self: give(to=$speaker, thing=item:oar)" }
  ]
}
```

意思是：有人向船夫要船桨，船桨在船夫手上，而且船夫记得这个人给过自己硬币，船夫就点头答应，并且真的把船桨给他。

- `who`：一个角色（`char:ferryman`），或者有某种性质的所有角色（`trait:person`）。
- `when`：`heard`（有人对它说了一句对得上的话）、`saw`（它看见了一件对得上的事）、`tick`（每一拍都看）三种里写一种。
- `if`：`fact`（世界里现在有没有这个事实）、`remembers` / `not_remembers`（记忆里有没有对得上的记录）、`compare`（比一个数）。
- `then`：`say`（说一句话）、`do`（做 `behaviors/` 里的一件事）、`now`（让一个事实成立或不再成立）、`add`（加减一个数）、`lead`（说一句往主线上引的话，见 `story/`）。
- 以 `$` 开头的是变量。`$self` 是规则的主人，`$speaker` 是说话的人，别的名字随便起，在前面对上了什么，后面就代表什么。
  一句话的内容可以整个写成一个变量：`{request: $what}` 是不管请求什么都对得上。

几条规则都对得上的时候只用一条：先用写明是这个角色自己的，再用模式更具体的（when 里写死的词多、变量少），再用条件多的，再用写在前面的。所以泛泛的规则是兜底，具体的规则写细。

每种写法的完整说明在 `base.json` 的 `rule_shape` 里，七条示例规则在 `rules_example` 里。

## 参考程序

```
node rules/match.mjs --check            检查 base.json 里的示例规则
node rules/match.mjs --check 某个文件    检查一个 JSON 文件里的规则（一个数组，或者 { "rules": [...] }）
node rules/match.mjs --tries            把 base.json 里的几个例子跑一遍，打印每次用了哪条规则、反应是什么
```

`--check` 查的是：每句话能不能被 `grammar/parse.mjs` 解析，句型对主语的规定守没守，`then` 里用的变量前面有没有出现过，`do` 的事是不是 `behaviors/` 里有的。

引擎里可以直接 `import { check, match, fill, choose } from './rules/match.mjs'`。
`choose` 查世界时用的是 `base.json` 里 `world_example` 的形状，只为演示。引擎里世界怎么存由你们定，那时换掉 `choose` 里查世界的那几处。

## 怎么改

这里只有七条规则，而且只管“听到一句话、看到一件事之后回一句或做一件事”。还没有的：

- 角色自己的打算：没人理它的时候它去做什么、想要的东西怎么自己去弄。
- 一来一回超过一轮的对话：讨价还价、追问、答应了之后反悔。
- 记忆的淡忘、转告、传闻；角色之间互相说话。
- 心情和关系的深浅怎么随着事情变。
- 世界自己发生的事（天黑、涨水、商队到了）。

加规则不用改程序。加新的条件或反应的种类、改规则的形状，要同时改 `match.mjs`，保证 `--check` 还能查每一条。
规则会很多（每个角色、每类事都有），怎么分文件、怎么批量生成和检验，由你们定。

## 这个目录里的文件和不写在规则里的约定

规则全部在 `*.json` 里，引擎按文件名排序读入（`characters.json` 在 `talk_fallback.json` 前面）。每个文件是 `{ about, rules: [...] }`。

**一部分规则是生成的**，别手改它们的 `text`（会被覆盖），改数据源：

| 生成的规则 | 数据源 | 生成器 |
|---|---|---|
| `voice_<人>_<问法>` | `content/voice_examples.json` → `characters` | `tools/gen-voice-rules.mjs` |
| `voice_<人>_<问法>` 的 `text` | 同上 → `says` | `tools/attach-voice-text.mjs` |
| `react_<人>_<谓词>_<真/假>` | 同上 → `reactions` | `tools/gen-reaction-rules.mjs` |
| `greet_<人>_in_own_words` | `data/world/20_characters.json` + 口吻范例的「告辞」 | `tools/gen-greet-rules.mjs` |
| `hands_<人>_when_looked_at` | 同上 → `hands` | `tools/gen-hands-rules.mjs` |
| `after_<结局>_<人>` | 同上 → `after_endings` | `tools/gen-ending-rules.mjs` |

生成顺序见 `tools/README.md`（后面的会覆盖前面的 `text`）。

**手写的**：每个角色自己的秘密和脾气（`ferryman_*`、`queen_*` ……）、主线断点（`bargain_*_tells_and_the_player_understands`、`ending_*`）、兜底（`talk_fallback.json` 里的 `ask_*`、`talk_*`）。

## 文件里的顺序是有意的，不是碰巧

同一个触发上，挑哪条规则是：**写明是谁的 > 模式更具体的 > 条件更多的 > 写在前面的**。最后那一档“写在前面的”意味着**文件顺序也是规则的一部分**。现在依赖顺序的地方：

1. **`after_<结局>_<人>` 放在 `characters.json` 最前面**：它和这个人的普通 `greet_*` 同样是 1 条条件，只有排前面才在结局成立时先赢。
2. **`troll_wants_more_when_bargained_twice` 在 `troll_names_its_toll` 之前**：讨过一次价之后要说“还要”，排在后面就永远轮不到。
3. **`person_shuns_someone_who_hit_it` > `person_remembers_a_gift_and_agrees` > `person_helps_people_it_likes`**：挨过打的人不该因为收过礼就答应。
4. **`person_reminds_the_player_of_a_promise` 在 `person_speaks_up_when_the_player_drifts` 之前**：要提许诺，比顺口指路更要紧。
5. **`person_warns_about_what_blocks_the_road` 在 `ask_blocking_*` 之前**、**`everyone_stops_asking_at_the_ending` 在 `ask_asleep_*` 之前**：这两条是“多一句有用的”，先接住。

`checks/a2-lint.mjs` 会把“同一个触发、条件条数一样多”的规则报出来。**上面这些是有意的**，其余报出来的要么是“事实为真/事实为假”成对（本来就互斥），要么该并成一条。

6. **“结局之前才该说的话”要用条件钉住，别靠顺序。** 有几条普通的回招呼规则的条件几乎永远成立（铁匠顺口要铁料、老板娘说商队、以及通用的“报自己身份”），到了结局那一段它们会和 `after_*` 同分。光靠“`after_*` 在文件前面”能赢，但谁一旦重排文件，结局后的话就会永远消失、还不报错。这三条都补了 `{"compare": "stage_index", "of": "story:main", "op": "<", "to": 4}`（结局是第 5 段、索引 4）。

## 想压过「生成出来的答案」（`voice_*_fear` / `voice_*_wants`）：靠条件条数，不靠点名

支线改了某个人的处境之后，他答「你怕什么 / 你想要什么」还是开局那句。原因是生成出来的规则：

```
when: { heard: "{ask: fears($self, ?)}" }        ← specificity = −1（一个变量、一个 ?）
if:   [fears($self, $fear), not heard_what_they_fear($self, $fear)]   ← 2 条
```

**第一版最容易走错的路**：在 `when` 里点名 `dread:fields_lost`。看着更具体（写死一个词、specificity 0，按 +1000 该稳赢），**实际输了**——玩家在菜单里问「你怕什么」时，句子里那个空发出去的是 `?`，**点名具体词的规则匹配不上玩家真正说的那一句**。

**正确写法**（b3 在税吏身上验过）：`when` 里也用 `?`，把 `if` 加到 **3 条**：

```json
{
  "when": { "heard": "{ask: fears($self, ?)}" },
  "if": [
    { "fact": "fears($self, dread:fields_lost)" },
    { "fact": "not heard_what_they_fear($self, dread:fields_lost)" },
    { "fact": "<你的支线收场事实>(player)" }
  ]
}
```

**判据**：**同一个 `?` 触发上，压过生成答案靠的是"条件更多"，不是"写得更具体"。** 生成的那两条（本来的 fear + 我加的一次性锁）是它全部的分数来源；你多一条就赢。

（这条对 `wants` 一样。b3 已经给税吏补了四收场 × 两问题。处境真的会变的人还有：总管、箍桶匠、王后、湖线的三个人、逃兵、队长——谁写他们的收场，谁顺手补这两条。）

**一个事实说明，免得下一个人以为生成的那句分得开**（b3 量的）：

- 47 条 `voice_*_fear` 的 `text` 里**带 `$fear` 的 0 条**——每个角色只有一句固定的话，有多件怕的事也共用这一句。`not heard_what_they_fear($self, $fear)` 是**按 fear 各锁一次**，所以**同一句可以听两遍**。
- 45/53 个角色有两件以上 `want`，而 47 条 `voice_*_wants` **没有一条带一次性锁**——问几次说几次。
- 所以补的时候**别指望它们分得开**：想让"不止一句话"成立，只能给那个角色按 fear/want 各写一句（内容活，不是生成活）。

（什么时候该回头看生成器：不是"踩坑的人多了"，而是**同一个角色被两条支线改过处境**——那时两边各写一套补句会直接互相压，读起来就是同一个人两种心情。今天没有。）

**哪几类需要 `?` 版，哪一类不需要**（b3 试出来的边界）：

- **需要**：`fears`、`wants` —— 它们有生成层写好的固定句子，会把作者那句挡在后面；
- **不需要**：`{ask: knows(...)}` —— 它的默认项也是 `?`，但那样问出来的答复本来就是一句「你问哪一件？」式的反问（「这个不在簿子上。簿子上没有的，我不敢说」），是像样的，不是兜底垃圾。

**验的时候要按玩家默认的走法走**（菜单第一项），不是按最理想的那个选项——**「写了一条规则」不等于「玩家听得到它」**。

**精确版（b3 实测修正）**：默认问法发出去的是 `?`。能接住它的有两种——`when` 里的 **`?`** 或 **`$变量`**（变量绑得上 `?`）；接不住的是**写死的具体词**（`item:silver_ring`、`dread:loose_ends`）。所以「没有 `?` 版」要读成「**没有通配版**」。

`$var` 版其实更好用：**一条 `$var` 规则同时接住默认问法和点名问法**（点名时它也绑得上），而点名那条 specificity 更高、玩家真点名时自然赢。所以「点名条 + `$var` 孪生」和「点名条 + `?` 孪生」都覆盖全部问法，**两种挑一种，不用都写**。

真有一句话只在点名时该说的（比如老周那条："你怕走了就回不来"才该听见那个答案），在规则的 `meaning` 里写「有意点名」——`a1-ways` 会跳过它。

**算分上的细节（b3 补的，值得先看这张表再动手）**：`specificity` 数的是 `when` 里的写死词（+1）减变量（−1），`?` 不算：

| `when` 写法 | specificity | 对生成的 `voice_*`（−1、2 条条件） |
|---|---|---|
| `{ask: fears($self, ?)}` | **−1** | 同分 → **要靠条件 ≥3 条**才赢 |
| `{ask: fears($self, dread:X)}` | 1 | 分高，但**接不住默认问法的 `?`** → 白给 |
| `{ask: wants(char:X, $what)}` | **0** | 白送 +1000，**条件不用凑** |

所以：**主语能写具体角色就写具体角色**（`char:X` 是 +1，`$self` 是 −1）——前者一条 `$var` 规则就够；只有主语只能写 `$self` 时，才需要把条件堆到 3 条以上。湖线那批（`wants(char:lake_spirit, $what)`）一直是对的，就是这个原因。

**一句给检查作者的**：`$var` 版**算兜底**——它接得住默认问法的 `?`，也接得住点名问法。所以任何"这个角色有没有兜底版"的判据（包括 `a2-lint` 3m 那条「没有 `?` 版」）都要把 **`?` 和 `$var`** 一起算；只认 `?` 会把 b1 湖线那 12 条正确的 `$var` 版误报成点名版。
