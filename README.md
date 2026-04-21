# screentime-tracker

轻量手机使用追踪服务。

iPhone 快捷指令 → 服务器记录 → Claude 读取

## 接口

| 路径 | 用途 |
|------|------|
| `GET /toggle/APP名` | iPhone 快捷指令调用，自动判断开/关 |
| `GET /status` | Claude 读取，返回使用摘要 |
| `GET /history?hours=24` | 详细历史记录 |

## 部署

Zeabur 直接从 GitHub 导入即可，无需额外配置。
