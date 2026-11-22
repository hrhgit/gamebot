# LIGHT 数据

LIGHT 是一个由众包参与者写成的奇幻文字冒险世界（Facebook AI Research，2019）。这里是它的全部内容，原文是英文，每个 `.jsonl` 文件一行一条 JSON。

对话文件很大（`dialogues.jsonl` 约 89 MB），不要整个读进对话里，用脚本按行读、抽样或统计。

## 环境库

| 文件 | 条数 | 每条的内容 |
|---|---|---|
| `categories.json` | 37 | 地点分类的编号和名字（森林、城堡内、教堂内……） |
| `rooms.jsonl` | 661 | 地点：`id`、`category`、`name`、`description`（看到的样子）、`background`（来历和用途）、`neighbor_ids`（指向 `neighbors.jsonl`）、`characters_here` / `objects_here`（写的人明确放在这里的角色和物品）、`characters_possible` / `objects_possible`（写的人认为可能出现在这里的） |
| `neighbors.jsonl` | 1288 | 一条通路：`from_room`、`to`（去往的地方的名字，自由文本，不一定是库里的地点）、`direction`、`connection`（怎么走过去） |
| `characters.jsonl` | 1755 | 角色：`name`、`base_form`（归并后的名字）、`type`（person / creature / object）、`description`（别人眼里的样子）、`personas`（第一人称自述，可能有几份）、所在地点、`carrying` / `wearing` / `wielding`（物品编号） |
| `objects.jsonl` | 3462 | 物品：`name`、`descriptions`、所在地点、`held_by`，以及七个性质 `is_container`、`is_drink`、`is_food`、`is_gettable`、`is_surface`、`is_wearable`、`is_weapon`。性质的值是几个标注人意见的平均，在 0 到 1 之间 |

## 对话

`dialogues.jsonl`（10268 段）和 `dialogues_unseen.jsonl`（756 段，地点和角色不在前一个文件里出现）。每段是两个人在同一个地点各扮一个角色，轮流进行，平均 13 轮。

每段的字段：

- `setting`：地点的 `name`、`category`、`description`、`background`。
- `characters`：两个角色，各有 `name` 和 `persona`（扮演者拿到的自述）。
- `descriptions`：这一段里出现的物品和角色的描述。
- `turns`：每一轮
  - `actor`：谁；`speech`：说的话；`emote`：表情动作（可以没有）；`action`：对世界做的动作（可以没有）。
  - `room_objects`、`room_characters`、`carrying`、`wearing`、`wielding`：这一轮开始时，说话人所在地点和自己身上的状态。
  - `available_actions`：LIGHT 自己的引擎在这一刻允许这个角色做的全部动作。

LIGHT 的引擎只认 11 种动作（get、drop、put、give、steal、wear、remove、eat、drink、hug、hit）和 22 种表情动作（applaud、blush、cry、dance、frown、gasp、grin、groan、growl、laugh、nod、nudge、ponder、pout、scream、shrug、sigh、smile、stare、wave、wink、yawn）。角色说的话是自由文本，说出来的内容对世界没有任何作用，这正是它的局限所在。
