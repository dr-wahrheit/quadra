// @vitest-environment node
import { describe, expect, it } from "vitest";
import { App, Stack } from "aws-cdk-lib";
import { Template, Match } from "aws-cdk-lib/assertions";
import { UserPool } from "aws-cdk-lib/aws-cognito";
import { Code, Function, Runtime } from "aws-cdk-lib/aws-lambda";
import { configureFinanceResources } from "../../../amplify/finance-resources";
import baseline from "../../../amplify/iam/finance-baseline.json";
function template() {
  const app = new App();
  const stack = new Stack(app, "TestFinance");
  const userPool = new UserPool(stack, "Auth");
  const fn = new Function(stack, "Finance", {
    runtime: Runtime.NODEJS_22_X,
    handler: "index.handler",
    code: Code.fromInline("exports.handler = async () => null"),
  });
  configureFinanceResources(stack, fn, userPool, (name, value) => fn.addEnvironment(name, value));
  return Template.fromStack(stack);
}
describe("Risorse finanziarie CDK — sintesi locale", () => {
  it("protegge la tabella e conserva le chiavi richieste dall’adattatore", () => {
    const t = template();
    t.resourceCountIs("AWS::DynamoDB::Table", 1);
    t.hasResourceProperties("AWS::DynamoDB::Table", {
      BillingMode: "PAY_PER_REQUEST",
      DeletionProtectionEnabled: true,
      PointInTimeRecoverySpecification: { PointInTimeRecoveryEnabled: true },
      KeySchema: [
        { AttributeName: "pk", KeyType: "HASH" },
        { AttributeName: "sk", KeyType: "RANGE" },
      ],
    });
    t.hasResource("AWS::DynamoDB::Table", {
      DeletionPolicy: "Retain",
      UpdateReplacePolicy: "Retain",
    });
  });
  it("limita la baseline IAM alla tabella e non aggiunge chiavi o credenziali al browser", () => {
    const t = template();
    const statements = baseline.Policies.flatMap((p) => p.Policy.Statement).filter((s) =>
      s.Action.every((a) => a.startsWith("dynamodb:")),
    );
    t.hasResourceProperties("AWS::IAM::Policy", {
      PolicyDocument: {
        Statement: Match.arrayWith(
          statements.map((s) => ({
            Effect: s.Effect,
            Action: s.Action,
            Resource: { "Fn::GetAtt": [Match.stringLikeRegexp("FinanceLedger.*"), "Arn"] },
          })),
        ),
      },
    });
    t.hasResourceProperties("AWS::Lambda::Function", {
      Environment: {
        Variables: { FINANCE_TABLE_NAME: Match.anyValue(), COGNITO_ISSUER: Match.anyValue() },
      },
    });
    expect(JSON.stringify(t.toJSON())).not.toContain('"kms:Decrypt"');
  });
  it("prepara allarmi su errori della funzione e throttling della tabella", () => {
    template().resourceCountIs("AWS::CloudWatch::Alarm", 2);
  });
});
