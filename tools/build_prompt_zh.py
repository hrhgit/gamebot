"""把中文标注说明和抽样数据拼成一份自足的提示词（中文版语法）。

用法: python -I tools/build_prompt_zh.py <试标目录> <zh_map.json>
实体名换成 names_zh.json 里译定的中文名，并在后面注明原名（动作字段里出现的是原名）。
台词、场景描述、人物设定保持英文原文。
"""
import sys, json, os

d, zmap_path = sys.argv[1], sys.argv[2]
s = json.load(open(os.path.join(d, "sample.json"), encoding="utf-8"))
names = json.load(open(os.path.join(d, "names_zh.json"), encoding="utf-8"))["names"]
types = {v: k for k, v in json.load(open(zmap_path, encoding="utf-8"))["types"].items()}


def zh(eid):
    t, n = eid.split(":", 1)
    return f"{types[t]}:{names[eid]}"


def listed(eid):
    return f"`{zh(eid)}`（原名 {eid.split(':', 1)[1].replace('_', ' ')}）"


out = [open(os.path.join(d, "guide.md"), encoding="utf-8").read().rstrip(), ""]
for e in s["episodes"]:
    out.append(f"### 第 E{e['episode']} 段")
    st = e["setting"]
    out.append(f"地点: {listed(st['id'])}。{st['description']}")
    out.append("角色: " + "、".join(listed(c) for c in e["chars"]))
    for c, p in e["personas"].items():
        out.append(f"- `{zh(c)}` 的人物设定: {p}")
    out.append("物品: " + "、".join(listed(i) for i in e["items"]))
    out.append("")
    out.append("```text")
    for t in e["turns"]:
        out.append(f"{t['id']} 行动者={zh(t['actor'])}")
        out.append(f"  台词: {json.dumps(t['speech'], ensure_ascii=False)}")
        out.append(f"  表情: {t['emote'] or '-'}")
        out.append(f"  动作: {t['action'] or '-'}")
    out.append("```")
    out.append("")
open(os.path.join(d, "prompt.md"), "w", encoding="utf-8").write("\n".join(out))
print("chars:", sum(len(x) + 1 for x in out))
