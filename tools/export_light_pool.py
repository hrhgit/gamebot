"""把 LIGHT 的 pkl 导出成生长系统用的原料池：每行一段对话，顺序按固定种子打乱。

以前各轮试标用过的段（trials/**/sample.json 里的 source_index）不进池，保证调度程序取到的都是没见过的原话。
轮次编号由调度程序在取批时再编，这里的 id 只是占位。

用法: python -I -X utf8 tools/export_light_pool.py <pkl> <输出 jsonl> [种子]
"""
import sys, os, re, json, random, glob
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from safe_load import load

ARTICLES = ("a ", "an ", "the ", "some ")

def slug(name):
    n = name.strip().lower()
    for a in ARTICLES:
        if n.startswith(a):
            n = n[len(a):]
            break
    return re.sub(r"[^a-z0-9]+", "_", n).strip("_")

def used_indexes(source):
    used = set()
    for path in glob.glob(os.path.join(HERE, "..", "trials", "**", "sample.json"), recursive=True):
        with open(path, encoding="utf-8") as f:
            sample = json.load(f)
        if sample.get("source") == source:
            used.update(e["source_index"] for e in sample["episodes"])
    return used

def convert(i, e):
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
        turns.append({"id": f"T{t + 1:02d}", "actor": "char:" + slug(e["character"][t]), "speech": e["speech"][t],
                      "emote": e["emote"][t] or None, "action": e["action"][t] or None})
    return {
        "episode": 0, "source_index": i,
        "setting": {"id": "loc:" + slug(e["setting"]["name"]), "name": e["setting"]["name"],
                    "description": e["setting"]["description"]},
        "personas": {"char:" + slug(a["name"]): a["persona"] for a in e["agents"]},
        "chars": ["char:" + c for c in chars if c], "items": ["item:" + o for o in items if o],
        "turns": turns,
    }

def main():
    pkl, out = sys.argv[1], sys.argv[2]
    seed = int(sys.argv[3]) if len(sys.argv) > 3 else 20261120
    data = load(pkl)
    used = used_indexes(os.path.basename(pkl))
    order = [i for i in range(len(data)) if i not in used]
    random.Random(seed).shuffle(order)
    os.makedirs(os.path.dirname(os.path.abspath(out)), exist_ok=True)
    count = turns = 0
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        for i in order:
            episode = convert(i, data[i])
            if not episode["turns"] or len(episode["personas"]) < 2:
                continue
            f.write(json.dumps(episode, ensure_ascii=False) + "\n")
            count += 1
            turns += len(episode["turns"])
    print(f"episodes={count} turns={turns} excluded_used={len(used)} seed={seed}")

main()
