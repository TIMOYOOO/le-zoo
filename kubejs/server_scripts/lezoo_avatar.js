// Le ZOO Spells : rituel de l'Avatar de la sainte carotte.
// Parchemin « Apparition de la sainte carotte » niveau 5 + Graine sacrée (butin du Champion) -> parchemin « Avatar de la sainte carotte » niveau 1.
// Le NBT du parchemin Iron's est `irons_spellbooks:spell_container` ({data:[{id,index,level,locked}], maxSpells, spellWheel, mustEquip}).
// weakNBT = correspondance partielle : seuls l'id et le niveau 5 sont exigés.
ServerEvents.recipes(e => {
  e.shapeless(
    Item.of('irons_spellbooks:scroll', "{'irons_spellbooks:spell_container':{maxSpells:1,spellWheel:0b,mustEquip:0b,improved:0b,data:[{id:'lezoospells:carrot_avatar',index:0,level:1,locked:1b}]}}"),
    [
      Item.of('irons_spellbooks:scroll', "{'irons_spellbooks:spell_container':{data:[{id:'lezoospells:holy_carrot',level:5}]}}").weakNBT(),
      'lezoospells:sacred_seed'
    ]
  ).id('lezoospells:carrot_avatar_ritual')
})
