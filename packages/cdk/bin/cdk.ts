#!/usr/bin/env node
import * as cdk from "aws-cdk-lib";
import { NetworkStack } from "../lib/network-stack";
import { EcrStack } from "../lib/ecr-stack";
import { EcsStack } from "../lib/ecs-stack";
import { CloudFrontStack } from "../lib/cloudfront-stack";
import { WafStack } from "../lib/waf-stack";
import { CertificateStack } from "../lib/certificate-stack";

const app = new cdk.App();

// カスタムヘッダーを生成（CloudFront -> ALB 認証用）
function generateSecretValue(): string {
  const chars =
    "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789";
  let result = "";
  for (let i = 0; i < 32; i++) {
    result += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return result;
}

const customHeaderName = "X-Custom-Origin-Verify";
const customHeaderValue = generateSecretValue();

// 環境設定（環境変数またはデフォルト値）
const env = {
  account: process.env.CDK_DEFAULT_ACCOUNT,
  region:
    process.env.CDK_REGION ||
    process.env.CDK_DEFAULT_REGION ||
    "ap-northeast-1",
};

// NetworkStack - VPC、セキュリティグループ
const networkStack = new NetworkStack(app, "KIRO-Network-Stack", {
  env,
  description: "Network infrastructure for KIRO application",
});

// EcrStack - ECRリポジトリ
const ecrStack = new EcrStack(app, "KIRO-Registry-Stack", {
  env,
  description: "ECR repository for KIRO frontend container images",
});

// EcsStack - ECS、Fargate、ALB
const ecsStack = new EcsStack(app, "KIRO-Container-Stack", {
  env,
  description: "ECS Fargate service and ALB for KIRO frontend",
  vpc: networkStack.vpc,
  albSecurityGroup: networkStack.albSecurityGroup,
  ecsSecurityGroup: networkStack.ecsSecurityGroup,
  repository: ecrStack.repository,
  customHeaderName,
  customHeaderValue,
});
ecsStack.addDependency(networkStack);
ecsStack.addDependency(ecrStack);

// Context から WAF 設定を取得
const allowedIpV4 = app.node.tryGetContext("allowedIpV4AddressRanges");
const allowedIpV6 = app.node.tryGetContext("allowedIpV6AddressRanges");
const allowedCountries = app.node.tryGetContext("allowedCountryCodes");

// Context からカスタムドメイン設定を取得
const hostName = app.node.tryGetContext("hostName");
const domainName = app.node.tryGetContext("domainName");
const hostedZoneId = app.node.tryGetContext("hostedZoneId");

// domainNames を構築
let domainNames: string[] | undefined;
if (domainName) {
  if (hostName) {
    // hostNameが指定されている場合: hostName.domainName
    domainNames = [`${hostName}.${domainName}`];
  } else {
    // hostNameがnullの場合: domainNameのみ
    domainNames = [domainName];
  }
}

// WAF が必要かどうか判定
const needsWaf =
  (allowedIpV4 && allowedIpV4.length > 0) ||
  (allowedIpV6 && allowedIpV6.length > 0) ||
  (allowedCountries && allowedCountries.length > 0);

// カスタムドメインが有効かチェック
const hasCustomDomain =
  domainNames && Array.isArray(domainNames) && domainNames.length > 0;

// WafStack - CloudFront用WAF Web ACL（条件付き作成）
let wafStack;
if (needsWaf) {
  wafStack = new WafStack(app, "KIRO-WAF-Stack", {
    env: {
      account: env.account,
      region: "us-east-1", // CloudFront WAF は us-east-1 必須
    },
    description: "WAF Web ACL for CloudFront distribution",
    allowedIpV4AddressRanges: allowedIpV4,
    allowedIpV6AddressRanges: allowedIpV6,
    allowedCountryCodes: allowedCountries,
  });
}

// CertificateStack - ACM証明書（カスタムドメイン使用時のみ）
let certificateStack;
if (hasCustomDomain && domainNames && hostedZoneId) {
  certificateStack = new CertificateStack(app, "KIRO-Certificate-Stack", {
    env: {
      account: env.account,
      region: "us-east-1", // CloudFront用証明書はus-east-1必須
    },
    description: "ACM certificate for custom domain (us-east-1)",
    domainNames,
    hostedZoneId,
    crossRegionReferences: true,
  });
}

// CloudFrontStack - CloudFrontディストリビューション
const cloudFrontStack = new CloudFrontStack(app, "KIRO-CDN-Stack", {
  env,
  description: "CloudFront distribution for KIRO frontend",
  loadBalancer: ecsStack.loadBalancer,
  customHeaderName,
  customHeaderValue,
  webAclArn: wafStack?.webAcl.attrArn,
  certificate: certificateStack?.certificate,
  domainNames,
  hostName,
  domainName,
  hostedZoneId,
  crossRegionReferences: true,
});
cloudFrontStack.addDependency(ecsStack);
if (wafStack) {
  cloudFrontStack.addDependency(wafStack);
}
if (certificateStack) {
  cloudFrontStack.addDependency(certificateStack);
}

// タグ付け
cdk.Tags.of(app).add("Project", "KIRO");
cdk.Tags.of(app).add("ManagedBy", "CDK");
