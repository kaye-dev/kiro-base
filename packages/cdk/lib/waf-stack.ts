import * as cdk from "aws-cdk-lib";
import * as wafv2 from "aws-cdk-lib/aws-wafv2";
import { Construct } from "constructs";

interface WafStackProps extends cdk.StackProps {
  allowedIpV4AddressRanges?: string[] | null;
  allowedIpV6AddressRanges?: string[] | null;
  allowedCountryCodes?: string[] | null;
}

export class WafStack extends cdk.Stack {
  public readonly webAcl: wafv2.CfnWebACL;

  constructor(scope: Construct, id: string, props: WafStackProps) {
    super(scope, id, props);

    const {
      allowedIpV4AddressRanges,
      allowedIpV6AddressRanges,
      allowedCountryCodes,
    } = props;

    const rules: wafv2.CfnWebACL.RuleProperty[] = [];
    let priority = 0;

    // IPv4 IPSet とルールの作成
    if (allowedIpV4AddressRanges && allowedIpV4AddressRanges.length > 0) {
      const ipSetV4 = new wafv2.CfnIPSet(this, "AllowedIPv4Set", {
        scope: "CLOUDFRONT",
        ipAddressVersion: "IPV4",
        addresses: allowedIpV4AddressRanges,
        name: "KiroAllowedIPv4Set",
        description: "Allowed IPv4 addresses for CloudFront access",
      });

      rules.push({
        name: "AllowIPv4Addresses",
        priority: priority++,
        statement: {
          ipSetReferenceStatement: {
            arn: ipSetV4.attrArn,
          },
        },
        action: {
          allow: {},
        },
        visibilityConfig: {
          sampledRequestsEnabled: true,
          cloudWatchMetricsEnabled: true,
          metricName: "AllowIPv4Addresses",
        },
      });
    }

    // IPv6 IPSet とルールの作成
    if (allowedIpV6AddressRanges && allowedIpV6AddressRanges.length > 0) {
      const ipSetV6 = new wafv2.CfnIPSet(this, "AllowedIPv6Set", {
        scope: "CLOUDFRONT",
        ipAddressVersion: "IPV6",
        addresses: allowedIpV6AddressRanges,
        name: "KiroAllowedIPv6Set",
        description: "Allowed IPv6 addresses for CloudFront access",
      });

      rules.push({
        name: "AllowIPv6Addresses",
        priority: priority++,
        statement: {
          ipSetReferenceStatement: {
            arn: ipSetV6.attrArn,
          },
        },
        action: {
          allow: {},
        },
        visibilityConfig: {
          sampledRequestsEnabled: true,
          cloudWatchMetricsEnabled: true,
          metricName: "AllowIPv6Addresses",
        },
      });
    }

    // 地理的制限ルールの作成
    if (allowedCountryCodes && allowedCountryCodes.length > 0) {
      rules.push({
        name: "AllowCountries",
        priority: priority++,
        statement: {
          geoMatchStatement: {
            countryCodes: allowedCountryCodes,
          },
        },
        action: {
          allow: {},
        },
        visibilityConfig: {
          sampledRequestsEnabled: true,
          cloudWatchMetricsEnabled: true,
          metricName: "AllowCountries",
        },
      });
    }

    // AWS WAF Web ACL 作成
    this.webAcl = new wafv2.CfnWebACL(this, "KiroWebAcl", {
      scope: "CLOUDFRONT",
      defaultAction: {
        block: {}, // デフォルトでブロック（許可ルールに一致した場合のみ通過）
      },
      rules,
      visibilityConfig: {
        sampledRequestsEnabled: true,
        cloudWatchMetricsEnabled: true,
        metricName: "KiroWebAcl",
      },
      name: "KiroWebAcl",
      description:
        "WAF Web ACL for CloudFront distribution with IP and geographic restrictions",
    });

    // CloudFormation Outputs
    new cdk.CfnOutput(this, "WebAclId", {
      value: this.webAcl.attrId,
      description: "WAF Web ACL ID",
      exportName: "KiroWebAclId",
    });

    new cdk.CfnOutput(this, "WebAclArn", {
      value: this.webAcl.attrArn,
      description: "WAF Web ACL ARN",
      exportName: "KiroWebAclArn",
    });

    // 設定されている制限の情報を出力
    const restrictions: string[] = [];
    if (allowedIpV4AddressRanges && allowedIpV4AddressRanges.length > 0) {
      restrictions.push(`IPv4: ${allowedIpV4AddressRanges.join(", ")}`);
    }
    if (allowedIpV6AddressRanges && allowedIpV6AddressRanges.length > 0) {
      restrictions.push(`IPv6: ${allowedIpV6AddressRanges.join(", ")}`);
    }
    if (allowedCountryCodes && allowedCountryCodes.length > 0) {
      restrictions.push(`Countries: ${allowedCountryCodes.join(", ")}`);
    }

    new cdk.CfnOutput(this, "ActiveRestrictions", {
      value: restrictions.length > 0 ? restrictions.join(" | ") : "None",
      description: "Active WAF restrictions",
    });
  }
}
