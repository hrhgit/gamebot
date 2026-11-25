
import { openGame } from './checks/kit/index.mjs'
const g = await openGame()
const list=s=>g.choices(s).choices
const where=s=>g.view(s).location
function travel(state, place){ let cur=state; for(let i=0;i<400;i++){ if(where(cur)===place) return cur; const t=g.go(cur,place); cur=t.state; if(where(cur)===place) return cur; if(t.next){ const r=g.execute(cur,t.next,{want:'success'}); if(!r.state) return cur; cur=r.state; continue } if(!t.steps.length) return cur } return cur }
function find(s,re){ return list(s).find(x=>re.test(String(x.label))) }
let s=travel(g.start(3).state,'loc:market_east')
const heap=s
const m=g.objectMenu(s,'item:iron_ingot').state
const take=find(m,/^拿起$/)
s=g.select(m,take.id).state
s=travel(s,'loc:market_west')
console.log('holders before:', g.view(s).facts.filter(f=>f.startsWith('holder(item:iron_ingot')))
const menu=g.objectMenu(s,'char:herb_woman').state
const give=find(menu,/^给东西$/); s=g.select(menu,give.id).state
const iron=find(s,/铁锭/)
const r=g.select(s,iron.id)
console.log('text:', String(r.text))
console.log('holders after:', g.view(r.state).facts.filter(f=>f.startsWith('holder(item:iron_ingot')))
