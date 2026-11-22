"""把小词清单里每一处的原话和各份输出中对应轮次的行并排打印，供人工判断。

用法：python -I tools/show_small_words.py <试标目录> <small_words.json> name=output.md [name=output.md ...]

每份输出还会打印开头的 PROPOSE 行、全部 UNMAPPED 行和代码块之后的 Notes，
因为“声明写不了”可能出现在这三处。
"""
import json
import os
import re
import sys


def load_output(path):
    raw = open(path, encoding="utf-8").read()
    blocks = list(re.finditer(r"```[a-z]*\n(.*?)```", raw, re.S))
    if blocks:
        big = max(blocks, key=lambda m: len(m.group(1)))
        body, notes = big.group(1), raw[big.end():].strip()
    else:
        body, notes = raw, ""
    by_turn, head = {}, []
    for ln in body.splitlines():
        ln = ln.strip()
        if not ln:
            continue
        m = re.match(r"(E\d+\.T\d+)\s+(.*)", ln)
        if m:
            by_turn.setdefault(m.group(1), []).append(m.group(2))
        else:
            head.append(ln)
    return by_turn, head, notes


def main():
    d, words = sys.argv[1], sys.argv[2]
    outs = [a.split("=", 1) for a in sys.argv[3:]]
    sample = json.load(open(os.path.join(d, "sample.json"), encoding="utf-8"))
    speech = {t["id"]: t.get("speech", "") for e in sample["episodes"] for t in e["turns"]}
    items = json.load(open(words, encoding="utf-8"))["items"]
    loaded = [(n, *load_output(p)) for n, p in outs]
    for n, _, head, notes in loaded:
        print(f"##### {n}: 声明")
        for ln in head:
            if ln.startswith("PROPOSE"):
                print("  " + ln)
        for t, lines in loaded[[x[0] for x in loaded].index(n)][1].items():
            for ln in lines:
                if ln.startswith("UNMAPPED"):
                    print(f"  {t} {ln}")
        print("  NOTES: " + notes.replace("\n", "\n  "))
        print()
    done = set()
    for it in items:
        t = it["turn"]
        print(f"=== {it['id']} {t} | {it['words']} | {it['what']}")
        if t in done:
            print("  （本轮各份输出见上一处）")
            continue
        done.add(t)
        print(f"  原话: {speech.get(t, '')}")
        for n, by_turn, _, _ in loaded:
            print(f"  [{n}]")
            for ln in by_turn.get(t, ["（没有这一轮）"]):
                print(f"    {ln}")


if __name__ == "__main__":
    main()
