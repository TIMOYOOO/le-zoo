"""Relance toute la tier list (~20 s) puis affiche ce qui a changé dans balance/donnees : python balance/regenerer.py
Réglages : TOL, ROT, G et ancres dans .tmp/bal3/puissance/tierlist.py ; touche.py et touche/*.csv ; portee.py et portee/*.csv ;
valeurs après correctif dans apres_correctifs.csv ; obtention et stats dans .tmp/bal3/inv/*.csv ; menaces dans .tmp/bal3/menace/data.py.
Une cellule corrigée à la main dans donnees/ (hors `statut` et colonnes *_revu) est réécrite : la corriger à la source."""
import collections, os, subprocess, sys
from importer import ICI, SRC, DST, cles, lire

ETAPES = [(os.path.join(SRC, 'menace'), 'gen.py'), (os.path.join(SRC, 'menace2'), 'gen2.py'),
          (os.path.join(SRC, 'puissance'), 'tierlist.py'), (os.path.join(SRC, 'tiereco'), 'tiereco.py'),
          (ICI, 'importer.py'), (ICI, 'revue.py'), (ICI, 'tableau.py')]
CLES = {'puissance.csv': lambda r: r['source_inv'] + '|' + r['id'], 'economie.csv': lambda r: r['id_source'],
        'menaces.csv': lambda r: r['mod'] + '|' + r['id'], 'voies.csv': lambda r: r['voie']}
DETAIL = ('verdict', 'verdict_pve', 'verdict_pvp', 'solo', 'trio', 'pic_pve', 'pic_pvp')  # listés ligne par ligne ; le reste est compté


def etat():
    out = {}
    for nom, cle in CLES.items():
        rows = lire(os.path.join(DST, nom))
        out[nom] = dict(zip(cles(rows, cle), rows))
    return out


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    avant = etat()
    for dossier, script in ETAPES:
        r = subprocess.run([sys.executable, script], cwd=dossier, env=dict(os.environ, PYTHONUTF8='1'),
                           capture_output=True, text=True, encoding='utf-8')
        if r.returncode:
            sys.exit(f'ÉCHEC {script}, étapes suivantes non lancées\n{r.stderr}')
        print('ok', script)
    for nom, apres in etat().items():
        old = avant[nom]
        cols = collections.Counter()
        print(f'\n{nom} : {len(apres.keys() - old.keys())} ajoutées, {len(old.keys() - apres.keys())} retirées')
        for k in apres.keys() & old.keys():
            for c, v in apres[k].items():
                if v != old[k].get(c):
                    cols[c] += 1
                    if c in DETAIL:
                        print(f'  {k} {c} : {old[k].get(c)} -> {v}')
        print('  cellules changées :', dict(cols) or 'aucune')
