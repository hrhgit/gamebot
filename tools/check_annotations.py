"""检查一份标注输出的格式，并与物理动作/表情的标准答案对照。

用法: python -I tools/check_annotations.py <试标目录> <标注文本文件> [--json 输出路径] [--verbs 追加动词声明.json]

--verbs 指向一份 JSON：{动词: {"class": 类, "parent": 上级, "signature": "verb(slot?=type|type, ...)"}}。
标注输出里的 NEWVERB 行（标注方当场登记的动词）也会被解析并加入词表。

按语法 v0.2 检查：嵌套行为不限层数；凡接受 char 的槽位同样接受 group。

只做机器能判的部分：每行能否按行为语法解析、动词与槽位是否符合声明、
表情和游戏动作是否转换正确。言语部分标得对不对要人看。
"""
import sys, os, re, json, collections

EMOTES = ("applaud blush cry dance frown gasp grin groan growl laugh nod nudge ponder pout "
          "scream shrug sigh smile stare wave wink yawn").split()
ENT = ("char", "item", "loc", "group")
TOPIC_ANY = ("fact", "action", "char", "item", "loc")
SP_T = {"target": (True, ("char", "group"))}

def sp(**slots):
    d = dict(SP_T)
    d.update(slots)
    return d

# 动词 -> {槽位: (是否必填, 接受的类型)}
VERBS = {
    "go": {"target": (True, ("loc",))},
    "follow": {"target": (True, ("char",))}, "unfollow": {},
    "block": {"target": (True, ("char",))}, "unblock": {"target": (True, ("char",))},
    "take": {"target": (False, ("item", "char")), "theme": (True, ("item",))},
    "drop": {"theme": (True, ("item",))},
    "put": {"target": (True, ("item",)), "theme": (True, ("item",))},
    "give": {"target": (True, ("char",)), "theme": (True, ("item",))},
    "steal": {"target": (True, ("char",)), "theme": (True, ("item",))},
    "show": {"target": (True, ("char",)), "theme": (True, ("item",))},
    "use": {"target": (False, ("item", "char")), "means": (True, ("item",))},
    "wear": {"target": (True, ("item",))}, "wield": {"target": (True, ("item",))},
    "remove": {"target": (True, ("item",))},
    "eat": {"target": (True, ("item",))}, "drink": {"target": (True, ("item",))},
    "lock": {"target": (True, ("item",)), "means": (False, ("item",))},
    "unlock": {"target": (True, ("item",)), "means": (False, ("item",))},
    "hit": {"target": (True, ("char",)), "means": (False, ("item",))},
    "hug": {"target": (True, ("char",))},
    "point": {"target": (True, ("char", "item", "loc"))},
    "tell": sp(topic=(True, TOPIC_ANY)),
    "accuse": sp(topic=(True, ("action", "fact"))),
    "deny": sp(topic=(True, ("fact", "action"))),
    "ask": sp(topic=(True, TOPIC_ANY)),
    "request": sp(means=(False, ("item", "fact", "action")), topic=(True, ("action",))),
    "promise": sp(topic=(True, ("action",))),
    "threaten": sp(topic=(False, ("action",))),
    "greet": sp(),
    "thank": sp(topic=(False, ("fact", "action", "item"))),
    "apologize": sp(topic=(False, ("fact", "action"))),
    "praise": sp(topic=(False, TOPIC_ANY)),
    "insult": sp(topic=(False, ("fact", "action", "char", "item"))),
    "accept": sp(topic=(False, ("action", "fact"))),
    "refuse": sp(topic=(False, ("action", "fact"))),
    "stall": sp(topic=(False, ("action", "fact"))),
    "examine": {"target": (True, ("char", "item"))}, "look": {}, "wait": {},
}
for e in EMOTES:
    VERBS[e] = {"target": (False, ("char",))}


def widen(types):
    """凡接受角色的槽位同样接受群体。"""
    types = tuple(types)
    return types + (("group",) if "char" in types and "group" not in types else ())


for _v in VERBS:
    VERBS[_v] = {k: (req, widen(t)) for k, (req, t) in VERBS[_v].items()}
SPEECH = {"tell", "accuse", "deny", "ask", "request", "promise", "threaten", "greet", "thank",
          "apologize", "praise", "insult", "accept", "refuse", "stall"}
CLASSES = ("move", "handle", "body", "speech", "emote", "perceive")
CLASS = {}
for _c, _vs in (("move", "go follow unfollow block unblock"),
                ("handle", "take drop put give steal show use wear wield remove eat drink lock unlock"),
                ("body", "hit hug point"), ("perceive", "examine look wait")):
    for _v in _vs.split():
        CLASS[_v] = _c
