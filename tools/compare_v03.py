"""逐轮比较两份 v0.3 标注的检查结果。

用法: python -I tools/compare_v03.py <名字1>=<检查结果1.json> <名字2>=<检查结果2.json>
检查结果由 check_v03.py --json 生成。
"""
import sys, json, re, collections


def load(path):
    d = json.load(open(path, encoding="utf-8"))
    turns = {}
    for tid, xs in d["per_turn"].items():
        sp = [x for x in xs if x["kind"] == "action" and x.get("class") == "speech"]
        turns[tid] = {"verbs": sorted(x["verb"] for x in sp),
                      "lines": sorted(re.sub(r"\s+", "", x["text"]) for x in sp),
                      "depth": max([x.get("depth") or 0 for x in sp] or [0]),
                      "texts": [x["text"] for x in sp]}
    return turns


def main():
    (n1, p1), (n2, p2) = [a.split("=", 1) for a in sys.argv[1:3]]
    a, b = load(p1), load(p2)
    ids = sorted(set(a) | set(b), key=lambda s: (int(s[1:s.index(".")]), int(s[s.index("T") + 1:])))
    empty = {"verbs": [], "lines": [], "depth": 0, "texts": []}
    for name, t in ((n1, a), (n2, b)):
        n = collections.Counter(len(v["verbs"]) for v in t.values())
        print(f"{name}: 每轮言语行为条数 " + "  ".join(f"{k}条={c}轮" for k, c in sorted(n.items())))
    same_verbs = [i for i in ids if a.get(i, empty)["verbs"] == b.get(i, empty)["verbs"]]
    same_count = [i for i in ids if len(a.get(i, empty)["verbs"]) == len(b.get(i, empty)["verbs"])]
    same_lines = [i for i in ids if a.get(i, empty)["lines"] == b.get(i, empty)["lines"]]
    same_depth = [i for i in ids if a.get(i, empty)["depth"] == b.get(i, empty)["depth"]]
    la = collections.Counter(x for v in a.values() for x in v["lines"])
    lb = collections.Counter(x for v in b.values() for x in v["lines"])
    shared = sum((la & lb).values())
    print(f"言语行为条数相同: {len(same_count)}/{len(ids)}")
    print(f"言语动词完全相同: {len(same_verbs)}/{len(ids)}")
    print(f"言语行为整行完全相同的轮: {len(same_lines)}/{len(ids)}")
    print(f"最大嵌套层数相同: {len(same_depth)}/{len(ids)}")
    print(f"整行完全相同的言语行为: {shared} 条（{n1} 共 {sum(la.values())} 条，{n2} 共 {sum(lb.values())} 条）")
    if "--show" in sys.argv:
        for i in ids:
            print(f"\n{i}")
            for name, t in ((n1, a), (n2, b)):
                for x in t.get(i, empty)["texts"]:
                    print(f"  {name}: {x}")


if __name__ == "__main__":
    main()
