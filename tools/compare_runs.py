"""逐轮比较两份标注的检查结果：言语动词是否相同、嵌套层数是否相同、话题用了哪种填充。

用法: python -I tools/compare_runs.py <名字1>=<检查结果1.json> <名字2>=<检查结果2.json>
检查结果由 check_annotations.py --json 生成（需要带 depth 字段的新版）。
"""
import sys, json, re, collections

EMOTES = set("applaud blush cry dance frown gasp grin groan growl laugh nod nudge ponder pout scream shrug sigh smile stare wave wink yawn".split())
PHYSICAL = set("go follow unfollow block unblock escape bring take drop put give steal show use wear wield remove eat drink lock unlock dig hit hug point bow help examine look wait guard".split())


def top_topic_kind(text):
    """顶层 topic 槽位填的是什么：action / fact / char / item / loc / group / none。"""
    i = text.find("(")
    body = text[i + 1:]
    depth = 0
    j = 0
    while j < len(body):
        c = body[j]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
        elif depth == 0 and body.startswith("topic=", j) and (j == 0 or body[j - 1] in ", "):
            v = body[j + 6:]
            if v.startswith("{"):
                return "action"
            m = re.match(r"(fact|char|item|loc|group):", v)
            return m.group(1) if m else "other"
        j += 1
    return "none"


def load(path):
    d = json.load(open(path, encoding="utf-8"))
    turns = {}
    for tid, xs in d["per_turn"].items():
        sp = [x for x in xs if x["kind"] == "action" and x.get("verb")
              and (x["class"] == "speech" if x.get("class") else x["verb"] not in EMOTES and x["verb"] not in PHYSICAL)]
        turns[tid] = {
            "verbs": sorted(x["verb"] for x in sp),
            "depth": max([x.get("depth", 0) for x in sp] or [0]),
            "kinds": [top_topic_kind(x["text"]) for x in sp],
            "unmapped": sum(1 for x in xs if x["kind"] != "action"),
            "texts": [x["text"] for x in sp],
        }
    return turns


def main():
    (n1, p1), (n2, p2) = [a.split("=", 1) for a in sys.argv[1:3]]
    a, b = load(p1), load(p2)
    ids = sorted(set(a) | set(b), key=lambda s: (int(s[1:s.index(".")]), int(s[s.index("T") + 1:])))
    for name, t in ((n1, a), (n2, b)):
        kinds = collections.Counter(k for v in t.values() for k in v["kinds"])
        depths = collections.Counter(v["depth"] for v in t.values())
        n = sum(kinds.values())
        print(f"{name}: 言语行为 {n} 条；顶层话题 " + "  ".join(f"{k}={c} ({c / n:.0%})" for k, c in kinds.most_common()))
        print(f"   每轮最大嵌套层数: " + "  ".join(f"{d}层={c}轮" for d, c in sorted(depths.items())))
    same_verbs = [i for i in ids if a.get(i, {}).get("verbs") == b.get(i, {}).get("verbs")]
    same_depth = [i for i in ids if a.get(i, {}).get("depth") == b.get(i, {}).get("depth")]
    nest_a = {i for i in ids if a.get(i, {}).get("depth", 0) > 0}
    nest_b = {i for i in ids if b.get(i, {}).get("depth", 0) > 0}
    print(f"言语动词完全相同: {len(same_verbs)}/{len(ids)}")
    print(f"最大嵌套层数相同: {len(same_depth)}/{len(ids)}")
    print(f"是否用了嵌套: 都用={len(nest_a & nest_b)}  都没用={len(ids) - len(nest_a | nest_b)}  只有{n1}用={len(nest_a - nest_b)}  只有{n2}用={len(nest_b - nest_a)}")
    print("\n-- 嵌套层数不同的轮 --")
    for i in ids:
        if i not in same_depth:
            print(f"{i}  {n1}={a.get(i, {}).get('depth')}  {n2}={b.get(i, {}).get('depth')}")
            for name, t in ((n1, a), (n2, b)):
                for x in t.get(i, {}).get("texts", []):
                    print(f"    {name}: {x}")


if __name__ == "__main__":
    main()
