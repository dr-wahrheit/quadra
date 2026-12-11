import { useState } from "react";
import { ArrowRightLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PersonalFormDialog } from "./form-dialog";
import { AccountIcon } from "./account-icon";
import { parseEuroInput } from "./client";
import { euro } from "../finance/model";
import {
  persistentFundBalanceCents,
  type FinanceCommand,
  type PersistentWorkspace,
} from "../finance/persistence";
const money = (c: number) => euro(c / 100, 2);
export function FundTransfer({
  state,
  fundId,
  send,
  disabled,
  saveError,
}: {
  state: PersistentWorkspace;
  fundId: string;
  send: (op: FinanceCommand["operation"]) => Promise<boolean>;
  disabled: boolean;
  saveError?: string | undefined;
}) {
  const accounts = state.accounts.filter((a) => !a.archived);
  const fund = state.funds.find((f) => f.id === fundId)!;
  const [open, setOpen] = useState(false);
  const [sourceId, setSourceId] = useState(accounts[0]?.id ?? "");
  const [destinationId, setDestinationId] = useState(accounts[1]?.id ?? "");
  const [amount, setAmount] = useState("");
  const [existing, setExisting] = useState("0");
  const [confirmed, setConfirmed] = useState(false);
  const [error, setError] = useState("");
  const source = accounts.find((a) => a.id === sourceId);
  const destination = accounts.find((a) => a.id === destinationId);
  let amountCents = 0,
    alreadyAllocatedCents = 0;
  let parsed = true;
  try {
    amountCents = parseEuroInput(amount || "0");
    alreadyAllocatedCents = parseEuroInput(existing || "0");
  } catch {
    parsed = false;
  }
  const valid =
    parsed && amountCents > 0 && alreadyAllocatedCents >= 0 && alreadyAllocatedCents <= amountCents;
  return (
    <>
      <Button
        variant="outline"
        disabled={disabled || accounts.length < 2}
        onClick={() => {
          setError("");
          setConfirmed(false);
          setAmount("");
          setExisting("0");
          setOpen(true);
        }}
      >
        <ArrowRightLeft size={16} aria-hidden="true" /> Trasferisci e accantona
      </Button>
      <PersonalFormDialog
        open={open}
        onOpenChange={setOpen}
        disabled={disabled}
        title={`Trasferisci e accantona · ${fund.name}`}
        description="Registra uno spostamento già concluso tra due conti e la destinazione del denaro al salvadanaio."
        error={error || saveError}
      >
        <form
          className="dialog-form"
          onSubmit={async (e) => {
            e.preventDefault();
            setError("");
            try {
              if (!confirmed) throw new Error("Conferma che il trasferimento sia già arrivato.");
              const saved = await send({
                type: "transferAndAllocateFund",
                movementId: crypto.randomUUID(),
                fundId,
                accountId: sourceId,
                destinationId,
                amountCents: parseEuroInput(amount),
                alreadyAllocatedCents: parseEuroInput(existing || "0"),
              });
              if (saved) setOpen(false);
              else
                setError(
                  saveError ||
                    "Salvataggio non riuscito. Chiudi il modulo per verificare la richiesta.",
                );
            } catch (e) {
              setError(e instanceof Error ? e.message : "Dati non validi.");
            }
          }}
        >
          <label className="field">
            Da quale conto
            <select
              className="form-select"
              value={sourceId}
              onChange={(e) => {
                setSourceId(e.target.value);
                setExisting("0");
                setConfirmed(false);
                if (e.target.value === destinationId)
                  setDestinationId(accounts.find((a) => a.id !== e.target.value)?.id ?? "");
              }}
              required
            >
              {accounts.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            A quale conto
            <select
              className="form-select"
              value={destinationId}
              onChange={(e) => {
                setDestinationId(e.target.value);
                setConfirmed(false);
              }}
              required
            >
              {accounts
                .filter((a) => a.id !== sourceId)
                .map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.name}
                  </option>
                ))}
            </select>
          </label>
          <label className="field">
            Importo trasferito (€)
            <input
              className="form-input"
              inputMode="decimal"
              required
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value);
                setConfirmed(false);
              }}
            />
          </label>
          <label className="field">
            Di cui già nel salvadanaio (€)
            <input
              className="form-input"
              inputMode="decimal"
              required
              value={existing}
              onChange={(e) => {
                setExisting(e.target.value);
                setConfirmed(false);
              }}
            />
          </label>
          <p className="form-help">
            {source
              ? `Nel gruppo di ${source.name} questo salvadanaio ha ${money(persistentFundBalanceCents(state, fundId, source.role))}. `
              : ""}
            Inserisci la parte già accantonata che stai spostando. Lascia zero se trasferisci solo
            denaro libero. I salvadanai condividono i conti: questa cifra riguarda il gruppo, non un
            conto dedicato.
          </p>
          {valid && source && destination && (
            <div className="account-page-summary" aria-live="polite">
              <p>
                <AccountIcon account={source} /> {source.name}: −{money(amountCents)}
              </p>
              <p>
                <AccountIcon account={destination} /> {destination.name}: +{money(amountCents)}
              </p>
              <p>
                Già accantonato: {money(alreadyAllocatedCents)} · Nuovo accantonamento:{" "}
                {money(amountCents - alreadyAllocatedCents)}
              </p>
              <p>
                Totale del salvadanaio dopo il trasferimento:{" "}
                <strong>
                  {money(
                    persistentFundBalanceCents(state, fundId) + amountCents - alreadyAllocatedCents,
                  )}
                </strong>
              </p>
            </div>
          )}
          <p className="form-help">
            La registrazione avrà la data di oggi. Effettua il trasferimento dalla banca o da
            Satispay e attendi l’accredito prima di confermare. Quadra non invia denaro. Non
            registrare lo stesso trasferimento anche nei Movimenti.
          </p>
          <p className="form-help">
            Se attive, le quote automatiche continuano ad accantonare{" "}
            {fund.role === "operativo" ? "dai conti per le spese" : "dalla riserva"}; non generano
            trasferimenti bancari.
          </p>
          <label className="payment-checkbox">
            <input
              type="checkbox"
              required
              checked={confirmed}
              onChange={(e) => setConfirmed(e.target.checked)}
            />{" "}
            Il denaro è già uscito dall’origine e arrivato a destinazione
          </label>
          <Button disabled={!confirmed || !valid || disabled}>
            Conferma trasferimento e accantonamento
          </Button>
        </form>
      </PersonalFormDialog>
    </>
  );
}
