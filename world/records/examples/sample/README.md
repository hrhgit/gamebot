# 末班渡船

先铺种子，再把此目录的文件按原路径放进世界。以 `a1` 负责渡口为例。公开接口用同一份菜单解释选择和导出内容。等船让守卫按时敲钟，下一屏才可登船。另可提前放弃。

从 `ferry` 开局，选「等渡船回来」和「登船」，便能导出 `ferry-proof`。两份登记文件已填好，可直接核对。提交参数如下。

```json
{"title":"末班渡船","startId":"ferry","proofId":"ferry-proof","blockId":"branch:ferry","entry":"看渡口告示","destination":"独立","involves":"渡口守卫","length":"短支线","route":"分岔后各自收场","pacing":"连续多段","aftermath":"当场收束"}
```
