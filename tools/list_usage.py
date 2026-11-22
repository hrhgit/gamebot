"""第十轮：看按清单改过的语法（r3）里，清单项、活动标签、过去/时间这些写法被怎么用，以及两个模型之间是否一致。

用法:
  python -I tools/list_usage.py <组目录> [模型目录名 ...]      默认模型目录是 glm hy4
读 <组目录>/<模型>/parsed.json（free_parse.py 的输出）。
打印: 每个模型的基本计数、新动词和新角色的使用次数；数值角色（档位）的逐回合对照和一致率；do 的活动标签对照。
"""
import collections
import json
import os
import sys

LEVEL = ["health", "hunger", "thirst", "fatigue", "might", "worth", "fear", "mood", "liking", "trust"]
FACT = ["alive", "confined"]
NEWV = ["kill", "heal", "rest", "buy", "sell", "make", "destroy", "cause", "praise", "perceive", "think", "own", "do"]


def walk(a):
    yield a
    for _, v in a["roles"]:
        for x in ([v] if v["kind"] != "list" else v["items"]):
            if x["kind"] == "action":
                yield from walk(x["action"])


def val(v):
    return v.get("id") or v.get("word") or v.get("n") or ("?" if v["kind"] == "open" else v["kind"])


def main():
    d = sys.argv[1]
    models = sys.argv[2:] or ["glm", "hy4"]
    P = {}
    for m in models:
        f = os.path.join(d, m, "parsed.json")
        if os.path.exists(f):
            P[m] = json.load(open(f, encoding="utf-8"))
    lv = {m: collections.defaultdict(list) for m in P}   # 回合 -> [(角色, 档位, 对象)]
    act = {m: collections.defaultdict(list) for m in P}  # 回合 -> [标签]
    for m, p in P.items():
        c = p["counts"]
        verbs, roles, mods = collections.Counter(), collections.Counter(), collections.Counter()
        gap = set(u["turn"] for u in p["unmapped"])
        for t, xs in p["turns"].items():
            for a in xs:
                if a.get("approx"):
                    gap.add(t)
                for x in walk(a):
                    verbs[x["verb"]] += 1
                    r = dict((k, v) for k, v in x["roles"])
                    for k, v in x["roles"]:
                        roles[k] += 1
                        if k == "mod":
                            mods[val(v)] += 1
                        if k in LEVEL + FACT:
                            tg = r.get("target")
                            lv[m][t].append((k, val(v), x["subject"], val(tg) if tg else ("act" if "act" in r else "")))
                        if k == "activity":
                            act[m][t].append(val(v))
        print(f"== {m}: 回合 {c['turns']} 行 {c['action_lines']} 近似行 {c['approx_lines']} 标不了 {c['unmapped_lines']} 空回合 {c['empty_turns']} 语法错误 {c['syntax_errors']} "
              f"括号后角色 {c.get('roles_after_paren')} 语法外 动词/角色/取值 {c.get('outside_verbs')}/{c.get('outside_roles')}/{c.get('outside_values')} 角色不属于该动词 {c.get('roles_not_on_verb')} 带缺口标记的回合 {len(gap)}")
        print("   语法外:", {k: v for k, v in p.get("outside_grammar", {}).items() if v})
        print("   新动词:", {v: verbs[v] for v in NEWV if verbs[v]})
        print("   清单角色:", {r: roles[r] for r in LEVEL + FACT + ["when", "price", "count", "reason", "goal", "kind"] if roles[r]})
        print("   mod:", dict(mods))
    if len(P) == 2:
        a, b = list(P)
        ts = sorted(set(lv[a]) | set(lv[b]))
        both = same_role = same_level = 0
        print(f"\n-- 数值和事实角色逐回合对照（{a} | {b}）")
        for t in ts:
            ra, rb = lv[a].get(t, []), lv[b].get(t, [])
            print(f"   {t}  {a}: {['%s=%s %s>%s' % x for x in ra]}  {b}: {['%s=%s %s>%s' % x for x in rb]}")
            if ra and rb:
                both += 1
                ka, kb = {(x[0], x[2], x[3]): x[1] for x in ra}, {(x[0], x[2], x[3]): x[1] for x in rb}
                common = set(ka) & set(kb)
                if common:
                    same_role += 1
                    if all(ka[k] == kb[k] for k in common):
                        same_level += 1
        print(f"   用到这些角色的回合: {a} {len(lv[a])}, {b} {len(lv[b])}, 两边都用 {both}; 其中同一角色同一主语同一对象 {same_role}; 其中档位也相同 {same_level}")
        ts = sorted(set(act[a]) | set(act[b]))
        print(f"\n-- do 的活动标签对照（{a} | {b}）")
        n_both = n_same = 0
        for t in ts:
            la, lb = act[a].get(t, []), act[b].get(t, [])
            print(f"   {t}  {la} | {lb}")
            if la and lb:
                n_both += 1
                n_same += bool(set(la) & set(lb))
        print(f"   用 do 的回合: {a} {len(act[a])}, {b} {len(act[b])}, 两边都用 {n_both}, 其中有相同标签 {n_same}")


if __name__ == "__main__":
    main()
