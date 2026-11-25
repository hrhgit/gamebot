
import { openGame } from './checks/kit/index.mjs'
const g = await openGame()
const list=s=>g.choices(s).choices
const where=s=>g.view(s).location
function travel(state, place){ let cur=state; for(let i=0;i<400;i++){ if(where(cur)===place) return cur; const t=g.go(cur,place); cur=t.state; if(where(cur)===place) return cur; if(t.next){ const r=g.execute(cur,t.next,{want:'success'}); if(!r.state) return cur; cur=r.state; continue } if(!t.steps.length) return cur } return cur }
function find(s,re){ return list(s).find(x=>re.test(String(x.label))) }
let s=travel(g.start(3).state,'loc:market_east')
const m=g.objectMenu(s,'item:iron_ingot').state
s=g.select(m,find(m,/^拿起$/).id).state
s=travel(s,'loc:market_west')
const menu=g.objectMenu(s,'char:herb_woman').state
s=g.select(menu,find(menu,/^给东西$/).id).state
s=g.select(s,find(s,/铁锭/).id).state
console.log('holder now:', g.view(s).facts.filter(f=>f.startsWith('holder(item:iron_ingot')))
const r=g.executeAction(s,'char:herb_woman','give',{target:'player',picked:'item:iron_ingot'})
console.log('blocked?', r.blocked, 'text:', r.text)
console.log('holder after:', g.view(s).facts.filter(f=>f.startsWith('holder(item:iron_ingot')))
