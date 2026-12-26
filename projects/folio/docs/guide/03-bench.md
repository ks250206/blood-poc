# 処理時間を測る

## レンダリング

```sh
blood bench --samples 10
```

同一の Markdown ページをメモリ上で繰り返し変換します。ディスクへの書き込みは含みません。

## サイト生成

```sh
blood build --release -o folio
python3 bench/run.py --pages 100 1000
```

各サイズでウォームアップ後に 5 回計測します。プロセス起動からファイル出力までを含みます。mdBook がインストール済みなら `--mdbook` で同じ原稿を比較できます。

[トップに戻る](../index.md)
