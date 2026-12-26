# Folio をはじめる

Folio は Markdown のフォルダーを静的な HTML サイトに変換する Blood ライブラリです。このガイドも Folio で生成しています。

## 最初のビルド

Blood 0.0.23 と Clang 16 以降が使える環境で、リポジトリのルートから実行します。

```sh
cd projects/folio
blood pkg fetch
blood build --release -o folio
./folio docs dist "Folio ガイド"
```

ブラウザで `dist/index.html` を開きます。CSS と目次データは共通ファイルです。公開する場合は `dist/` ごとコピーしてください。

## ガイド

- [ページを書く](guide/01-writing.md)
- [Blood から使う](guide/02-library.md)
- [処理時間を測る](guide/03-bench.md)
