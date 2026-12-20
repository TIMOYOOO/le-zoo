// Le ZOO : recharge sur le Bâton de manipulation (Cult of Azazel), codé en dur sans config dans le mod.
// Accroupi : invoque 5 wither skeletons (équipés, sans durée de vie, 50 de durabilité). Debout : attire la cible à 15 blocs.
// Le mod pose déjà 40 ticks sur l'objet ; une recharge d'objet vanilla bloquerait les deux modes ensemble, d'où deux dates par joueur.
const MANIP_CD = { summon: 2400, pull: 300 }  // ticks : 120 s et 15 s

ItemEvents.rightClicked('netherman:manipulator_stick', e => {
  const p = e.player
  const mode = p.crouching ? 'summon' : 'pull'
  const key = 'lz_manip_' + mode
  const now = e.level.time
  const left = p.persistentData.getLong(key) - now
  if (left > 0) {
    p.setStatusMessage('§cBâton de manipulation : ' + Math.ceil(left / 20) + ' s')
    e.cancel()
    return
  }
  p.persistentData.putLong(key, now + MANIP_CD[mode])
})
