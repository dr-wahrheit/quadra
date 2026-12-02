import { afterEach, describe, expect, it, vi } from "vitest";
import { createWorkspace } from "../finance/persistence";
import { financeRequest, parseEuroInput } from "./client";
vi.mock("./config", () => ({
  personalConfig: () => ({
    auth: { user_pool_id: "eu-west-1_test", user_pool_client_id: "test" },
    data: { url: "https://quadra.test/graphql" },
  }),
}));
vi.mock("aws-amplify", () => ({ Amplify: { configure: vi.fn() } }));
vi.mock("aws-amplify/auth", () => ({
  fetchAuthSession: vi.fn(async () => ({ tokens: { idToken: { toString: () => "test-token" } } })),
  getCurrentUser: vi.fn(),
  signIn: vi.fn(),
  confirmSignIn: vi.fn(),
  signOut: vi.fn(),
  resetPassword: vi.fn(),
  confirmResetPassword: vi.fn(),
}));
vi.mock("aws-amplify/auth/cognito", () => ({
  cognitoUserPoolsTokenProvider: { setKeyValueStorage: vi.fn() },
}));
vi.mock("aws-amplify/utils", () => ({ sessionStorage: {} }));
afterEach(() => vi.unstubAllGlobals());
describe("Client dello spazio personale", () => {
  it("converte gli euro in centesimi senza accettare precisione eccessiva o formati ambigui", () => {
    expect(parseEuroInput("1234,56")).toBe(123456);
    expect(parseEuroInput("0,01")).toBe(1);
    expect(parseEuroInput("-10.50")).toBe(-1050);
    for (const input of ["1.000,00", "1,234", "NaN", "Infinity", "", "1e3"])
      expect(() => parseEuroInput(input)).toThrow();
  });
  it("decodifica AWSJSON e rifiuta lo spazio di un’altra identità", async () => {
    const state = createWorkspace({ id: "personal", ownerId: "owner", startDate: "2026-12-02" });
    const fetch = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) => ({
      ok: true,
      status: 200,
      json: async () => ({ data: { getFinanceWorkspace: JSON.stringify(state) } }),
    }));
    vi.stubGlobal("fetch", fetch);
    expect(
      await financeRequest("getFinanceWorkspace", { workspaceId: "personal" }, "owner"),
    ).toEqual(state);
    expect(fetch.mock.calls[0]?.[0]).toBe("https://quadra.test/graphql");
    await expect(
      financeRequest("getFinanceWorkspace", { workspaceId: "personal" }, "other"),
    ).rejects.toMatchObject({ uncertain: true });
  });
  it("decodifica la doppia codifica AWSJSON osservata sul sandbox senza saltare i controlli", async () => {
    const state = createWorkspace({ id: "personal", ownerId: "owner", startDate: "2026-12-02" });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          data: { createFinanceWorkspace: JSON.stringify(JSON.stringify(state)) },
        }),
      })),
    );
    expect(await financeRequest("createFinanceWorkspace", {}, "owner")).toEqual(state);
    await expect(financeRequest("createFinanceWorkspace", {}, "other")).rejects.toThrow(
      "non corrisponde alla sessione",
    );
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        status: 200,
        json: async () => ({
          data: { getFinanceWorkspace: JSON.stringify(JSON.stringify({ ownerId: "owner" })) },
        }),
      })),
    );
    await expect(financeRequest("getFinanceWorkspace", {}, "owner")).rejects.toThrow(
      "formato non valido",
    );
  });
  it("distingue un rifiuto esplicito da un esito di rete non confermato", async () => {
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => {
        throw new Error("offline");
      }),
    );
    await expect(financeRequest("executeFinanceCommand", {}, "owner")).rejects.toMatchObject({
      uncertain: true,
    });
    vi.stubGlobal(
      "fetch",
      vi.fn(async () => ({
        ok: true,
        json: async () => ({
          errors: [{ message: "Dati modificati: ricarica prima di riprovare" }],
        }),
      })),
    );
    await expect(financeRequest("executeFinanceCommand", {}, "owner")).rejects.toMatchObject({
      uncertain: false,
    });
  });
});
