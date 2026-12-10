# b33 与 LIGHT 对照：渡口那条狗

对着 data/light 里 315 段"有狗出场"的对话（其中 60 段发生在码头／河边／村口／路边这类与渡口相近的地方）逐项比。结论：**结构上我们更紧，有一处我们更空（已补）**。

## 一、LIGHT 里的狗是怎么开口的

抽样第一句（60 段）几乎全是**第一人称要东西**：

- "Ruff Ruff! I am so hungry! Do you have scraps kind human?"
- "woof! woof woof!"（先叫，再讲）
- "I miss the days when my pack protected my master's craftshop."（自述身世）
- "Grrr- this itchy collar drives me..."（当下难受的一件事）
- "Why are all the male two-legs leaving? Should I stay and eat the meat scraps..."（现成的困境）

被拒绝时（32 段有"给不了"的回合），狗的反应是**降一档要求、给自己找台阶**：

> 狗：「My lady - I am hungry, if you please. Have you any scraps?」
> 人：「Ah, that's no good. If I can find any I will give them to you.」
> 狗：「Actually, I'd prefer a T bone steak if it's all the same to you. May I scratch that tapestry whilst I wait?」

> 人：「I cannot afford scraps or sticks, unfortunately. Let me pet you to make it up to you?」
> 狗：「well that will do but a meal would have been better」

**这和我们写的不是一回事**：LIGHT 的狗是"用嘴要东西的角色"，我们的狗是"不说话的活物"。同一条世界里已经有二十多个人在说话，狗的安静是它自己的性格（它不叫，也不躲；它是等船，不是等人）——按 a11 那份「不说话的人怎么写检查」，这条线的定位是清楚的，不该为了像 LIGHT 而让它开口。

## 二、LIGHT 做对、我们漏掉的一处：**要的东西得看得见**（已补）

LIGHT 的狗每一句都在说"我饿"。我们的狗原来在正文里只有外观：「毛掉得一片一片，露出的皮是灰的；一只耳朵缺了半边」，**没有任何一处让玩家看出它饿**，于是"给不给面包"这一组选项的动机是玩家自己脑补的（三个盲测玩家里有一个直接跳过了喂，选了"赶开"）。

改法（**已落地，2026-11-28 23:35**）：「看它」那一项里只加**看得出来**的两处——「肋一根一根顶着皮」「它抬一下眼皮，看的是你手上，不是你的脸」，草垫那一句补「靠里那一侧被拱得起了毛」。**没有写它「想要」、没有写它「可怜」**（a9 批的范围就到这里）：结论留给玩家。`checks/a14-dog.mjs` 里加了一条断言盯着这件事——正文里出现「想要／可怜／哀求／盼着／饿坏了」这类词就红。

## 三、我们比 LIGHT 紧的地方（保持）

| | LIGHT | 我们 |
| --- | --- | --- |
| 狗的动作 | 有 hug / get / eat 等具体动作可点 | 只有玩家的动作；狗只做它自己的事（让开、闻、趴下、跟到林口） |
| 拒给以后 | 狗继续要（聊天可以无限进行） | 世界记住结果：赶走写 `dog_gone`，狗从渡口收起，草垫换一版 |
| 结局 | 对话结束就没了 | 三条收场互斥，各自留下一处看得见的痕迹 |

一句话：**我们不用让狗说话来演"它在等"，但必须让玩家看见它在等什么。**
