Koyuki

独立したTypeScriptの業務関数を、Context・Hooks・JSXで組み立てる業務フレームワーク。
コアはWeb標準APIを使用し、実行制御にEffectへ依存します。
公開型のために@standard-schema/specも使用します。
この作業ツリーは0.1.0-alpha.7の公開候補です（npm公開前）。
公開済みalpha.6からの移行と変更点はREADME.mdを参照してください。

API・Quick Start・保証範囲は、同梱のREADME.mdを参照してください。
https://github.com/yukiharada1228/koyuki

koyuki/experimentalはalpha.6以降の実験APIです。
業務仕様・認証・保存の原子性・外部配送の重複排除にはホスト側の実装が必要です。
サンプルのSQLiteはNode固有APIを使用します。

ライセンス: MIT（同梱のLICENSEを参照）

伊藤直也氏の関数型プログラミングに関する発表に着想を得ています。
発表者による実装・監修・推奨を意味しません。
