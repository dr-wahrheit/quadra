# Quadra

Prototipo di tesoreria personale: conti, fondi virtuali, rate, ricorrenze e riconciliazione. Stato dimostrativo in memoria, senza collegamenti bancari; si ripristina ricaricando la pagina.

This project was built with [Lovable](https://lovable.dev).

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/2b82b49b-6fe6-4e82-9e65-a6c6ee69ce63).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```

## Validation

Run `npm run test`, `npm run lint`, `npx tsc --noEmit` and `npm run build`. Use the existing `npm run dev` for the local preview.

## Regole M1 aggiornate

- Data demo: 26 novembre 2026. Il libero per le spese sottrae fondi operativi, rate residue non coperte e ricorrenze non già coperte nei 30 giorni di calendario dal 26 novembre al 25 dicembre inclusi. I risparmi restano esclusi. La finestra è deterministica nella demo.
- Le ricorrenze sono mensili. Ogni pagamento guidato conserva il collegamento all'occorrenza; la spesa reale sostituisce l'accantonamento. Il semplice testo della descrizione non prova che una scadenza è pagata. Un fondo condiviso tra più ricorrenze copre al massimo il suo saldo, in ordine di scadenza. Le regole collegate a rate esistenti non vengono accantonate due volte.
- Valori iniziali: patrimonio netto 8.220 euro, libero 2.137,01 euro, inclusi 12,99 euro per Streaming; la bolletta Gas da 39 euro è già coperta dal fondo. Destinare altri soldi al fondo può ridurre la quota scoperta della ricorrenza, senza doppia sottrazione.
- Il prelievo dalla riserva è una registrazione, non un ordine bancario. Richiesto: saldo invariato e importo prenotato. In viaggio: addebito del conto di origine e patrimonio conservato tramite un'attività in transito. Arrivato: accredito del conto operativo una sola volta; aumenta il libero, non il patrimonio. Solo una richiesta non ancora uscita può essere annullata. Gli importi destinati a fondi o altri prelievi sono protetti.
- La data di arrivo prevista è un promemoria, non una garanzia bancaria e non determina accrediti automatici. M1 aggiunge questo percorso soltanto dalla riserva ai conti per le spese. Gli altri trasferimenti già conclusi restano nello stesso perimetro.
- Il prototipo non crea risorse AWS o migrazioni. Commit locale autorizzato; push e pubblicazione restano passaggi separati.

## Dettaglio conto

Ogni conto si apre nella pagina `/conti/:accountId`, anche dalla Home. I movimenti sono raggruppati per giorno, con ricerca e filtri per tipo, stato e periodo; vengono mostrati 25 alla volta. Filtri e quantità visualizzata restano nell’URL durante la navigazione. Modifica conto e registrazioni brevi restano finestre di dialogo. I prelievi mostrati nel dettaglio riguardano soltanto quel conto.

## Prossima fase

Il piano della versione con dati salvati è in [PERSISTENCE-PLAN.md](./PERSISTENCE-PLAN.md). Il backend non è ancora implementato.

## Contratto del primo utilizzo

`src/features/finance/persistence.ts` definisce uno spazio personale vuoto e versionato, distinto dal modello demo. Gli importi sono centesimi interi sicuri, le date sono date civili validate. I comandi di configurazione creano conti e fondi, registrano allocazioni iniziali e chiudono la configurazione. Una ripetizione dello stesso comando restituisce lo stato senza duplicare le registrazioni; lo stesso identificativo con contenuto diverso viene rifiutato. Le allocazioni non cambiano i saldi fisici e devono essere coperte nel proprio perimetro.

Il modulo non salva dati: prepara e valida un nuovo documento senza mutare l’originale. L’adattatore server dovrà ricavare il proprietario dall’identità autenticata e salvare documento e ricevuta insieme, condizionando la scrittura alla versione corrente. La validazione pura non sostituisce autenticazione o transazioni del database. Il contratto copre per ora soltanto la configurazione di conti e fondi; rate, ricorrenze, movimenti quotidiani e correzioni sono ancora da implementare. Non è collegato alla UI e non importa le fixture demo. Le ricevute sono senza scadenza in questo contratto iniziale; il loro archivio e i limiti dimensionali vanno definiti nell’adattatore backend.
