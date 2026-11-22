"""按语法 v0.3 检查一份标注输出的格式，并与物理动作/表情的标准答案对照。

用法:
  python -I tools/check_v03.py <试标目录> <标注文本文件> [--json 输出路径]
  python -I tools/check_v03.py --selftest <含示例的文本或 markdown 文件>

v0.3 相对 v0.2 的变化：主体可以是任何实体；动词前可以有算子；新增状态、心理两类动词；
新增状语槽位（place/time/duration/frequency/degree）和关系槽位（reason/purpose/condition/despite）；
实体可以带方括号修饰；`_` 表示不指明，`?` 表示在问；文字字面量 text:"..."；同一轮内 @n 指代。
标注输出里的 NEWVERB / NEWVALUE / NEWMOD 行会被解析并加入词表，PROPOSE 行原样收集。

只做机器能判的部分。言语部分标得对不对要人看。
"""
import sys, os, re, json, collections

OPS = ("not", "can", "may", "must", "should", "might", "likely", "whether")
ARG = ("target", "theme", "means", "topic")
REL = ("reason", "purpose", "condition", "despite")
ADJ = ("place", "time", "duration", "frequency", "degree") + REL + ("manner",)
ORDER = list(ARG) + list(ADJ)
SIG_TYPES = ("char", "item", "loc", "group", "fact", "prop", "time", "qty", "text", "action")
CLASSES = ("move", "handle", "body", "speech", "emote", "perceive", "state", "mental")
QTY_WORDS = {"few", "some", "many", "most", "all", "none"}
VALUES = {  # 可由 NEWVALUE 扩充
    "tone": {"neutral", "polite", "warm", "blunt", "hostile", "mocking"},
    "visibility": {"discreet", "open", "loud"},
    "emotion": {"calm", "angry", "afraid", "sad", "joyful", "desperate", "surprised"},
    "stance": {"literal", "joking", "sarcastic"},
    "degree": {"slight", "moderate", "strong", "extreme"},
    "frequency": {"once", "sometimes", "often", "always", "ever"},
    "duration": {"forever"},
    "time": {"past", "present", "future"},
    "det": {"any", "every", "other", "same", "a"},
}
DEFAULTS = {"tone": "neutral", "visibility": "open", "emotion": "calm", "stance": "literal", "degree": "moderate"}
MODS = {"n": "qty", "of": "entity", "is": "prop", "det": "det"}  # 可由 NEWMOD 扩充（类型记为 any）
EMOTES = ("applaud blush cry dance frown gasp grin groan growl laugh nod nudge ponder pout "
          "scream shrug sigh smile stare wave wink yawn").split()

VERB_TABLE = """
move | go(target=loc)
move | follow(target=char)
move | unfollow()
move | block(target=char)
move | unblock(target=char)
move | escape(target?=loc)
move | bring(target=char)
handle | take(target?=item|char, theme=item)
handle | drop(theme=item)
handle | put(target=item, theme=item)
handle | give(target=char, theme=item)
handle | steal(target=char, theme=item)
handle | show(target=char, theme=item)
handle | use(target?=item|char, means=item)
handle | wear(target=item)
handle | wield(target=item)
handle | remove(target=item)
handle | eat(target=item)
handle | drink(target=item)
handle | lock(target=item, means?=item)
handle | unlock(target=item, means?=item)
handle | dig(target?=item|loc, means?=item)
body | hit(target=char, means?=item)
body | hug(target=char)
body | point(target=char|item|loc)
body | bow(target?=char)
body | help(target=char, topic?=action)
perceive | examine(target=char|item)
perceive | look()
perceive | wait()
perceive | guard(target=char|item|loc)
speech | tell(target?=char, topic=fact|action|char|item|loc)
speech | say(target?=char, theme=text|item)
speech | accuse(target?=char, topic=action|fact)
speech | deny(target?=char, topic=fact|action)
speech | ask(target?=char, topic=fact|action|char|item|loc)
speech | request(target?=char, means?=item|fact|action, topic=action)
speech | promise(target?=char, topic=action)
speech | threaten(target?=char, topic?=action)
speech | greet(target?=char)
speech | thank(target?=char, topic?=fact|action|item)
speech | apologize(target?=char, topic?=fact|action)
speech | praise(target?=char, topic?=fact|action|char|item|loc)
speech | insult(target?=char, topic?=fact|action|char|item)
speech | accept(target?=char, topic?=action|fact)
speech | refuse(target?=char, topic?=action|fact)
speech | stall(target?=char, topic?=action|fact)
speech | offer(target?=char, theme?=item, topic?=action)
speech | propose(target?=char, topic=action)
speech | forbid(target?=char, topic=action|fact)
speech | curse(target?=char, topic?=char|fact)
speech | warn(target?=char, topic=fact|action)
state | be(theme=prop|char|item|loc)
state | be_at(target=loc|char|item)
state | have(theme=item|char|prop)
mental | want(theme?=item|char|loc|text, topic?=action)
mental | intend(topic=action)
mental | hope(topic=action|fact)
mental | fear(target?=char|item|loc, topic?=action|fact)
mental | know(topic=action|fact|char|item|loc|text)
mental | believe(topic=action|fact)
mental | remember(topic=action|fact|char|item|loc)
mental | like(target=char|item|loc)
mental | hate(target?=char|item|loc, topic?=action)
mental | need(theme?=item|char, topic?=action)
mental | feel(theme=prop)
"""

