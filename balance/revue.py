"""Revue manuelle (.tmp/bal3/revue/*_revu.csv) -> colonnes *_revu de balance/donnees/{puissance,economie,menaces}.csv.
Rejouable : les colonnes sont réécrites à chaque passage. Les autres colonnes et le `statut` ne sont pas touchés,
sauf `statut` vidé quand la revue invalide la ligne (faux, artefact, utilitaire) et qu'il valait « proposé »."""
import csv, os, collections

ICI = os.path.dirname(os.path.abspath(__file__))
REV = os.path.join(ICI, '..', '.tmp', 'bal3', 'revue')
DST = os.path.join(ICI, 'donnees')
NOUV = ['verdict_revu', 'palier_reel', 'explication_revue', 'correctif_revu', 'source_revue', 'certitude_revue']
INVALIDE = {'faux', 'artefact', 'utilitaire'}


def lire_revue(nom):
    """Lecture par position : E_economie_revu a deux colonnes « source »."""
    with open(os.path.join(REV, nom), encoding='utf-8-sig', newline='') as f:
        return [r for r in list(csv.reader(f, delimiter=';'))[1:] if r]


def appliquer(fichier, revues, cle, jointure_rev):
    chemin = os.path.join(DST, fichier)
    with open(chemin, encoding='utf-8', newline='') as f:
        rows = list(csv.DictReader(f, delimiter=';'))
    champs = [c for c in rows[0] if c not in NOUV] + NOUV
    par_cle = collections.defaultdict(list)
    for r in rows:
        par_cle[cle(r)].append(r)
        r.update({c: '' for c in NOUV})
    vus, non = set(), []
    for v in revues:
        k = jointure_rev(v)
        if k not in par_cle:
            non.append(k)
            continue
        vus.add(k)
        for r in par_cle[k]:
            r.update(zip(NOUV, v[4:10]))
            if v[4] in INVALIDE and r['statut'] == 'proposé':
                r['statut'] = ''
    with open(chemin, 'w', encoding='utf-8', newline='') as f:
        w = csv.DictWriter(f, champs, delimiter=';')
        w.writeheader()
        w.writerows(rows)
    nb = sum(1 for r in rows if r['verdict_revu'])
    print(f'{fichier}: {nb} lignes revues ; revues non jointes : {len(non)} {non[:10]}')
    return len(non)


if __name__ == '__main__':
    pu = [v for n in ('A_sorts_bas', 'B_magie_haut', 'C_equip_haut', 'D_equip_bas') for v in lire_revue(n + '_revu.csv')]
    n = appliquer('puissance.csv', pu, lambda r: r['id'], lambda v: v[0])
    n += appliquer('economie.csv', lire_revue('E_economie_revu.csv'), lambda r: r['id_source'], lambda v: v[0])
    n += appliquer('menaces.csv', lire_revue('F_menaces_revu.csv'), lambda r: r['mod'] + '|' + r['id'], lambda v: v[2] + '|' + v[0])
    print('non jointes au total :', n)
