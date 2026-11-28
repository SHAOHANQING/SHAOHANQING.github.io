# 慎独 · 独立 PWA

无豆包水印、无平台登录门、无服务器数据库依赖。页面由 GitHub Pages 免费托管，任务、打卡、计划、习惯和设置保存在当前浏览器的 IndexedDB 中。

正式地址：<https://shaohanqing.github.io/>

## 自动部署

仓库名称为 `SHAOHANQING.github.io`，Pages 发布来源设为 GitHub Actions。

- 工作流：`.github/workflows/static.yml`
- 发布目录：`public`
- 推送到 `main` 分支后自动重新部署
- `public/404.html` 是 SPA 路由回退启动器，用于支持直接打开和刷新嵌套页面

## 安装到手机桌面

- 安卓 Chrome / Edge：打开正式地址，等待首次加载完成，在浏览器菜单选择“安装应用”或“添加到主屏幕”。
- iPhone Safari：打开正式地址，点“分享 → 添加到主屏幕”。
- 不要用豆包、微信等应用的内置浏览器安装；请复制到 Chrome、Edge 或 Safari。

## 数据备份（重要）

- 数据只保存在当前设备和当前浏览器，**不会自动同步到另一台手机或电脑**。
- 清理浏览器网站数据、卸载 PWA 或换设备前，先打开 <https://shaohanqing.github.io/backup.html> 导出 JSON 备份。
- 建议每周备份一次；换设备后在同一页面导入即可。
- 原妙搭应用的历史数据没有自动迁入这个独立版本，首次打开使用默认作息数据。

## 本地运行

有 Node.js 时，可在本目录执行：

```bash
npx serve public -l 3000
```

然后访问 `http://localhost:3000`。不要直接双击 HTML 文件，Service Worker 需要通过 HTTP/HTTPS 运行。

## 功能与实现

- 今日、计划、计划详情、统计、整月日历、模板、我的等页面。
- 每日任务生成、打卡、周计划、负面习惯、复盘、成就和设置。
- PWA manifest、192/512 普通及 maskable 图标、Service Worker 和离线静态资源缓存。
- 当前前端主体是基于原应用压缩 bundle 修复的独立运行版本，不是原始 React 组件源码工程。

说明：浏览器提醒需要用户授权通知权限；手机系统可能限制 PWA 后台闹钟，不应把它当作绝对可靠的系统级闹钟。
