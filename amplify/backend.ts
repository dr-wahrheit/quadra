import { defineBackend } from "@aws-amplify/backend";
import { RemovalPolicy, Stack } from "aws-cdk-lib";
import { auth } from "./auth/resource";
import { data } from "./data/resource";
import { finance } from "./functions/finance/resource";
import { configureFinanceResources } from "./finance-resources";
export const backend = defineBackend({ auth, data, finance });
// Personal M1: account creation by invitation, not public self-registration.
backend.auth.resources.cfnResources.cfnUserPool.adminCreateUserConfig = {
  allowAdminCreateUserOnly: true,
};
backend.auth.resources.cfnResources.cfnUserPool.deletionProtection = "ACTIVE";
backend.auth.resources.userPool.applyRemovalPolicy(RemovalPolicy.RETAIN);
backend.auth.resources.cfnResources.cfnIdentityPool.allowUnauthenticatedIdentities = false;
configureFinanceResources(
  Stack.of(backend.finance.resources.lambda),
  backend.finance.resources.lambda,
  backend.auth.resources.userPool,
  (name, value) => backend.finance.addEnvironment(name, value),
);
