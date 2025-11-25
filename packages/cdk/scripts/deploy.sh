#!/bin/bash

# エラー時に終了
set -e

# 色付き出力
GREEN='\033[0;32m'
BLUE='\033[0;34m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
NC='\033[0m' # No Color

# 使用方法
usage() {
  echo "Usage: $0 [OPTIONS]"
  echo ""
  echo "Options:"
  echo "  -p, --profile PROFILE    AWS CLI profile name (default: default profile)"
  echo "  -r, --region REGION      AWS region (default: ap-northeast-1)"
  echo "  -h, --help               Show this help message"
  echo ""
  echo "Examples:"
  echo "  $0                                    # Use default profile and ap-northeast-1"
  echo "  $0 --profile myprofile                # Use specific profile"
  echo "  $0 --profile myprofile --region us-east-1"
  exit 1
}

# 引数解析
AWS_PROFILE=""
REGION=${CDK_REGION:-${AWS_REGION:-ap-northeast-1}}

while [[ $# -gt 0 ]]; do
  case $1 in
    -p|--profile)
      AWS_PROFILE="$2"
      shift 2
      ;;
    -r|--region)
      REGION="$2"
      shift 2
      ;;
    -h|--help)
      usage
      ;;
    *)
      echo -e "${RED}Error: Unknown option $1${NC}"
      usage
      ;;
  esac
done

# AWS CLIコマンド用のプロファイルオプション
PROFILE_OPT=""
if [[ -n "$AWS_PROFILE" ]]; then
  PROFILE_OPT="--profile $AWS_PROFILE"
  export AWS_PROFILE
fi

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}KIRO Infrastructure Deployment${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# 設定情報表示
if [[ -n "$AWS_PROFILE" ]]; then
  echo -e "${GREEN}✓${NC} Profile: ${AWS_PROFILE}"
fi
echo -e "${GREEN}✓${NC} Region: ${REGION}"

# AWSアカウントID取得
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text $PROFILE_OPT)
echo -e "${GREEN}✓${NC} Account ID: ${ACCOUNT_ID}"

# ECRリポジトリURL
ECR_REPO="${ACCOUNT_ID}.dkr.ecr.${REGION}.amazonaws.com/KIRO-frontend"
echo -e "${GREEN}✓${NC} ECR Repository: ${ECR_REPO}"
echo ""

# ステップ1: CDKスタックのビルド
echo -e "${YELLOW}[1/5]${NC} Building CDK stacks..."
cd "$(dirname "$0")/.."
npm run build
echo -e "${GREEN}✓${NC} CDK stacks built successfully"
echo ""

# ステップ2: ECRリポジトリのデプロイ
echo -e "${YELLOW}[2/5]${NC} Deploying ECR repository..."
CDK_REGION=${REGION} npm run cdk:deploy:registry
echo -e "${GREEN}✓${NC} ECR repository deployed"
echo ""

# ステップ3: Dockerイメージのビルドとプッシュ
echo -e "${YELLOW}[3/5]${NC} Building and pushing Docker image..."

# ECRログイン
echo "Logging in to ECR..."
aws ecr get-login-password --region ${REGION} $PROFILE_OPT | \
  docker login --username AWS --password-stdin ${ECR_REPO}

# Dockerイメージビルド
echo "Building Docker image..."
cd ../..
docker build --platform linux/amd64 -t KIRO-frontend:latest -f packages/frontend/Dockerfile .

# イメージタグ付け
docker tag KIRO-frontend:latest ${ECR_REPO}:latest

# イメージプッシュ
echo "Pushing Docker image to ECR..."
docker push ${ECR_REPO}:latest

echo -e "${GREEN}✓${NC} Docker image pushed to ECR"
echo ""

# ステップ4: インフラストラクチャのデプロイ
echo -e "${YELLOW}[4/5]${NC} Deploying infrastructure..."
cd packages/cdk
CDK_REGION=${REGION} npm run cdk:deploy
echo -e "${GREEN}✓${NC} Infrastructure deployed"
echo ""

# ステップ5: デプロイ結果の表示
echo -e "${YELLOW}[5/5]${NC} Getting deployment outputs..."
echo ""
echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Deployment Complete!${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# CloudFormationスタックから出力を取得
echo -e "${GREEN}ALB URL:${NC}"
aws cloudformation describe-stacks \
  --stack-name 'KIRO-Container-Stack' \
  --query 'Stacks[0].Outputs[?OutputKey==`LoadBalancerUrl`].OutputValue' \
  --output text \
  --region ${REGION} \
  $PROFILE_OPT || echo "Not available yet"

echo ""
echo -e "${GREEN}CloudFront URL:${NC}"
aws cloudformation describe-stacks \
  --stack-name 'KIRO-CDN-Stack' \
  --query 'Stacks[0].Outputs[?OutputKey==`DistributionUrl`].OutputValue' \
  --output text \
  --region ${REGION} \
  $PROFILE_OPT || echo "Not available yet"
echo ""
