import * as cdk from "aws-cdk-lib";
import * as cloudfront from "aws-cdk-lib/aws-cloudfront";
import * as origins from "aws-cdk-lib/aws-cloudfront-origins";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import * as targets from "aws-cdk-lib/aws-route53-targets";
import { Construct } from "constructs";
import { blockDefaultDomainCode } from "./functions/block-default-domain";

interface CloudFrontStackProps extends cdk.StackProps {
  loadBalancer: elbv2.ApplicationLoadBalancer;
  customHeaderName: string;
  customHeaderValue: string;
  webAclArn?: string;
  certificate?: acm.ICertificate;
  domainNames?: string[];
  hostName?: string | null;
  domainName?: string | null;
  hostedZoneId?: string | null;
}

export class CloudFrontStack extends cdk.Stack {
  public readonly distribution: cloudfront.Distribution;

  constructor(scope: Construct, id: string, props: CloudFrontStackProps) {
    super(scope, id, props);

    const { loadBalancer, customHeaderName, customHeaderValue } = props;

    // Next.js静的アセット用のキャッシュポリシー
    const staticCachePolicy = new cloudfront.CachePolicy(
      this,
      "StaticCachePolicy",
      {
        cachePolicyName: "KiroStaticCachePolicy",
        comment: "Cache policy for Next.js static assets",
        defaultTtl: cdk.Duration.days(7),
        maxTtl: cdk.Duration.days(365),
        minTtl: cdk.Duration.seconds(0),
        enableAcceptEncodingGzip: true,
        enableAcceptEncodingBrotli: true,
      }
    );

    // APIルート用のキャッシュポリシー（キャッシュなし）
    const apiCachePolicy = cloudfront.CachePolicy.CACHING_DISABLED;

    // オリジンリクエストポリシー
    const originRequestPolicy = cloudfront.OriginRequestPolicy.ALL_VIEWER;

    // CloudFront Function（代替ドメインが設定されている場合のみ作成）
    let blockDefaultDomainFunction: cloudfront.Function | undefined;

    if (props.domainNames && props.domainNames.length > 0) {
      blockDefaultDomainFunction = new cloudfront.Function(
        this,
        "BlockDefaultDomainFunction",
        {
          functionName: "KiroBlockDefaultDomain",
          comment:
            "Block access via CloudFront default domain when custom domain is configured",
          code: cloudfront.FunctionCode.fromInline(blockDefaultDomainCode),
          runtime: cloudfront.FunctionRuntime.JS_2_0,
        }
      );
    }

    // CloudFrontディストリビューション作成
    this.distribution = new cloudfront.Distribution(this, "KiroDistribution", {
      comment: "Kiro Frontend Distribution",
      webAclId: props.webAclArn,
      certificate: props.certificate,
      domainNames: props.domainNames,
      defaultBehavior: {
        origin: new origins.LoadBalancerV2Origin(loadBalancer, {
          protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
          connectionAttempts: 3,
          connectionTimeout: cdk.Duration.seconds(10),
          customHeaders: {
            [customHeaderName]: customHeaderValue,
          },
        }),
        viewerProtocolPolicy: cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
        cachePolicy: staticCachePolicy,
        allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
        compress: true,
        // CloudFront Functionを関連付け（代替ドメインがある場合のみ）
        functionAssociations: blockDefaultDomainFunction
          ? [
              {
                function: blockDefaultDomainFunction,
                eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
              },
            ]
          : undefined,
      },
      additionalBehaviors: {
        "/api/*": {
          origin: new origins.LoadBalancerV2Origin(loadBalancer, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
            customHeaders: {
              [customHeaderName]: customHeaderValue,
            },
          }),
          viewerProtocolPolicy:
            cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: apiCachePolicy,
          originRequestPolicy,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_ALL,
          // CloudFront Functionを関連付け（代替ドメインがある場合のみ）
          functionAssociations: blockDefaultDomainFunction
            ? [
                {
                  function: blockDefaultDomainFunction,
                  eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
                },
              ]
            : undefined,
        },
        "/_next/data/*": {
          origin: new origins.LoadBalancerV2Origin(loadBalancer, {
            protocolPolicy: cloudfront.OriginProtocolPolicy.HTTP_ONLY,
            customHeaders: {
              [customHeaderName]: customHeaderValue,
            },
          }),
          viewerProtocolPolicy:
            cloudfront.ViewerProtocolPolicy.REDIRECT_TO_HTTPS,
          cachePolicy: apiCachePolicy,
          originRequestPolicy,
          allowedMethods: cloudfront.AllowedMethods.ALLOW_GET_HEAD_OPTIONS,
          // CloudFront Functionを関連付け（代替ドメインがある場合のみ）
          functionAssociations: blockDefaultDomainFunction
            ? [
                {
                  function: blockDefaultDomainFunction,
                  eventType: cloudfront.FunctionEventType.VIEWER_REQUEST,
                },
              ]
            : undefined,
        },
      },
      enableLogging: false, // ログは必要に応じて有効化
      priceClass: cloudfront.PriceClass.PRICE_CLASS_200, // アジア太平洋地域を含む
    });

