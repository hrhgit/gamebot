#!/usr/bin/env bash
# 把 fix 相对 play 的修改三方合并进一个目标目录（默认是一份 world 的临时副本，不碰正式目录）。
#   bash merge_world.sh <目标目录>
# 生成出来的文件（data/world/*.json、web/world-data.js）不合并，合完从源头重新生成。
# 有冲突的文件会带冲突标记留在目标目录里，并列在 conflicts.txt。
set -u
R="$(cd "$(dirname "$0")/.." && pwd)"
T="$1"
: > "$R/conflicts.txt"
: > "$R/merged.txt"
changed=$(cd "$R/fix" && find . -type f ! -path './data/*' ! -path './records/*' ! -path './web/world-data.js' | sed 's#^\./##' | sort)
for f in $changed; do
  if [ -f "$R/play/$f" ] && cmp -s "$R/play/$f" "$R/fix/$f"; then continue; fi
  if [ ! -f "$R/play/$f" ]; then
    if [ -f "$T/$f" ]; then echo "$f（两边都新建）" >> "$R/conflicts.txt"; else mkdir -p "$(dirname "$T/$f")"; cp "$R/fix/$f" "$T/$f"; echo "$f 新文件" >> "$R/merged.txt"; fi
    continue
  fi
  if [ ! -f "$T/$f" ]; then echo "$f（目标里已被删掉）" >> "$R/conflicts.txt"; continue; fi
  if cmp -s "$R/play/$f" "$T/$f"; then cp "$R/fix/$f" "$T/$f"; echo "$f 直接采用" >> "$R/merged.txt"; continue; fi
  if git merge-file -L world -L snapshot -L review "$T/$f" "$R/play/$f" "$R/fix/$f"; then
    echo "$f 三方合并" >> "$R/merged.txt"
  else
    echo "$f 冲突 $(grep -c '^<<<<<<< world' "$T/$f") 处" >> "$R/conflicts.txt"
  fi
done
cat "$R/merged.txt"
echo "--- 冲突"
cat "$R/conflicts.txt"
