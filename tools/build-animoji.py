#!/usr/bin/env python3
"""
Baut die animierten Emojis fuer Offline Chat.

Quelle:   telemoji (Lottie, /lottie/animated/*.json, gzip-komprimiert)
Metadaten: fluentui-emoji (statisches Paket, nur assets/*/metadata.json) fuer Kategorie und Suchbegriffe
Ausgabe:  public/emoji/v1/<codepoints>.webp  (animiert, mit Transparenz)
          public/emoji/v1/map.json           (Kategorien, Glyphen, Suchbegriffe)

Aufruf:   python3 tools/build-animoji.py <telemoji-ordner> <fluent-animated-ordner> [--size 64] [--fps 15] [--quality 50]
Benoetigt: pip install rlottie-python pillow
"""
import argparse, gzip, json, os, sys
from multiprocessing import Pool
from rlottie_python import LottieAnimation

GROUPS = [
    ("Smileys & Emotion", "smileys", "Smileys", "\U0001F600"),
    ("People & Body", "people", "Menschen", "\U0001F44B"),
    ("Animals & Nature", "animals", "Tiere & Natur", "\U0001F43B"),
    ("Food & Drink", "food", "Essen & Trinken", "\U0001F355"),
    ("Travel & Places", "travel", "Reisen & Orte", "\U0001F697"),
    ("Activities", "activities", "Aktivitäten", "\u26BD"),
    ("Objects", "objects", "Objekte", "\U0001F4A1"),
    ("Symbols", "symbols", "Symbole", "\u2764\uFE0F"),
    ("Flags", "flags", "Flaggen", "\U0001F3C1"),
]

def key_of(s):
    return "-".join(f"{ord(c):x}" for c in s if ord(c) not in (0xFE0F, 0xFE0E))

def key_from_code(code):
    parts = [int(p[2:], 16) for p in code.split("_") if p.startswith("U+")]
    return "-".join(f"{p:x}" for p in parts if p not in (0xFE0F, 0xFE0E))

def render(job):
    src, dst, size, fps, quality = job
    a = LottieAnimation.from_data(gzip.decompress(open(src, "rb").read()).decode())
    tf = a.lottie_animation_get_totalframe()
    dur = a.lottie_animation_get_duration()
    n = max(1, round(dur * fps))
    frames = [a.render_pillow_frame(frame_num=int(i * tf / n), width=size, height=size) for i in range(n)]
    frames[0].save(dst, save_all=True, append_images=frames[1:], duration=int(1000 / fps),
                   loop=0, quality=quality, method=6, alpha_quality=60)
    return os.path.getsize(dst)

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("telemoji"); ap.add_argument("fluent")
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "public", "emoji", "v1"))
    ap.add_argument("--size", type=int, default=64)
    ap.add_argument("--fps", type=int, default=15)
    ap.add_argument("--quality", type=int, default=50)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)

    meta = {}
    root = os.path.join(a.fluent, "assets")
    for d in os.listdir(root):
        p = os.path.join(root, d, "metadata.json")
        if os.path.isfile(p):
            m = json.load(open(p, encoding="utf-8"))
            meta[key_of(m["glyph"])] = m

    items = {}
    for e in json.load(open(os.path.join(a.telemoji, "emojis.json"), encoding="utf-8")):
        if e["type"] != "animated":
            continue
        k = key_from_code(e["emoji_code"])
        if k not in items or e["variant"] < items[k]["variant"]:
            items[k] = e

    jobs = [(os.path.join(a.telemoji, e["file_lottie"]), os.path.join(a.out, k + ".webp"), a.size, a.fps, a.quality)
            for k, e in items.items()]
    with Pool() as pool:
        sizes = pool.map(render, jobs, chunksize=8)
    print(f"{len(jobs)} Emojis, {sum(sizes)/1048576:.1f} MB, max {max(sizes)/1024:.0f} KB", file=sys.stderr)

    gid = {g[0]: g for g in GROUPS}
    out = {g[1]: [] for g in GROUPS}
    unmatched = []
    for k, e in sorted(items.items(), key=lambda kv: [int(x, 16) for x in kv[0].split("-")]):
        m = meta.get(k)
        if m:
            glyph = m["glyph"]
            g = gid.get(m["group"], GROUPS[6])
            words = " ".join(dict.fromkeys([m.get("cldr", "")] + m.get("keywords", []))).strip().lower()
        else:
            glyph = e["emoji"]; g = GROUPS[1] if k.split("-")[0] in ("1f468", "1f469", "1f9d1") else GROUPS[6]; words = ""
            unmatched.append((k, glyph))
        out[g[1]].append([glyph, k, words])
    result = {"v": 1, "g": [{"id": g[1], "l": g[2], "i": g[3], "e": out[g[1]]} for g in GROUPS if out[g[1]]]}
    with open(os.path.join(a.out, "map.json"), "w", encoding="utf-8") as f:
        json.dump(result, f, ensure_ascii=False, separators=(",", ":"))
    print("ohne Fluent-Metadaten (Kategorie 'Objekte'):", unmatched, file=sys.stderr)
    print("laengste Glyphe (UTF-16-Einheiten):", max(len(x[0].encode('utf-16-le')) // 2 for v in out.values() for x in v), file=sys.stderr)

if __name__ == "__main__":
    main()
