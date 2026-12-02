import { createDynamoFinanceStore } from "../../../src/server/finance/dynamodb.server";
import { createFinanceResolver } from "../../../src/server/finance/resolver.server";
import { createAppSyncFinanceHandler } from "../../../src/server/finance/appsync.server";
function required(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`Missing backend configuration: ${name}`);
  return value;
}
let resolve: ReturnType<typeof createAppSyncFinanceHandler> | undefined;
export async function handler(event: unknown): Promise<string> {
  if (!resolve) {
    const store = createDynamoFinanceStore({
      region: required("AWS_REGION"),
      tableName: required("FINANCE_TABLE_NAME"),
    });
    resolve = createAppSyncFinanceHandler(
      createFinanceResolver(store, { cognitoIssuer: required("COGNITO_ISSUER") }),
    );
  }
  return resolve(event);
}
