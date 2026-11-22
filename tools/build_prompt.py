"""把标注说明和抽样数据拼成一份自足的提示词。用法: python -I tools/build_prompt.py <试标目录>"""
import sys, json, os
d = sys.argv[1]
s = json.load(open(os.path.join(d, "sample.json"), encoding="utf-8"))
out = [open(os.path.join(d, "guide.md"), encoding="utf-8").read().rstrip(), ""]
for e in s["episodes"]:
    out.append(f"### Episode E{e['episode']}")
    out.append(f"Location: `{e['setting']['id']}` — {e['setting']['name']}. {e['setting']['description']}")
    out.append("Characters: " + ", ".join(f"`{c}`" for c in e["chars"]))
    for c, p in e["personas"].items():
        out.append(f"- `{c}` persona: {p}")
    out.append("Items: " + ", ".join(f"`{i}`" for i in e["items"]))
    out.append("")
    out.append("```text")
    for t in e["turns"]:
        out.append(f"{t['id']} actor={t['actor']}")
        out.append(f"  speech: {json.dumps(t['speech'], ensure_ascii=False)}")
        out.append(f"  emote: {t['emote'] or '-'}")
        out.append(f"  action: {t['action'] or '-'}")
    out.append("```")
    out.append("")
open(os.path.join(d, "prompt.md"), "w", encoding="utf-8").write("\n".join(out))
print("chars:", sum(len(x) + 1 for x in out))
