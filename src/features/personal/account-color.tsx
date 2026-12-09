import { useState } from "react";

const legacyColors: Record<string, string> = {
  mps: "#a44582",
  n26: "#42826f",
  satispay: "#d94b43",
  remunerato: "#a65c44",
  santander: "#ce414b",
  coop: "#ad492f",
  cash: "#8a795b",
};

export function AccountColorField({ initialColor = "mps" }: { initialColor?: string }) {
  const initial = legacyColors[initialColor] ?? initialColor;
  const [hex, setHex] = useState(initial);
  const [preview, setPreview] = useState(initial);
  function update(value: string) {
    setHex(value);
    if (/^#[0-9a-fA-F]{6}$/.test(value)) setPreview(value);
  }
  return (
    <div className="field">
      <label htmlFor="account-color-hex">Colore del conto</label>
      <div className="account-color-picker">
        <input
          type="color"
          aria-label="Scegli il colore del conto"
          value={preview}
          onChange={(event) => update(event.target.value)}
        />
        <input
          id="account-color-hex"
          name="color"
          className="form-input"
          value={hex}
          onChange={(event) => update(event.target.value)}
          pattern="#[0-9a-fA-F]{6}"
          maxLength={7}
          required
          spellCheck={false}
          autoCapitalize="off"
          aria-describedby="account-color-help"
        />
      </div>
      <p className="form-help" id="account-color-help">
        Scegli un colore o inserisci il codice esadecimale, ad esempio #A44582.
      </p>
    </div>
  );
}
