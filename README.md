# blood-poc

[Anomaly Blood](https://github.com/anomalyco/blood) の実装例と性能測定を集めるリポジトリです。

| サブプロジェクト | 内容 | 計測 |
| --- | --- | --- |
| [Folio](projects/folio/) | Markdown を静的 HTML サイトに変換するライブラリと CLI | [レンダリングとサイト生成](projects/folio/bench/) |
| [Serde](projects/serde/) | 構造体・列挙型から JSON と CBOR の双方向変換を自動生成 | [標準 JSON との比較](projects/serde/bench/) |
| [lang-bench](projects/lang-bench/) | Blood・Shiki 含む 13 言語 × Native / WebAssembly 同一ロジック比較 | [13 言語ベンチマークレポート](projects/lang-bench/reports/benchmark-report.md) |

各プロジェクトを `projects/<name>/` に置きます。Blood は pre-alpha でバージョンごとの差が大きいため、ツールチェーンと依存関係をプロジェクトごとに固定します。コマンドは各ディレクトリから実行してください。

```sh
cd projects/folio
blood pkg fetch
blood test
blood run -- docs dist "Folio ガイド"
```