VERBS, CLASS, ORIGIN = {}, {}, {}
# 嵌套述句（话题槽）主体的约束：动词 -> 必须是说话人还是对象
ACTOR_IS = {"request": "target", "promise": "speaker", "offer": "speaker", "forbid": "target", "help": "target"}
NEED_ONE_OF = {"offer": ("theme", "topic"), "want": ("theme", "topic"), "need": ("theme", "topic"),
               "fear": ("target", "topic"), "hate": ("target", "topic")}


def widen(types):
    """凡接受角色的槽位同样接受群体。"""
    types = tuple(types)
    return types + (("group",) if "char" in types and "group" not in types else ())


LENIENT_SIG = False
SIG_NOTES = []


def parse_signature(sig, errs):
    """'verb(slot?=a|b, slot=c)' -> (verb, {slot: (必填, 类型)})"""
    m = re.fullmatch(r"\s*([a-z_一-鿿]+)\((.*)\)\s*", sig)
    if not m:
        errs.append("bad_signature")
        return None, {}
    slots = {}
    for part in [x.strip() for x in m.group(2).split(",") if x.strip()]:
        pm = re.fullmatch(r"(target|theme|means|topic)\s*(\?)?\s*=\s*([a-z|\s]+)", part)
        if not pm:
            # 宽松模式：签名里多写了任何述句都能用的槽位（place、time 等），忽略它，动词照常登记
            if LENIENT_SIG and re.fullmatch(r"(%s)\s*\??\s*=\s*[a-z|\s]+" % "|".join(sorted(set(ORDER) - set(ARG))), part):
                SIG_NOTES.append(sig.strip() + " :: " + part)
                continue
            errs.append("bad_signature_slot")
            continue
        types = tuple("action" if t.strip() in ("stmt", "statement", "pred", "predication") else t.strip() for t in pm.group(3).split("|"))
        if any(t not in SIG_TYPES for t in types):
            errs.append("bad_signature_type")
        slots[pm.group(1)] = (pm.group(2) is None, types)
    return m.group(1), slots


def add_verb(name, cls, parent, sig, origin):
    errs = []
    if not re.fullmatch(r"[a-z一-鿿][a-z_一-鿿]*", name or ""):
        errs.append("bad_name")
    if name in OPS:
        errs.append("name_is_operator")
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


for _ln in VERB_TABLE.strip().splitlines():
    _c, _s = [x.strip() for x in _ln.split("|", 1)]
    _n = _s.split("(")[0]
    _e = add_verb(_n, _c, "-", _s, "listed")
    assert not _e, (_ln, _e)
for _v in EMOTES:
    assert not add_verb(_v, "emote", "-", f"{_v}(target?=char)", "listed")


class Ctx:
    def __init__(self):
        self.errs, self.feats, self.used, self.refs = [], collections.Counter(), [], []

    def err(self, x):
        self.errs.append(x)

    def feat(self, x):
        self.feats[x] += 1


def skip_quote(s, j):
    """s[j] 是引号；返回配对引号之后的位置。"""
    k = j + 1
    while k < len(s) and s[k] != '"':
        if s[k] == "\\":
            k += 1
        k += 1
    return k + 1


