import { afterEach, expect, it } from "vitest";
import { commandQueue } from "./command-queue";
afterEach(() => sessionStorage.clear());
it("conserva il comando completo tra i ricaricamenti della stessa scheda, isolato per identità", () => {
  const command = {
    id: "stable",
    workspaceId: "personal",
    expectedVersion: 2,
    operation: { type: "completeSetup" as const },
  };
  commandQueue("owner").write(command);
  expect(commandQueue("owner").read()).toEqual(command);
  expect(commandQueue("other").read()).toBeNull();
  commandQueue("owner").clear();
  expect(commandQueue("owner").read()).toBeNull();
});
