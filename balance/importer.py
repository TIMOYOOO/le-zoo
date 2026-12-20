"""Copie initiale .tmp/bal3 -> balance/donnees/*.csv (colonne `statut` en plus).
Rejouable : un `statut` déjà rempli dans donnees/ est conservé (fusion par clé)."""
import csv, os, re, sys, collections
from revue import NOUV

ICI = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(ICI, '..', '.tmp', 'bal3')
DST = os.path.join(ICI, 'donnees')


def lire(chemin, delim=';'):
    with open(chemin, encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter=delim))


def cles(rows, keyfn):
    """Clé de chaque ligne ; les doublons reçoivent #n (n = occurrence)."""
    vus = collections.Counter()
    out = []
    for r in rows:
        k = keyfn(r)
        vus[k] += 1
        out.append(k if vus[k] == 1 else f'{k}#{vus[k]}')
    return out


def ecrire(nom, src_rows, keyfn, defaut, revu=True):
    chemin = os.path.join(DST, nom)
    ancien = {}
    if os.path.exists(chemin):
        old = lire(chemin)
        ancien = {k: r for k, r in zip(cles(old, keyfn), old)}
    champs = list(src_rows[0].keys())
    if 'statut' not in champs:
        champs.append('statut')
    nouv = NOUV if revu else []
    champs += nouv  # colonnes de revue.py : reprises de l'ancien fichier, jamais effacées
    n = 0
    with open(chemin, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, champs, delimiter=';', extrasaction='ignore')
        w.writeheader()
        for k, r in zip(cles(src_rows, keyfn), src_rows):
            r = dict(r)
            vieux = ancien.get(k, {})
            r.update({c: vieux.get(c, '') for c in nouv})
            # statut vidé par la revue (verdict_revu rempli) : on le garde vide
            r['statut'] = vieux.get('statut') or ('' if vieux.get('verdict_revu') else defaut(r))
            n += 1
            w.writerow(r)
    print(f'{nom}: {n} lignes')


def voies():
    """Tableaux « Voies complètes (pic T5) » de tierlist_puissance.md."""
    txt = open(os.path.join(SRC, 'tierlist_puissance.md'), encoding='utf-8').read()
    sec = txt.split('## Voies complètes (pic T5)')[1].split('\n## ')[0]
    out, mode = [], None
    for ln in sec.splitlines():
        if ln.startswith('###'):
            mode = 'iron' if 'Iron' in ln else 'autres'
        elif ln.startswith('|') and not ln.startswith('|---') and mode:
            c = [x.strip() for x in ln.strip().strip('|').split('|')]
            if c[0].startswith(('École', 'Voie')):
                continue
            if mode == 'iron':
                out.append(dict(voie='Iron’s ' + c[0], pic_pve=c[7], pic_pvp=c[8],
                                note=f'DPS PvE {c[1]} ; DPS JcJ {c[2]} ; paliers dégâts {c[3]} ; contrôle {c[4]} ; mobilité {c[6]}'))
            else:
                out.append(dict(voie=c[0], pic_pve=c[2], pic_pvp=c[3], note=f'{c[1]} — {c[5]}'))
    return out


def menaces():
    sys.path.insert(0, os.path.join(SRC, 'puissance'))
    cwd = os.getcwd()
    os.chdir(os.path.join(SRC, 'puissance'))
    try:
        import report
        return report.menaces()
    finally:
        os.chdir(cwd)


if __name__ == '__main__':
    os.makedirs(DST, exist_ok=True)
    prop = lambda col: (lambda r: 'proposé' if r.get(col) else '')
    ecrire('puissance.csv', lire(os.path.join(SRC, 'tierlist_puissance.csv')),
           lambda r: r['source_inv'] + '|' + r['id'], prop('correctif_propose'))
    ecrire('economie.csv', lire(os.path.join(SRC, 'tierlist_economie.csv')),
           lambda r: r['id_source'],
           lambda r: 'proposé' if r['correctif_fichier'] and not r['verdict'].startswith('OK') else '')
    ecrire('menaces.csv', menaces(), lambda r: r['mod'] + '|' + r['id'], lambda r: '')
    ecrire('voies.csv', voies(), lambda r: r['voie'], lambda r: '', revu=False)
    j = os.path.join(ICI, 'journal.csv')
    if not os.path.exists(j):
        with open(j, 'w', encoding='utf-8', newline='') as f:
            w = csv.writer(f, delimiter=';')
            w.writerow('date domaine cible fichier cle avant apres raison sens'.split())
            w.writerow(['2026-12-19', 'général', '—', '—', '—', '—', '—',
                        'tier list initiale, aucun changement de config', '—'])
