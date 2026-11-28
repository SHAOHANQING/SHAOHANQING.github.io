# 慎独 · 独立 PWA

无豆包水印、无平台登录门、无服务器数据库依赖。页面由 Render 免费静态托管，任务、打卡、计划、习惯和设置保存在当前浏览器的 IndexedDB 中。

## 部署到 Render（免费）

Render 需要从 Git 仓库部署，因此先准备一个 GitHub 仓库：

1. 在 GitHub 新建一个空仓库，例如 `shendu-pwa`，不要初始化 README。
2. 把本包中的 `public` 文件夹、`render.yaml` 和本说明文件上传到仓库根目录。
3. 打开 Render Dashboard，选择 **New → Blueprint**，连接上述仓库并应用 `render.yaml`。
4. 部署完成后，Render 会提供 `https://……onrender.com` 地址。

也可以手动选择 **New → Static Site**，参数如下：

- Build Command：`echo "No build required"`
- Publish Directory：`public`
- 按 `render.yaml` 配置 SPA 路由 rewrite；使用 Blueprint 会自动配置，不需要手填。

## 安装到手机桌面

- 安卓 Chrome / Edge：打开 HTTPS 地址，等待页面首次加载完成，在浏览器菜单选择“安装应用”或“添加到主屏幕”。
- iPhone Safari：打开地址，点“分享 → 添加到主屏幕”。
- 不要用豆包、微信等应用的内置浏览器安装；请复制到 Chrome、Edge 或 Safari。

## 数据备份（重要）

- 数据只保存在当前设备和当前浏览器，**不会自动同步到另一台手机或电脑**。
- 清理浏览器网站数据、卸载 PWA 或换设备前，先打开 `/backup.html` 导出 JSON 备份。
- 建议每周备份一次；换设备后在同一页面导入即可。
- 原妙搭应用的历史数据没有自动迁入这个独立版本，首次打开使用默认作息数据。

## 本地运行

有 Node.js 时，可在本目录执行：

```bash
npx serve public -l 3000
```

然后访问 `http://localhost:3000`。不要直接双击 HTML 文件，Service Worker 需要通过 HTTP/HTTPS 运行。

## 已验证

- 今日、计划、计划详情、统计、整月日历、模板、我的等页面渲染。
- 任务打卡后刷新仍保留。
- 本地生成每日任务、统计完成率、长期计划列表与详情。
- PWA manifest、192/512 普通及 maskable 图标、Service Worker 和离线静态资源缓存。

说明：浏览器提醒需要用户授权通知权限；手机系统可能限制 PWA 后台闹钟，不应把它当作绝对可靠的系统级闹钟。
