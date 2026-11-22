"""数一数 LIGHT 全部对话里的状态词和动作词各落在世界状态清单 v0 的哪一项上。

用法: python -I tools/state_word_count.py   （在项目根目录运行）
归类表是手写的；句式只抓 "I am / you are / I feel + 词" 和 "I will / let me / you must / have you + 动词" 这几类。
"""
import sys, re, collections, json
sys.path.insert(0, 'tools')
from safe_load import load
STATE = {
 'N2 饱饿': 'hungry starving famished full fed hungrier',
 'N3 口渴': 'thirsty parched',
 'N4 疲劳': 'tired weary exhausted sleepy',
 'N1 健康': 'sick ill weak dying hurt wounded injured healthy',
 'F4 生死': 'dead alive',
 'N5 心情': 'happy glad excited pleased sad lonely bored hopeless desperate lucky blessed fortunate enjoying comfortable proud delighted thrilled miserable upset',
 'N6 恐惧': 'scared afraid worried nervous concerned safe terrified frightened',
 'F5 受困': 'stuck trapped caught bound free captured imprisoned',
 'F6 身体异常(候选)': 'drunk cursed doomed cold blind asleep',
 '对人评价(praise/reproach)或自述性格': 'kind good nice beautiful great wise smart funny brave friendly cute wonderful generous loyal powerful mighty strong special important worthy innocent evil bad rude mean crazy wrong honest lovely amazing',
 'P1 好感·不满': 'fond friends angry mad',
 'F7 知道·把握(mod=might)': 'sure unsure certain aware familiar confused mistaken lost curious interested wondering correct right',
 'F8 约定·义务·许可': 'ready willing allowed supposed forced welcome sorry grateful thankful honored able unable capable busy',
 'S1 身份·年龄·出身': 'young old born younger older human king married homeless new',
 'N8 钱': 'poor paid rich',
 '留在原话(笼统或只是反应)': 'fine well alright ok okay better surprised impressed different real small big large fast slow quick tasty delicious hard',
}
VERB = {
 'F1 位置': 'go come leave stay return follow run sit move travel traveled head walk visit enter escape fly lead pass sneak climb ride reach stand jump fall guide explore hurry send left gone',
 'F2/F3 持有·归属': 'get got gotten take taken give given find found keep bring brought put steal stolen hold grab pick carry catch caught lose lost share offer provide spare grant collect gather throw drop wear remove fetch fill place add deliver',
 'N8 钱·交易': 'pay buy sell trade afford spend reward repay deal spent',
 'N2-N4 吃喝睡': 'eat eaten drink feed rest sleep relax feast wake cook',
 'N1/F4 伤害·生死': 'kill killed die hurt hit fight fought attack bite beat cut burn destroy break defend protect save hunt survive',
 'F7 知道·感知·说': 'see seen hear heard know known tell told show look read teach learn learned understand remember forget forgotten noticed check watch search seek figure prove report confess admit warn ask asked say said talk speak spoken discuss call write imagine think thought believe consider considered smell sense meet met count',
 'F8/P 约定·关系': 'help helped assist serve served trust forgive love care marry promise allow accept agree thank respect worship pray bless join convince hug scare distract obey rule guard',
 'F12 正在做的事': 'work worked play dance sing wait hide stop start begin finish continue end finished',
 'F0 造出·变成·改变物品': 'make made become build create clean fix prepare change turn grow grown paint dig cast summon light arrange',
 '态度(已有 want/try/must 等写法)': 'need want wanted hope try tried like enjoy miss regret mind expect decided',
 '空壳动词(看宾语才知道)': 'be been have had do done use used let live lived happen perform set handle manage',
}
def inv(d):
    m = {}
    for k, ws in d.items():
        for w in ws.split():
            m.setdefault(w, k)
    return m
SM, VM = inv(STATE), inv(VERB)
sp = []
for f in ['data/light_raw/light-unseen-processed2.pkl', 'data/light_raw/light-dialog-processed-small7.pkl']:
    for e in load(f):
        sp += [s.lower() for s in e['speech'] if s]
sub = r"(?:i am|i'm|im|you are|you're|he is|she is|we are|we're|they are|he's|she's|i was|you were|you look|you seem|i feel|feeling|i felt|you feel)"
adv = r"(?:(?:so|very|too|really|quite|a bit|a little|not|just|rather|most|feeling|getting|still|always)\s+)*"
pat = re.compile(r"\b" + sub + r"\s+" + adv + r"([a-z]+)")
c = collections.Counter(m.group(1) for s in sp for m in pat.finditer(s))
ing = sum(n for w, n in c.items() if w.endswith('ing') and w not in SM)
FUNC = set('a an the no but as out about more much such like kind told gonna used supposed actually simply done far up merely almost already truly even never nothing indeed king off usually with for both probably certainly ever once taken around given back down away and currently under called part meant definitely after made brought known got mine next forever some here there in at on of to from your my his her their our that this it you i we they he she one all now also only been being pretty going not so very'.split()) - set(SM)
tot = sum(n for w, n in c.items() if w not in FUNC and not (w.endswith('ing') and w not in SM))
by = collections.Counter()
for w, n in c.items():
    if w in SM: by[SM[w]] += n
print('状态词：句式命中', sum(c.values()), '其中进行时动词', ing, '；去掉虚词和进行时后', tot)
for k in STATE: print(f'  {k}: {by[k]}  ({by[k]/tot:.1%})')
print('  已归类合计', sum(by.values()), f'({sum(by.values())/tot:.1%})')
rest = [(w, n) for w, n in c.most_common(400) if w not in SM and w not in FUNC and not w.endswith('ing')][:60]
print('  未归类里最多的:', rest)
vp = re.compile(r"\b(?:i will|i'll|i shall|let me|let us|let's|i can|i could|i must|i should|i need to|i have to|i want to|i wish to|i would like to|i'd like to|you must|you should|you can|you could|you will|you'll|you need to|you have to|can you|could you|will you|would you|please|we must|we should|we can|we will|we'll|going to|gonna|trying to|here to|come to|came to|want you to|need you to|i did|i have|i've|you have|you've|he has|she has|they have|did you|have you)\s+(?:(?:not|never|just|also|always|ever|now|then|all|both|surely|gladly|certainly|definitely|probably|please|kindly|simply|already|only|really|still)\s+)*([a-z]+)")
v = collections.Counter(m.group(1) for s in sp for m in vp.finditer(s))
VF = set('a any the no some my this don nothing to even an not it you in here anything your one something and me i many for at plenty so that but barely much sir possibly finally is more enough yet such family food on with out very easily two there soon as of actually quite hardly first last little time good these too if rather'.split())
vt = sum(n for w, n in v.items() if w not in VF)
vb = collections.Counter()
for w, n in v.items():
    if w in VM: vb[VM[w]] += n
print('动作词：句式命中', sum(v.values()), '去掉虚词后', vt, '不同词', len(v))
for k in VERB: print(f'  {k}: {vb[k]}  ({vb[k]/vt:.1%})')
print('  已归类合计', sum(vb.values()), f'({sum(vb.values())/vt:.1%})')
print('  未归类里最多的:', [(w, n) for w, n in v.most_common(600) if w not in VM and w not in VF][:70])
