"""解析“自造语法”标注（第七轮）：外壳固定为  <轮次> <主语>: <动词>(<角色>=<值>, ...)，动词、角色、取值由模型自定。

用法:
  python -I tools/free_parse.py <输出.md> <结果.json> [--grammar <语法.json>]

读输出里的两个代码块：标注块（含轮次行最多的那块）和词表块（含 VERB 行的那块）。
结果 json: turns{轮次: [动作...]}, errors[], verbs/roles/values 的使用次数, glossary, 以及词表与实际使用的出入。
给了 --grammar（{"verbs": {名: [角色...]}, "roles": [...], "values": {角色: [取值...]}}）时，另外列出语法之外的动词、角色、取值。
值的种类: entity（type:name）、word、number、string、action（花括号里的完整动作）、list、open（问句里代替未知项的 ?，第九轮起）。
行首的 ~ 表示“用相近写法代替”，记在动作的 approx 字段。
"""
import collections
import json
import re
import sys

TURN = re.compile(r"^(~?\s*)?(E\d+\.T\d+)\s+(.*)$")
NAME = r"[a-z0-9_]+"
ENT = re.compile(r"^(char|item|loc|group|kind):[A-Za-z0-9_'\-]+$")


MISPLACED = []  # 把角色写在右括号后面的动作（第九轮起容忍并计数）


class Bad(Exception):
    pass


def split_top(s, sep=","):
    out, depth, quote, cur = [], 0, False, []
    for ch in s:
        if quote:
            cur.append(ch)
            if ch == '"':
                quote = False
            continue
        if ch == '"':
            quote = True
        elif ch in "({[":
            depth += 1
        elif ch in ")}]":
            depth -= 1
            if depth < 0:
                raise Bad("括号不配对")
        if ch == sep and depth == 0:
            out.append("".join(cur))
            cur = []
        else:
            cur.append(ch)
    if depth or quote:
        raise Bad("括号或引号不配对")
    out.append("".join(cur))
    return [x.strip() for x in out if x.strip()]


def parse_value(v):
    v = v.strip()
    if v.startswith("{") and v.endswith("}"):
        return {"kind": "action", "action": parse_action(v[1:-1].strip())}
    if v.startswith("[") and v.endswith("]"):
        return {"kind": "list", "items": [parse_value(x) for x in split_top(v[1:-1])]}
    if v.startswith('"') and v.endswith('"') and len(v) >= 2:
        return {"kind": "string", "text": v[1:-1]}
    if v == "?":
        return {"kind": "open"}
    if ENT.match(v):
        return {"kind": "entity", "id": v}
    if re.fullmatch(r"-?\d+(\.\d+)?", v):
        return {"kind": "number", "n": v}
    if re.fullmatch(NAME, v):
        return {"kind": "word", "word": v}
    raise Bad(f"值的写法不在外壳之内: {v[:40]}")


def parse_action(s):
    m = re.match(r"^(\S+?):\s*(.*)$", s, re.S)
    # 主语是 type:name，后面还有一个冒号
    m = re.match(r"^((?:char|item|loc|group):[A-Za-z0-9_'\-+]+|[a-z_]+|\?)\s*:\s*(.*)$", s, re.S)
    if not m:
        raise Bad(f"没有“主语: 动词(…)”的形状: {s[:40]}")
    subj, rest = m.group(1), m.group(2).strip()
    # 找到动词后第一个左括号对应的右括号；右括号后面若还有“, 角色=值”，算作写错位置的角色，照样收进这个动作，另外计数
    i = rest.find("(")
    if i < 0:
        raise Bad(f"动词后面没有括号: {rest[:40]}")
    depth, quote, j = 0, False, -1
    for k in range(i, len(rest)):
        ch = rest[k]
        if quote:
            quote = ch != '"'
            continue
        if ch == '"':
            quote = True
        elif ch in "({[":
            depth += 1
        elif ch in ")}]":
            depth -= 1
            if depth == 0:
                j = k
                break
    if j < 0:
        raise Bad("括号或引号不配对")
    head, args, tail = rest[:i].strip(), rest[i + 1:j], rest[j + 1:].strip()
    if tail:
        if not tail.startswith(","):
            raise Bad(f"右括号后面有外壳之外的写法: {tail[:40]}")
        args = args + tail
        MISPLACED.append(rest[:60])
    if not re.fullmatch(NAME, head):
        raise Bad(f"动词前后有外壳之外的写法: {head[:40]}")
    roles = []
    for a in split_top(args):
        am = re.match(r"^(%s)\s*=\s*(.+)$" % NAME, a, re.S)
        if not am:
            raise Bad(f"参数不是“角色=值”: {a[:40]}")
        roles.append([am.group(1), parse_value(am.group(2))])
    return {"subject": subj, "verb": head, "roles": roles}


def canon_value(v):
    k = v["kind"]
    if k == "action":
        return "{" + canon(v["action"]) + "}"
    if k == "list":
        return "[" + ",".join(sorted(canon_value(x) for x in v["items"])) + "]"
    if k == "string":
        return '"' + v["text"].lower() + '"'
    if k == "open":
        return "?"
    return v.get("id") or v.get("word") or v.get("n")


def canon(a):
    return f"{a['subject']}: {a['verb']}(" + ",".join(sorted(f"{r}={canon_value(v)}" for r, v in a["roles"])) + ")"


def walk(a, depth=0):
    yield a, depth
    for _, v in a["roles"]:
        for x in ([v] if v["kind"] != "list" else v["items"]):
            if x["kind"] == "action":
                yield from walk(x["action"], depth + 1)


def blocks(raw):
    return [m.group(1) for m in re.finditer(r"```[a-z]*\n(.*?)```", raw, re.S)]


