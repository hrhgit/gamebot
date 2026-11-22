"""在一份语法上应用补丁，生成修订后的语法文件（第七轮起）。

用法:
  python -I tools/grammar_patch.py <原语法目录> <补丁.json> <输出目录>

原语法目录里要有 grammar.json 和 grammar.md（free_agg_check.py 生成的，角色的取值种类从 grammar.md 的 Roles 表里读）。
补丁的字段都可省:
  universal_roles  [角色...]            任何动词都可以带的角色；grammar.json 里加到每个动词上，grammar.md 里单独说明
  new_roles        {角色: {"def": 释义, "kind": 取值种类}}   新增角色
  new_verbs        {动词: {"def": 释义, "roles": [角色...]}}  新增动词
  role_kinds       {角色: 取值种类}      改写已有角色的取值种类说明
  verb_defs        {动词: 新释义}
  verb_roles       {动词: [角色...]}     整个替换该动词的角色表
  role_defs        {角色: 新释义}
  value_defs       {"角色=取值": 新释义}  取值不存在时就是新增
  remove_values    ["角色=取值", ...]
  remove_verbs     [动词...]            删掉动词（第十轮起）
  remove_roles     [角色...]            删掉角色，连同它的取值和各动词角色表里的它
  open_roles       [角色...]            取值是开放词的角色：解析时任何小写词都不算语法外
  shared_values    {组名: {"roles": [角色...], "values": {词: 释义}}}   几个角色共用一套取值；grammar.md 里只列一次
输出: grammar.json、grammar.md，以及 patch_report.json（列出改了什么）。
"""
import json
import os
import re
import sys


