import { Duration, RemovalPolicy, Stack } from "aws-cdk-lib";
import {
  AttributeType,
  BillingMode,
  Operation,
  Table,
  TableEncryption,
} from "aws-cdk-lib/aws-dynamodb";
import { Alarm, ComparisonOperator, TreatMissingData } from "aws-cdk-lib/aws-cloudwatch";
import type { IFunction as LambdaFunction } from "aws-cdk-lib/aws-lambda";
import { PolicyStatement } from "aws-cdk-lib/aws-iam";
import type { IUserPool } from "aws-cdk-lib/aws-cognito";
import type { Construct } from "constructs";
import baseline from "./iam/finance-baseline.json";
export function configureFinanceResources(
  scope: Construct,
  handler: LambdaFunction,
  userPool: IUserPool,
  addEnvironment: (name: string, value: string) => void,
) {
  const table = new Table(scope, "FinanceLedger", {
    partitionKey: { name: "pk", type: AttributeType.STRING },
    sortKey: { name: "sk", type: AttributeType.STRING },
    billingMode: BillingMode.PAY_PER_REQUEST,
    encryption: TableEncryption.DEFAULT,
    pointInTimeRecoverySpecification: { pointInTimeRecoveryEnabled: true },
    deletionProtection: true,
    removalPolicy: RemovalPolicy.RETAIN,
  });
  // Use the generated baseline, replacing its unresolved resource wildcard with
  // this table. Optional CMK permissions are not attached for AWS-owned encryption.
  for (const statement of baseline.Policies.flatMap((p) => p.Policy.Statement)) {
    if (statement.Action.every((action) => action.startsWith("dynamodb:")))
      handler.addToRolePolicy(
        PolicyStatement.fromJson({ ...statement, Resource: [table.tableArn] }),
      );
  }
  addEnvironment("FINANCE_TABLE_NAME", table.tableName);
  const poolStack = Stack.of(userPool);
  addEnvironment(
    "COGNITO_ISSUER",
    `https://cognito-idp.${poolStack.region}.${poolStack.urlSuffix}/${userPool.userPoolId}`,
  );
  new Alarm(scope, "FinanceThrottling", {
    metric: table.metricThrottledRequestsForOperations({
      period: Duration.minutes(5),
      operations: [
        Operation.GET_ITEM,
        Operation.QUERY,
        Operation.PUT_ITEM,
        Operation.TRANSACT_WRITE_ITEMS,
      ],
    }),
    threshold: 0,
    comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
    evaluationPeriods: 1,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  });
  new Alarm(scope, "FinanceFunctionErrors", {
    metric: handler.metricErrors({ period: Duration.minutes(5) }),
    threshold: 0,
    comparisonOperator: ComparisonOperator.GREATER_THAN_THRESHOLD,
    evaluationPeriods: 1,
    treatMissingData: TreatMissingData.NOT_BREACHING,
  });
  return table;
}
