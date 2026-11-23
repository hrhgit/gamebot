import { readFileSync, writeFileSync } from 'node:fs'
const path = 'content/places.json'
const file = JSON.parse(readFileSync(path, 'utf8'))
const byId = new Map(file.places.map(place => [place.id, place]))
const waits = {
  'loc:west_field_wheat': ['稻草人那件好衣服被风掀起一角，袖子是空的。', '麦秆一碰就断，断口是空的芯。'],
  'loc:forge_hearth': ['风箱嘴子底下堆着黑渣，结成了块。', '铁砧上的锤印摞着锤印，最深的那几个在边上。'],
  'loc:square_north': ['筐里的豆子底下垫着布，布是湿的。', '烂菜叶被踩进石缝，抠不出来。'],
  'loc:east_lane': ['晾着的渔网上挂着几片干鳞，风一吹掉下来。', '两边的屋檐几乎碰到一起，抬头只看见一条天。'],
  'loc:wharf': ['船底积的水里有几片落叶，转着圈。', '船桨的柄被手磨得发亮，中间细了一圈。'],
  'loc:square_south': ['告示板上压纸的石头是别处搬来的，底下垫着草。', '纸上的字被雨水泡开，能认出的只有日期。'],
  'loc:chapel': ['长凳上的草被坐塌了几处，草是干的。', '墙上那幅画剥到只剩人的头，脸也没有了。'],
  'loc:south_lane_w1': ['钉死的门缝里塞着草，露在外面的那头被剪过。', '门口那两只靴子里积着雨水，鞋尖朝外。'],
  'loc:fisher_hut': ['网上补到一半的口子，线头打了个结，没有再穿过去。', '屋角挂着一串鱼干，最下面那条被咬掉一半。'],
  'loc:road_2': ['风口的路面上有一层细沙，踩上去滑。', '路边的草倒向一边，草尖都被磨秃了。'],
  'loc:road_river_willows': ['柳枝垂到水面上，被水带走一小片又回来。', '窝边的干草散出来几根，是新的。'],
  'loc:barrow_top': ['丘顶那块石头摆得正，底座下面塞着小石片。', '从这里能看见河在那边拐了一个弯，弯里有一片田。'],
  'loc:barrow_stone': ['残碑上的字被风磨得浅，摸得出笔画，看不出来。', '碑座旁边的土是松的，踩上去往下陷。'],
  'loc:barrow_below': ['洞口边上那些新土里混着碎陶片。', '洞里吹出来的风是凉的，带着土味。'],
  'loc:lake_island': ['圈里的地是实的，踩上去不塌。', '围成圈的石头每一块都朝里斜，斜的角度一样。'],
  'loc:swamp_mire': ['泥面上那层膜被风推着走，碰到草就破。', '泥里冒的气泡到了面上才破，破了有一声很小的响。'],
  'loc:witch_hut': ['门梁上的骨头和铜片被风碰响，响过就停。', '门口那口锅里的东西是稠的，冒的泡很大。'],
  'loc:lake_steps': ['石阶上的水纹在动，阶面没有青苔。', '往下第四级的边角上有刻痕，摸上去像字。'],
  'loc:city_gate_east': ['门洞里的风是穿堂的，吹得枪缨晃。', '门轴窝里的油和土混成了黑泥。'],
  'loc:market_west': ['摊上剩下的布都是深色的，浅的卖完了。', '绳子上的木夹子一只挨一只，夹过的痕是白的。'],
  'loc:market_butcher': ['钩子上的铁锈掉在案板上，被扫到一处。', '案板上的刀痕很深，深的那些都在水槽边上。'],
  'loc:city_inn': ['炉子里的柴烧得噼啪响，火星蹦到石头上就灭。', '靠墙那张桌子上刻着几个记号，是用刀尖划的。'],
  'loc:city_fountain': ['池边那一圈石头被水打湿了，湿的界线很齐。', '喷出来的水落进池里，池面浮着一层油光，不散。'],
  'loc:cooper': ['空桶的箍是新换的，竹篾还是黄的。', '桶堆底下有一层刨花，被踩实了。'],
  'loc:queen_chamber': ['窗边椅子上那道折痕没有变，压得很实。', '桌上那支蜡烛的烛泪流到桌沿就停住了。'],
  'loc:castle_stables': ['槽里的草料底下潮了，草是软的。', '挂在墙上的马具，皮带上的孔被撑大过。'],
  'loc:castle_kitchen': ['锅沿上有一圈扑出来的汤，糊成了壳。', '灶门里的火从缝里漏出一条，照见灶台底下的水渍。'],
  'loc:castle_tower_top': ['风从四个方向来，到了塔顶就绕成一圈。', '远处的河面上有一点白，是水打在石头上的响声。'],
  'loc:cave_hall': ['旧兵器上的锈掉在灰上，灰是干的。', '陶罐都朝着一个方向倒。']
}
const touched = []
for (const [id, lines] of Object.entries(waits)) {
  const place = byId.get(id)
  if (!place) throw new Error('找不到 ' + id)
  const existing = Array.isArray(place.wait) ? place.wait : []
  place.wait = [...existing, ...lines.filter(line => !existing.includes(line))]
  touched.push(id)
}
writeFileSync(path, JSON.stringify(file, null, 2) + '\n', 'utf8')
console.log('补了 ' + touched.length + ' 格的等待句')
