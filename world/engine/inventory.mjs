// Legacy items held through give can have no entity or registered label.
const legacyNames = new Map([
  ['item:a10_ledger_roll', '空仓账卷'],
  ['item:alma_parcel', '阿尔玛托带的布包'],
  ['item:bone', '半截骨头'],
  ['item:bread', '半块面包'],
  ['item:herb_bundle', '一包退烧药'],
  ['item:iron_hoop', '铁箍'],
  ['item:lamp', '铜皮提灯'],
  ['item:letter_rest', '剩下的半张信'],
  ['item:lode_note', '洛德的字条'],
  ['item:old_log', '一截旧桨'],
  ['item:pelt', '新皮子'],
  ['item:pelt_old', '沃的旧皮子'],
  ['item:petition_blank', '阿德里安那张未签的纸'],
  ['item:pickle_jar', '一坛腌萝卜'],
  ['item:pink_flower', '粉花'],
  ['item:purse', '渡口那包钱'],
  ['item:rain_cape', '蓑衣'],
  ['item:relay_bundle', '油布包里的册子'],
  ['item:rope_marta', '玛尔塔的晾衣绳'],
  ['item:rope_zhou', '老周的绳子'],
  ['item:salt_packet', '一包盐'],
  ['item:wine_flask', '一壶酒'],
  ['item:yard_key', '院门钥匙'],
])

export function itemName(world, id) {
  return world.entities.get(id)?.name ?? world.manifest.names.find(row => row.id === id)?.label ?? legacyNames.get(id) ?? id
}

const inventoryBySnapshot = new WeakMap()

// Query a published snapshot from start or play, after all effects have resolved.
export function playerInventory(world, snapshot) {
  let items = inventoryBySnapshot.get(snapshot)
  if (!items) {
    items = Object.freeze(Object.entries(snapshot.view.holders ?? {})
      .filter(([id, holder]) => id.startsWith('item:') && holder === 'player')
      .map(([id]) => id)
      .sort()
      .map(id => Object.freeze({ id, name: itemName(world, id) })))
    inventoryBySnapshot.set(snapshot, items)
  }
  return items
}