def main():
    src, dst = sys.argv[1], sys.argv[2]
    grammar = None
    if "--grammar" in sys.argv:
        grammar = json.load(open(sys.argv[sys.argv.index("--grammar") + 1], encoding="utf-8"))
    raw = open(src, encoding="utf-8").read()
    bl = blocks(raw) or [raw]
    ann = max(bl, key=lambda b: len(re.findall(r"^~?\s*E\d+\.T\d+\s", b, re.M)))
    glo_blocks = [b for b in bl if re.search(r"^VERB\s", b, re.M)]
    glo_text = "\n".join(glo_blocks) if glo_blocks else raw

    turns, errors = collections.OrderedDict(), []
    verbs, top_verbs, roles, values = collections.Counter(), collections.Counter(), collections.Counter(), collections.Counter()
    verb_roles = collections.defaultdict(collections.Counter)
    n_lines = n_empty = n_approx = max_depth = n_strings = n_misplaced = 0
    unmapped = []
    for ln in ann.splitlines():
        m = TURN.match(ln.strip())
        if not m:
            continue
        approx, tid, rest = bool(m.group(1) and "~" in m.group(1)), m.group(2), m.group(3).strip()
        if rest.startswith("~"):
            approx, rest = True, rest[1:].strip()
        # 有的标注把 ~ 写在“主语:”之后、动词之前（不是说明要求的位置）：照样认，另外计数
        mm = re.match(r"^(\S+:)\s*~\s*(.*)$", rest)
        if mm:
            approx, rest = True, mm.group(1) + " " + mm.group(2)
            n_misplaced += 1
        turns.setdefault(tid, [])
        if rest in ("-", "—", "–"):
            n_empty += 1
            continue
        if rest.upper().startswith("UNMAPPED"):
            unmapped.append({"turn": tid, "text": rest})
            continue
        try:
            a = parse_action(rest)
        except Bad as e:
            errors.append({"turn": tid, "line": rest, "error": str(e)})
            continue
        a["approx"] = approx
        a["canon"] = canon(a)
        turns[tid].append(a)
        n_lines += 1
        n_approx += approx
        top_verbs[a["verb"]] += 1
        for x, d in walk(a):
            verbs[x["verb"]] += 1
            max_depth = max(max_depth, d)
            for r, v in x["roles"]:
                roles[r] += 1
                verb_roles[x["verb"]][r] += 1
                for y in ([v] if v["kind"] != "list" else v["items"]):
                    if y["kind"] == "word":
                        values[f"{r}={y['word']}"] += 1
                    if y["kind"] == "string":
                        n_strings += 1

    glossary = {"VERB": {}, "ROLE": {}, "VALUE": {}}
    for ln in glo_text.splitlines():
        gm = re.match(r"^\s*(VERB|ROLE|VALUE)\s+(.*)$", ln)
        if gm:
            f = [x.strip() for x in gm.group(2).split("|")]
            if f and f[0] and not f[0].startswith("<"):
                glossary[gm.group(1)][f[0]] = f[1:]
    res = {
        "turns": turns, "errors": errors, "unmapped": unmapped,
        "counts": {"turns": len(turns), "action_lines": n_lines, "empty_turns": n_empty, "syntax_errors": len(errors),
                   "approx_lines": n_approx, "approx_marker_misplaced": n_misplaced, "roles_after_paren": len(MISPLACED), "unmapped_lines": len(unmapped), "max_nesting": max_depth, "string_values": n_strings,
                   "distinct_verbs": len(verbs), "distinct_roles": len(roles), "distinct_word_values": len(values)},
        "verbs": dict(verbs.most_common()), "top_verbs": dict(top_verbs.most_common()), "roles": dict(roles.most_common()),
        "values": dict(values.most_common()), "verb_roles": {k: dict(v) for k, v in verb_roles.items()},
        "glossary": glossary,
        "glossary_gaps": {
            "verbs_used_not_listed": sorted(set(verbs) - set(glossary["VERB"])),
            "verbs_listed_not_used": sorted(set(glossary["VERB"]) - set(verbs)),
            "roles_used_not_listed": sorted(set(roles) - set(glossary["ROLE"])),
            "roles_listed_not_used": sorted(set(glossary["ROLE"]) - set(roles)),
            "values_used_not_listed": sorted(set(values) - set(glossary["VALUE"])),
        },
    }
    if grammar:
        gv, gr = grammar["verbs"], set(grammar["roles"])
        gval = grammar.get("values", {})
        out_roles_on_verb = sorted({f"{v}.{r}" for v, rs in verb_roles.items() if v in gv for r in rs if r not in gv[v]})
        res["outside_grammar"] = {
            "verbs": {v: n for v, n in verbs.items() if v not in gv},
            "roles": {r: n for r, n in roles.items() if r not in gr},
            "roles_not_on_verb": out_roles_on_verb,
            # 语法外的取值：该角色有取值表而词不在表里，或该角色根本不接受单词
            # 开放词角色（第十轮起，如 activity）不查取值表
            "values": {k: n for k, n in values.items() if k.split("=")[0] not in grammar.get("open_roles", []) and k.split("=")[1] not in gval.get(k.split("=")[0], [])},
        }
        res["counts"]["outside_verbs"] = sum(res["outside_grammar"]["verbs"].values())
        res["counts"]["outside_roles"] = sum(res["outside_grammar"]["roles"].values())
        res["counts"]["outside_values"] = sum(res["outside_grammar"]["values"].values())
        res["counts"]["roles_not_on_verb"] = len(out_roles_on_verb)
    json.dump(res, open(dst, "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(res["counts"], ensure_ascii=False))
    for e in errors[:12]:
        print("  ERR", e["turn"], e["error"], "|", e["line"][:90])


if __name__ == "__main__":
    main()
