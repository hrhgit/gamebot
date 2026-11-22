"""把两份标注并排成一张匿名对照表，供人工打分；之后用打分文件还原出各自的得分。

生成对照表: python -I tools/blind_sheet.py make <试标目录> <名字1>=<检查结果1.json> <名字2>=<检查结果2.json>
  输出 blind_sheet.md（标注方显示为 X、Y）和 blind_key.json（X、Y 对应谁，打完分再看）。
统计得分:   python -I tools/blind_sheet.py score <试标目录>
  读取 blind_scores.tsv（每行: 轮次<TAB>X 的分<TAB>Y 的分<TAB>备注）和 blind_key.json。
"""
import sys, os, json, random, collections


def make(d, pairs):
    sample = json.load(open(os.path.join(d, "sample.json"), encoding="utf-8"))
    names = [p.split("=", 1)[0] for p in pairs]
    data = {p.split("=", 1)[0]: json.load(open(p.split("=", 1)[1], encoding="utf-8")) for p in pairs}
    random.SystemRandom().shuffle(names)
    key = {"X": names[0], "Y": names[1]}
    json.dump(key, open(os.path.join(d, "blind_key.json"), "w", encoding="utf-8"))
    out = []
    for e in sample["episodes"]:
        out.append(f"## E{e['episode']}")
        for t in e["turns"]:
            out.append(f"\n**{t['id']}** `{t['actor']}` — {t['speech']}  (emote={t['emote'] or '-'}, action={t['action'] or '-'})")
            for label in ("X", "Y"):
                for x in data[key[label]]["per_turn"].get(t["id"], []):
                    if x["kind"] == "action" and x["verb"] is not None and x.get("class", "speech" if x["verb"] in SPEECH else "other") != "speech":
                        continue  # 物理动作和表情由脚本判，不进人工表
                    flag = "  ⚠" + ",".join(x["errors"]) if x.get("errors") else ""
                    out.append(f"- {label}: `{x['text']}`{flag}")
    open(os.path.join(d, "blind_sheet.md"), "w", encoding="utf-8").write("\n".join(out) + "\n")
    print("written blind_sheet.md; key hidden in blind_key.json")


SPEECH = {"tell", "accuse", "deny", "ask", "request", "promise", "threaten", "greet", "thank",
          "apologize", "praise", "insult", "accept", "refuse", "stall"}


def score(d):
    key = json.load(open(os.path.join(d, "blind_key.json"), encoding="utf-8"))
    tot = collections.defaultdict(list)
    for ln in open(os.path.join(d, "blind_scores.tsv"), encoding="utf-8"):
        parts = ln.rstrip("\n").split("\t")
        if len(parts) < 3 or not parts[0].startswith("E"):
            continue
        tot[key["X"]].append((parts[0], int(parts[1])))
        tot[key["Y"]].append((parts[0], int(parts[2])))
    for name, rows in tot.items():
        c = collections.Counter(s for _, s in rows)
        n = len(rows)
        print(f"{name}: turns={n} mean={sum(s for _, s in rows) / n:.2f}/2  "
              f"2分={c[2]} ({c[2] / n:.0%})  1分={c[1]} ({c[1] / n:.0%})  0分={c[0]} ({c[0] / n:.0%})")
        by_ep = collections.defaultdict(list)
        for t, s in rows:
            by_ep[t.split(".")[0]].append(s)
        print("   按段: " + "  ".join(f"{e}={sum(v) / len(v):.2f}" for e, v in sorted(by_ep.items())))
    print("key:", key)


if __name__ == "__main__":
    if sys.argv[1] == "make":
        make(sys.argv[2], sys.argv[3:])
    else:
        score(sys.argv[2])