def scan_close(s, i):
    """s[i] 是 ( { [ 之一；返回与之配对的右括号位置，找不到返回 -1。引号里的内容跳过。"""
    pairs = {"(": ")", "{": "}", "[": "]"}
    stack, j = [], i
    while j < len(s):
        c = s[j]
        if c == '"':
            j = skip_quote(s, j)
            continue
        if c in pairs:
            stack.append(pairs[c])
        elif c in ")}]":
            if not stack or stack.pop() != c:
                return -1
            if not stack:
                return j
        j += 1
    return -1


def split_top(s, sep=","):
    parts, depth, cur, j = [], 0, "", 0
    while j < len(s):
        c = s[j]
        if c == '"':
            k = skip_quote(s, j)
            cur += s[j:k]
            j = k
            continue
        if c in "({[":
            depth += 1
        elif c in ")}]":
            depth -= 1
        if c == sep and depth == 0:
            parts.append(cur.strip())
            cur = ""
        else:
            cur += c
        j += 1
    if cur.strip():
        parts.append(cur.strip())
    return parts


ENT_HEAD = re.compile(r"(char|item|loc|group|fact|prop|time):([a-z0-9_一-鿿]+|\?)")


def qty_ok(v):
    return v.isdigit() or v in QTY_WORDS or v == "?"


def parse_entity(s, ctx):
    """整个字符串是一个实体则返回 {kind, base, mods}，否则返回 None。"""
    s = s.strip()
    m = re.fullmatch(r'text:("(?:[^"\\]|\\.)*"|\?)', s)
    if m:
        ctx.feat("unknown" if m.group(1) == "?" else "text_literal")
        return {"kind": "text", "base": s, "mods": {}}
    m = re.fullmatch(r"qty:(\d+|[a-z]+|\?)(?::([a-z_一-鿿]+))?", s)
    if m:
        if not qty_ok(m.group(1)):
            ctx.err("bad_qty")
        ctx.feat("unknown" if m.group(1) == "?" else "qty")
        return {"kind": "qty", "base": s, "mods": {}}
    m = ENT_HEAD.match(s)
    if not m:
        return None
    kind, name = m.groups()
    rest = s[m.end():]
    ent = {"kind": kind, "base": m.group(0), "mods": {}}
    if rest:
        if not (rest.startswith("[") and scan_close(rest, 0) == len(rest) - 1):
            return None
    if name == "_":
        ctx.feat("unspecified")
    elif name == "?":
        ctx.feat("unknown")
    elif kind == "prop":
        ctx.props.append(name) if hasattr(ctx, "props") else None
    elif kind == "fact":
        ctx.feat("fact_id")
    if rest:
        if kind in ("fact", "prop", "time"):
            ctx.err("mods_not_allowed_on_" + kind)
        for part in split_top(rest[1:-1]):
            k, eq, v = part.partition("=")
            k, v = k.strip(), v.strip()
            if not eq or k not in MODS:
                ctx.err("bad_mod:" + k)
                continue
            if k in ent["mods"] and k != "is":
                ctx.err("mod_twice")
            ctx.feat("mod_" + k)
            t = MODS[k]
            if t == "qty":
                ok = qty_ok(v)
                if v == "?":
                    ctx.feat("unknown")
            elif t == "det":
                ok = v in VALUES["det"] or v == "?"
            elif t == "prop":
                e = parse_entity(v, ctx)
                ok = bool(e) and e["kind"] == "prop"
            elif t == "entity":
                e = parse_entity(v, ctx)
                ok = bool(e) and e["kind"] in ("char", "item", "loc", "group")
            else:
                ok = True
            if not ok:
                ctx.err("bad_mod_value:" + k)
            ent["mods"][k] = v
    return ent


def parse_value(v, ctx, level):
    """返回 (类型, 内容, 下面嵌了几层)。"""
    v = v.strip()
    if v == "?":
        ctx.feat("unknown")
        return ("unknown", None, 0)
    if v.startswith("?either(") and scan_close(v, 7) == len(v) - 1:
        ctx.feat("either")
        opts = [parse_value(x, ctx, level) for x in split_top(v[8:-1])]
        if len(opts) < 2:
            ctx.err("either_needs_two")
        return ("either", opts, max([o[2] for o in opts] or [0]))
    if re.fullmatch(r"@\d+", v):
        ctx.feat("ref")
        ctx.refs.append(int(v[1:]))
        return ("ref", int(v[1:]), 0)
    if v.startswith("{"):
        if scan_close(v, 0) != len(v) - 1:
            ctx.err("syntax")
            return ("bad", None, 0)
        inner = parse_pred(v[1:-1], ctx, level + 1)
        return ("action", inner, 1 + (inner["depth"] if inner else 0))
    e = parse_entity(v, ctx)
    if e:
        return (e["kind"], e, 0)
    if re.fullmatch(r"[a-z_一-鿿]+", v):
        return ("keyword", v, 0)
    ctx.err("bad_filler")
    return ("bad", None, 0)


