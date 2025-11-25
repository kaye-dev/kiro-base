import * as cdk from "aws-cdk-lib";
import * as ecr from "aws-cdk-lib/aws-ecr";
import { Construct } from "constructs";

export class EcrStack extends cdk.Stack {
  public readonly repository: ecr.Repository;

  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props);

    // ECRリポジトリ作成
    this.repository = new ecr.Repository(this, "KiroFrontendRepository", {
      repositoryName: "KIRO-frontend",
      imageScanOnPush: true, // イメージスキャン有効化
      imageTagMutability: ecr.TagMutability.MUTABLE,
      removalPolicy: cdk.RemovalPolicy.DESTROY, // スタック削除時にリポジトリも削除
      emptyOnDelete: true, // スタック削除時にイメージも削除
      lifecycleRules: [
        {
          description: "Keep last 10 images",
          maxImageCount: 10,
          rulePriority: 1,
        },
      ],
    });

    // CloudFormation Outputs
    new cdk.CfnOutput(this, "RepositoryUri", {
      value: this.repository.repositoryUri,
      description: "ECR Repository URI",
      exportName: "KiroEcrRepositoryUri",
    });

    new cdk.CfnOutput(this, "RepositoryName", {
      value: this.repository.repositoryName,
      description: "ECR Repository Name",
      exportName: "KiroEcrRepositoryName",
    });
  }
}
