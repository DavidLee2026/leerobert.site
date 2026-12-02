# leerobert.site

李维逸（David Lee）的个人网站 —— AIGC 设计师 × AI 工程师。

## 结构

```
index.html          首页（单文件，样式与脚本内嵌）
media/
  star-stickers/    原创 IP 表情包（动画 WebP + 静态 JPEG 兜底）
  heritage/         非遗卡牌稀有度卡背
```

## 本地预览

直接用浏览器打开 `index.html`，或：

```bash
python3 -m http.server 8000
```

## 部署

把 `index.html` 与 `media/` 一同上传到网站根目录。已部署于 https://leerobert.site

注意：站点的 `/assets/` 路径已被其他服务占用，静态资源统一放在 `media/` 下。