def accepts(types, val):
    kind, payload = val[0], val[1]
    if kind == "unknown":
        return True
    if kind == "either":
        return all(accepts(types, o) for o in payload)
    if kind in ("ref", "action"):
        return "action" in types
    return kind in types


def check_manner(v, verb, ctx):
    cls = CLASS.get(verb)
    if v == "?":
        ctx.feat("unknown")
        return
    axes = set()
    for piece in v.split("+"):
        ax, _, val = piece.partition(":")
        if ax in axes:
            ctx.err("manner_axis_twice")
        axes.add(ax)
        if ax not in ("tone", "visibility", "emotion", "stance"):
            ctx.err("bad_manner_axis")
            continue
        ctx.feat("manner_" + ax)
        if val == DEFAULTS[ax]:
            ctx.err("default_written")
        elif val not in VALUES[ax] and val != "?":
            ctx.err("bad_manner_value:" + ax)
        if cls is None:
            continue
        if ax in ("tone", "stance") and cls != "speech":
            ctx.err("manner_not_allowed")
        elif ax == "visibility" and cls in ("emote", "perceive", "state", "mental"):
            ctx.err("manner_not_allowed")
        elif ax == "emotion" and cls in ("state", "mental"):
            ctx.err("manner_not_allowed")


def check_adjunct(k, v, verb, ctx, level):
    """检查一个状语或关系槽位；返回它下面嵌了几层。"""
    ctx.feat("slot_" + k)
    if k == "manner":
        check_manner(v, verb, ctx)
        return 0
    if k == "time":
        below = 0
        for p in split_top(v, "+"):
            m = re.match(r"(before|after|while):(.*)", p, re.S)
            if m:
                ctx.feat("time_relative")
                kind, _, d = parse_value(m.group(2), ctx, level)
                below = max(below, d)
                if kind not in ("action", "ref", "time", "unknown"):
                    ctx.err("bad_time")
            elif p in VALUES["time"]:
                ctx.feat("time_" + p)
            elif p == "?":
                ctx.feat("unknown")
            else:
                e = parse_entity(p, ctx)
                if not e or e["kind"] != "time":
                    ctx.err("bad_time")
        return below
    kind, payload, d = parse_value(v, ctx, level)
    if k == "place":
        ok = accepts(("char", "item", "loc", "group"), (kind, payload))
    elif k == "duration":
        ok = kind in ("qty", "unknown") or (kind == "keyword" and payload in VALUES["duration"])
    elif k == "frequency":
        ok = kind in ("qty", "unknown") or (kind == "keyword" and payload in VALUES["frequency"])
    elif k == "degree":
        ok = kind == "unknown" or (kind == "keyword" and payload in VALUES["degree"])
        if kind == "keyword" and payload == DEFAULTS["degree"]:
            ctx.err("default_written")
    else:  # 关系槽位
        ok = accepts(("action", "fact"), (kind, payload))
    if not ok:
        ctx.err("bad_" + k)
    return d