for _v in SPEECH:
    CLASS[_v] = "speech"
for _v in EMOTES:
    CLASS[_v] = "emote"
ORIGIN = {v: "core" for v in VERBS}  # core=第一版 62 个；added=说明里追加的；registered=标注方当场登记的
# 嵌套行为（话题槽）施事者的约束：动词 -> 必须是说话人还是对象
ACTOR_IS = {"request": "target", "promise": "speaker", "offer": "speaker", "forbid": "target", "help": "target"}
NEED_ONE_OF = {"offer": ("theme", "topic")}
SLOT_TYPES = ("char", "item", "loc", "group", "fact", "action")


def parse_signature(sig, errs):
    """'verb(slot?=a|b, slot=c)' -> (verb, {slot: (必填, 类型)})"""
    m = re.fullmatch(r"\s*([a-z_]+)\((.*)\)\s*", sig)
    if not m:
        errs.append("bad_signature")
        return None, {}
    slots = {}
    for part in [x.strip() for x in m.group(2).split(",") if x.strip()]:
        pm = re.fullmatch(r"(target|theme|means|topic)\s*(\?)?\s*=\s*([a-z|\s]+)", part)
        if not pm:
            errs.append("bad_signature_slot")
            continue
        types = tuple(t.strip() for t in pm.group(3).split("|"))
        if any(t not in SLOT_TYPES for t in types):
            errs.append("bad_signature_type")
        slots[pm.group(1)] = (pm.group(2) is None, types)
    return m.group(1), slots


def add_verb(name, cls, parent, sig, origin):
    """登记一个动词；返回问题列表（空表示登记成功）。"""
    errs = []
    if not re.fullmatch(r"[a-z][a-z_]*", name or ""):
        errs.append("bad_name")
    if cls not in CLASSES:
        errs.append("bad_class")
    if parent not in ("-", "") and parent not in VERBS and parent not in CLASSES:
        errs.append("unknown_parent")
    sname, slots = parse_signature(sig, errs)
    if sname is not None and sname != name:
        errs.append("signature_name_differs")
    if cls == "speech" and "target" not in slots:
        errs.append("speech_verb_without_target")
    if name in VERBS:
        errs.append("already_listed")
    if not errs:
        VERBS[name] = {k: (req, widen(t)) for k, (req, t) in slots.items()}
        CLASS[name] = cls
        ORIGIN[name] = origin
    return errs
TONES = {"polite", "warm", "blunt", "hostile", "mocking"}
VIS = {"discreet", "loud"}
ORDER = ["target", "theme", "means", "topic", "manner"]
ID_RE = re.compile(r"(char|item|loc|group|fact):[a-z0-9_]+$")


def split_top(s):
    parts, depth, cur = [], 0, ""
    for ch in s:
        if ch in "({":
            depth += 1
        elif ch in ")}":
            depth -= 1
        if ch == "," and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += ch
    if cur.strip():
        parts.append(cur.strip())
    return parts


