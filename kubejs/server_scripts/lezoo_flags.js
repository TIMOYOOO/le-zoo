// Le ZOO : signalement des objets dupliqués et des gains anormaux (serveur seulement).
// Signale, ne sanctionne pas : chaque alerte va dans logs/kubejs/server.log (préfixe [FLAG]), dans le chat des ops en ligne
// et sur Discord si le serveur a mods/lezooflags-*.jar et l'URL d'un webhook dans lezoo_webhook.txt (racine du serveur).
//
// 1. Duplication : chaque objet non empilable porte un identifiant unique (NBT lezoo_uid), posé la première fois qu'il passe
//    dans un inventaire de joueur. Le même identifiant vu à deux endroits en même temps (inventaires, coffres de l'Ender,
//    conteneurs ouverts par un joueur) = copie.
// 2. Quantité : pour les familles de valeur de GAINS, gain net (inventaire + coffre de l'Ender) sur FENETRE_S secondes au-delà du seuil.
//    Ne compte pas : ce qui sort d'un conteneur ouvert (coffre, four, sac…), à hauteur de ce que le conteneur a perdu,
//    et tout ce qui arrive pendant un échange avec un marchand (villageois, marchand ambulant, gobelins).
// Joueurs en créatif ou spectateur ignorés. Contenu des sacs et shulkers non lu (NBT imbriqué).

// Rhino (KubeJS 6) garde la valeur du premier tour pour un const déclaré dans une boucle : let partout hors du niveau racine.
const SCAN_TICKS = 100   // un passage toutes les 5 s
const FENETRE_S = 600    // fenêtre de gain : 10 min
// Gain net maximal sur la fenêtre, par famille, compté en unités de la famille (poids = valeur d'un objet) :
// lingots, blocs, pépites, brut et minerai pris à la soie s'additionnent, donc démonter un bloc ou fondre du brut ne compte pas.
// Poids d'un minerai = rendement moyen en Fortune IV (tome ancien de Quark) avec les butins de Spelunkery.
// Seuils minerais = maximum théorique d'un tunnel 1x2 au sprint (3360 m en 10 min) à la meilleure couche,
// centile 99,9 sur les chunks du serveur (.tmp/flags/tunnel2.py, 20/12). Netherite : estimation, Nether pas encore généré.
const F4 = 3
const GAINS = {
  diamant: { seuil: 500, objets: { // brut moyen 221, p99,9 436 (y -58)
    'minecraft:diamond': 1, 'minecraft:diamond_block': 9, 'spelunkery:rough_diamond': 1,
    'spelunkery:rough_diamond_block': 9, 'spelunkery:rough_diamond_shard': 1 / 9,
    'minecraft:diamond_ore': F4, 'minecraft:deepslate_diamond_ore': F4, 'spelunkery:andesite_diamond_ore': F4,
    'spelunkery:diorite_diamond_ore': F4, 'spelunkery:granite_diamond_ore': F4, 'spelunkery:tuff_diamond_ore': F4,
    'spelunkery:smooth_basalt_diamond_ore': F4 } },
  emeraude: { seuil: 500, objets: { // montagnes : moyen 334, p99,9 467 (le commerce villageois n'est pas compté)
    'minecraft:emerald': 1, 'minecraft:emerald_block': 9, 'spelunkery:rough_emerald': 1,
    'spelunkery:rough_emerald_block': 9, 'spelunkery:rough_emerald_shard': 1 / 9,
    'minecraft:emerald_ore': F4, 'minecraft:deepslate_emerald_ore': F4, 'spelunkery:andesite_emerald_ore': F4,
    'spelunkery:diorite_emerald_ore': F4, 'spelunkery:granite_emerald_ore': F4, 'spelunkery:tuff_emerald_ore': F4 } },
  or: { seuil: 8000, objets: { // badlands : moyen 746, p99,9 1208 (y 39) ; veines d'or du Nether (Spelunkery) estimées ~7500
    'minecraft:gold_ingot': 1, 'minecraft:gold_block': 9, 'minecraft:gold_nugget': 1 / 9,
    'minecraft:raw_gold': 1, 'minecraft:raw_gold_block': 9, 'spelunkery:raw_gold_nugget': 1 / 9,
    'minecraft:gold_ore': F4, 'minecraft:deepslate_gold_ore': F4, 'minecraft:nether_gold_ore': 1.2,
    'spelunkery:andesite_gold_ore': F4, 'spelunkery:diorite_gold_ore': F4, 'spelunkery:granite_gold_ore': F4,
    'spelunkery:tuff_gold_ore': F4 } },
  netherite: { seuil: 100, objets: { // premier palier, en débris : estimation minage TNT/lits, Incendium double les petits filons
    'minecraft:ancient_debris': 1, 'minecraft:netherite_scrap': 1, 'minecraft:netherite_ingot': 4,
    'minecraft:netherite_block': 36 } },
  pomme_doree: { seuil: 32, objets: { 'minecraft:golden_apple': 1 } },
  pomme_doree_enchantee: { seuil: 4, objets: { 'minecraft:enchanted_golden_apple': 1 } },
  totem: { seuil: 4, objets: { 'minecraft:totem_of_undying': 1 } },
  etoile_du_nether: { seuil: 3, objets: { 'minecraft:nether_star': 1 } },
  elytres: { seuil: 2, objets: { 'minecraft:elytra': 1 } },
  fiole_xp: { seuil: 256, objets: { 'minecraft:experience_bottle': 1 } }
}
const FAMILLE = {} // id d'objet -> [famille, poids]
Object.keys(GAINS).forEach(f => Object.keys(GAINS[f].objets).forEach(id => { FAMILLE[id] = [f, GAINS[f].objets[id]] }))

