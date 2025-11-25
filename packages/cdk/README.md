# KIRO CDK Infrastructure

AWS CDK を使用した KIRO アプリケーションのインフラストラクチャコードです。

## アーキテクチャ

```text
CloudFront → ALB → ECS (Fargate) → ECR
```

### 構成要素

- **CloudFront**: CDNとしてコンテンツを配信
- **Application Load Balancer**: トラフィックをECSタスクに分散
- **ECS Fargate**: Next.jsアプリケーションをコンテナで実行
- **ECR**: Dockerイメージレジストリ
- **VPC**: プライベートネットワーク（2AZ構成）

## デプロイ前の準備

### 必要なツール

- Node.js 18以上
- AWS CLI v2
- Docker
- pnpm

### AWS認証情報の設定

```bash
aws configure
```

または環境変数で設定：

```bash
export AWS_ACCESS_KEY_ID=your-access-key
export AWS_SECRET_ACCESS_KEY=your-secret-key
export AWS_REGION=ap-northeast-1
```

### CDK Bootstrap（初回のみ）

AWSアカウントでCDKを初めて使用する場合、Bootstrapが必要です：

```bash
cd packages/cdk
npm run cdk bootstrap
```

## デプロイ方法

### 方法1: 自動デプロイスクリプト（推奨）

すべてのステップを自動で実行します：

```bash
cd packages/cdk
./scripts/deploy.sh
```

#### オプション

```bash
# ヘルプを表示
./scripts/deploy.sh --help

# AWSプロファイルを指定
./scripts/deploy.sh --profile myprofile

# リージョンを指定
./scripts/deploy.sh --region us-east-1

# プロファイルとリージョンの両方を指定
./scripts/deploy.sh --profile myprofile --region us-east-1
```

このスクリプトは以下を実行します：

1. CDKスタックのビルド
2. ECRリポジトリのデプロイ
3. Dockerイメージのビルドとプッシュ
4. インフラストラクチャのデプロイ
5. デプロイ結果の表示

### 方法2: 手動デプロイ

#### ステップ1: CDKスタックをビルド

```bash
cd packages/cdk
npm run build
```

#### ステップ2: ECRリポジトリをデプロイ

```bash
npm run cdk:deploy:ecr
```

#### ステップ3: Dockerイメージをビルド・プッシュ

```bash
# リージョンとアカウントIDを設定
export AWS_REGION=ap-northeast-1
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
ECR_REPO="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/KIRO-frontend"

# ECRにログイン
aws ecr get-login-password --region ${AWS_REGION} | \
  docker login --username AWS --password-stdin ${ECR_REPO}

# Dockerイメージをビルド
cd ../..  # プロジェクトルートに移動
docker build -t KIRO-frontend:latest -f packages/frontend/Dockerfile .

# イメージにタグ付け
docker tag KIRO-frontend:latest ${ECR_REPO}:latest

# ECRにプッシュ
docker push ${ECR_REPO}:latest
```

#### ステップ4: インフラストラクチャをデプロイ

```bash
cd packages/cdk
npm run cdk:deploy
```

または、個別にデプロイ：

```bash
npm run cdk:deploy:network    # VPC、セキュリティグループ
npm run cdk:deploy:ecs        # ECS、Fargate、ALB
npm run cdk:deploy:cloudfront # CloudFront
```

## アプリケーションの更新

コードを変更した後、以下の手順でアプリケーションを更新します：

```bash
# 1. Dockerイメージをビルド・プッシュ
cd packages/cdk
export AWS_REGION=ap-northeast-1
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
export ECR_REPO="${ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/KIRO-frontend"

npm run docker:build
npm run docker:tag
npm run docker:login
npm run docker:push

# 2. ECSが自動的に新しいイメージを検知してローリングアップデート
```

または、一括実行：

```bash
ECR_REPO="<your-ecr-repo-url>" npm run docker:deploy
```

## デプロイ結果の確認

デプロイ完了後、以下のコマンドでURLを取得できます：

```bash
# ALB URL
aws cloudformation describe-stacks \
  --stack-name "KIRO-ECS-Stack" \
  --query 'Stacks[0].Outputs[?OutputKey==`LoadBalancerUrl`].OutputValue' \
  --output text

# CloudFront URL（推奨）
aws cloudformation describe-stacks \
  --stack-name "KIRO-CloudFront-Stack" \
  --query 'Stacks[0].Outputs[?OutputKey==`DistributionUrl`].OutputValue' \
  --output text
```

**注意**: CloudFrontディストリビューションの完全なデプロイには10-15分かかります。

## スタックの削除

すべてのリソースを削除する場合：

```bash
npm run cdk:destroy
```

**警告**: この操作は元に戻せません。ECRのイメージも削除されます。

## 環境変数

以下の環境変数でカスタマイズできます：

- `CDK_REGION` または `AWS_REGION`: デプロイ先リージョン（デフォルト: ap-northeast-1）
- `CDK_DEFAULT_ACCOUNT`: AWSアカウントID（通常は自動検出）
- `ECR_REPO`: ECRリポジトリURL（Docker操作時に必要）

例：

```bash
CDK_REGION=us-east-1 npm run cdk:deploy
```

## トラブルシューティング

### Docker buildが失敗する

モノレポ構成のため、プロジェクトルートからビルドする必要があります：

```bash
cd /path/to/KIRO  # プロジェクトルート
docker build -t KIRO-frontend:latest -f packages/frontend/Dockerfile .
```

### ECSタスクが起動しない

CloudWatch Logsでエラーを確認：

```bash
aws logs tail /ecs/KIRO-frontend --follow
```

### ヘルスチェックが失敗する

`/api/health`エンドポイントが正常に応答することを確認：

```bash
curl http://<alb-url>/api/health
```

## 有用なコマンド

- `npm run build` - TypeScriptをコンパイル
- `npm run watch` - ファイル変更を監視してコンパイル
- `npm run test` - Jestテストを実行
- `npm run cdk:synth` - CloudFormationテンプレートを生成
- `npm run cdk:diff` - デプロイ前の差分を確認

## コスト最適化

このインフラストラクチャは以下の設定でコストを最適化しています：

- Fargate最小構成（512 CPU、1024 MB）
- NAT Gateway 1つ（2つのAZで共有）
- CloudWatch Logsの保持期間：1週間
- ECRライフサイクルポリシー：最新10イメージのみ保持
- オートスケーリング設定済み（1-4タスク）

## スタック依存関係

```text
NetworkStack (VPC、セキュリティグループ)
    ↓
EcrStack (ECRリポジトリ)
    ↓
EcsStack (ECS、Fargate、ALB)
    ↓
CloudFrontStack (CloudFront)
```

各スタックは依存関係順にデプロイされます。
