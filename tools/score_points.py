"""按“内容点”清单统计一份标注把多少细节写进了结构里。

用法: python -I tools/score_points.py <内容点.json> <名字>=<检查结果.json> [<名字>=<检查结果.json> ...] [--misses 名字]

内容点清单的每一项: {"id", "turn", "cat", "what", "re"}。判定方法是把该轮所有行为行的文本连起来，
用正则搜索；命中即算“写进了结构”。这只说明该轮里出现了对应的结构，不核对它是否挂在正确的述句上。
"scope": "global" 的内容点还会搜索登记行和提议行。
"""
import sys, json, re, collections


def load(path):
    d = json.load(open(path, encoding="utf-8"))
    turns = {tid: "\n".join(x["text"] for x in xs if x["kind"] == "action") for tid, xs in d["per_turn"].items()}
    rep = d.get("report", {})
    extra = []
    for v in rep.get("verbs_registered", []) or []:
        extra.append("NEWVERB " + str(v.get("name", "")) + " " + str(v.get("gloss", "")) + " " + str(v.get("line", "")))
    for k in ("values_registered", "mods_registered"):
        for v in rep.get(k, []) or []:
            extra.append(str(v.get("line", "")))
    extra += ["PROPOSE " + p for p in rep.get("proposals", []) or []]
    return turns, "\n".join(extra)


def main():
    points = json.load(open(sys.argv[1], encoding="utf-8"))["points"]
    runs = [a.split("=", 1) for a in sys.argv[2:] if "=" in a and not a.startswith("--")]
    show = sys.argv[sys.argv.index("--misses") + 1] if "--misses" in sys.argv else None
    data = {n: load(p) for n, p in runs}
    cats = sorted({p["cat"] for p in points})
    hit = {n: {} for n, _ in runs}
    for p in points:
        for n, (turns, extra) in data.items():
            text = turns.get(p["turn"], "")
            if p.get("scope") == "global":
                text += "\n" + extra
            hit[n][p["id"]] = bool(re.search(p["re"], text))
    names = [n for n, _ in runs]
    print("类别\t点数\t" + "\t".join(names))
    for c in cats + ["合计"]:
        ps = [p for p in points if c == "合计" or p["cat"] == c]
        print(f"{c}\t{len(ps)}\t" + "\t".join(str(sum(hit[n][p['id']] for p in ps)) for n in names))
    print("\n-- 逐点 --")
    for p in points:
        print(f"{p['id']}\t{p['turn']}\t{p['cat']}\t" + "\t".join("1" if hit[n][p["id"]] else "." for n in names) + f"\t{p['what']}")
    if show:
        print(f"\n-- {show} 没命中的内容点及该轮标注 --")
        turns, _ = data[show]
        for p in points:
            if not hit[show][p["id"]]:
                print(f"{p['id']} {p['turn']} [{p['cat']}] {p['what']}   /{p['re']}/")
                for ln in turns.get(p["turn"], "").splitlines():
                    print("     " + ln)


if __name__ == "__main__":
    main()