const UID = 'lezoo_uid'
const historique = {}  // uuid joueur -> [{t, n: {id: quantité}}]
const dejaSignale = {} // clé -> t de la dernière alerte (évite de répéter la même toutes les 5 s)
const plancher = {}    // uuid joueur -> {t, n} : quantités avant la mort, pour ne pas compter la tombe récupérée comme un gain
const sessions = {}    // uuid joueur -> conteneur ouvert : {menu, inv, cont, marchand} (comptes à l'ouverture)
const sorti = {}       // uuid joueur -> {famille: total sorti des conteneurs ou reçu des marchands}, retiré des comptes
let MerchantMenu = null
try { MerchantMenu = Java.loadClass('net.minecraft.world.inventory.MerchantMenu') } catch (err) { console.info('[FLAG] MerchantMenu introuvable') }

// KubeJS bloque java.net : l'envoi passe par la bibliothèque lezooflags (D:\Tools\le-zoo-flags).
let discord = null
try { discord = Java.loadClass('fr.timoyo.lezooflags.Discord') } catch (err) { console.info('[FLAG] lezooflags absent, pas d\'envoi Discord') }

PlayerEvents.respawned(e => {
  let uuid = String(e.player.getGameProfile().getId())
  let h = historique[uuid]
  if (h && h.length) plancher[uuid] = { t: Math.floor(Date.now() / 1000), n: h[h.length - 1].n }
})

function signaler(server, cle, t, msg) {
  if (dejaSignale[cle] !== undefined && t - dejaSignale[cle] < FENETRE_S) return
  dejaSignale[cle] = t
  console.warn('[FLAG] ' + msg)
  server.players.forEach(p => { if (p.hasPermissions(2)) p.tell('§c[FLAG]§r ' + msg) })
  if (discord) discord.post('🚩 ' + msg)
}

function nouvelUid() {
  return Date.now().toString(36) + '-' + Math.floor(Math.random() * 2147483647).toString(36)
}

function ajouter(c, s) {
  if (s.isEmpty()) return
  let fp = FAMILLE[String(s.id)]
  if (fp) c[fp[0]] = (c[fp[0]] || 0) + s.getCount() * fp[1]
}

function compterJoueur(p) {
  let c = {}
  ;[p.getInventory(), p.getEnderChestInventory()].forEach(cont => {
    for (let i = 0; i < cont.getContainerSize(); i++) ajouter(c, cont.getItem(i))
  })
  return c
}

// Cases d'un menu hors inventaire et coffre de l'Ender du joueur.
function compterMenu(p, menu) {
  let c = {}, inv = p.getInventory(), ender = p.getEnderChestInventory(), slots = menu.slots
  for (let k = 0; k < slots.size(); k++) {
    let sl = slots.get(k)
    if (sl.container != inv && sl.container != ender) ajouter(c, sl.getItem())
  }
  return c
}

// Gain du joueur depuis l'ouverture qui vient du conteneur : borné par ce que le conteneur a perdu (une copie qui laisse
// le coffre plein reste comptée) ; chez un marchand, tout le gain.
function creditSession(p, s) {
  let inv = compterJoueur(p), cont = s.marchand ? null : compterMenu(p, s.menu), r = {}
  Object.keys(GAINS).forEach(f => {
    let gain = (inv[f] || 0) - (s.inv[f] || 0)
    if (gain > 0) r[f] = s.marchand ? gain : Math.min(gain, Math.max(0, (s.cont[f] || 0) - (cont[f] || 0)))
  })
  return r
}

PlayerEvents.inventoryOpened(e => {
  let p = e.player, m = e.inventoryContainer
  if (m === p.inventoryMenu) return
  let marchand = MerchantMenu !== null && m instanceof MerchantMenu
  sessions[String(p.getGameProfile().getId())] = { menu: m, inv: compterJoueur(p), cont: marchand ? null : compterMenu(p, m), marchand: marchand }
})

