// Le ZOO : signalement des objets dupliqués et des gains anormaux (serveur seulement).
// Signale, ne sanctionne pas : chaque alerte va dans logs/kubejs/server.log (préfixe [FLAG]), dans le chat des ops en ligne
// et sur Discord si le serveur a mods/lezooflags-*.jar et l'URL d'un webhook dans lezoo_webhook.txt (racine du serveur).
//
// 1. Duplication : chaque objet non empilable porte un identifiant unique (NBT lezoo_uid), posé la première fois qu'il passe
//    dans un inventaire de joueur. Le même identifiant vu à deux endroits en même temps (inventaires, coffres de l'Ender,
//    conteneurs ouverts par un joueur) = copie.
// 2. Quantité : pour les objets de valeur de GAINS, gain net (inventaire + coffre de l'Ender) sur FENETRE_S secondes au-delà du seuil.
//    Un joueur qui vide son propre stockage peut déclencher l'alerte : à vérifier avant de conclure.
// Joueurs en créatif ou spectateur ignorés. Contenu des sacs et shulkers non lu (NBT imbriqué).

// Rhino (KubeJS 6) garde la valeur du premier tour pour un const déclaré dans une boucle : let partout hors du niveau racine.
const SCAN_TICKS = 100   // un passage toutes les 5 s
const FENETRE_S = 600    // fenêtre de gain : 10 min
const GAINS = {          // gain net maximal sur la fenêtre, à recaler selon les retours
  'minecraft:diamond': 64,
  'minecraft:diamond_block': 8,
  'minecraft:emerald': 128,
  'minecraft:emerald_block': 16,
  'minecraft:ancient_debris': 16,
  'minecraft:netherite_scrap': 16,
  'minecraft:netherite_ingot': 8,
  'minecraft:netherite_block': 2,
  'minecraft:golden_apple': 32,
  'minecraft:enchanted_golden_apple': 4,
  'minecraft:totem_of_undying': 4,
  'minecraft:nether_star': 3,
  'minecraft:elytra': 2,
  'minecraft:experience_bottle': 256
}

const UID = 'lezoo_uid'
const historique = {}  // uuid joueur -> [{t, n: {id: quantité}}]
const dejaSignale = {} // clé -> t de la dernière alerte (évite de répéter la même toutes les 5 s)
const plancher = {}    // uuid joueur -> {t, n} : quantités avant la mort, pour ne pas compter la tombe récupérée comme un gain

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

// Parcourt un conteneur ; lieu(i) nomme l'emplacement. tamponner : pose l'identifiant sur les objets non empilables.
function lire(cont, lieu, vus, comptes, tamponner) {
  for (let i = 0; i < cont.getContainerSize(); i++) {
    let s = cont.getItem(i)
    if (s.isEmpty()) continue
    if (comptes) {
      let id = String(s.id)
      if (GAINS[id] !== undefined) comptes[id] = (comptes[id] || 0) + s.getCount()
    }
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

    // Gains : quantité actuelle moins le minimum vu dans la fenêtre.
    let h = (historique[uuid] = (historique[uuid] || []).filter(x => t - x.t <= FENETRE_S))
    h.push({ t: t, n: comptes })
    let pl = plancher[uuid] && t - plancher[uuid].t <= FENETRE_S ? plancher[uuid] : null
    Object.keys(GAINS).forEach(id => {
      let now = comptes[id] || 0
      let min = now
      h.forEach(x => {
        let n = x.n[id] || 0
        min = Math.min(min, pl && x.t >= pl.t ? Math.max(n, pl.n[id] || 0) : n)
      })
      if (now - min > GAINS[id])
        signaler(server, 'gain:' + uuid + ':' + id, t,
          nom + ' a gagné ' + (now - min) + ' ' + id + ' en moins de ' + FENETRE_S / 60 + ' min (seuil ' + GAINS[id] + ')')
    })
  })

  Object.keys(vus).forEach(uid => {
    let lieux = Object.keys(vus[uid].lieux)
    if (lieux.length > 1)
      signaler(server, 'dup:' + uid, t, 'objet dupliqué ' + vus[uid].id + ' (' + uid + ') vu à ' + lieux.length + ' endroits : ' + lieux.join(', '))
  })
})
