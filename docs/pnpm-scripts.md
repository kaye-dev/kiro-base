# pnpm scripts

## Web (Frontend)

- `pnpm run web:dev` - Next.js 開発サーバー起動
- `pnpm run web:build` - Next.js プロダクションビルド
- `pnpm run web:lint` - ESLint 実行

## CDK (Infrastructure)

### 開発

- `pnpm run cdk:watch` - TypeScript watch モード
- `pnpm run cdk:lint` - TypeScript 型チェック
- `pnpm run cdk:test` - Jest テスト実行
- `pnpm run cdk:test:update-snapshot` - スナップショットテスト更新

### デプロイ

- `pnpm run cdk:diff` - CDK スタック差分確認
- `pnpm run cdk:deploy` - CDK デプロイ（全スタック）
- `pnpm run cdk:deploy:quick` - 高速デプロイ（並列処理・承認スキップ）
- `pnpm run cdk:deploy:quick:hotswap` - 最速デプロイ（hotswap 有効）
- `pnpm run cdk:destroy` - CDK スタック削除（全スタック）
