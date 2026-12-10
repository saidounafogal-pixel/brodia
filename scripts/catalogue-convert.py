"""Conversion locale (jamais dans Cloudflare). pip install pyembroidery
Usage : python scripts/catalogue-convert.py modele.dst dossier '#dedbd1'
Plusieurs fils : '#ffffff,#e3b242'. Le DST original reste inchangé.
Les sorties non identiques au niveau des pénétrations/interruptions sont rejetées.
Un rapport ne constitue pas un essai machine ni une autorisation de publication.
"""
import argparse
import hashlib
import json
import re
from pathlib import Path
import pyembroidery as emb

def signature(p):
    # Normaliser uniquement la translation globale, jamais l'échelle, le sens ou l'ordre.
    pts = [(round(x), round(y)) for x, y, c in p.stitches if c & emb.COMMAND_MASK == emb.STITCH]
    if not pts:
        raise ValueError("Fichier sans pénétration")
    x0, y0 = pts[0]
    blocs, rupture, events = 0, True, []
    for x, y, c in p.stitches:
        c = c & emb.COMMAND_MASK
        if c == emb.COLOR_CHANGE:
            blocs += 1
            rupture = True
        elif c in (emb.JUMP, emb.TRIM):
            rupture = True
        elif c == emb.STITCH:
            events.append((round(x)-x0, round(y)-y0, blocs, rupture))
            rupture = False
        elif c != emb.END:
            raise ValueError("Commande non prise en charge : " + str(c))
    return events

def sha(p):
    return hashlib.sha256(p.read_bytes()).hexdigest()

def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("dst", type=Path)
    parser.add_argument("sortie", type=Path)
    parser.add_argument("fils")
    args = parser.parse_args()
    if args.dst.suffix.lower() != ".dst":
        raise ValueError("Le maître doit être un DST")
    colors = args.fils.split(",")
    if not all(re.fullmatch(r"#[0-9A-Fa-f]{6}", c) for c in colors):
        raise ValueError("Codes hex incorrects")
    p = emb.read(str(args.dst))
    original = signature(p)
    if len(colors) != max(row[2] for row in original)+1:
        raise ValueError("Fournir les couleurs dans l'ordre exact des blocs")
    p.threadlist.clear()
    for color in colors:
        thread = emb.EmbThread()
        thread.color = int(color[1:], 16)
        p.add_thread(thread)
    args.sortie.mkdir(parents=True, exist_ok=True)
    master = args.sortie / "original.dst"
    if master.resolve() != args.dst.resolve():
        if master.exists():
            raise ValueError("Dossier de sortie déjà utilisé")
        master.write_bytes(args.dst.read_bytes())
    if any((args.sortie / ("original." + ext)).exists() for ext in ("exp","pes","jef","vp3")):
        raise ValueError("Dossier de sortie déjà utilisé")
    report = {"dst": {"sha256": sha(master), "points": len(original)}, "fils": colors, "formats": {}}
    for ext in ("exp","pes","jef","vp3"):
        target = args.sortie / ("original." + ext)
        try:
            emb.write(p, str(target))
            q = emb.read(str(target))
            sig = signature(q)
            if sig != original:
                raise ValueError("Pénétrations, ordre des blocs ou interruptions différents")
            report["formats"][ext] = {"sha256": sha(target), "points": len(sig),
                "statut": "coordonnées et ruptures identiques ; couleurs/coupes/cadre à vérifier"}
        except Exception as exc:
            target.unlink(missing_ok=True)
            report["formats"][ext] = {"statut": "rejeté", "raison": str(exc)}
    (args.sortie / "rapport.json").write_text(json.dumps(report, ensure_ascii=False, indent=2), encoding="utf-8")
    print(json.dumps(report, ensure_ascii=False, indent=2))

if __name__ == "__main__":
    main()
