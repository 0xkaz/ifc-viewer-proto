# IFC Viewer Experiment

IFC4 ファイルを That Open Engine、three.js、web-ifc で検証するための実験用ブラウザ IFC ビューアです。

[English README](README.md)

## 概要

このリポジトリは、`fixtures/golden-house.ifc` が実際のブラウザ BIM ビューア構成で開けるかを確認するための実験です。対象は IFC プレビュー挙動の検証に限り、BIM オーサリングやモデル管理を目的にした本格アプリではありません。

## スクリーンショット

![golden-house.ifc を読み込んだ IFC Preview ビューアと検証パネル](screenshots/viewer-app.png)

起動時に `fixtures/golden-house.ifc` を自動読み込みし、3D ビューポートと IFC4 検証サマリを並べて表示します。

## 必要環境

- Node.js 22+
- pnpm 11+

## セットアップ

```sh
pnpm install
pnpm dev
```

ターミナルに表示される Vite のローカル URL をブラウザで開きます。アプリは起動時に `fixtures/golden-house.ifc` を自動で読み込みます。別の `.ifc` ファイルはビューポートにドロップするか、**Load IFC** ボタンから読み込めます。

## ビルドとテスト

```sh
pnpm test
pnpm build
```

Vite 設定はローカルアセットのみを配信・バンドルします。

- `fixtures/golden-house.ifc`
- `node_modules/web-ifc` に含まれる `web-ifc` WASM ファイル

CDN や実行時の外部 API は使用しません。

## 検証パネル

検証パネルは、ビューアでの変換前に IFC STEP テキストから統計を抽出します。

- 建物階数
- `IfcWallStandardCase` 数
- `IfcSpace` 数
- `.MILLI.` と `.METRE.` を含む `IFCSIUNIT` 長さ単位
- IFC rooted entity の GlobalId 一覧

golden fixture の期待値は、階数 `2`、壁 `9`、部屋 `4`、ミリメートル長さ単位ありです。

## 補足

- 読み込んだ IFC ファイルはブラウザセッション内でのみ処理され、このプロトタイプでは保存しません。
- 検証パネルはビューア変換前の生 IFC STEP テキストから計算するため、ジオメトリ読み込みに失敗した場合でもモデル統計を確認できます。
- 現在の fixture 互換性メモ、検証結果、観測できた解釈差は `REPORT.md` を参照してください。

## ライセンス

MIT
