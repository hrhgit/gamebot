"""把中文版语法写的标注转回 v0.3 的英文关键字，供 check_v03.py 和 score_points.py 使用。

用法:
  python -I tools/zh_norm.py <zh_map.json> <names_zh.json> <输入.md> <输出.md> [--back <回译表.json>] [--stats <统计.json>]
  python -I tools/zh_norm.py <zh_map.json> <names_zh.json> --guide <中文说明.md> <输出.md>

只转换封闭词表（槽位、算子、类型、取值、行首关键字）、说明里列出的动词、每段列出的实体名。
模型自己起的名字（新动词、属性名、未列出的实体）保持中文；给了 --back 回译表时，按表换成英文，
回译表是看过输出之后人工写的，只用于让内容点的正则能匹配。
双引号里的内容不动。全角标点会被换成半角并计数。
"""
import json
import re
import sys

FULL = {"（": "(", "）": ")", "，": ",", "：": ":", "＝": "=", "｛": "{", "｝": "}", "［": "[", "］": "]",
        "＋": "+", "？": "?", "｜": "|", "＠": "@", "【": "[", "】": "]"}
W = r"[A-Za-z0-9_一-鿿]"


class Norm:
    def __init__(self, zmap, names, back=None):
        self.m = zmap
        self.names = {}
        for eid, zh in names.items():
            t, n = eid.split(":", 1)
            self.names[(t, zh)] = n
        self.back = back or {}
        self.newverbs = set()
        self.stats = {"fullwidth": 0, "fullwidth_lines": 0, "curly_quotes": 0, "unknown_idents": {}}

    def alt(self, d):
        return "|".join(sorted(map(re.escape, d), key=len, reverse=True))

    def code(self, s):
        """转换一段不含引号内容的结构文本。"""
        m = self.m
        n_full = sum(s.count(c) for c in FULL)
        if n_full:
            self.stats["fullwidth"] += n_full
            for a, b in FULL.items():
                s = s.replace(a, b)
        s = re.sub(r"\?\s*二选一\s*\(", "?either(", s)
        # 方式轴:取值
        def axis(mo):
            ax = m["axes"][mo.group(1)]
            return ax + ":" + m["values"][ax].get(mo.group(2), mo.group(2))
        s = re.sub(r"(%s):(%s+)" % (self.alt(m["axes"]), W), axis, s)
        s = re.sub(r"(%s):" % self.alt(m["rel_time"]), lambda mo: m["rel_time"][mo.group(1)] + ":", s)
        s = re.sub(r"(?<!%s)(%s):" % (W, self.alt(m["types"])), lambda mo: m["types"][mo.group(1)] + ":", s)
        # 列出的实体名、回译表
        def ent(mo):
            t, n = mo.group(1), mo.group(2)
            if (t, n) in self.names:
                return f"{t}:{self.names[(t, n)]}"
            b = self.back.get(f"{t}:{n}") or self.back.get(n)
            return f"{t}:{b}" if b else mo.group(0)
        s = re.sub(r"\b(char|item|loc|group|prop|time|fact):(%s+)" % W, ent, s)
        def qty(mo):
            word = m["qty_words"].get(mo.group(1), mo.group(1))
            unit = mo.group(2)
            if unit:
                unit = ":" + self.back.get("unit:" + unit[1:], unit[1:])
            return "qty:" + word + (unit or "")
        s = re.sub(r"\bqty:(\d+|\?|%s+)(:%s+)?" % (W, W), qty, s)
        keys = dict(m["slots"], **m["mods"])
        s = re.sub(r"(?<=[(\[,\s])(%s)\s*=" % self.alt(keys), lambda mo: keys[mo.group(1)] + "=", s)
        for key in ("degree", "frequency", "duration", "det"):
            vals = m["values"][key]
            s = re.sub(r"\b%s=(%s)(?!%s)" % (key, self.alt(vals), W), lambda mo, k=key, v=vals: f"{k}={v[mo.group(1)]}", s)
        tv = m["values"]["time"]
        s = re.sub(r"(\btime=|\+)(%s)(?!%s)" % (self.alt(tv), W), lambda mo: mo.group(1) + tv[mo.group(2)], s)
        s = re.sub(r"\bn=(%s)(?!%s)" % (self.alt(m["qty_words"]), W), lambda mo: "n=" + m["qty_words"][mo.group(1)], s)
        # 算子和动词
        ops = m["ops"]
        def verb(mo):
            o = " ".join(ops[x] for x in mo.group(2).split())
            v = mo.group(3)
            if v != "?":
                if v in m["verbs"]:
                    v = m["verbs"][v]
                elif v in self.back:
                    v = self.back[v]
                elif re.search(r"[一-鿿]", v):
                    # 算子和动词连写（“不能开锁(”）：拆开并计数，算书写问题
                    gm = re.fullmatch(r"((?:%s)+)(.+)" % self.alt(ops), v)
                    if gm and (gm.group(2) in m["verbs"] or gm.group(2) in self.back or gm.group(2) in self.newverbs):
                        glued = re.findall(self.alt(ops), gm.group(1))
                        self.stats["glued_ops"] = self.stats.get("glued_ops", 0) + 1
                        o = " ".join(([o] if o else []) + [ops[x] for x in glued])
                        v = m["verbs"].get(gm.group(2)) or self.back.get(gm.group(2), gm.group(2))
                    else:
                        self.stats["unknown_idents"][v] = self.stats["unknown_idents"].get(v, 0) + 1
            return mo.group(1) + (o + " " if o else "") + v + "("
        s = re.sub(r"(:\s*)((?:(?:%s)\s+)*)(%s+|\?)\(" % (self.alt(ops), W), verb, s)
        return s

    def struct(self, s):
        """转换一行结构，双引号内的内容原样保留。"""
        n_curly = s.count("“") + s.count("”")
        if n_curly:
            self.stats["curly_quotes"] += n_curly
            s = s.replace("“", '"').replace("”", '"')
        before = self.stats["fullwidth"]
        parts = re.split(r'("(?:[^"\\]|\\.)*")', s)
        out = "".join(p if i % 2 else self.code(p) for i, p in enumerate(parts))
        if self.stats["fullwidth"] > before:
            self.stats["fullwidth_lines"] += 1
        return out

    def signature(self, sig):
        m = self.m
        for a, b in FULL.items():
            sig = sig.replace(a, b)
        mo = re.fullmatch(r"\s*(%s+)\s*\((.*)\)\s*" % W, sig)
        if not mo:
            return sig
        parts = []
        for part in [x.strip() for x in mo.group(2).split(",") if x.strip()]:
            pm = re.fullmatch(r"(%s+)\s*(\?)?\s*=\s*(.+)" % W, part)
            if not pm:
                parts.append(part)
                continue
            types = "|".join(m["sig_types"].get(t.strip(), t.strip()) for t in pm.group(3).split("|"))
            parts.append(m["slots"].get(pm.group(1), pm.group(1)) + (pm.group(2) or "") + "=" + types)
        return self.back.get(mo.group(1), mo.group(1)) + "(" + ", ".join(parts) + ")"

    def line(self, ln):
        m, L = self.m, self.m["lines"]
        raw = ln
        ln = ln.strip()
        if not ln:
            return raw
        tm = re.match(r"(E\d+\.T\d+)\s+(.*)", ln)
        tid, rest = (tm.group(1) + " ", tm.group(2)) if tm else ("", ln)
        zm = re.match(r"译文\s*[|｜]\s*(.*)", rest)
        if zm:
            return f"{tid}ZH | {zm.group(1)}"
        for zh in ("新动词", "新取值", "新修饰", "建议改动"):
            if rest.startswith(zh):
                body = rest[len(zh):].strip().replace("｜", "|")
                # 签名里的类型用 | 分隔（对象=角色|物品），所以括号里的 | 不算字段分隔
                f = [x.strip() for x in re.split(r"\|(?![^()]*\))", body)]
                if zh == "新动词" and len(f) >= 5:
                    name = self.back.get(f[0], f[0])
                    cls = m["classes"].get(f[1], f[1])
                    parent = m["verbs"].get(f[2], self.back.get(f[2], f[2]))
                    return f"{tid}NEWVERB {name} | {cls} | {parent} | {self.signature(f[3])} | {' | '.join(f[4:])}"
                if zh == "新取值" and len(f) >= 3:
                    f[0] = m["value_slots"].get(f[0], f[0])
                    return f"{tid}NEWVALUE " + " | ".join(f)
                return f"{tid}{L[zh]} {body}"
        um = re.match(r"((?:(?:角色|群体):\S+?:\s+)?)写不出\s*(.*)", rest)
        if um:
            body = re.sub(r"缺\s*[=＝]\s*", "suggest=", um.group(2), count=1).replace("｜", "|")
            return f"{tid}UNMAPPED {body}"
        return tid + self.struct(rest)

    def text(self, raw, only_block=True):
        self.newverbs = set(re.findall(r"新动词\s+([^\s|｜]+)\s*[|｜]", raw))
        blocks = list(re.finditer(r"```[a-z]*\n(.*?)```", raw, re.S))
        if not blocks:
            return "\n".join(self.line(x) for x in raw.splitlines())
        if only_block:
            big = max(blocks, key=lambda b: len(b.group(1)))
            body = "\n".join(self.line(x) for x in big.group(1).splitlines())
            return raw[:big.start(1)] + body + "\n" + raw[big.end(1):]
        out, pos = [], 0
        for b in blocks:
            out.append(raw[pos:b.start(1)])
            out.append("\n".join(self.line(x) for x in b.group(1).splitlines()) + "\n")
            pos = b.end(1)
        out.append(raw[pos:])
        return "".join(out)


def main():
    a = sys.argv[1:]
    zmap = json.load(open(a[0], encoding="utf-8"))
    names = json.load(open(a[1], encoding="utf-8"))["names"]
    back = None
    if "--back" in a:
        back = json.load(open(a[a.index("--back") + 1], encoding="utf-8"))["map"]
    nz = Norm(zmap, names, back)
    if a[2] == "--guide":
        src, dst = a[3], a[4]
        out = nz.text(open(src, encoding="utf-8").read(), only_block=False)
    else:
        src, dst = a[2], a[3]
        out = nz.text(open(src, encoding="utf-8").read())
    open(dst, "w", encoding="utf-8").write(out)
    if "--stats" in a:
        json.dump(nz.stats, open(a[a.index("--stats") + 1], "w", encoding="utf-8"), ensure_ascii=False, indent=1)
    print(json.dumps(nz.stats, ensure_ascii=False))


if __name__ == "__main__":
    main()
