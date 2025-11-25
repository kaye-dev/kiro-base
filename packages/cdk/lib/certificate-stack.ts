import * as cdk from "aws-cdk-lib";
import * as acm from "aws-cdk-lib/aws-certificatemanager";
import * as route53 from "aws-cdk-lib/aws-route53";
import { Construct } from "constructs";

interface CertificateStackProps extends cdk.StackProps {
  domainNames: string[];
  hostedZoneId: string;
}

export class CertificateStack extends cdk.Stack {
  public readonly certificate: acm.Certificate;

  constructor(scope: Construct, id: string, props: CertificateStackProps) {
    super(scope, id, props);

    const { domainNames, hostedZoneId } = props;

    // Route53による自動DNS検証
    const hostedZone = route53.HostedZone.fromHostedZoneId(
      this,
      "HostedZone",
      hostedZoneId
    );

    this.certificate = new acm.Certificate(this, "Certificate", {
      domainName: domainNames[0],
      subjectAlternativeNames:
        domainNames.length > 1 ? domainNames.slice(1) : undefined,
      validation: acm.CertificateValidation.fromDns(hostedZone),
      certificateName: "KIRO Custom Domain Certificate",
    });

    // CloudFormation Outputs
    new cdk.CfnOutput(this, "CertificateArn", {
      value: this.certificate.certificateArn,
      description: "ACM Certificate ARN",
      exportName: "KIROCertificateArn",
    });

    new cdk.CfnOutput(this, "CertificateDomains", {
      value: domainNames.join(", "),
      description: "Certificate domain names",
    });
  }
}