def parse_pred(text, ctx, level=0):
    """解析一个述句。返回 {actor, verb, ops, slots, depth, class}；解析不了返回 None。"""
    text = text.strip()
    m = re.match(r"(char|item|loc|group):([a-z0-9_一-鿿]+|\?)", text)
    if not m:
        ctx.err("syntax")
        return None
    j = m.end()
    if j < len(text) and text[j] == "[":
        k = scan_close(text, j)
        if k < 0:
            ctx.err("syntax")
            return None
        j = k + 1
    subj = parse_entity(text[:j], ctx)
    m2 = re.match(r"\s*:\s*((?:(?:%s)\s+)*)([a-z_一-鿿]+|\?)\(" % "|".join(OPS), text[j:])
    if not m2 or subj is None:
        ctx.err("syntax")
        return None
    open_at = j + m2.end() - 1
    if scan_close(text, open_at) != len(text) - 1:
        ctx.err("syntax")
        return None
    ops, verb, body = m2.group(1).split(), m2.group(2), text[open_at + 1:-1]
    for o in ops:
        ctx.feat("op_" + o)
    if ops and level == 0:
        ctx.err("operator_at_top_level")
    if len(set(ops)) != len(ops):
        ctx.err("operator_twice")
    cls = CLASS.get(verb)
    decl = None
    if verb == "?":
        ctx.feat("unknown")
    elif verb not in VERBS:
        ctx.err("unknown_verb:" + verb)
    else:
        decl = VERBS[verb]
    if level == 0 and cls in ("state", "mental"):
        ctx.err("state_or_mental_at_top_level")
    ctx.used.append((verb, level))
    slots, seen, below = {}, [], 0
    for part in split_top(body):
        k, eq, v = part.partition("=")
        k, v = k.strip(), v.strip()
        if not eq or not v:
            ctx.err("syntax")
            continue
        seen.append(k)
        if k not in ORDER:
            ctx.err("unknown_slot:" + k)
            continue
        if k in ADJ:
            below = max(below, check_adjunct(k, v, verb, ctx, level))
            slots[k] = ("adjunct", v)
            continue
        kind, payload, d = parse_value(v, ctx, level)
        below = max(below, d)
        slots[k] = (kind, payload)
        if kind == "keyword":
            ctx.err("bad_filler")
        elif decl is not None and kind != "bad":
            if k not in decl:
                ctx.err(f"slot_not_declared:{verb}.{k}")
            elif not accepts(decl[k][1], (kind, payload)):
                ctx.err(f"type_not_accepted:{verb}.{k}={kind}")
    if decl is not None:
        for k, (req, _) in decl.items():
            if req and k not in slots:
                ctx.err(f"missing_required:{verb}.{k}")
    idx = [ORDER.index(k) for k in seen if k in ORDER]
    if idx != sorted(idx):
        ctx.err("slot_order")
    if len(set(seen)) != len(seen):
        ctx.err("slot_twice")
    t = slots.get("topic")
    if t and t[0] == "action" and t[1] and verb in ACTOR_IS:
        who = ACTOR_IS[verb]
        if who == "speaker":
            want = subj["base"]
        else:
            tg = slots.get("target")
            want = tg[1]["base"] if tg and isinstance(tg[1], dict) and "base" in tg[1] else None
        if want is not None and t[1]["actor"] != want:
            ctx.err(f"{verb}_topic_actor_not_{who}")
    if verb in NEED_ONE_OF and not any(k in slots for k in NEED_ONE_OF[verb]):
        ctx.err(f"{verb}_needs_one_of_" + "_".join(NEED_ONE_OF[verb]))
    return {"actor": subj["base"], "verb": verb, "ops": ops, "slots": slots, "depth": below, "class": cls}


def topic_kind(a):
    """言语行为的话题填的是什么。"""
    t = a["slots"].get("topic")
    if not t:
        return "none"
    kind, payload = t
    if kind == "action":
        c = payload["class"] if payload else None
        return "stmt_" + (c if c in ("state", "mental") else "act")
    if kind in ("char", "item", "loc", "group"):
        return "entity"
    return kind


def read_registrations(body):
    """收集并登记 NEWVERB / NEWVALUE / NEWMOD，收集 PROPOSE。"""
    reg = {"verbs": [], "values": [], "mods": [], "proposals": []}
    for ln in body.splitlines():
        m = re.match(r"\s*(?:E\d+\.T\d+\s+)?(NEWVERB|NEWVALUE|NEWMOD|PROPOSE)\s+(.*)", ln)
        if not m:
            continue
        kind, rest = m.group(1), m.group(2).strip()
        f = [x.strip() for x in rest.split("|")]
        if kind == "NEWVERB":
            pm = re.fullmatch(r"(\S+)\s*\|\s*(\S+)\s*\|\s*(\S+)\s*\|\s*([a-z_一-鿿]+\(.*?\))\s*\|\s*(.*)", rest)
            if not pm:
                reg["verbs"].append({"line": ln.strip(), "errors": ["bad_newverb_line"]})
                continue
            name, cls, parent, sig, gloss = pm.groups()
            reg["verbs"].append({"name": name, "class": cls, "parent": parent, "signature": sig, "gloss": gloss,
                                 "errors": add_verb(name, cls, parent, sig, "registered")})
        elif kind == "NEWVALUE":
            errs = []
            if len(f) < 3:
                errs.append("bad_newvalue_line")
            elif f[0] not in VALUES:
                errs.append("unknown_slot_or_axis")
            elif not re.fullmatch(r"[a-z一-鿿][a-z_一-鿿]*", f[1]):
                errs.append("bad_value_name")
            elif f[1] in VALUES[f[0]]:
                errs.append("already_listed")
            else:
                VALUES[f[0]].add(f[1])
            reg["values"].append({"line": rest, "errors": errs})
        elif kind == "NEWMOD":
            errs = []
            if len(f) < 3 or not re.fullmatch(r"[a-z一-鿿][a-z_一-鿿]*", f[0]):
                errs.append("bad_newmod_line")
            elif f[0] in MODS:
                errs.append("already_listed")
            else:
                MODS[f[0]] = "any"
            reg["mods"].append({"line": rest, "errors": errs})
        else:
            reg["proposals"].append(rest)
    return reg