def parse_action(text, errs, level=0):
    """返回 {actor, verb, neg, slots, depth}；解析不了返回 None。问题追加到 errs（类别字符串）。

    level 是这条行为自己所在的层（顶层为 0）；返回值里的 depth 是它下面还嵌了几层。"""
    m = re.fullmatch(r"\s*((?:char|group):[a-z0-9_]+|\*)\s*:\s*(not\s+)?([a-z_]+)\((.*)\)\s*", text, re.S)
    if not m:
        errs.append("syntax")
        return None
    actor, neg, verb, body = m.groups()
    if neg and level == 0:
        errs.append("not_at_top_level")
    if verb not in VERBS:
        errs.append("unknown_verb:" + verb)
    USED.append((verb, level))
    decl = VERBS.get(verb)
    slots, seen, below = {}, [], 0
    for part in split_top(body):
        if "=" not in part:
            errs.append("syntax")
            continue
        k, v = part.split("=", 1)
        k, v = k.strip(), v.strip()
        seen.append(k)
        if k not in ORDER:
            errs.append("unknown_slot:" + k)
            continue
        if k == "manner":
            axes = {}
            for piece in v.split("+"):
                ax, _, val = piece.partition(":")
                if ax in axes:
                    errs.append("manner_axis_twice")
                axes[ax] = val
                if ax == "tone":
                    if val == "neutral":
                        errs.append("default_written")
                    elif val not in TONES:
                        errs.append("bad_manner_value")
                    if verb in VERBS and CLASS.get(verb) != "speech":
                        errs.append("manner_not_allowed")
                elif ax == "visibility":
                    if val == "open":
                        errs.append("default_written")
                    elif val not in VIS:
                        errs.append("bad_manner_value")
                    if CLASS.get(verb) in ("emote", "perceive"):
                        errs.append("manner_not_allowed")
                else:
                    errs.append("bad_manner_axis")
            slots[k] = ("manner", v)
            continue
        if v.startswith("{"):
            if not v.endswith("}"):
                errs.append("syntax")
                continue
            inner = parse_action(v[1:-1], errs, level + 1)
            below = max(below, 1 + (inner["depth"] if inner else 0))
            slots[k] = ("action", inner)
            ftype = "action"
        elif ID_RE.fullmatch(v):
            ftype = v.split(":")[0]
            slots[k] = (ftype, v)
        else:
            errs.append("bad_filler")
            continue
        if decl is not None:
            if k not in decl:
                errs.append(f"slot_not_declared:{verb}.{k}")
            elif ftype not in decl[k][1]:
                errs.append(f"type_not_accepted:{verb}.{k}={ftype}")
    if decl is not None:
        for k, (req, _) in decl.items():
            if req and k not in slots:
                errs.append(f"missing_required:{verb}.{k}")
    idx = [ORDER.index(k) for k in seen if k in ORDER]
    if idx != sorted(idx):
        errs.append("slot_order")
    if len(set(seen)) != len(seen):
        errs.append("slot_twice")
    # 嵌套行为施事者的约束
    t = slots.get("topic")
    if t and t[0] == "action" and t[1] and verb in ACTOR_IS:
        who = ACTOR_IS[verb]
        want = actor if who == "speaker" else slots.get("target", (None, None))[1]
        if t[1]["actor"] != want:
            errs.append(f"{verb}_topic_actor_not_{who}")
    if verb in NEED_ONE_OF and not any(k in slots for k in NEED_ONE_OF[verb]):
        errs.append(f"{verb}_needs_one_of_" + "_".join(NEED_ONE_OF[verb]))
    return {"actor": actor, "verb": verb, "neg": bool(neg), "slots": slots, "depth": below}


USED = []  # 每解析一条行为，记下用到的动词（含嵌套层）


def norm(s):
    return re.sub(r"\s+", "", s)


