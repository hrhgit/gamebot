"""启动一个试玩员，并在它停下时检查有没有做完；没做完就续接把它叫醒，直到做完或叫满次数。

    python supervise.py <名字> <方向标题> [--target 70] [--wakes 8]
    python supervise.py <名字> <方向标题> --resume <上次的 call_id> --start <最初接手时的选择数>   接着叫醒一个已经停下的

做完的条件（全部满足）：
  1. 走够了：从接手算起新做满 target 次选择；或者已经到了结局；或者它在 stuck.md 里写明了卡死在哪（并且重放确认已没有能走的选项以外，交给人看）。
  2. 有 summary.md，而且是在最后一次选择之后写的。
每次续接都是一条单独的调用记录。结果追加到 review/r1/supervise.jsonl，供调度方评分。
"""
import json
import os
import re
import subprocess
import sys
import time
from pathlib import Path

ROUND = Path(__file__).resolve().parent.parent
SCRATCH = Path(r"C:\Users\32858\AppData\Local\Temp\claude\127ee99ed16455aa\34504ecb-cdc7-429e-8250-47e282ce5156\scratchpad\review")
AI_RUN = Path.home() / ".claude/skills/use-ai/scripts/ai_run.py"

args = sys.argv[1:]
def option(flag, default):
    if flag in args:
        at = args.index(flag)
        value = args[at + 1]
        del args[at:at + 2]
        return int(value)
    return default
target = option("--target", 70)
max_wakes = option("--wakes", 8)
start_override = option("--start", -1)  # 接着叫醒一个已经跑过的试玩员时，写它最初接手时的选择数
resume_call = None
if "--resume" in args:
    at = args.index("--resume")
    resume_call = args[at + 1]
    del args[at:at + 2]
name, focus = args[0], args[1]
home = ROUND / "luna" / name
log_path = home / "log.json"
start_picks = len(json.loads(log_path.read_text(encoding="utf-8"))["picks"]) if log_path.exists() else 0
if start_override >= 0:
    start_picks = start_override


def run(cmd):
    out = subprocess.run(cmd, capture_output=True, text=True, encoding="utf-8", errors="replace")
    text = out.stdout + out.stderr
    found = re.findall(r"call_id=(\d{8}-\d{6}-[0-9a-f]{4})", text)
    return (found[-1] if found else None), text


def ended():
    code = (
        "import { open, readLog, replay } from './lib.mjs';"
        f"const {{ game }} = await open('play'); const log = readLog({json.dumps(str(log_path))});"
        "const done = replay(game, log); console.log(game.get(done.stateId).ending ? 'yes' : 'no')"
    )
    out = subprocess.run(["node", "--input-type=module", "-e", code], cwd=ROUND / "kit", capture_output=True, text=True, encoding="utf-8")
    return out.stdout.strip().endswith("yes")


def status():
    log = json.loads(log_path.read_text(encoding="utf-8")) if log_path.exists() else {"picks": []}
    new = len(log["picks"]) - start_picks
    summary = home / "summary.md"
    stuck = home / "stuck.md"
    fresh = summary.exists() and summary.stat().st_mtime >= log_path.stat().st_mtime - 1
    walked = new >= target or ended() or stuck.exists()
    problems = []
    if not walked:
        problems.append(f"从你接手算起只新做了 {new} 次选择，要满 {target} 次，还差 {target - new} 次（除非到了结局，或者卡死并写了 stuck.md）。这一次请一口气把差的 {target - new} 次走完再停，中途不要停下来汇报")
    if not fresh:
        problems.append("summary.md 还没写，或者是在最后几次选择之前写的，没有覆盖整趟")
    return new, problems


base = ["python", str(AI_RUN), "--cli", "codex", "--type", "review", "--spec", "partial", "--size", "S",
        "--input-size", "M", "--autonomy", "1", "--tolerance", "high", "--verifiable", "human",
        "--cd", str(home)]
calls = []
if resume_call:
    call_id, text = resume_call, ""
else:
    call_id, text = run(base + ["--model", "gpt-6-luna", "--effort", "medium",
                                "--title", f"gamebot 审查小队 {name}：{focus}",
                                "--summary", f"在冻结快照上试玩约 {target} 次选择，方向：{focus}；逐步判断反馈是否合理、针对、记事，用 note.mjs 记问题和未走的分支，写 summary.md。只读游戏，不读代码。选 gpt-6-luna：低风险、量大、可并行，用户指定用 luna。",
                                "--prompt-file", str(SCRATCH / f"{name}.md")])
    calls.append(call_id)
wakes = 0
while True:
    new, problems = status()
    if not problems or wakes >= max_wakes or not call_id:
        break
    wakes += 1
    note = SCRATCH / f"{name}.wake{len(calls)}.md"
    note.write_text(
        "你停下了，但这一趟还没做完：\n\n" + "\n".join(f"- {p}" for p in problems) +
        "\n\n请从 `log.json` 现在的位置接着做，照原来的要求一步一步走、看到问题当场记。"
        "真的卡死走不动时，在自己的目录里写 `stuck.md`，说明卡在哪一屏、试过哪些选项。"
        "做完后重写 `summary.md`，再按原来的格式回复。\n", encoding="utf-8")
    call_id, text = run(base + ["--resume", call_id, "--title", f"gamebot 审查小队 {name}：续接第 {wakes} 次（没做完被叫醒）",
                                "--summary", f"{name} 停下时没达到完成条件：{'；'.join(problems)}。续接叫醒它接着做。",
                                "--prompt-file", str(note)])
    calls.append(call_id)

new, problems = status()
record = {"luna": name, "focus": focus, "time": time.strftime("%Y-%m-%dT%H:%M:%S"), "start": start_picks, "new": new,
          "wakes": wakes, "calls": calls, "done": not problems, "problems": problems}
with open(ROUND / "supervise.jsonl", "a", encoding="utf-8") as f:
    f.write(json.dumps(record, ensure_ascii=False) + "\n")
print(text[-1500:])
print("[supervise] " + json.dumps(record, ensure_ascii=False))
