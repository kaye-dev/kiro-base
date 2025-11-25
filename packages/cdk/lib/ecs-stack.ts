import * as cdk from "aws-cdk-lib";
import * as ec2 from "aws-cdk-lib/aws-ec2";
import * as ecs from "aws-cdk-lib/aws-ecs";
import * as ecr from "aws-cdk-lib/aws-ecr";
import * as elbv2 from "aws-cdk-lib/aws-elasticloadbalancingv2";
import * as logs from "aws-cdk-lib/aws-logs";
import { Construct } from "constructs";

interface EcsStackProps extends cdk.StackProps {
  vpc: ec2.Vpc;
  albSecurityGroup: ec2.SecurityGroup;
  ecsSecurityGroup: ec2.SecurityGroup;
  repository: ecr.Repository;
  customHeaderName?: string;
  customHeaderValue?: string;
}

export class EcsStack extends cdk.Stack {
  public readonly cluster: ecs.Cluster;
  public readonly service: ecs.FargateService;
  public readonly loadBalancer: elbv2.ApplicationLoadBalancer;

  constructor(scope: Construct, id: string, props: EcsStackProps) {
    super(scope, id, props);

    const {
      vpc,
      albSecurityGroup,
      ecsSecurityGroup,
      repository,
      customHeaderName,
      customHeaderValue,
    } = props;

    // ECSクラスター作成
    this.cluster = new ecs.Cluster(this, "KiroCluster", {
      vpc,
      clusterName: "KIRO-cluster",
      containerInsightsV2: ecs.ContainerInsights.ENABLED,
    });

    // Application Load Balancer作成
    this.loadBalancer = new elbv2.ApplicationLoadBalancer(this, "KiroAlb", {
      vpc,
      internetFacing: true,
      securityGroup: albSecurityGroup,
      loadBalancerName: "KIRO-alb",
    });

    // ターゲットグループ作成
    const targetGroup = new elbv2.ApplicationTargetGroup(
      this,
      "KiroTargetGroup",
      {
        vpc,
        port: 3000,
        protocol: elbv2.ApplicationProtocol.HTTP,
        targetType: elbv2.TargetType.IP,
        healthCheck: {
          path: "/api/health",
          interval: cdk.Duration.seconds(30),
          timeout: cdk.Duration.seconds(5),
          healthyThresholdCount: 2,
          unhealthyThresholdCount: 3,
        },
        deregistrationDelay: cdk.Duration.seconds(30),
      }
    );

    // HTTPリスナー追加
    const httpListener = this.loadBalancer.addListener("HttpListener", {
      port: 80,
      protocol: elbv2.ApplicationProtocol.HTTP,
      defaultAction: elbv2.ListenerAction.fixedResponse(403, {
        contentType: "text/plain",
        messageBody: "Access denied",
      }),
    });

    // カスタムヘッダーが一致する場合のみターゲットグループに転送
    if (customHeaderName && customHeaderValue) {
      httpListener.addAction("AllowCloudFrontOnly", {
        priority: 1,
        conditions: [
          elbv2.ListenerCondition.httpHeader(customHeaderName, [
            customHeaderValue,
          ]),
        ],
        action: elbv2.ListenerAction.forward([targetGroup]),
      });
    } else {
      // カスタムヘッダーが指定されていない場合は全てのリクエストを転送
      httpListener.addAction("AllowAll", {
        priority: 1,
        conditions: [elbv2.ListenerCondition.pathPatterns(["/*"])],
        action: elbv2.ListenerAction.forward([targetGroup]),
      });
    }

    // CloudWatch Logsグループ作成
    const logGroup = new logs.LogGroup(this, "KiroTaskLogGroup", {
      logGroupName: "/ecs/KIRO-frontend",
      removalPolicy: cdk.RemovalPolicy.DESTROY,
      retention: logs.RetentionDays.ONE_WEEK,
    });

    // Fargateタスク定義作成
    const taskDefinition = new ecs.FargateTaskDefinition(this, "KiroTaskDef", {
      memoryLimitMiB: 1024,
      cpu: 512,
      family: "KIRO-frontend",
    });

    // コンテナ追加
    const container = taskDefinition.addContainer("KiroFrontendContainer", {
      image: ecs.ContainerImage.fromEcrRepository(repository, "latest"),
      logging: ecs.LogDrivers.awsLogs({
        streamPrefix: "KIRO-frontend",
        logGroup,
      }),
      environment: {
        NODE_ENV: "production",
      },
      portMappings: [
        {
          containerPort: 3000,
          protocol: ecs.Protocol.TCP,
        },
      ],
      healthCheck: {
        command: [
          "CMD-SHELL",
          "curl -f http://localhost:3000/api/health || exit 1",
        ],
        interval: cdk.Duration.seconds(30),
        timeout: cdk.Duration.seconds(5),
        retries: 3,
        startPeriod: cdk.Duration.seconds(60),
      },
    });

    // Fargateサービス作成
    this.service = new ecs.FargateService(this, "KiroService", {
      cluster: this.cluster,
      taskDefinition,
      serviceName: "KIRO-frontend-service",
      desiredCount: 1,
      securityGroups: [ecsSecurityGroup],
      vpcSubnets: {
        subnetType: ec2.SubnetType.PRIVATE_WITH_EGRESS,
      },
      assignPublicIp: false,
      healthCheckGracePeriod: cdk.Duration.seconds(60),
      circuitBreaker: {
        rollback: true,
      },
      minHealthyPercent: 100,
      maxHealthyPercent: 200,
    });

    // サービスをターゲットグループに登録
    this.service.attachToApplicationTargetGroup(targetGroup);

    // オートスケーリング設定
    const scaling = this.service.autoScaleTaskCount({
      minCapacity: 1,
      maxCapacity: 4,
    });

    // CPU使用率ベースのスケーリング
    scaling.scaleOnCpuUtilization("CpuScaling", {
      targetUtilizationPercent: 70,
      scaleInCooldown: cdk.Duration.seconds(60),
      scaleOutCooldown: cdk.Duration.seconds(60),
    });

    // メモリ使用率ベースのスケーリング
    scaling.scaleOnMemoryUtilization("MemoryScaling", {
      targetUtilizationPercent: 80,
      scaleInCooldown: cdk.Duration.seconds(60),
      scaleOutCooldown: cdk.Duration.seconds(60),
    });

    // CloudFormation Outputs
    new cdk.CfnOutput(this, "LoadBalancerDnsName", {
      value: this.loadBalancer.loadBalancerDnsName,
      description: "ALB DNS Name",
      exportName: "KiroAlbDnsName",
    });

    new cdk.CfnOutput(this, "LoadBalancerUrl", {
      value: `http://${this.loadBalancer.loadBalancerDnsName}`,
      description: "ALB URL",
    });

    new cdk.CfnOutput(this, "ClusterName", {
      value: this.cluster.clusterName,
      description: "ECS Cluster Name",
      exportName: "KiroClusterName",
    });

    new cdk.CfnOutput(this, "ServiceName", {
      value: this.service.serviceName,
      description: "ECS Service Name",
      exportName: "KiroServiceName",
    });
  }
}
