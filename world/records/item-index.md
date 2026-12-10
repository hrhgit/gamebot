# 物品索引

本表收录撰写时在 `content/world.json` 与 `content/parts/*.json` 引用的 92 个 `item:` 编号，共有 33 个编号存在把物品交给玩家的持有写入。现有实体名与登记名优先。没有登记名称的条目以正文用词编目。

「初始持有或场景」列说明开局的持有人或玩家能找到该东西的地方。开局持有表只记了阿尔玛的铁箍和巴托手里的半张信。场景、对白和知识可以提到物品，只有持有表实际写给玩家时才进入背包。后续交付或移出背包的效果列在「取得方式、后续持有或用途」栏。

| 编号 | 显示名 | 初始持有或场景 | 取得方式、后续持有或用途 | 内容出处 |
| --- | --- | --- | --- | --- |
| `item:a10_ledger_roll` | 空仓账卷 | 银冠堡，塞维尔处 | 空仓支线里答应替他收着纸卷（promise_hold）时取得 | [a10-granary.json](../content/parts/a10-granary.json) |
| `item:alma_parcel` | 阿尔玛托带的布包 | 铁匠铺，阿尔玛 | 问阿尔玛有没有东西要带给洛恩可取得（parcel）；可交给银冠堡的洛恩 | [a2.json](../content/parts/a2.json)、[a1-castle.json](../content/parts/a1-castle.json) |
| `item:ash_heap` | 南街的灰堆 | 柳渡·南街 | 原地翻查，可从中取得剩下的半张信 | [world.json](../content/world.json)、[a2-letter.json](../content/parts/a2-letter.json) |
| `item:barrels` | 十二只新桶 | 银冠城·箍桶铺 | 原地查看；市集收场可移到肉铺 | [a7-market.json](../content/parts/a7-market.json) |
| `item:bellows` | 风箱 | 铁匠铺，阿尔玛使用 | 可替她拉风箱，风箱本身只在对白里提到 | [a2.json](../content/parts/a2.json) |
| `item:blanket` | 卷起来的旧毯子 | 荒丘·地洞 | 原地查看 | [world.json](../content/world.json)、[a2-barrow.json](../content/parts/a2-barrow.json) |
| `item:boat` | 渡船 | 渡口栈桥，格里姆撑船 | 可乘船或查看；送人后可移到对岸，再返回栈桥 | [a1-ferryman.json](../content/parts/a1-ferryman.json) |
| `item:bone` | 半截骨头 | 荒丘·乱葬，土堆边 | 翻土堆取得（dig_bone）；可交给巫婆屋的莫尔佳 | [a2-marsh.json](../content/parts/a2-marsh.json) |
| `item:boots` | 六婶家的靴子 | 柳渡·南街，六婶处 | 对白里提到，另有门口那双靴子的对白引用 | [a3-door.json](../content/parts/a3-door.json) |
| `item:boundary_stone` | 界碑 | 西关·界碑 | 原地查看 | [a5-west.json](../content/parts/a5-west.json) |
| `item:bowl` | 碗 | 三只鸦客栈的玛尔塔处、巫婆屋的莫尔佳处 | 对白共用的编号 | [a2-letter.json](../content/parts/a2-letter.json)、[a2-marsh.json](../content/parts/a2-marsh.json) |
| `item:brass_bailer` | 铜舀子 | 沼泽·沉船，舱底水里，开局无持有人 | 摸舱底（kneel_in_water）时学到名字；带上岸（take_bailer）才进入背包；放回舱底（put_bailer_back）时移出背包 | [a12-wreck.json](../content/parts/a12-wreck.json) |
| `item:bread` | 半块面包 | 开局无持有人 | 静湖·石滩可在已持有时交给女孩；现有内容无玩家取得路径 | [a3-lake.json](../content/parts/a3-lake.json) |
| `item:bridge` | 石桥 | 石桥 | 对白中的编号，地图地点另用 loc:stone_bridge | [a2-caravan.json](../content/parts/a2-caravan.json)、[a2-letter.json](../content/parts/a2-letter.json) |
| `item:cage` | 柳条笼 | 银冠城·市集东头 | 原地查看，后续可被提走 | [a7-market.json](../content/parts/a7-market.json) |
| `item:cages` | 一排笼子 | 城南·水门外的营 | 原地查看或处理 | [a7-river.json](../content/parts/a7-river.json) |
| `item:cart` | 板车 | 西关·驿道，阿桑推的车 | 原地交互；阿桑的去向由支线决定 | [a5-west.json](../content/parts/a5-west.json)、[a5-people.json](../content/parts/a5-people.json) |
| `item:coin` | 铜板 | 玩家开局两枚，按数值记账 | 交易、报酬等改变 coins(player)，对白仍可用物品编号 | [world.json](../content/world.json)、[a1-ferryman.json](../content/parts/a1-ferryman.json) |
| `item:count_stone` | 记数石 | 荒丘·乱葬，无名鬼兵脚边 | 向鬼兵选择收起来（take_stone）；也可放回，持有人字段写为鬼兵 | [world.json](../content/world.json)、[a2-barrow.json](../content/parts/a2-barrow.json) |
| `item:cup` | 杯子 | 三只鸦客栈，老柯处 | 老柯对白里的杯子 | [a2-laoke.json](../content/parts/a2-laoke.json) |
| `item:door` | 钉死的门 | 柳渡·南街 | 原地交互 | [a3-door.json](../content/parts/a3-door.json) |
| `item:exemption_paper` | 保田的那张纸 | 柳渡村口，佩尔的保田线 | 当众读纸的行为和对白引用；相关凭据按知识记录 | [a3-ledger.json](../content/parts/a3-ledger.json) |
| `item:fire` | 火堆 | 松林·洼地，沃处 | 对白里的火堆 | [a2-pine.json](../content/parts/a2-pine.json) |
| `item:fountain` | 广场喷泉 | 银冠城·广场喷泉 | 原地查看或捞钱，钱按数值入账 | [a7-market.json](../content/parts/a7-market.json) |
| `item:goat` | 羊 | 柳渡·井台，玛尔塔提及 | 对白引用 | [a3-women.json](../content/parts/a3-women.json) |
| `item:goods` | 车上的货 | 柳渡村口，老周车上 | 对白引用 | [a3-well.json](../content/parts/a3-well.json) |
| `item:grave` | 土堆 | 荒丘·乱葬 | 原地查看或翻找，可挖到半截骨头 | [world.json](../content/world.json)、[a2-marsh.json](../content/parts/a2-marsh.json) |
| `item:hairband` | 一直不干的发带 | 静湖·石滩 | 可放回女孩脚边，持有人字段写为女孩；无玩家取得路径 | [a3-lake.json](../content/parts/a3-lake.json) |
| `item:herb_bundle` | 一包退烧药 | 银冠城·药市，药摊 | 买、讲价或抢药取得（buy_herb、haggle_herb、snatch_herb）；可交给抱孩子的女人 | [a1-silver.json](../content/parts/a1-silver.json) |
| `item:herb_stall` | 药摊 | 银冠城·药市 | 原地交互，卖的是退烧药 | [a1-silver.json](../content/parts/a1-silver.json) |
| `item:horse_trough` | 石槽 | 官道·旧驿亭 | 原地交互，槽底另有干鞋 | [a8-road.json](../content/parts/a8-road.json) |
| `item:iron` | 铁料 | 铁匠铺的阿尔玛与商队送铁线 | 通过对白、车队事件和事实记录 | [a2.json](../content/parts/a2.json) |
| `item:iron_hoop` | 铁箍 | 开局由阿尔玛持有 | 铁匠铺答应看她儿子、拉风箱或催她做铁箍可取得（promise_son、pull_bellows、press_her）；可交格里姆修桨 | [world.json](../content/world.json)、[a2.json](../content/parts/a2.json)、[a1-ferryman.json](../content/parts/a1-ferryman.json) |
| `item:lamp` | 铜皮提灯 | 沼泽·沉船，舱口 | 取下提灯（take_lamp）；松林的沃能认出它 | [a2-marsh.json](../content/parts/a2-marsh.json)、[a2-pine.json](../content/parts/a2-pine.json) |
| `item:ledger` | 过所簿 | 西关·驿铺 | 原地查看；立绳后的事件可移动到界碑 | [a5-west.json](../content/parts/a5-west.json)、[a5-west-events.json](../content/parts/a5-west-events.json) |
| `item:left_shoes` | 槽底草下的干鞋 | 官道·旧驿亭，石槽下，按剧情显现 | 从槽底拿走（take_left_shoes） | [a8-road.json](../content/parts/a8-road.json) |
| `item:letter_half` | 半张烧焦的信 | 小礼拜堂，祭坛下 | 读信取得（read）；可单独或和另一半一起交给三只鸦客栈的玛尔塔 | [world.json](../content/world.json)、[a2-letter.json](../content/parts/a2-letter.json) |
| `item:letter_rest` | 剩下的半张信 | 开局由巴托持有 | 在车阵跟巴托谈（deal_letter），或在柳渡·南街翻灰（dig）；可交玛尔塔或当面烧掉 | [world.json](../content/world.json)、[a2-caravan.json](../content/parts/a2-caravan.json)、[a2-letter.json](../content/parts/a2-letter.json) |
| `item:lode_note` | 洛德的字条 | 银冠堡，洛德处 | 向欠你人情的洛德要字条（lode_owes_note） | [a1-castle.json](../content/parts/a1-castle.json) |
| `item:log` | 旧木头 | 渡口，格里姆提及 | 对白里所需木料的编号；实际取得的东西记为 item:old_log | [a1-ferryman.json](../content/parts/a1-ferryman.json)、[a2.json](../content/parts/a2.json) |
| `item:morga_bones` | 门梁上那串骨头和铜片 | 沼泽·巫婆屋，门梁上 | 原地查看、交互，莫尔佳另给玩家的是一小片骨 | [a12-morga.json](../content/parts/a12-morga.json) |
| `item:morga_chip` | 一小片骨 | 沼泽·巫婆屋，莫尔佳处 | 放下一枚铜板（hang_coin），莫尔佳从门梁的绳上解下一片递给玩家；老呱和林口的图恩各有回应 | [a12-morga.json](../content/parts/a12-morga.json) |
| `item:mothers_bundle` | 蓝布包袱 | 柳渡村口 | 原地交互 | [a3-bundle.json](../content/parts/a3-bundle.json) |
| `item:north_bundle` | 门边的布包 | 银冠城·北门 | 原地交互 | [a5-north.json](../content/parts/a5-north.json) |
| `item:north_stone` | 门底下那块石头 | 银冠城·北门 | 原地查看 | [a5-north.json](../content/parts/a5-north.json) |
| `item:note` | 交给总管的那张纸 | 银冠堡·外庭，总管处 | 交纸行为的叙事编号；相关凭据按知识记录 | [a1-castle.json](../content/parts/a1-castle.json) |
| `item:notice` | 界石上的告示 | 柳渡村口 | 原地阅读 | [world.json](../content/world.json) |
| `item:oar` | 渡船的桨 | 渡口栈桥 | 夺桨成功（force）时取得 | [world.json](../content/world.json)、[a1-ferryman.json](../content/parts/a1-ferryman.json) |
| `item:old_log` | 一截旧桨 | 铁匠铺，阿尔玛处 | 问阿尔玛要旧木头（old_log）；交给格里姆接桨时移出背包 | [a2.json](../content/parts/a2.json)、[a1-ferryman.json](../content/parts/a1-ferryman.json) |
| `item:old_pin` | 旧销子 | 西关·驿铺，马厩横梁 | 取下销子（take_pin），或向界碑旁的老焦买（buy_pin）；穿销失败会移出背包；成功时目前仍记玩家持有 | [a5-west.json](../content/parts/a5-west.json)、[a5-people.json](../content/parts/a5-people.json) |
| `item:old_zhou_cart` | 老周的车 | 柳渡村口 | 原地交互；老周出发后可移到官道北段 | [a3-well.json](../content/parts/a3-well.json) |
| `item:peer_ledger` | 佩尔的簿子 | 柳渡村口，佩尔处 | 翻簿或询问，剧情记录按知识与事实保存 | [a3-ledger.json](../content/parts/a3-ledger.json) |
| `item:pelt` | 新皮子 | 黑松林·林口营地，图恩处 | 花两枚铜板买（ask_pelts）；可给洼地里的沃 | [a2-pine.json](../content/parts/a2-pine.json) |
| `item:pelt_old` | 沃的旧皮子 | 松林·洼地，沃处 | 把新皮子交给沃后可由事件获赠（wo_gives_his_old_pelt）；可转交图恩 | [a2-pine.json](../content/parts/a2-pine.json) |
| `item:petition_blank` | 阿德里安那张未签的纸 | 银冠堡·大厅，阿德里安怀里 | 把金鹿买来的酒交给阿德里安（give_wine）时取得；可在大厅摊开和案上的纸比对 | [a9-hall.json](../content/parts/a9-hall.json) |
| `item:pickle_jar` | 一坛腌萝卜 | 银冠城·南仓，蒋嫂处 | 买腌萝卜（buy_her_pickles）；可以在饭铺交给韩嫂，现有交付只写事实和报酬，持有人仍记玩家 | [a4-jiang.json](../content/parts/a4-jiang.json)、[a4-eatery.json](../content/parts/a4-eatery.json) |
| `item:pig` | 最后一头猪 | 银冠城·肉铺 | 原地交互；售猪后可移到市集东头 | [a7-market.json](../content/parts/a7-market.json) |
| `item:pig_hauled` | 车上那头猪 | 银冠城·市集东头 | 售猪后的外观知识引用，与 item:pig 对应 | [a7-market.json](../content/parts/a7-market.json) |
| `item:pink_flower` | 粉花 | 银冠城·药市，妮处 | 买一朵她的花（buy_flower） | [a1-silver.json](../content/parts/a1-silver.json) |
| `item:plane` | 一把木刨 | 药市后巷·当铺，崔嫂处 | 出三枚铜板买（buy_plane） | [a7-lane.json](../content/parts/a7-lane.json) |
| `item:purse` | 渡口那包钱 | 渡口栈桥，格里姆的船板底下 | 答应替格里姆带去王城（take_purse）；可交给塞维尔 | [a1-ferryman.json](../content/parts/a1-ferryman.json)、[a1-castle.json](../content/parts/a1-castle.json) |
| `item:rain` | 雨 | 全局天气，小蒂提及 | 对白引用；停雨按事实记录 | [a3-women.json](../content/parts/a3-women.json) |
| `item:rain_cape` | 蓑衣 | 银冠城·南仓车马店，周麻子车上 | 买蓑衣（buy_cape）；盖盐车时移出背包 | [a4-salt.json](../content/parts/a4-salt.json) |
| `item:relay_book` | 驿簿 | 官道·旧驿亭，木匣里 | 原地翻看、写字和读回 | [a8-road.json](../content/parts/a8-road.json) |
| `item:relay_bundle` | 油布包里的册子 | 官道·旧驿亭，跑信人衣襟内 | 抢册子（take_bundle）成功或部分成功时取得；交还（give_bundle_back）后由跑信的孩子持有 | [a8-road.json](../content/parts/a8-road.json) |
| `item:relay_token` | 驿符 | 官道·旧驿亭，门框上或按剧情显现 | 摘下（take_token）；可给跑信的孩子，也可能由事件落到他手里 | [a8-road.json](../content/parts/a8-road.json) |
| `item:ring` | 素银戒指 | 静湖·守湖人小屋 | 收进怀里（take_ring、take_ring_late）；还到平石后按持有表移出背包 | [a3-lake.json](../content/parts/a3-lake.json)、[a1-ending.json](../content/parts/a1-ending.json) |
| `item:river` | 河水 | 石桥与柳渡浅水 | 对白引用 | [a2-caravan.json](../content/parts/a2-caravan.json)、[a2-se.json](../content/parts/a2-se.json) |
| `item:rope_marta` | 玛尔塔的晾衣绳 | 三只鸦客栈，玛尔塔处 | 借晾衣绳（borrow_marta_line）；可用来下井 | [a3-women.json](../content/parts/a3-women.json)、[a3-well.json](../content/parts/a3-well.json) |
| `item:rope_zhou` | 老周的绳子 | 柳渡村口，老周车上 | 买绳或为清井借绳（buy_rope、borrow_rope）；可用来下井 | [a3-well.json](../content/parts/a3-well.json) |
| `item:salt` | 商队车上的盐 | 坡下车阵，巴托处 | 货物对白引用，单包盐另用 item:salt_packet | [a2-caravan.json](../content/parts/a2-caravan.json) |
| `item:salt_carts` | 南墙根下的盐车 | 银冠城·南仓车马店 | 原地查看或盖蓑衣 | [a4-salt.json](../content/parts/a4-salt.json) |
| `item:salt_packet` | 一包盐 | 南仓车马店的佟嫂、南仓饭铺的韩嫂 | 向佟嫂买（buy_salt），或问韩嫂要余盐（ask_han_spare_salt）；给蒋家时移出背包 | [a4-salt.json](../content/parts/a4-salt.json)、[a4-eatery.json](../content/parts/a4-eatery.json)、[a4-yard.json](../content/parts/a4-yard.json) |
| `item:scale` | 南仓的公秤 | 银冠城·南仓车马店 | 原地查看或交互 | [a4-salt.json](../content/parts/a4-salt.json) |
| `item:seed_sack` | 一袋种粮 | 柳渡·西野 | 原地交互；种粮的去留按事实结算 | [a6-field.json](../content/parts/a6-field.json) |
| `item:shop_scale` | 柜台上的小秤 | 银冠城·南仓盐行 | 原地查看 | [a4-shop.json](../content/parts/a4-shop.json) |
| `item:shovel` | 铲子 | 荒丘·乱葬，哈克处 | 对白引用 | [a2-barrow.json](../content/parts/a2-barrow.json) |
| `item:sky` | 天色 | 官道北段和黑松林·林口营地 | 对白引用 | [a2-loko.json](../content/parts/a2-loko.json)、[a2-pine.json](../content/parts/a2-pine.json) |
| `item:slab` | 靠墙的石板 | 地洞·深处 | 原地阅读 | [world.json](../content/world.json)、[a2-barrow.json](../content/parts/a2-barrow.json) |
| `item:son_letter` | 桌上那张纸 | 柳渡·南街，六婶家 | 向六婶询问，按对白和知识记录 | [a3-door.json](../content/parts/a3-door.json) |
| `item:son_shoes` | 门口那双靴子 | 柳渡·南街，六婶家 | 向六婶询问，按对白和知识记录 | [a3-door.json](../content/parts/a3-door.json) |
| `item:song` | 歌 | 三只鸦客栈，老柯提及 | 对白引用 | [a2-laoke.json](../content/parts/a2-laoke.json) |
| `item:store_marks` | 墙上一排刻痕 | 银冠城·南仓盐仓 | 原地查看 | [a4-store.json](../content/parts/a4-store.json) |
| `item:this_years_bay` | 今年这一格 | 银冠城·南仓盐仓 | 原地查看 | [a4-store.json](../content/parts/a4-store.json) |
| `item:torn_paper_edge` | 一角纸边 | 大教堂·地窖 | 取下纸边（take_edge）；可给伊尔玛看 | [a7-chapel.json](../content/parts/a7-chapel.json)、[a1-silver.json](../content/parts/a1-silver.json) |
| `item:watch_book` | 值夜簿 | 银冠堡·值夜室 | 原地阅读 | [a6-watch.json](../content/parts/a6-watch.json) |
| `item:water` | 水 | 铁匠铺，阿尔玛提及 | 雨停后的对白引用 | [a2.json](../content/parts/a2.json) |
| `item:well_rope` | 井上的断绳 | 柳渡·井台 | 询问或出示时按知识和事实记录；可借来下井的绳另有编号 | [a3-well.json](../content/parts/a3-well.json) |
| `item:wine_flask` | 一壶酒 | 银冠城·金鹿客栈，掌柜柜台下 | 花一枚铜板购买（buy_wine）；可拿给掌柜看，掌柜推回；交给阿德里安后由他持有，玩家拿到一张未签的纸 | [a11-goldendeer.json](../content/parts/a11-goldendeer.json)、[a9-hall.json](../content/parts/a9-hall.json) |
| `item:wreck_hold` | 半陷的舱口 | 沼泽·沉船 | 原地打开舱口，进入舱底；舱口本身留在原处 | [a12-wreck.json](../content/parts/a12-wreck.json) |
| `item:yard_key` | 院门钥匙 | 银冠城·南仓车马店，门闩上 | 取下钥匙（take_the_door_key）后院门不再上锁 | [a4-salt.json](../content/parts/a4-salt.json) |
| `item:yearbook` | 旧年志 | 大教堂档案处 | 通过查问和读本获得知识 | [a1-silver.json](../content/parts/a1-silver.json)、[a3-priest.json](../content/parts/a3-priest.json) |
