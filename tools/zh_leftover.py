"""列出规范化之后仍是中文的名字（模型自己起的实体名、属性名、单位、新动词），供人工写回译表。

用法: python -I tools/zh_leftover.py name=<规范化后的输出.md> [name=...]
只看最大的代码块里、双引号之外的部分；译文行和写不出行不看。
"""
import re
import sys
from collections import defaultdict

CJK = r"[A-Za-z0-9_]*[一-鿿][A-Za-z0-9_一-鿿]*"
found = defaultdict(lambda: defaultdict(int))
for arg in sys.argv[1:]:
    name, path = arg.split("=", 1)
    raw = open(path, encoding="utf-8").read()
    blocks = re.findall(r"```[a-z]*\n(.*?)```", raw, re.S)
    body = max(blocks, key=len) if blocks else raw
    for ln in body.splitlines():
        if re.match(r"\s*(E\d+\.T\d+\s+)?(ZH|UNMAPPED|PROPOSE|NEWVALUE|NEWMOD)\b", ln):
            continue
        if ln.lstrip().startswith("NEWVERB"):
            f = [x.strip() for x in ln.split("|")]
            ln = f[0] + " " + (f[3] if len(f) > 3 else "")
            ln = re.sub(r"NEWVERB\s+(\S+)", r"verb:\1", ln)
        ln = re.sub(r'"[^"]*"', '""', ln)
        for t, n in re.findall(r"\b(char|item|loc|group|prop|time|fact|verb):(%s)" % CJK, ln):
            found[f"{t}:{n}"][name] += 1
        for n in re.findall(r"qty:[^:,)\]\s]+:(%s)" % CJK, ln):
            found[f"unit:{n}"][name] += 1
        for n in re.findall(r"(?::\s|\s)(%s)\(" % CJK, ln):
            found[f"verb:{n}"][name] += 1
        for n in re.findall(r"(?:tone|visibility|emotion|stance|degree|frequency|duration|det)[:=](%s)" % CJK, ln):
            found[f"value:{n}"][name] += 1
for k in sorted(found):
    print(k, dict(found[k]))
