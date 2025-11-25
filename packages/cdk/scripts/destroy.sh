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
echo -e "${BLUE}KIRO Infrastructure Destruction${NC}"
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
echo ""

# CDKスタックのビルド
echo -e "${YELLOW}[1/3]${NC} Building CDK stacks..."
cd "$(dirname "$0")/.."
npm run build
echo -e "${GREEN}✓${NC} CDK stacks built successfully"
echo ""

# ステップ2: メインリージョンのスタックを削除
echo -e "${YELLOW}[2/3]${NC} Destroying stacks in ${REGION}..."
echo ""

# CDK destroy で全スタックを削除
CDK_REGION=${REGION} npm run cdk -- destroy --all --force

echo -e "${GREEN}✓${NC} Main region stacks destroyed"
echo ""

# ステップ3: us-east-1のWAFスタックを削除（存在する場合）
echo -e "${YELLOW}[3/3]${NC} Checking and destroying WAF stack in us-east-1..."

# WAFスタックの存在確認
if aws cloudformation describe-stacks \
  --stack-name KIRO-WAF-Stack \
  --region us-east-1 \
  $PROFILE_OPT &>/dev/null; then
  
  echo "WAF stack found in us-east-1. Destroying..."
  aws cloudformation delete-stack \
    --stack-name KIRO-WAF-Stack \
    --region us-east-1 \
    $PROFILE_OPT
  
  echo "Waiting for WAF stack deletion to complete..."
  aws cloudformation wait stack-delete-complete \
    --stack-name KIRO-WAF-Stack \
    --region us-east-1 \
    $PROFILE_OPT || true
  
  echo -e "${GREEN}✓${NC} WAF stack destroyed"
else
  echo -e "${BLUE}ℹ${NC} WAF stack not found in us-east-1 (already deleted or never created)"
fi

echo ""
echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}Destruction Complete!${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""
echo -e "${GREEN}All KIRO infrastructure has been successfully destroyed.${NC}"
echo ""
