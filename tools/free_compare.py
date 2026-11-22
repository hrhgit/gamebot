"""比较两份标注在每一轮上是否一致（第七轮）。

用法:
  python -I tools/free_compare.py name1=<a> name2=<b> [--map <改名表.json>] [--show]

<a>/<b> 是 free_parse.py 的结果 json；以 .md 结尾时按 v0.3 的写法读（只取每行最外层的动词，用于给出同一把尺子下的基线）。
--map: {"run名": {"verb": {旧: 新}, "role": {旧: 新}}}，比较前先把各自的名字换成统一的名字（只换最外层动词）。
输出（共 N 轮）:
  动词序列相同: 每轮最外层动词按顺序完全相同
  动词集合相同: 不计顺序和重复
  整轮完全相同: 每行的主语、动词、所有角色和值都相同（仅两边都是 json 时）
  相同的行: 两份里完全相同的动作行条数
"""
import collections
import json
import re
import sys

V03 = re.compile(r"^(E\d+\.T\d+)\s+\S+?:\s+((?:[a-z]+\s+)*)([a-z_]+|\?)\(")


def load(path, rename=None):
    rename = rename or {}
    turns = collections.OrderedDict()
    if path.endswith(".md"):
        raw = open(path, encoding="utf-8").read()
        bl = re.findall(r"```[a-z]*\n(.*?)```", raw, re.S)
        body = max(bl, key=len) if bl else raw
        for ln in body.splitlines():
            ln = ln.strip()
            tm = re.match(r"^(E\d+\.T\d+)\s", ln)
            if not tm:
                continue
            turns.setdefault(tm.group(1), {"verbs": [], "lines": None})
            m = V03.match(ln)
            if m:
                turns[tm.group(1)]["verbs"].append(m.group(3))
        return turns
    d = json.load(open(path, encoding="utf-8"))
    vr = rename.get("verb", {})
    for tid, acts in d["turns"].items():
        turns[tid] = {"verbs": [vr.get(a["verb"], a["verb"]) for a in acts], "lines": [a["canon"] for a in acts]}
    for e in d.get("errors", []):
        # 语法错误的行也占一个位置，避免“少一行”被算成一致
        turns.setdefault(e["turn"], {"verbs": [], "lines": []})
        turns[e["turn"]]["verbs"].append("<error>")
        if turns[e["turn"]]["lines"] is not None:
            turns[e["turn"]]["lines"].append("<error>" + e["line"])
    return turns


def main():
    args = [a for a in sys.argv[1:] if "=" in a and not a.startswith("--")]
    (n1, p1), (n2, p2) = [a.split("=", 1) for a in args[:2]]
    mp = {}
    if "--map" in sys.argv:
        mp = json.load(open(sys.argv[sys.argv.index("--map") + 1], encoding="utf-8"))
    a, b = load(p1, mp.get(n1)), load(p2, mp.get(n2))
    ids = sorted(set(a) | set(b), key=lambda s: (int(s[1:s.index(".")]), int(s[s.index("T") + 1:])))
    E = {"verbs": [], "lines": []}
    seq = [i for i in ids if a.get(i, E)["verbs"] == b.get(i, E)["verbs"]]
    st = [i for i in ids if set(a.get(i, E)["verbs"]) == set(b.get(i, E)["verbs"])]
    out = {"turns": len(ids), "same_verb_sequence": len(seq), "same_verb_set": len(st)}
    if all(t["lines"] is not None for t in list(a.values()) + list(b.values())):
        full = [i for i in ids if sorted(a.get(i, E)["lines"]) == sorted(b.get(i, E)["lines"])]
        la = collections.Counter(x for t in a.values() for x in t["lines"])
        lb = collections.Counter(x for t in b.values() for x in t["lines"])
        out.update(same_whole_turn=len(full), same_lines=sum((la & lb).values()), lines_a=sum(la.values()), lines_b=sum(lb.values()))
    print(f"{n1} vs {n2}: " + json.dumps(out, ensure_ascii=False))
    if "--show" in sys.argv:
        for i in ids:
            if i not in seq:
                print(f"  {i}  {n1}: {a.get(i, E)['verbs']}   {n2}: {b.get(i, E)['verbs']}")


if __name__ == "__main__":
    main()
