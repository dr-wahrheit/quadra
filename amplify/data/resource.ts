import { a, defineData, type ClientSchema } from "@aws-amplify/backend";
import { finance } from "../functions/finance/resource";
const schema = a.schema({
  createFinanceWorkspace: a
    .mutation()
    .arguments({ workspaceId: a.id().required(), startDate: a.date().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(finance)),
  getFinanceWorkspace: a
    .query()
    .arguments({ workspaceId: a.id().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(finance)),
  executeFinanceCommand: a
    .mutation()
    .arguments({ input: a.json().required() })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(finance)),
  listAccountMovements: a
    .query()
    .arguments({
      workspaceId: a.id().required(),
      accountId: a.id().required(),
      limit: a.integer(),
      from: a.date(),
      to: a.date(),
      cursor: a.string(),
    })
    .returns(a.json())
    .authorization((allow) => [allow.authenticated()])
    .handler(a.handler.function(finance)),
});
export type Schema = ClientSchema<typeof schema>;
export const data = defineData({
  schema,
  authorizationModes: { defaultAuthorizationMode: "userPool" },
});
