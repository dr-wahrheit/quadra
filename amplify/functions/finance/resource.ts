import { defineFunction } from "@aws-amplify/backend";
export const finance = defineFunction({
  name: "quadra-finance",
  entry: "./handler.ts",
  resourceGroupName: "data",
  runtime: 22,
  timeoutSeconds: 30,
  memoryMB: 512,
});