REG_RE = re.compile(r"(?:E\d+\.T\d+\s+)?(NEWVERB|NEWVALUE|NEWMOD|PROPOSE)\b")


def norm(s):
    return re.sub(r"\s+", "", s)


def selftest(path):
    raw = open(path, encoding="utf-8").read()
    body = "\n".join(re.findall(r"```[a-z]*\n(.*?)```", raw, re.S)) if "```" in raw else raw
    reg = read_registrations(body)
    for kind in ("verbs", "values", "mods"):
        for r in reg[kind]:
            if r["errors"]:
                print("REGISTRATION PROBLEM", r)
    n = bad = 0
    for ln in body.splitlines():
        ln = re.sub(r"^E\d+\.T\d+\s+", "", ln.strip())
        if "…" in ln or "..." in ln or "<" in ln:
            continue
        ctx = Ctx()
        ctx.props = []
        if re.match(r"(char|item|loc|group):[a-z0-9_?一-鿿]+(\[.*?\])?\s*:\s", ln):
            parse_pred(ln, ctx, 0)
        elif ln.startswith("{"):
            parse_value(ln.split("}  ")[0] + ("}" if "}  " in ln else ""), ctx, 0)
        else:
            continue
        n += 1
        if ctx.errs:
            bad += 1
            print("PROBLEM", sorted(set(ctx.errs)), "|", ln)
    print(f"selftest: {n} lines parsed, {bad} with problems")


