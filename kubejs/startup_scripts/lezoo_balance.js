// Le ZOO : équilibrage posé par KubeJS (19/12). Sources : .tmp/bal3/prop/out_{ArmesAttributs,BuffsSansDegats}.csv, journal .tmp/bal3/applique/FixEquipement.csv
// Valeurs d'attaque = modificateur d'objet ; dégâts affichés = 1 + valeur.
// Le serveur doit avoir KubeJS + Rhino (startup_scripts) : sans eux rien de ceci ne s'applique.

const $Attributes = Java.loadClass('net.minecraft.world.entity.ai.attributes.Attributes')
const $AttributeModifier = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier')
const $Operation = Java.loadClass('net.minecraft.world.entity.ai.attributes.AttributeModifier$Operation')
const $MobEffectInstance = Java.loadClass('net.minecraft.world.effect.MobEffectInstance')
const $UUID = Java.loadClass('java.util.UUID')
const $ResourceLocation = Java.loadClass('net.minecraft.resources.ResourceLocation')
const $ForgeRegistries = Java.loadClass('net.minecraftforge.registries.ForgeRegistries')
const $Result = Java.loadClass('net.minecraftforge.eventbus.api.Event$Result')
const BASE_ATTACK_DAMAGE = $UUID.fromString('CB3F55D3-645C-4F38-A497-9C13A33DB5CF') // Item.BASE_ATTACK_DAMAGE_UUID

// ---- 1. Armes : remplace l'attaque de la main principale (ItemAttributeModifierEvent ; it.attackDamage d'ItemEvents.modification
// n'existe pas sur toutes les classes, ex. JadeAxeItem, et une erreur coupait tout le bloc) ----
const ATTACK = {
  'goblinstyranny:goblin_mace': 10,                 // masse gobeline 6 -> 10
  'goblinstyranny:goblin_upgraded_mace': 10,        // masse gobeline améliorée 9 -> 10
  'call_of_yucutan:obsidian_spear': 7.5,            // lance d'obsidienne 6 -> 7,5
  'call_of_yucutan:macuahuitl': 9,                  // macuahuitl 8 -> 9
  'call_of_yucutan:jade_axe': 9,                    // hache de jade 8,5 -> 9
  'call_of_yucutan:sentient_vine': 7,               // liane consciente 6 -> 7
  'iceandfire:dragonbone_sword': 8.5,               // épée os de dragon 7 -> 8,5
  'iceandfire:dragonbone_axe': 11,                  // hache os de dragon 9 -> 11
  'iceandfire:ghost_sword': 4.5,                    // épée fantôme 10 -> 4,5
  'iceandfire:dread_knight_sword': 9.5,             // épée chevalier de l'effroi 16 -> 9,5
  'iceandfire:dread_sword': 8.5,                    // épée de l'effroi 4 -> 8,5
  'iceandfire:amphithere_macuahuitl': 7,            // macuahuitl d'amphithère 4 -> 7
  'mythicupgrades:aquamarine_sword': 8.5,           // 7 -> 8,5
  'mythicupgrades:aquamarine_axe': 11,              // 9 -> 11
  'mythicupgrades:peridot_sword': 8.5,              // 7 -> 8,5
  'mythicupgrades:peridot_axe': 11,                 // 9 -> 11
  'mythicupgrades:citrine_sword': 8.5,              // 7 -> 8,5
  'mythicupgrades:citrine_axe': 11,                 // 9 -> 11
  'mythicupgrades:topaz_sword': 8.5,                // 7 -> 8,5
  'mythicupgrades:topaz_axe': 11,                   // 9 -> 11
  'mythicupgrades:ruby_sword': 7.5,                 // 7 -> 7,5
  'mythicupgrades:ruby_axe': 9.5,                   // 9 -> 9,5
  'mythicupgrades:sapphire_axe': 11,                // 10 -> 11
  'mythicupgrades:ametrine_sword': 11,              // 7 -> 11
  'mythicupgrades:ametrine_axe': 13,                // 9 -> 13
  'mythicupgrades:jade_sword': 9.8,                 // jade épée 8 -> 10,8 affichés (1 + 9,8)
  'mythicupgrades:jade_axe': 12.5,                  // jade hache 10 -> 13,5 affichés (1 + 12,5)
  'minecraft:trident': 8.5,                         // trident 8 -> 8,5 (le trident lancé garde 8)
  'companions:crystallized_blood_scythe': 8.5,      // faux de sang cristallisé 5 -> 8,5
  'nethersdelight:diamond_machete': 7,              // machette diamant 5 -> 7
  'stormborn:aethelbrand': 14.5,                    // Aethelbrand 13 -> 14,5
  'cataclysm:athame': 5.5,                    // dague Athame 4 -> 5,5
  'irons_spellbooks:magehunter': 7,           // Chasse-mage 6 -> 7
  'irons_spellbooks:keeper_flamberge': 11,    // flamberge du gardien 10 -> 11
  'irons_spellbooks:blood_staff': 15,         // sceptre du Roi Mort 7 -> 15 (corps à corps du bâton, DOUTE signalé par l'audit)
  'alexsmobs:tendon_whip': 9,                 // fouet en tendon 4 -> 9
  'block_factorys_bosses:large_sword': 19.5,  // grande épée 11 -> 19,5
  'cataclysm:coral_spear': 12.6,              // lance de corail ~7 -> 12,6 (13,6 affichés) ; classe Item à table privée
  'cataclysm:coral_bardiche': 12.6,           // vouge de corail idem
}
;['axe', 'column', 'column_forest', 'column_frost', 'hammer', 'trunk', 'trunk_frost'].forEach(k => ATTACK['iceandfire:troll_weapon_' + k] = 18.5) // armes de troll 16 -> 18,5