def main():
    base, patch_path, out = sys.argv[1], sys.argv[2], sys.argv[3]
    g = json.load(open(os.path.join(base, "grammar.json"), encoding="utf-8"))
    p = json.load(open(patch_path, encoding="utf-8"))
    kinds = {}
    sec = None
    for ln in open(os.path.join(base, "grammar.md"), encoding="utf-8"):
        if ln.startswith("### "):
            sec = ln[4:].strip()
        m = re.match(r"^\| `([a-z0-9_]+)` \| .* \| (.*) \|$", ln.strip())
        if sec == "Roles" and m:
            kinds[m.group(1)] = m.group(2)
    report = {"new_roles": [], "new_verbs": [], "verb_defs": [], "verb_roles": [], "role_defs": [], "role_kinds": [], "values_added": [], "values_redefined": [], "values_removed": [], "universal_roles": []}

    for v in p.get("remove_verbs", []):
        if v not in g["verbs"]:
            raise SystemExit(f"要删的动词不在语法里: {v}")
        del g["verbs"][v]
        g["defs"]["verbs"].pop(v, None)
        report.setdefault("verbs_removed", []).append(v)
    for r in p.get("remove_roles", []):
        if r not in g["roles"]:
            raise SystemExit(f"要删的角色不在语法里: {r}")
        g["roles"].remove(r)
        g["defs"]["roles"].pop(r, None)
        kinds.pop(r, None)
        for v in g["verbs"]:
            g["verbs"][v] = [x for x in g["verbs"][v] if x != r]
        for w in g["values"].pop(r, []):
            g["defs"]["values"].pop(f"{r}={w}", None)
        report.setdefault("roles_removed", []).append(r)

    for r, d in p.get("new_roles", {}).items():
        if r in g["roles"]:
            raise SystemExit(f"新增的角色已经在语法里: {r}")
        g["roles"].append(r)
        g["defs"]["roles"][r] = d["def"]
        kinds[r] = d["kind"]
        report["new_roles"].append(r)
    for v, d in p.get("new_verbs", {}).items():
        if v in g["verbs"]:
            raise SystemExit(f"新增的动词已经在语法里: {v}")
        bad = [r for r in d["roles"] if r not in g["roles"]]
        if bad:
            raise SystemExit(f"{v} 的角色不在语法里: {bad}")
        g["verbs"][v] = list(d["roles"])
        g["defs"]["verbs"][v] = d["def"]
        report["new_verbs"].append(v)
    for r, k in p.get("role_kinds", {}).items():
        if r not in g["roles"]:
            raise SystemExit(f"补丁里的角色不在语法里: {r}")
        kinds[r] = k
        report["role_kinds"].append(r)

    for v, d in p.get("verb_defs", {}).items():
        if v not in g["verbs"]:
            raise SystemExit(f"补丁里的动词不在语法里: {v}")
        g["defs"]["verbs"][v] = d
        report["verb_defs"].append(v)
    for v, rs in p.get("verb_roles", {}).items():
        if v not in g["verbs"]:
            raise SystemExit(f"补丁里的动词不在语法里: {v}")
        bad = [r for r in rs if r not in g["roles"]]
        if bad:
            raise SystemExit(f"{v} 的角色不在语法里: {bad}")
        g["verbs"][v] = rs
        report["verb_roles"].append(v)
    for r, d in p.get("role_defs", {}).items():
        if r not in g["roles"]:
            raise SystemExit(f"补丁里的角色不在语法里: {r}")
        g["defs"]["roles"][r] = d
        report["role_defs"].append(r)
    for k, d in p.get("value_defs", {}).items():
        r, _, v = k.partition("=")
        if r not in g["roles"]:
            raise SystemExit(f"取值所属的角色不在语法里: {k}")
        if v in g["values"].setdefault(r, []):
            report["values_redefined"].append(k)
        else:
            g["values"][r].append(v)
            report["values_added"].append(k)
        g["defs"]["values"][k] = d
    for k in p.get("remove_values", []):
        r, _, v = k.partition("=")
        g["values"][r].remove(v)
        if not g["values"][r]:
            del g["values"][r]
        g["defs"]["values"].pop(k, None)
        report["values_removed"].append(k)
    shared = p.get("shared_values", {})
    in_shared = set()
    for name, sv in shared.items():
        for r in sv["roles"]:
            if r not in g["roles"]:
                raise SystemExit(f"共用取值的角色不在语法里: {r}")
            in_shared.add(r)
            g["values"][r] = list(sv["values"])
            for w, d in sv["values"].items():
                g["defs"]["values"][f"{r}={w}"] = d
    g["shared_values"] = shared
    g["open_roles"] = p.get("open_roles", [])
    for r in g["open_roles"]:
        if r not in g["roles"]:
            raise SystemExit(f"开放词角色不在语法里: {r}")
    uni = p.get("universal_roles", g.get("universal_roles", []))
    for r in uni:
        if r not in g["roles"]:
            raise SystemExit(f"通用角色不在语法里: {r}")
        report["universal_roles"].append(r)
    own = {v: [r for r in rs if r not in uni] for v, rs in g["verbs"].items()}
    g["verbs"] = {v: rs + uni for v, rs in own.items()}
    g["universal_roles"] = uni
    g["base"] = base.replace("\\", "/")

    os.makedirs(out, exist_ok=True)
    json.dump(g, open(os.path.join(out, "grammar.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    json.dump(report, open(os.path.join(out, "patch_report.json"), "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    md = ["### Verbs", ""]
    if uni:
        md += ["Besides the roles listed for it, every verb may take " + ", ".join(f"`{r}`" for r in uni) + ".", ""]
    md += ["| verb | meaning | roles it takes |", "|---|---|---|"]
    for v, rs in own.items():
        md.append(f"| `{v}` | {g['defs']['verbs'][v]} | {', '.join('`' + r + '`' for r in rs) or '-'} |")
    md += ["", "### Roles", "", "| role | meaning | value |", "|---|---|---|"]
    for r in g["roles"]:
        md.append(f"| `{r}` | {g['defs']['roles'][r]} | {kinds.get(r, '-')} |")
    md += ["", "### Plain-word values", "", "For the roles below, use only the listed words. Roles not listed here take entity ids, numbers, quoted strings or actions in braces, as their meaning says.", ""]
    for name, sv in shared.items():
        md.append("- " + ", ".join(f"`{r}`" for r in sv["roles"]) + ": " + "; ".join(f"`{w}` ({d})" for w, d in sv["values"].items()))
    for r, vs in g["values"].items():
        if r in in_shared:
            continue
        md.append(f"- `{r}`: " + "; ".join(f"`{v}` ({g['defs']['values'][r + '=' + v]})" for v in vs))
    open(os.path.join(out, "grammar.md"), "w", encoding="utf-8").write("\n".join(md) + "\n")
    print(json.dumps(report, ensure_ascii=False))
    print("size", {"verbs": len(g["verbs"]), "roles": len(g["roles"]), "values": sum(len(v) for v in g["values"].values())})


if __name__ == "__main__":
    main()
