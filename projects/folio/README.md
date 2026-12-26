# Folio

Markdown のフォルダーから静的なドキュメントサイトを作る Blood ライブラリと CLI です。公式の [md](https://github.com/anomalyco/blood/tree/v0.0.23/pkg/md) が Markdown を解析し、Folio がページの構成、リンクの変換、サイトの出力を担当します。

[性能測定と再現手順](bench/) · [サンプル原稿](docs/)

## 実行

[Blood 0.0.23](https://github.com/anomalyco/blood/releases/tag/v0.0.23) と Clang 16 以降を用意し、このディレクトリから実行します。初回の依存取得にはネットワークが必要です。

```sh
blood pkg fetch
blood check
blood test
blood lint
blood build --release -o folio
./folio docs dist "Folio ガイド"
python3 -m http.server 3000 --directory dist
```

[生成サイト](http://localhost:3000/) を開きます。Python はローカル確認とベンチマークにだけ使います。CLI は `folio INPUT OUTPUT [SITE_NAME]` で、サイト名の既定値は Folio です。

## ライブラリ

```blood
let html = folio.fragment("## Hello")
let page = folio.render("# Hello", folio.Page { site: "Book", title: "Hello" })
```

`fragment` は HTML 断片を返します。`render` は完全な HTML 文書を返し、`Page.root` を基準に `folio.css` と `folio.js` を参照します。共通ファイルも生成する場合は次の API を使います。

```blood
pub fn generate() -> folio.Report needs { std.sys.Fs } fails { std.sys.IoError, folio.BuildError } {
    folio.build("docs", "dist", "Book")?
}
```

戻り値は処理した Markdown のページ数と合計バイト数です。空の入力、入力と出力が同じパス、UTF-8 エラーを検出します。

## 入出力の仕様

- サブディレクトリを含む小文字の `.md` を読み、階層を維持して `.html` に変換します。隠しパス、シンボリックリンク、ルートの `SUMMARY.md` は対象外です。
- `index.md` を先頭に、残りは相対パス順に並べます。`index.md` がなければ目次ページを作ります。先頭行の `# 見出し`、または拡張子を除いたパスがページ名です。
- 表、コードブロック、タスクリストなどは md の標準モードに従います。生の HTML はエスケープします。内部リンクの `.md` はクエリとフラグメントを維持して `.html` に変換します。
- 本文は静的 HTML です。タイトル・パス検索、ページ一覧、前後リンク、ページ内目次には JavaScript を使います。クライアントで全件のリンクを構築するため、大規模サイトでは閲覧側の負荷も考慮してください。
- 出力先には独立した専用ディレクトリを使ってください。生成ファイルを個別に置き換えます。古いファイルの削除、画像のコピー、リンク切れ検査、全文検索には未対応です。サイト全体を一括で更新する仕組みはありません。