// ---- 2. Armure : +delta sur le modificateur d'armure de chaque pièce (armures sans clé de config) ----
const ARMOR = {}
;['forest', 'frost', 'mountain'].forEach(k =>
  ['helmet', 'chestplate', 'leggings', 'boots'].forEach(p => ARMOR['iceandfire:' + k + '_troll_leather_' + p] = 1)) // cuir de troll 17 -> 21 total
;['helmet', 'chestplate', 'leggings', 'boots'].forEach(p => {
  ARMOR['l2complements:shulkerate_' + p] = 2   // shulkerate 20 -> 28 total
  ARMOR['l2complements:eternium_' + p] = 2     // eternium 20 -> 28 total
  ;['aquamarine', 'peridot', 'citrine', 'topaz', 'sapphire'].forEach(g => ARMOR['mythicupgrades:' + g + '_' + p] = 1) // 20 -> 24 total
})
ARMOR['royalvariations:royal_knight_cuirass'] = 1   // chevalier royal 22 -> 24 total (+1 plastron, +1 jambières)
ARMOR['royalvariations:royal_knight_leggings'] = 1

// ---- 3. Puissance de sort : valeur absolue (MULTIPLY_BASE) de chaque modificateur d'école / puissance / recharge ----
const POWER = {
  'irons_spellbooks:blaze_spell_book': { 'irons_spellbooks:fire_spell_power': 0.2 },            // 0,10 -> 0,20
  'irons_spellbooks:dragonskin_spell_book': { 'irons_spellbooks:ender_spell_power': 0.2 },      // 0,10 -> 0,20
  'irons_spellbooks:druidic_spell_book': { 'irons_spellbooks:nature_spell_power': 0.15 },       // 0,10 -> 0,15
  'irons_spellbooks:villager_spell_book': { 'irons_spellbooks:holy_spell_power': 0.15 },        // 0,10 -> 0,15
  'irons_spellbooks:ice_spell_book': { 'irons_spellbooks:ice_spell_power': 0.2 },               // 0,10 -> 0,20
  'irons_spellbooks:cursed_doll_spell_book': { 'irons_spellbooks:blood_spell_power': 0.15 },    // 0,10 -> 0,15
  'irons_spellbooks:netherite_spell_book': { 'irons_spellbooks:cooldown_reduction': 0.3 },      // 0,20 -> 0,30
  'irons_spellbooks:paladin_chestplate': { 'irons_spellbooks:spell_power': 0.2 },               // 0,10 -> 0,20
  'irons_spellbooks:infernal_sorcerer_chestplate': { 'irons_spellbooks:spell_power': 0.2 },     // 0,10 -> 0,20
  'irons_spellbooks:graybeard_staff': { 'irons_spellbooks:spell_power': 0.15 },                 // 0,10 -> 0,15
  'irons_spellbooks:artificer_cane': { 'irons_spellbooks:spell_power': 0.15 },                  // 0,10 -> 0,15
  'irons_spellbooks:cooldown_ring': { 'irons_spellbooks:cooldown_reduction': 0.3 },             // 0,15 -> 0,30
  'irons_spellbooks:betrayer_signet': { 'irons_spellbooks:eldritch_spell_power': 0.2 },         // 0,10 -> 0,20
  'iaf_spellbooks:dragonmancers_oathbook': { 'irons_spellbooks:spell_power': 0.4 },             // 0,20 -> 0,40
  'traveloptics:nightstalkers_band': { 'irons_spellbooks:eldritch_spell_power': 0.3 },          // 0,15 -> 0,30
  'traveloptics:azure_ignition_bracelet': { 'irons_spellbooks:fire_spell_power': 0.3 },         // 0,15 -> 0,30
  'traveloptics:energy_unbound_necklace': { 'irons_spellbooks:lightning_spell_power': 0.3 },    // 0,15 -> 0,30
  'traveloptics:sigil_of_the_spider_sorcerer': { 'irons_spellbooks:nature_spell_power': 0.3 },  // 0,15 -> 0,30
  'traveloptics:firestorm_ring': { 'irons_spellbooks:fire_spell_power': 0.3 },                  // 0,15 -> 0,30
  'traveloptics:collar_of_the_turning_tide': { 'irons_spellbooks:water_spell_power': 0.3 },     // 0,15 -> 0,30
  'traveloptics:guided_currents_ring': { 'irons_spellbooks:water_spell_power': 0.3 },           // 0,15 -> 0,30
  'traveloptics:salted_depths_ring': { 'irons_spellbooks:water_spell_power': 0.2, 'irons_spellbooks:lightning_spell_power': 0.1 }, // 0,10 / 0,05 -> 0,20 / 0,10
  'traveloptics:necklace_of_trilune_accord': {                                                  // 0,05 -> 0,10
    'irons_spellbooks:fire_spell_power': 0.1, 'irons_spellbooks:nature_spell_power': 0.1, 'irons_spellbooks:water_spell_power': 0.1
  }
}