    // CloudFormation Outputs
    new cdk.CfnOutput(this, "DistributionDomainName", {
      value: this.distribution.distributionDomainName,
      description: "CloudFront Distribution Domain Name",
      exportName: "KiroDistributionDomainName",
    });

    new cdk.CfnOutput(this, "DistributionUrl", {
      value: `https://${this.distribution.distributionDomainName}`,
      description: "CloudFront Distribution URL",
    });

    new cdk.CfnOutput(this, "DistributionId", {
      value: this.distribution.distributionId,
      description: "CloudFront Distribution ID",
      exportName: "KiroDistributionId",
    });

    new cdk.CfnOutput(this, "CustomHeaderName", {
      value: customHeaderName,
      description: "Custom header name for CloudFront to ALB authentication",
    });

    // Route53レコード作成（オプション）
    if (props.hostedZoneId && props.domainName && props.domainNames) {
      const hostedZone = route53.HostedZone.fromHostedZoneAttributes(
        this,
        "HostedZone",
        {
          hostedZoneId: props.hostedZoneId,
          zoneName: props.domainName,
        }
      );

      props.domainNames.forEach((domain, index) => {
        // recordNameはサブドメイン部分のみ（hostName）を指定
        // hostNameがnullの場合は空文字でルートドメインを指定
        const recordName = props.hostName || "";

        new route53.ARecord(this, `AliasRecord-${index}`, {
          zone: hostedZone,
          recordName: recordName,
          target: route53.RecordTarget.fromAlias(
            new targets.CloudFrontTarget(this.distribution)
          ),
        });
      });

      new cdk.CfnOutput(this, "Route53RecordsCreated", {
        value: "Yes - Automatically created A records (Alias)",
        description: "Route53 A Records Status",
      });
    } else if (props.domainNames) {
      new cdk.CfnOutput(this, "Route53RecordsCreated", {
        value: "No - Manual setup required in your DNS provider",
        description: "Route53 A Records Status",
      });
    }

    // カスタムドメインURLを出力
    if (props.domainNames && props.domainNames.length > 0) {
      props.domainNames.forEach((domain, index) => {
        new cdk.CfnOutput(this, `CustomDomainUrl-${index}`, {
          value: `https://${domain}`,
          description: `Custom Domain URL ${index + 1}`,
        });
      });
    }

    // CloudFront Function情報の出力
    if (blockDefaultDomainFunction) {
      new cdk.CfnOutput(this, "BlockDefaultDomainFunctionArn", {
        value: blockDefaultDomainFunction.functionArn,
        description:
          "CloudFront Function ARN for blocking default domain access",
      });

      new cdk.CfnOutput(this, "DefaultDomainAccessBlocked", {
        value: "Yes - Access via cloudfront.net domain will return 403",
        description: "Default Domain Access Status",
      });
    } else {
      new cdk.CfnOutput(this, "DefaultDomainAccessBlocked", {
        value: "No - No custom domain configured, default domain is accessible",
        description: "Default Domain Access Status",
      });
    }
  }
}
