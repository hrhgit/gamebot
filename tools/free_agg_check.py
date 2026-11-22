"""检查“汇总”步骤的输出，并生成语法文件和第二遍用的词表说明（第七轮）。

用法:
  python -I tools/free_agg_check.py <汇总输出.md> <输出目录> A=<run名>:<parsed.json> B=... [--min-support 2]

检查: 每个标注者实际用到的动词、角色、取值是否都有去向（出现在某个保留项的 from 里，或在 DROPPED 行里）；
from 里有没有不存在的名字；模型写的 support 和按 from 重新数出来的是否一致。
生成（在输出目录）:
  grammar.json   {"verbs": {名: [角色]}, "roles": [...], "values": {角色: [取值]}, "defs": {...}, "support": {...}}
  rename.json    {run名: {"verb": {旧: 新}, "role": {旧: 新}}}   只含一对一改名
  grammar.md     给第二遍标注用的词表（英文）
  agg_report.json 检查结果
support 以按 from 重新数出来的为准；低于 --min-support 的保留项不进 grammar。
"""
import collections
import json
import os
import re
import sys


def main():
    src, outdir = sys.argv[1], sys.argv[2]
    min_sup = int(sys.argv[sys.argv.index("--min-support") + 1]) if "--min-support" in sys.argv else 2
    ann = {}
    for a in sys.argv[3:]:
        if a.startswith("--") or "=" not in a:
            continue
        letter, rest = a.split("=", 1)
        if ":" not in rest:
            continue
        run, path = rest.split(":", 1)
        ann[letter] = (run, json.load(open(path, encoding="utf-8")))
    raw = open(src, encoding="utf-8").read()
    bl = re.findall(r"```[a-z]*\n(.*?)```", raw, re.S)
    body = "\n".join(bl) if bl else raw

    kept = {"VERB": {}, "ROLE": {}, "VALUE": {}}
    dropped = []
    bad_lines = []
    for ln in body.splitlines():
        ln = ln.strip()
        m = re.match(r"^(VERB|ROLE|VALUE)\s+(.*)$", ln)
        if m:
            f = [x.strip() for x in m.group(2).split("|")]
            name = f[0]
            frm = next((x for x in f if x.lower().startswith("from:")), None)
            sup = next((x for x in f if x.lower().startswith("support")), None)
            if frm is None or len(f) < 3:
                bad_lines.append(ln)
                continue
            srcs = [x.strip() for x in frm.split(":", 1)[1].split(",") if x.strip()]
            item = {"def": f[1], "from": srcs, "stated_support": int(re.search(r"\d+", sup).group()) if sup and re.search(r"\d+", sup) else None}
            if m.group(1) == "VERB":
                roles = [] if f[2] in ("-", "") else [x.strip() for x in f[2].split(",") if x.strip()]
                item["roles"] = roles
            elif m.group(1) == "ROLE":
                item["kind"] = f[2]
            kept[m.group(1)][name] = item
            continue
        m = re.match(r"^DROPPED\s+(VERB|ROLE|VALUE)\s+(.*)$", ln)
        if m:
            f = [x.strip() for x in m.group(2).split("|")]
            near = next((x.split("=", 1)[1].strip() for x in f[1:] if x.lower().startswith("nearest")), None)
            dropped.append({"kind": m.group(1), "item": f[0], "nearest": near, "reason": f[-1] if len(f) > 2 else ""})

    used = {"VERB": set(), "ROLE": set(), "VALUE": set()}
    for letter, (run, d) in ann.items():
        used["VERB"] |= {f"{letter}.{x}" for x in d["verbs"]}
        used["ROLE"] |= {f"{letter}.{x}" for x in d["roles"]}
        used["VALUE"] |= {f"{letter}.{x}" for x in d["values"]}

    report = {"bad_lines": bad_lines, "counts": {}, "problems": {}}
    grammar = {"verbs": {}, "roles": [], "values": {}, "defs": {"verbs": {}, "roles": {}, "values": {}}, "support": {"verbs": {}, "roles": {}, "values": {}}}
    rename = {run: {"verb": {}, "role": {}} for run, _ in ann.values()}
    key = {"VERB": "verbs", "ROLE": "roles", "VALUE": "values"}
    # 动词和取值可以互相引用（一份写成单独的动词，另一份写成“通用动词 + 取值”），所以这两类的来源合在一起认；
    # 取值的名字带等号，不会和动词重名。角色只认角色。
    cross = {"VERB": used["VERB"] | used["VALUE"], "ROLE": used["ROLE"], "VALUE": used["VERB"] | used["VALUE"]}
    kept_from = {k: {s for it in kept[k].values() for s in it["from"]} for k in kept}
    elsewhere = {"VERB": kept_from["VALUE"], "ROLE": set(), "VALUE": kept_from["VERB"]}
    for kind in ("VERB", "ROLE", "VALUE"):
        seen = collections.Counter()
        unknown, mismatch, low = [], [], []
        for name, it in kept[kind].items():
            letters = set()
            for s in it["from"]:
                seen[s] += 1
                if s not in cross[kind]:
                    unknown.append(f"{name} <- {s}")
                else:
                    letters.add(s.split(".", 1)[0])
            it["support"] = len(letters)
            if it["stated_support"] is not None and it["stated_support"] != it["support"]:
                mismatch.append(f"{name}: 写的是 {it['stated_support']}，按 from 数是 {it['support']}")
            if it["support"] < min_sup:
                low.append(name)
        d_items = collections.Counter(x["item"] for x in dropped if x["kind"] == kind)
        accounted = set(seen) | set(d_items) | elsewhere[kind]
        missing = sorted(used[kind] - accounted)
        cross_refs = sorted(s for s in seen if s not in used[kind] and s in cross[kind])
        both = sorted(set(seen) & set(d_items))
        multi = sorted(s for s, n in seen.items() if n > 1 and s in used[kind])
        d_unknown = sorted(set(d_items) - used[kind])
        report["problems"][kind] = {"from_unknown": unknown, "support_mismatch": mismatch, "kept_below_min_support": low,
                                    "no_destination": missing, "kept_and_dropped": both, "in_several_groups": multi,
                                    "dropped_unknown": d_unknown, "from_other_kind": cross_refs}
        sup_dist = collections.Counter(it["support"] for it in kept[kind].values())
        report["counts"][kind] = {"source_items": len(used[kind]), "kept_groups": len(kept[kind]),
                                  "kept_by_support": {str(k): sup_dist[k] for k in sorted(sup_dist, reverse=True)},
                                  "dropped_items": len(d_items), "dropped_with_nearest": sum(1 for x in dropped if x["kind"] == kind and x["nearest"] and x["nearest"].upper() != "NONE"),
                                  "no_destination": len(missing), "from_unknown": len(unknown)}
        for name, it in kept[kind].items():
            if it["support"] < min_sup:
                continue
            g = key[kind]
            grammar["defs"][g][name] = it["def"]
            grammar["support"][g][name] = it["support"]
            if kind == "VERB":
                grammar["verbs"][name] = it["roles"]
            elif kind == "ROLE":
                grammar["roles"].append(name)
            else:
                r, _, v = name.partition("=")
                grammar["values"].setdefault(r, []).append(v)
            if kind in ("VERB", "ROLE"):
                for s in it["from"]:
                    if s in used[kind]:
                        letter, old = s.split(".", 1)
                        rename[ann[letter][0]]["verb" if kind == "VERB" else "role"][old] = name
    roles_undefined = sorted({r for rs in grammar["verbs"].values() for r in rs} - set(grammar["roles"]))
    report["problems"]["verb_roles_not_in_role_list"] = roles_undefined
    report["grammar_size"] = {"verbs": len(grammar["verbs"]), "roles": len(grammar["roles"]),
                              "values": sum(len(v) for v in grammar["values"].values())}

    os.makedirs(outdir, exist_ok=True)
    json.dump(grammar, open(os.path.join(outdir, "grammar.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(rename, open(os.path.join(outdir, "rename.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump({"report": report, "dropped": dropped}, open(os.path.join(outdir, "agg_report.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    md = ["### Verbs", "", "| verb | meaning | roles it takes |", "|---|---|---|"]
    for v, rs in grammar["verbs"].items():
        md.append(f"| `{v}` | {grammar['defs']['verbs'][v]} | {', '.join('`' + r + '`' for r in rs) or '-'} |")
    md += ["", "### Roles", "", "| role | meaning | value |", "|---|---|---|"]
    for r in grammar["roles"]:
        md.append(f"| `{r}` | {grammar['defs']['roles'][r]} | {kept['ROLE'][r].get('kind', '-')} |")
    md += ["", "### Plain-word values", "", "For the roles below, use only the listed words. Roles not listed here take entity ids, numbers, quoted strings or actions in braces, as their meaning says.", ""]
    for r, vs in grammar["values"].items():
        md.append(f"- `{r}`: " + "; ".join(f"`{v}` ({grammar['defs']['values'][r + '=' + v]})" for v in vs))
    open(os.path.join(outdir, "grammar.md"), "w", encoding="utf-8").write("\n".join(md) + "\n")
    print(json.dumps(report["counts"], ensure_ascii=False))
    print("grammar_size", report["grammar_size"])
    for kind, p in report["problems"].items():
        if isinstance(p, dict):
            print(kind, {k: len(v) for k, v in p.items()})
        else:
            print(kind, p)


if __name__ == "__main__":
    main()