// Remplace chaque modificateur de `attr` par un modificateur de même UUID/nom/opération dont le montant vaut f(ancien).
function rewrite(e, attr, f) {
  const old = e.getModifiers().get(attr).toArray()
  for (let i = 0; i < old.length; i++) {
    let m = old[i]
    e.removeModifier(attr, m)
    e.addModifier(attr, new $AttributeModifier(m.getId(), m.getName(), f(m), m.getOperation()))
  }
}

function setAttack(e, dmg) {
  const old = e.getModifiers().get($Attributes.ATTACK_DAMAGE).toArray()
  for (let i = 0; i < old.length; i++) {
    if (String(old[i].getOperation()) == 'ADDITION') e.removeModifier($Attributes.ATTACK_DAMAGE, old[i])
  }
  e.addModifier($Attributes.ATTACK_DAMAGE, new $AttributeModifier(BASE_ATTACK_DAMAGE, 'Weapon modifier', dmg, $Operation.ADDITION))
}

function applyPower(e, id) {
  const spec = POWER[id]
  if (spec === undefined) return
  for (const attrId in spec) {
    let attr = $ForgeRegistries.ATTRIBUTES.getValue(new $ResourceLocation(attrId))
    rewrite(e, attr, () => spec[attrId])
  }
}

ForgeEvents.onEvent('net.minecraftforge.event.ItemAttributeModifierEvent', e => {
  const id = String(e.itemStack.id)
  const slot = String(e.slotType)
  if (ATTACK[id] !== undefined && slot == 'MAINHAND') setAttack(e, ATTACK[id])
  if (ARMOR[id] !== undefined) rewrite(e, $Attributes.ARMOR, m => m.getAmount() + ARMOR[id])
  applyPower(e, id)
})

// Curios : livres de sorts, anneaux, colliers, bracelets
ForgeEvents.onEvent('top.theillusivec4.curios.api.event.CurioAttributeModifierEvent', e => {
  applyPower(e, String(e.itemStack.id))
})

// ---- 4. Bière Haley : l'effet est codé en dur dans l'objet (ObjectRegistry), aucune recette ni donnée ne le retire : l'effet de vol n'est plus appliqué ----
ForgeEvents.onEvent('net.minecraftforge.event.entity.living.MobEffectEvent$Applicable', e => {
  if (String(e.getEffectInstance().getEffect().getDescriptionId()) == 'effect.brewery.haley') e.setResult($Result.DENY)
})

// ---- 5. Charmes de Born in Chaos (clic droit, 1 Esprit éthéré, recharge 60 s, effet 90 s : disponibilité permanente) : l'effet est codé en dur dans la procédure, aucune config.
// Signature = durée 1800 + amplificateur du charme, côté serveur seulement ; l'effet d'origine est refusé et remplacé. Force III (+9) -> Force I (+3) ; Rampage (Fureur) 90 s -> 30 s ----
const CHARM_EFFECTS = {
  'minecraft:strength': { amp: 2, dur: 1800, newAmp: 0, newDur: 1800 },
  'born_in_chaos_v1:medium_rampage': { amp: 0, dur: 1800, newAmp: 0, newDur: 600 }
}
ForgeEvents.onEvent('net.minecraftforge.event.entity.living.MobEffectEvent$Applicable', e => {
  const entity = e.getEntity()
  if (entity.level.isClientSide()) return
  const inst = e.getEffectInstance()
  const effect = inst.getEffect()
  const c = CHARM_EFFECTS[String($ForgeRegistries.MOB_EFFECTS.getKey(effect))]
  if (!c || inst.getAmplifier() != c.amp || inst.getDuration() != c.dur) return
  e.setResult($Result.DENY)
  entity.addEffect(new $MobEffectInstance(effect, c.newDur, c.newAmp))
})

// ---- 6. Nourriture (Alex's Mobs Delight, effets codés en dur) : Chance ramenée au niveau II, durées inchangées.
// setFoodProperties part des valeurs du mod (faim, saturation, Force I du burger gardées) ; `it.foodProperties = …` lève une erreur qui bloque le démarrage ----
ItemEvents.modification(e => {
  e.modify('alexsmobsdelight:cheese_seal_stick', it => {   // Chance V -> II, 10 s
    it.setFoodProperties(f => f.removeEffect('minecraft:luck').effect('minecraft:luck', 200, 1, 1))
  })
  e.modify('alexsmobsdelight:cheese_seal_burger', it => {  // Chance III -> II, 90 s
    it.setFoodProperties(f => f.removeEffect('minecraft:luck').effect('minecraft:luck', 1800, 1, 1))
  })
})
