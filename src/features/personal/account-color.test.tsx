import { afterEach, describe, expect, it } from "vitest";
import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { AccountColorField } from "./account-color";

afterEach(cleanup);
describe("Colore del conto", () => {
  it("sincronizza picker, anteprima e codice inviato dal modulo", () => {
    render(
      <form aria-label="Conto">
        <AccountColorField />
      </form>,
    );
    const picker = screen.getByLabelText("Scegli il colore del conto");
    const hex = screen.getByLabelText("Colore del conto");
    fireEvent.change(picker, { target: { value: "#123456" } });
    expect(hex).toHaveValue("#123456");
    fireEvent.change(hex, { target: { value: "#ABCDEF" } });
    expect(picker).toHaveValue("#abcdef");
    expect(new FormData(screen.getByRole("form") as HTMLFormElement).get("color")).toBe("#ABCDEF");
    fireEvent.change(hex, { target: { value: "#123" } });
    expect(hex).toBeInvalid();
    expect(picker).toHaveValue("#abcdef");
  });
});
