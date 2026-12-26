# 小さな構造体の変換コスト

Blood 0.0.23 の `blood bench --samples 30` で測定しました。Linux x86-64、AMD EPYC 9V74、最適化は -O3 です。

| 形式 | エンコード中央値 | デコード中央値 |
| --- | ---: | ---: |
| Blood 標準 `std.json` | 114.3 ns | 107.3 ns |
| serde JSON | 452.6 ns | 664.0 ns |
| serde CBOR | 298.9 ns | 507.1 ns |

原稿は次の 5 フィールドを持つ 1 レコードです。

```json
{"id":12345,"active":true,"name":"山田","labels":["blood","serde"],"rating":-3}
```

デコード用の入力生成は計測前に行い、ファイル I/O は含みません。JSON の出力一致と 3 経路での往復をテストで確認しています。

この入力では標準 JSON に対して serde JSON のエンコードは約 4.0 倍、デコードは約 6.2 倍の時間を要しました。serde は文字列や配列を含む中間表現を作ります。JSON 読み込みでは標準 JSON の構文木から中間表現への変換も発生します。形式に依存しない型変換を共有できる一方、速度を優先する JSON 専用の用途では `@derive(std.Json)` が有利でした。データの大きさや構造が変われば結果も変わります。

[測定コード](compare.blood) · [全測定結果と p95](results.txt)