def main():
    if sys.argv[1] == "--selftest":
        return selftest(sys.argv[2])
    global LENIENT_SIG
    LENIENT_SIG = "--lenient-signature" in sys.argv
    d, path = sys.argv[1], sys.argv[2]
    sample = json.load(open(os.path.join(d, "sample.json"), encoding="utf-8"))
    gold = json.load(open(os.path.join(d, "gold_physical.json"), encoding="utf-8"))
    known, actor_of = {}, {}
    for e in sample["episodes"]:
        ids = set(e["chars"]) | set(e["items"]) | {e["setting"]["id"]}
        for t in e["turns"]:
            known[t["id"]] = ids
            actor_of[t["id"]] = t["actor"]
    raw = open(path, encoding="utf-8").read()
    blocks = re.findall(r"```[a-z]*\n(.*?)```", raw, re.S)
    body = max(blocks, key=len) if blocks else raw
    reg = read_registrations(body)
    verb_use, feats = collections.Counter(), collections.Counter()
    per_turn = collections.defaultdict(list)
    stats, err_count = collections.Counter(), collections.Counter()
    bad_lines, props = [], collections.Counter()
    for ln in body.splitlines():
        ln = ln.strip()
        if not ln or REG_RE.match(ln):
            continue
        m = re.match(r"(E\d+\.T\d+)\s+(.*)", ln)
        if not m or m.group(1) not in known:
            stats["lines_without_turn_id"] += 1
            bad_lines.append(ln)
            continue
        tid, rest = m.groups()
        zm = re.match(r"ZH\s*\|\s*(.*)", rest)
        if zm:
            # 译文行（第五轮起）：只收集，不当作行为
            per_turn[tid].append({"kind": "zh", "text": zm.group(1).strip()})
            continue
        um = re.match(r"(?:(?:char|group):[a-z0-9_一-鿿]+:\s+)?(UNMAPPED\b.*)", rest)
        if um:
            rest = um.group(1)
            stats["unmapped"] += 1
            sm = re.search(r"suggest=([A-Za-z_/\-一-鿿]+)", rest)
            per_turn[tid].append({"kind": "unmapped", "suggest": sm.group(1) if sm else None, "text": rest})
            continue
        ctx = Ctx()
        ctx.props = []
        a = parse_pred(rest, ctx, 0)
        for v, _level in ctx.used:
            verb_use[v] += 1
        if a and a["actor"] != actor_of[tid]:
            ctx.err("actor_is_not_turn_speaker")
        n_actions_before = sum(1 for x in per_turn[tid] if x["kind"] == "action")
        if any(r < 1 or r > n_actions_before for r in ctx.refs):
            ctx.err("ref_not_an_earlier_line")
        coined = [x for x in re.findall(r"(?:char|item|loc|group):[a-z0-9_一-鿿]+", rest)
                  if x not in known[tid] and not x.endswith(":_")]
        stats["actions"] += 1
        stats["coined_entity_ids"] += len(set(coined))
        feats.update(ctx.feats)
        props.update(ctx.props)
        if ctx.errs:
            stats["actions_with_errors"] += 1
            for x in set(ctx.errs):
                err_count[x.split(":")[0]] += 1
            bad_lines.append(f"{ln}   <-- {sorted(set(ctx.errs))}")
        per_turn[tid].append({"kind": "action", "text": rest, "verb": a["verb"] if a else None,
                              "class": a["class"] if a else None,
                              "depth": a["depth"] if a else None,
                              "topic_kind": topic_kind(a) if a and a["class"] == "speech" else None,
                              "features": dict(ctx.feats),
                              "errors": sorted(set(ctx.errs)), "coined": sorted(set(coined))})
    missing_turns = [t for t in known if not any(x["kind"] != "zh" for x in per_turn.get(t, []))]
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
            if x["kind"] == "action" and x["verb"] and x["class"] != "speech" and norm(x["text"]) not in gs:
                extra += 1
                misses.append(f"{tid} extra {x['text']}")
    speech = [x for v in per_turn.values() for x in v if x["kind"] == "action" and x["class"] == "speech"]
    speech_verbs = {tid: [x["verb"] for x in v if x["kind"] == "action" and x["class"] == "speech"]
                    for tid, v in per_turn.items()}
    tk = collections.Counter(x["topic_kind"] for x in speech)
    n_speech = len(speech)
    report = {
        "file": os.path.basename(path),
        "turns": len(known), "turns_missing": missing_turns,
        "turns_with_translation": sum(1 for v in per_turn.values() if any(x["kind"] == "zh" for x in v)),
        "actions": stats["actions"], "speech_actions": n_speech, "unmapped": stats["unmapped"],
        "actions_with_format_errors": stats["actions_with_errors"],
        "format_valid_rate": round(1 - stats["actions_with_errors"] / max(1, stats["actions"]), 3),
        "error_kinds": dict(err_count.most_common()),
        "lines_without_turn_id": stats["lines_without_turn_id"],
        "coined_entity_ids": stats["coined_entity_ids"],
        "physical_gold": g_total, "physical_hit": g_hit, "physical_extra": extra,
        "physical_detail": misses,
        "speech_verb_counts": dict(collections.Counter(x["verb"] for x in speech).most_common()),
        "speech_topic_kinds": dict(tk.most_common()),
        "speech_topic_fact_share": round(tk["fact"] / max(1, n_speech), 3),
        "fact_ids_anywhere": feats["fact_id"],
        "features": dict(sorted(feats.items())),
        "distinct_props": len(props),
        "long_prop_ids": sorted(p for p in props if p.count("_") >= 2),
        "unmapped_suggestions": dict(collections.Counter(
            x["suggest"] for v in per_turn.values() for x in v if x["kind"] == "unmapped").most_common()),
        "nesting_depth_counts": dict(sorted(collections.Counter(
            x["depth"] for v in per_turn.values() for x in v
            if x["kind"] == "action" and x["depth"] is not None).items())),
        "turns_with_unmapped": sum(1 for v in per_turn.values() if any(x["kind"] == "unmapped" for x in v)),
        "lenient_signature": LENIENT_SIG, "signature_slots_ignored": SIG_NOTES,
        "verbs_registered": reg["verbs"], "values_registered": reg["values"],
        "mods_registered": reg["mods"], "proposals": reg["proposals"],
        "verb_uses_registered": {v: n for v, n in verb_use.most_common() if ORIGIN.get(v) == "registered"},
        "verb_uses_state_mental": {v: n for v, n in verb_use.most_common() if CLASS.get(v) in ("state", "mental")},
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