def main():
    d, path = sys.argv[1], sys.argv[2]
    sample = json.load(open(os.path.join(d, "sample.json"), encoding="utf-8"))
    gold = json.load(open(os.path.join(d, "gold_physical.json"), encoding="utf-8"))
    known, actor_of = {}, {}
    for e in sample["episodes"]:
        ids = set(e["chars"]) | set(e["items"]) | {e["setting"]["id"]}
        for t in e["turns"]:
            known[t["id"]] = ids
            actor_of[t["id"]] = t["actor"]
    if "--verbs" in sys.argv:
        for name, v in json.load(open(sys.argv[sys.argv.index("--verbs") + 1], encoding="utf-8")).items():
            e = add_verb(name, v["class"], v.get("parent", "-"), v["signature"], "added")
            assert not e, (name, e)
    raw = open(path, encoding="utf-8").read()
    blocks = re.findall(r"```[a-z]*\n(.*?)```", raw, re.S)
    body = max(blocks, key=len) if blocks else raw
    # 先收集标注方当场登记的动词
    registered = []
    for ln in body.splitlines():
        m = re.match(r"\s*(?:E\d+\.T\d+\s+)?NEWVERB\s+(.*)", ln)
        if not m:
            continue
        pm = re.fullmatch(r"(\S+)\s*\|\s*(\S+)\s*\|\s*(\S+)\s*\|\s*([a-z_]+\(.*?\))\s*\|\s*(.*)", m.group(1).strip())
        if not pm:
            registered.append({"line": ln.strip(), "errors": ["bad_newverb_line"]})
            continue
        name, cls, parent, sig, gloss = pm.groups()
        registered.append({"name": name, "class": cls, "parent": parent, "signature": sig, "gloss": gloss,
                           "errors": add_verb(name, cls, parent, sig, "registered")})
    verb_use = collections.Counter()
    per_turn = collections.defaultdict(list)
    stats = collections.Counter()
    err_count = collections.Counter()
    bad_lines = []
    for ln in body.splitlines():
        ln = ln.strip()
        if not ln or re.match(r"(?:E\d+\.T\d+\s+)?NEWVERB\b", ln):
            continue
        m = re.match(r"(E\d+\.T\d+)\s+(.*)", ln)
        if not m or m.group(1) not in known:
            stats["lines_without_turn_id"] += 1
            bad_lines.append(ln)
            continue
        tid, rest = m.groups()
        # 说明里的写法是 "<轮次> UNMAPPED ..."；有的标注方会在前面多写一个施事者，照样识别，但单独计数
        um = re.match(r"(?:(?:char|group):[a-z0-9_]+:\s+)?(UNMAPPED\b.*)", rest)
        if um:
            if not rest.startswith("UNMAPPED"):
                stats["unmapped_with_actor_prefix"] += 1
            rest = um.group(1)
            stats["unmapped"] += 1
            sm = re.search(r"suggest=([A-Za-z_/\-]+)", rest)
            per_turn[tid].append({"kind": "unmapped", "suggest": sm.group(1) if sm else None, "text": rest})
            continue
        errs = []
        USED.clear()
        a = parse_action(rest, errs)
        for v, _level in USED:
            verb_use[v] += 1
        if a and a["actor"] != actor_of[tid]:
            errs.append("actor_is_not_turn_speaker")
        # 新造的实体 id（不在本段列表里，事实除外）
        coined = [x for x in re.findall(r"(?:char|item|loc|group):[a-z0-9_]+", rest) if x not in known[tid]]
        stats["actions"] += 1
        stats["coined_entity_ids"] += len(set(coined))
        if errs:
            stats["actions_with_errors"] += 1
            for x in set(errs):
                err_count[x.split(":")[0]] += 1
            bad_lines.append(f"{ln}   <-- {sorted(set(errs))}")
        per_turn[tid].append({"kind": "action", "text": rest, "verb": a["verb"] if a else None,
                              "class": CLASS.get(a["verb"]) if a else None,
                              "depth": a["depth"] if a else None,
                              "errors": sorted(set(errs)), "coined": sorted(set(coined))})
    # 覆盖
    missing_turns = [t for t in known if t not in per_turn]
    # 物理动作与表情：召回与多余
    g_total = g_hit = extra = 0
    misses = []
    for tid, gl in gold.items():
        got = [norm(x["text"]) for x in per_turn.get(tid, []) if x["kind"] == "action"]
        for g in gl:
            g_total += 1
            if norm(g) in got:
                g_hit += 1
            else:
                misses.append(f"{tid} want {g}")
        gs = {norm(g) for g in gl}
        for x in per_turn.get(tid, []):
            if x["kind"] == "action" and x["verb"] and CLASS.get(x["verb"]) != "speech" and norm(x["text"]) not in gs:
                extra += 1
                misses.append(f"{tid} extra {x['text']}")
    speech_verbs = {tid: [x["verb"] for x in v if x["kind"] == "action" and CLASS.get(x["verb"]) == "speech"]
                    for tid, v in per_turn.items()}
    n_speech = sum(len(v) for v in speech_verbs.values())
    report = {
        "file": os.path.basename(path),
        "turns": len(known), "turns_missing": missing_turns,
        "actions": stats["actions"], "speech_actions": n_speech, "unmapped": stats["unmapped"],
        "actions_with_format_errors": stats["actions_with_errors"],
        "format_valid_rate": round(1 - stats["actions_with_errors"] / max(1, stats["actions"]), 3),
        "error_kinds": dict(err_count.most_common()),
        "lines_without_turn_id": stats["lines_without_turn_id"],
        "coined_entity_ids": stats["coined_entity_ids"],
        "physical_gold": g_total, "physical_hit": g_hit, "physical_extra": extra,
        "physical_detail": misses,
        "speech_verb_counts": dict(collections.Counter(v for l in speech_verbs.values() for v in l).most_common()),
        "unmapped_suggestions": dict(collections.Counter(
            x["suggest"] for v in per_turn.values() for x in v if x["kind"] == "unmapped").most_common()),
        "unmapped_with_actor_prefix": stats["unmapped_with_actor_prefix"],
        "nesting_depth_counts": dict(sorted(collections.Counter(
            x["depth"] for v in per_turn.values() for x in v
            if x["kind"] == "action" and x["depth"] is not None).items())),
        "turns_with_unmapped": sum(1 for v in per_turn.values() if any(x["kind"] == "unmapped" for x in v)),
        "verbs_registered": registered,
        "verb_uses_by_origin": {o: {v: n for v, n in verb_use.most_common() if ORIGIN.get(v) == o}
                                for o in ("added", "registered")},
        "distinct_verbs_used": {o: sum(1 for v in verb_use if ORIGIN.get(v, "unknown") == o)
                                for o in ("core", "added", "registered", "unknown")},
    }
    if "--json" in sys.argv:
        out = sys.argv[sys.argv.index("--json") + 1]
        json.dump({"report": report, "per_turn": per_turn, "speech_verbs": speech_verbs},
                  open(out, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(report, ensure_ascii=False, indent=1))
    print("\n-- lines with problems --")
    for b in bad_lines:
        print(b)


if __name__ == "__main__":
    main()
