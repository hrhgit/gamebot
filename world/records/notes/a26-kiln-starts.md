# a26 灰窑：九条起点的指纹台账（两个口径）

**为什么有两个数**：a1 的现场证明「指纹看起来最客观，而它也会骗人——因为『按哪个投影算』是我选的」。
所以这张表把两个口径都写下来，**并且写明我这两个数各自是怎么算的**。

```
全对象指纹   = JSON.stringify(整个起点对象) 的 SHA-256 前 12 位
               —— 与检查工具的「起点 JSON 对象指纹」同一定义。含 why / expect / name / seed。
               → 它答的是「这份文件还是不是原来那份」（改一句 why 也会变）。

走法指纹     = JSON.stringify(actions 里每一项的 choice) 的 SHA-256 前 12 位
               —— 只看玩家走了哪几步，不看 why / expect / outcome / seed。
               → 它答的是「这条路线还是不是原来那条」。
```

**两个数不能互相对照**：它们量的是两件不同的事，同一份文件上本来就不同（这九条九对全不同）。
要比较，先问「我在比的是哪一个」。

| 起点 | 步数 | 全对象指纹 | 走法指纹 | 名字 |
| --- | --- | --- | --- | --- |
| `kiln-cold` | 1 | `469ee98608e6` | `49d65e939d05` | 灰窑：窑还冷着 |
| `kiln-dry` | 10 | `bdf6424808d8` | `971193d8a2ad` | 灰窑：烤干柴再点火 |
| `kiln-fail` | 11 | `dc6768ef3066` | `0d1c968249b4` | 灰窑：柴在窑背上着了 |
| `kiln-buy` | 3 | `336429cf83f3` | `e959595d1943` | 灰窑：一枚铜板买干柴 |
| `kiln-sell` | 4 | `a61b3365d842` | `e4b9186aebf1` | 灰窑：把坯按三折卖了 |
| `kiln-cart` | 4 | `6e2d3d63981e` | `cec925b62140` | 灰窑：让收瓦的上来拉走 |
| `kiln-idle` | 21 | `b7d7d8693437` | `4e0ae60f2516` | 灰窑：没人管，席子塌了 |
| `kiln-after` | 20 | `39a66dd75439` | `cadf4d391b09` | 灰窑：点火以后回来 |
| `kiln-proof` | 11 | `107509a36743` | `0d1c968249b4` | 灰窑：把柴烤干、点火 |

**改了一句 `why` 而路没变**：全对象指纹会变、走法指纹不变——**这正是两个口径的用处**，说明改的是说明不是路线。

**核对法**：

```powershell
node -e "const{readFileSync,readdirSync}=require('fs');const{createHash}=require('crypto');const h=s=>createHash('sha256').update(s).digest('hex').slice(0,12);for(const f of readdirSync('records/starts').filter(x=>x.startsWith('kiln-'))){const j=JSON.parse(readFileSync('records/starts/'+f,'utf8'));console.log(f,h(JSON.stringify(j)),h(JSON.stringify(j.actions.map(a=>a.choice))))}"
```

**改过这些起点以后**：跑一遍上面那一行，新值写回这张表和 `checks/a26-kiln.mjs` 的 `BASELINE` **两处**。

**要是哪天全对象指纹对不上、而走法指纹对得上**：先看是不是只改了 `why` / `expect` 这类说明字段，别急着当「路线坏了」。