PlayerEvents.inventoryClosed(e => {
  let uuid = String(e.player.getGameProfile().getId()), s = sessions[uuid]
  if (!s) return
  delete sessions[uuid]
  let r = creditSession(e.player, s), c = (sorti[uuid] = sorti[uuid] || {})
  Object.keys(r).forEach(f => { c[f] = (c[f] || 0) + r[f] })
})

// Parcourt un conteneur ; lieu(i) nomme l'emplacement. tamponner : pose l'identifiant sur les objets non empilables.
function lire(cont, lieu, vus, comptes, tamponner) {
  for (let i = 0; i < cont.getContainerSize(); i++) {
    let s = cont.getItem(i)
    if (s.isEmpty()) continue
    if (comptes) ajouter(comptes, s)
    if (s.getMaxStackSize() !== 1) continue
    let tag = s.getNbt() // KubeJS renomme ItemStack.getTag en getNbt (@RemapForJS) : getTag n'existe pas côté script
    if (!tag || !tag.contains(UID)) {
      if (!tamponner) continue
      tag = s.getOrCreateTag()
      tag.putString(UID, nouvelUid())
    }
    let uid = String(tag.getString(UID))
    let ou = lieu(i)
    if (!vus[uid]) vus[uid] = { id: String(s.id), lieux: {} }
    vus[uid].lieux[ou] = true
  }
}

ServerEvents.tick(e => {
  let server = e.server
  if (server.tickCount % SCAN_TICKS !== 0) return
  let t = Math.floor(Date.now() / 1000)
  let vus = {}

  server.players.forEach(p => {
    if (p.isCreative() || p.isSpectator()) return
    let nom = String(p.getGameProfile().getName())
    let uuid = String(p.getGameProfile().getId())
    let inv = p.getInventory()
    let ender = p.getEnderChestInventory()
    let comptes = {}
    lire(inv, i => nom + ' inventaire#' + i, vus, comptes, true)
    lire(ender, i => nom + ' ender#' + i, vus, comptes, false)

    // Conteneur ouvert (coffre, machine, stockage de mod) : ses cases hors inventaire et coffre de l'Ender.
    // La clé String(conteneur) est la même pour deux joueurs qui regardent le même coffre.
    let menu = p.containerMenu
    if (menu !== p.inventoryMenu) {
      let slots = menu.slots
      for (let k = 0; k < slots.size(); k++) {
        let sl = slots.get(k)
        if (sl.container == inv || sl.container == ender) continue
        let s = sl.getItem()
        if (s.isEmpty() || s.getMaxStackSize() !== 1) continue
        let tag = s.getNbt()
        if (!tag || !tag.contains(UID)) continue
        let uid = String(tag.getString(UID))
        if (!vus[uid]) vus[uid] = { id: String(s.id), lieux: {} }
        vus[uid].lieux['conteneur ' + String(sl.container) + '#' + sl.getContainerSlot()] = true
      }
    }

    // Retire ce qui vient des conteneurs et des marchands (sessions fermées, plus la session en cours).
    let ses = sessions[uuid], deja = sorti[uuid] || {}
    let enCours = ses && ses.menu === menu ? creditSession(p, ses) : {}
    Object.keys(GAINS).forEach(f => { comptes[f] = (comptes[f] || 0) - (deja[f] || 0) - (enCours[f] || 0) })

    // Gains : quantité actuelle moins le minimum vu dans la fenêtre.
    let h = (historique[uuid] = (historique[uuid] || []).filter(x => t - x.t <= FENETRE_S))
    h.push({ t: t, n: comptes })
    let pl = plancher[uuid] && t - plancher[uuid].t <= FENETRE_S ? plancher[uuid] : null
    Object.keys(GAINS).forEach(f => {
      let now = comptes[f] || 0
      let min = now
      h.forEach(x => {
        let n = x.n[f] || 0
        min = Math.min(min, pl && x.t >= pl.t ? Math.max(n, pl.n[f] || 0) : n)
      })
      if (now - min > GAINS[f].seuil)
        signaler(server, 'gain:' + uuid + ':' + f, t,
          nom + ' a gagné ' + Math.round(now - min) + ' ' + f + ' en moins de ' + FENETRE_S / 60 + ' min (seuil ' + GAINS[f].seuil + ')')
    })
  })

  Object.keys(vus).forEach(uid => {
    let lieux = Object.keys(vus[uid].lieux)
    if (lieux.length > 1)
      signaler(server, 'dup:' + uid, t, 'objet dupliqué ' + vus[uid].id + ' (' + uid + ') vu à ' + lieux.length + ' endroits : ' + lieux.join(', '))
  })
})
