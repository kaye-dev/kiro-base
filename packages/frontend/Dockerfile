# ビルドステージ
FROM node:24-slim AS builder

# 必要なパッケージをインストール
RUN apt-get update && apt-get install -y python3 make g++ && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# モノレポの構成ファイルをコピー
COPY pnpm-workspace.yaml pnpm-lock.yaml package.json ./
COPY packages/frontend/package.json ./packages/frontend/

# 依存関係をインストール
RUN pnpm install --frozen-lockfile

# ソースコードをコピー
COPY packages/frontend ./packages/frontend

# フロントエンドをビルド
RUN pnpm --filter frontend build

# 本番ステージ
FROM node:24-slim AS runner

RUN apt-get update && apt-get install -y curl && rm -rf /var/lib/apt/lists/*
RUN corepack enable && corepack prepare pnpm@latest --activate

WORKDIR /app

# モノレポの構成ファイルをコピー
COPY --from=builder /app/pnpm-workspace.yaml /app/pnpm-lock.yaml /app/package.json ./
COPY --from=builder /app/packages/frontend/package.json ./packages/frontend/

# ビルドステージからnode_modulesをコピー
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/packages/frontend/node_modules ./packages/frontend/node_modules

# ビルド成果物をコピー
COPY --from=builder /app/packages/frontend/.next ./packages/frontend/.next
COPY --from=builder /app/packages/frontend/public ./packages/frontend/public

# ポートを公開
EXPOSE 3000

# ヘルスチェック設定
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -f http://localhost:3000/api/health || exit 1

# アプリケーションを起動
CMD ["pnpm", "--filter", "frontend", "start"]
