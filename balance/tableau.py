"""balance/donnees/*.csv + journal.csv -> balance/tableau.html (un fichier autonome, sans réseau)."""
import csv, json, os, re, datetime

ICI = os.path.dirname(os.path.abspath(__file__))


def lire(chemin):
    with open(os.path.join(ICI, chemin), encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f, delimiter=';'))


def num(s):
    try:
        return float(str(s).replace(',', '.'))
    except ValueError:
        return None


def tnum(s):
    m = re.search(r'\d', s or '')
    return int(m.group()) if m else None


def bornes(rows, lens):
    """Fourchette « sur la courbe » : milieu entre le dernier écart de la bande et le premier du verdict voisin."""
    sur = [num(r['ecart_' + lens]) for r in rows if r['verdict_' + lens] == 'sur la courbe']
    autres = [num(r['ecart_' + lens]) for r in rows if r['verdict_' + lens] in ('au-dessus', 'en dessous', 'god', 'garbage')]
    lo, hi = min(sur), max(sur)
    return [round((lo + max(a for a in autres if a < lo)) / 2, 2), round((hi + min(a for a in autres if a > hi)) / 2, 2)]


def revu(r):
    return dict(vr=r['verdict_revu'], pr=r['palier_reel'], ex=r['explication_revue'], cr=r['correctif_revu'],
                sr=r['source_revue'], ce2=r['certitude_revue'])


def donnees():
    P = lire('donnees/puissance.csv')
    P2 = []
    for r in P:
        i = r['id']
        P2.append(dict(i=i, n=r['nom'], m=i.split(':')[0] if ':' in i else r['mod'], s=r['source_inv'], c=r['categorie'],
                       p=tnum(r['palier_effort']), sv=num(r['score_pve']), sp=num(r['score_pvp']),
                       vv=r['verdict_pve'], vp=r['verdict_pvp'], ev=num(r['ecart_pve']), ep=num(r['ecart_pvp']),
                       fx=r['correctif_propose'], st=r['statut'], ce=r['certitude'], **revu(r)))
    E = lire('donnees/economie.csv')
    E2 = [dict(id=r['id_source'], t=r['type'], m=r['mod'], n=r['source'], pe=r['palier_entree'], ps=r['palier_sortie'],
               hg=num(r['h_grille']), hu=num(r['h_par_unite']), h1=num(r['h_premiere_unite']), re=num(r['rendement']),
               b=r['boucle'], v=r['verdict'], pf=r['palier_effectif'], ec=num(r['ecart_paliers']), co=r['constat'],
               fi=r['correctif_fichier'], k=r['cle'], av=r['avant'], ap=r['apres'], se=r['sens'], gi=r['garder_interet'],
               st=r['statut'], **revu(r)) for r in E]
    M = [dict(m=r['mod'], i=r['id'], n=r['nom'], c=r['cat'], so=int(r['solo']), tr=int(r['trio']), z=int(r['zone']),
              tt=r['ttk'], st=r['statut'], **revu(r)) for r in lire('donnees/menaces.csv')]
    V = [dict(v=r['voie'], pv=num(r['pic_pve']), pp=num(r['pic_pvp']), n=r['note']) for r in lire('donnees/voies.csv')]
    J = lire('journal.csv')
    return dict(P=P2, E=E2, M=M, V=V, J=J, bandes=dict(pve=bornes(P, 'pve'), pvp=bornes(P, 'pvp')))


MODELE = open(os.path.join(ICI, 'tableau.modele.html'), encoding='utf-8').read()

if __name__ == '__main__':
    d = donnees()
    html = (MODELE.replace('__DATE__', datetime.datetime.now().strftime('%d/%m/%Y %H:%M'))
            .replace('__DATA__', json.dumps(d, ensure_ascii=False, separators=(',', ':')).replace('</', '<\\/')))
    with open(os.path.join(ICI, 'tableau.html'), 'w', encoding='utf-8') as f:
        f.write(html)
    print('tableau.html', len(html) // 1024, 'Ko ; bandes', d['bandes'])
