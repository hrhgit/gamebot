"""把 LIGHT 的 pkl 导出成队伍工作目录里的参考数据（JSON / JSONL，UTF-8）。

环境库：地点、相邻关系、角色、物品、地点分类。
对话：两个人各扮一个角色的对话，每行一段；每一轮带上说话人当时看到的状态。

用法: python -I -X utf8 tools/export_light_world.py <light_raw 目录> <输出目录>
"""
import sys, os, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from safe_load import load

FLAGS = ("is_container", "is_drink", "is_food", "is_gettable", "is_surface", "is_wearable", "is_weapon")


def write_lines(path, rows):
    count = 0
    with open(path, "w", encoding="utf-8", newline="\n") as f:
        for row in rows:
            f.write(json.dumps(row, ensure_ascii=False) + "\n")
            count += 1
    return count


def rooms(env):
    for key in sorted(env["rooms"]):
        r = env["rooms"][key]
        yield {"id": r["room_id"], "category": r["category"], "name": r["setting"], "description": r["description"], "background": r["background"],
               "neighbor_ids": r["neighbors"], "characters_here": r["in_characters"], "characters_possible": r["ex_characters"],
               "objects_here": r["in_objects"], "objects_possible": r["ex_objects"]}


def neighbors(env):
    for key in sorted(env["neighbors"]):
        n = env["neighbors"][key]
        yield {"id": key, "from_room": n["room_id"], "to": n["destination"], "direction": n["direction"], "connection": n["connection"], "inverse_id": n["inverse_id"]}


def characters(env):
    for key in sorted(env["characters"]):
        c = env["characters"][key]
        yield {"id": c["character_id"], "name": c["name"], "base_form": c["base_form"], "type": c["char_type"], "plural": bool(c["is_plural"]),
               "description": c["desc"], "personas": c["personas"], "rooms_here": c["in_room_ids"], "rooms_possible": c["ex_room_ids"],
               "carrying": c["carrying_objects"], "wearing": c["wearing_objects"], "wielding": c["wielding_objects"]}


def objects(env):
    for key in sorted(env["objects"]):
        o = env["objects"][key]
        row = {"id": o["object_id"], "name": o["name"], "base_form": o["base_form"], "plural": bool(o["is_plural"]), "descriptions": o["descriptions"]}
        # 这几项是多人标注的平均值（0 到 1），不是非黑即白。
        row.update({flag: o[flag] for flag in FLAGS})
        row.update({"rooms_here": o["in_room_ids"], "rooms_possible": o["ex_room_ids"], "held_by": o["holding_character_ids"]})
        yield row


def dialogues(data):
    for index, e in enumerate(data):
        turns = []
        for t in range(len(e["speech"])):
            turns.append({"actor": e["character"][t], "speech": e["speech"][t], "emote": e["emote"][t] or None, "action": e["action"][t] or None,
                          "room_objects": e["room_objects"][t], "room_characters": e["room_agents"][t],
                          "carrying": e["carrying"][t], "wearing": e["wearing"][t], "wielding": e["wielding"][t],
                          "available_actions": e["available_actions"][t]})
        yield {"id": index, "setting": e["setting"], "characters": e["agents"], "descriptions": e["all_descriptions"], "turns": turns}


def main():
    raw, out = sys.argv[1], sys.argv[2]
    os.makedirs(out, exist_ok=True)
    env = load(os.path.join(raw, "light-environment.pkl"))
    with open(os.path.join(out, "categories.json"), "w", encoding="utf-8", newline="\n") as f:
        json.dump({str(k): v for k, v in sorted(env["categories"].items())}, f, ensure_ascii=False, indent=1)
    print("categories", len(env["categories"]))
    for name, rows in (("rooms", rooms(env)), ("neighbors", neighbors(env)), ("characters", characters(env)), ("objects", objects(env))):
        print(name, write_lines(os.path.join(out, name + ".jsonl"), rows))
    for name, source in (("dialogues", "light-dialog-processed-small7.pkl"), ("dialogues_unseen", "light-unseen-processed2.pkl")):
        path = os.path.join(out, name + ".jsonl")
        count = write_lines(path, dialogues(load(os.path.join(raw, source))))
        print(name, count, f"{os.path.getsize(path) / 1e6:.1f} MB")


main()
