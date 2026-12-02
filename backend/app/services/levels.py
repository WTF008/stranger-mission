"""XP -> level table from the TZ (section 6)."""

LEVELS = [
    (1, "New Explorer", 0),
    (2, "Rookie", 100),
    (3, "Adventurer", 300),
    (4, "Team Player", 700),
    (5, "Master Explorer", 1500),
    (6, "Legend", 3000),
]


def level_for_xp(xp: int) -> int:
    level = 1
    for lvl, _name, threshold in LEVELS:
        if xp >= threshold:
            level = lvl
    return level


def level_info(xp: int) -> dict:
    lvl = level_for_xp(xp)
    name = next(n for l, n, _ in LEVELS if l == lvl)
    current = next(t for l, _, t in LEVELS if l == lvl)
    nxt = next((t for l, _, t in LEVELS if l == lvl + 1), None)
    return {"level": lvl, "level_name": name, "level_min_xp": current, "next_level_xp": nxt}
