# Blood から使う

用途に合わせて HTML 断片、完全な HTML ページ、ディレクトリ全体を出力できます。

## HTML 断片

```blood
let html = folio.fragment("# Hello")
assert html.contains("<h1")
```

## HTML ページ

```blood
let page = folio.Page { site: "Guide", title: "Install" }
let html = folio.render("# Install", page)
```

単独で使うときは、共通の CSS と JavaScript を別途用意します。本文の HTML だけが必要なら `fragment` が使えます。

## サイト全体

```blood
let report = folio.build("docs", "dist", "Guide")?
```

ファイル操作には `std.sys.Fs` が必要です。戻り値の `pages` は入力ページ数、`bytes` は入力 Markdown の合計バイト数です。
