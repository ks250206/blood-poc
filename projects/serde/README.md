# serde for Blood

`@derive(serde.Codec)` を付けると、構造体・列挙型のシリアライズとデシリアライズをコンパイル時に生成します。共通の `serde.Value` を介して JSON と CBOR の両方を扱えます。Blood 0.0.23 用の実験です。外部ライブラリ、FFI、コード生成用の別コマンドは不要です。

## 使い方

Blood のアプリのディレクトリで依存を追加します。解決したリビジョンは `package.lock` で固定してください。

```sh
blood pkg add github:ks250206/blood-poc --branch main --path projects/serde --name serde
blood pkg lock
```

以下はアプリ名が `consumer` の場合の `main.blood` です。

```blood
namespace consumer

@derive(serde.Codec)
pub struct User {
    @serde.Codec(rename: "userId")
    id: u64
    name: str
}

pub fn main() needs { std.sys.Stdio } fails { std.sys.IoError, serde.Error } {
    let user = User { id: 42, name: "Ada" }
    let json = serde.to_json(user)?
    let parsed = serde.from_json<User>(json)?
    let bytes = serde.to_cbor(parsed)?
    let copy = serde.from_cbor<User>(bytes)?
    std.sys.Stdio.write_out("$json\n${copy.name}\n")?
}
```

```text
{"userId":42,"name":"Ada"}
Ada
```

## 対応する型

- `bool`、`str`、8 / 16 / 32 / 64 ビットの符号付き・符号なし整数、有限の `f32` と `f64`
- `Option<T>`、`Vec<T>`、`Map<str, T>` とその入れ子
- 構造体と列挙型。フィールド名とバリアント名は `@serde.Codec(rename: "...")` で変更できます。重複する名前は派生時に拒否します。

### 列挙型

```blood
@derive(serde.Codec)
pub enum Event {
    Idle
    @serde.Codec(rename: "set")
    Set(str)
    Pair(str, i64)
    Update { id: u64, valid: bool }
}
```

| Blood | JSON |
| --- | --- |
| `.Idle` | `"Idle"` |
| `.Set("ok")` | `{"set":"ok"}` |
| `.Pair("a", -1)` | `{"Pair":["a",-1]}` |
| `.Update { id: 4, valid: true }` | `{"Update":{"id":4,"valid":true}}` |

### 変換規則と制約

- 未知のフィールドは型への変換時に無視します。重複キー、必須フィールドの欠落、整数の範囲外、型の不一致はエラーです。構造体で初期値を宣言していても必須です。`Option<T>` はキーの欠落と null を `.None` として読み、`.None` は null として書きます。`Some(None)` と `None` は区別できません。
- `serde.Error` は `reason` と `path` を持ちます。構造体や配列を型に変換するとき、失敗したフィールドを `.items[1].itemId` のように示します。構文エラーでは `path` が空になることがあります。
- JSON の解析は標準の `std.json.decode_value_bytes` を使います。数値は i64、u64、f64 の範囲で扱います。CBOR は長さが確定した配列・テキスト・文字列キーのマップ、整数、有限の binary64、真偽値、null に対応します。バイト列、タグ、不定長、binary16 / binary32 は未対応です。`Vec<u8>` は整数配列になります。入れ子の深さに 64 段の上限を設けています。
- `serde.Codec.serialize(x)` と `serde.Codec.deserialize(value)` が型と中間表現の境界です。手書きの `impl serde.Codec for ...` で独自型に対応できます。`serde.from_json<serde.Value>(s)?` のように型を動的に扱うこともできます。

## 開発

リポジトリの `projects/serde` で実行します。

```sh
blood check
blood lint
blood test --release
blood bench --samples 30
```

[実装例とテスト](tests.blood) · [ベンチマーク結果](bench/)
