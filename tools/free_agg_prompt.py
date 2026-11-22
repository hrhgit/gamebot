"""把几份自造语法的词表拼成“汇总”提示词（第七轮）。

用法: python -I tools/free_agg_prompt.py <agg_guide.md> <输出提示词.md> A=<parsed.json> B=<parsed.json> ...
每份只列实际用到的动词、角色、取值，附模型自己写的定义、使用次数；动词另附最多两条例句。
标注者用字母代称，不透露来自哪个模型。
"""
import json
import sys


def find_examples(d, verb, n=2):
    out = []

    def visit(a, top):
        if a["verb"] == verb and top["canon"] not in out:
            out.append(top["canon"])
        for _, v in a["roles"]:
            for x in ([v] if v["kind"] != "list" else v["items"]):
                if x["kind"] == "action":
                    visit(x["action"], top)

    for acts in d["turns"].values():
        for a in acts:
            visit(a, a)
            if len(out) >= n:
                return out[:n]
    return out


def main():
    guide, dst = sys.argv[1], sys.argv[2]
    out = [open(guide, encoding="utf-8").read().rstrip(), ""]
    for arg in sys.argv[3:]:
        name, path = arg.split("=", 1)
        d = json.load(open(path, encoding="utf-8"))
        g = d["glossary"]
        out.append(f"### Annotator {name}")
        out.append("```text")
        for v, n in d["verbs"].items():
            f = g["VERB"].get(v, [])
            definition = f[0] if f else "(no definition given)"
            roles = ", ".join(d["verb_roles"].get(v, {}).keys()) or "-"
            ex = " ;; ".join(x[:170] for x in find_examples(d, v))
            out.append(f"VERB {v} | {definition} | roles used: {roles} | used {n}x | e.g. {ex}")
        for r, n in d["roles"].items():
            f = g["ROLE"].get(r, [])
            out.append(f"ROLE {r} | {f[0] if f else '(no definition given)'} | {f[1] if len(f) > 1 else '-'} | used {n}x")
        for k, n in d["values"].items():
            f = g["VALUE"].get(k, [])
            out.append(f"VALUE {k} | {f[0] if f else '(no definition given)'} | used {n}x")
        out.append("```")
        out.append("")
    open(dst, "w", encoding="utf-8").write("\n".join(out))
    print("chars:", sum(len(x) + 1 for x in out))


if __name__ == "__main__":
    main()
