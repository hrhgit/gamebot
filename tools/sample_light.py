"""从 LIGHT 的 pkl 里按固定种子抽若干段对话，生成试标用的输入和物理动作/表情的标准答案。

用法: python -I tools/sample_light.py <pkl> <输出目录> [段数] [种子]
"""
import sys, os, re, json, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from safe_load import load

ARTICLES = ("a ", "an ", "the ", "some ")

def slug(name):
    n = name.strip().lower()
    for a in ARTICLES:
        if n.startswith(a):
            n = n[len(a):]
            break
    return re.sub(r"[^a-z0-9]+", "_", n).strip("_")

def convert_action(actor, act, chars, items):
    """LIGHT 的动作字符串 -> 本语法文本形式。认不出的返回 None。"""
    def ent(name):
        s = slug(name)
        if s in chars:
            return "char:" + s
        return "item:" + s
    m = re.fullmatch(r"(get|drop|eat|drink|wear|wield|remove) (.+?)(?: from (.+))?", act)
    if m:
        v, x, src = m.groups()
        if v == "get":
            return f"{actor}: take({'target=' + ent(src) + ', ' if src else ''}theme={ent(x)})"
        if v == "drop":
            return f"{actor}: drop(theme={ent(x)})"
        return f"{actor}: {v}(target={ent(x)})"
    m = re.fullmatch(r"give (.+) to (.+)", act)
    if m:
        return f"{actor}: give(target={ent(m.group(2))}, theme={ent(m.group(1))})"
    m = re.fullmatch(r"steal (.+) from (.+)", act)
    if m:
        return f"{actor}: steal(target={ent(m.group(2))}, theme={ent(m.group(1))})"
    m = re.fullmatch(r"put (.+) (?:in|on) (.+)", act)
    if m:
        return f"{actor}: put(target={ent(m.group(2))}, theme={ent(m.group(1))})"
    m = re.fullmatch(r"(hit|hug) (.+)", act)
    if m:
        return f"{actor}: {m.group(1)}(target={ent(m.group(2))})"
    return None

def main():
    pkl, out = sys.argv[1], sys.argv[2]
    k = int(sys.argv[3]) if len(sys.argv) > 3 else 5
    seed = int(sys.argv[4]) if len(sys.argv) > 4 else 20261119
    data = load(pkl)
    idx = sorted(random.Random(seed).sample(range(len(data)), k))
    episodes, gold = [], {}
    for n, i in enumerate(idx, 1):
        e = data[i]
        chars = {}
        for a in e["agents"]:
            chars[slug(a["name"])] = a["name"]
        for lst in e["room_agents"]:
            for c in lst:
                chars.setdefault(slug(c), c)
        items = {}
        for key in ("room_objects", "carrying", "wearing", "wielding"):
            for lst in e[key]:
                for o in lst:
                    items.setdefault(slug(o), o)
        for o in e["all_descriptions"]:
            if slug(o) not in chars:
                items.setdefault(slug(o), o)
        turns = []
        for t in range(len(e["speech"])):
            actor = "char:" + slug(e["character"][t])
            tid = f"E{n}.T{t + 1:02d}"
            turns.append({"id": tid, "actor": actor, "speech": e["speech"][t],
                          "emote": e["emote"][t], "action": e["action"][t]})
            g = []
            if e["emote"][t]:
                g.append(f"{actor}: {e['emote'][t]}()")
            if e["action"][t]:
                g.append(convert_action(actor, e["action"][t], chars, items) or "??? " + e["action"][t])
            gold[tid] = g
        episodes.append({
            "episode": n, "source_index": i,
            "setting": {"id": "loc:" + slug(e["setting"]["name"]), "name": e["setting"]["name"],
                        "description": e["setting"]["description"]},
            "personas": {"char:" + slug(a["name"]): a["persona"] for a in e["agents"]},
            "chars": ["char:" + c for c in chars], "items": ["item:" + o for o in items],
            "turns": turns,
        })
    os.makedirs(out, exist_ok=True)
    json.dump({"source": os.path.basename(pkl), "seed": seed, "episodes": episodes},
              open(os.path.join(out, "sample.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(gold, open(os.path.join(out, "gold_physical.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    nt = sum(len(e["turns"]) for e in episodes)
    print(f"episodes={len(episodes)} turns={nt} source_index={idx}")
    for e in episodes:
        print(f"\n## E{e['episode']} {e['setting']['id']}  chars={e['chars']}  items={e['items']}")
        for t in e["turns"]:
            print(f"{t['id']} {t['actor']} | {t['speech']} | emote={t['emote']} | action={t['action']} | gold={gold[t['id']]}")

main()
