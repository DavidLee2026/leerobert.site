# leerobert.site

李维逸（David Lee）的个人网站 —— AIGC 设计师 × AI 工程师。

## 结构

```
index.html            首页（单文件，样式与脚本内嵌）
blog/                 博客（生成产物，不要手改）
content/posts/        文章源文件（Markdown + front-matter）
build-writing.mjs     博客生成脚本（零依赖）
media/
  star-stickers/      原创 IP 表情包（动画 WebP + 静态 JPEG 兜底）
  heritage/           非遗卡牌稀有度卡背
```

## 本地预览

直接用浏览器打开 `index.html`，或：

```bash
python3 -m http.server 8000
```

## 写一篇新文章

1. 在 `content/posts/` 新建 `YYYY-MM-DD-slug.md`
2. front-matter 写 `title` / `date` / `category` / `description` / `tags`
3. 跑 `node build-writing.mjs`，产物在 `blog/`

## 部署

把 `index.html`、`blog/`、`media/` 上传到网站根目录。已部署于 https://leerobert.site

注意：站点的 `/assets/` 路径已被其他服务占用，静态资源统一放在 `media/` 下。
