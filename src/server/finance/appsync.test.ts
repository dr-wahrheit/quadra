// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import { createAppSyncFinanceHandler } from "./appsync.server";
import { createWorkspace } from "../../features/finance/persistence";
import type { createFinanceResolver } from "./resolver.server";
function setup() {
  const resolve = vi.fn(async (_event: Parameters<ReturnType<typeof createFinanceResolver>>[0]) =>
    createWorkspace({ id: "space", ownerId: "owner", startDate: "2026-12-02" }),
  );
  return { resolve, handler: createAppSyncFinanceHandler(resolve) };
}
const identity = { sub: "owner", issuer: "https://issuer.example" };
describe("Mapping dell’evento AppSync", () => {
  it("inoltra l’identità del runtime e restituisce JSON valido per AWSJSON", async () => {
    const { resolve, handler } = setup();
    const result = await handler({
      identity,
      fieldName: "getFinanceWorkspace",
      arguments: { workspaceId: "space" },
    });
    expect(JSON.parse(result).ownerId).toBe("owner");
    expect(resolve).toHaveBeenCalledWith({
      identity,
      fieldName: "getFinanceWorkspace",
      arguments: { workspaceId: "space" },
    });
  });
  it("estrae il comando AWSJSON senza accettare identità o campi aggiuntivi nel wrapper", async () => {
    const { resolve, handler } = setup();
    const input = {
      id: "command",
      workspaceId: "space",
      expectedVersion: 0,
      operation: { type: "completeSetup" },
    };
    await handler({ identity, fieldName: "executeFinanceCommand", arguments: { input } });
    expect(resolve).toHaveBeenCalledWith({
      identity,
      fieldName: "executeFinanceCommand",
      arguments: input,
    });
    await expect(
      handler({
        identity,
        fieldName: "executeFinanceCommand",
        arguments: { input, ownerId: "forged" },
      }),
    ).rejects.toMatchObject({ code: "INVALID_COMMAND" });
  });
  it("normalizza soltanto i null opzionali della paginazione", async () => {
    const { resolve, handler } = setup();
    await handler({
      identity,
      fieldName: "listAccountMovements",
      arguments: {
        workspaceId: "space",
        accountId: "mps",
        limit: null,
        from: null,
        to: null,
        cursor: null,
      },
    });
    expect(resolve).toHaveBeenCalledWith({
      identity,
      fieldName: "listAccountMovements",
      arguments: { workspaceId: "space", accountId: "mps" },
    });
  });
  it("rifiuta eventi non AppSync e propaga gli errori senza simulare un successo", async () => {
    const { resolve, handler } = setup();
    await expect(handler({ arguments: {} })).rejects.toMatchObject({ code: "INVALID_COMMAND" });
    resolve.mockRejectedValueOnce(new Error("failure"));
    await expect(
      handler({
        identity,
        fieldName: "getFinanceWorkspace",
        arguments: { workspaceId: "space" },
      }),
    ).rejects.toThrow("failure");
  });
});
