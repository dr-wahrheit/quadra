# Quadra — controllo manuale prima della pubblicazione

## Ambito

Diff dalla prima versione con login (8f5258d), comprendente configurazione, ledger iniziale, cinque viste persistenti e pipeline Amplify. Controllo manuale locale, non una scansione esterna o penetration test. Nessun subagente usato.

## Esito

Nessun rilievo bloccante identificato nel diff esaminato. Le scritture passano dai comandi persistenti e non da CRUD client. Il resolver prende il proprietario dall’identità AppSync e richiede l’issuer Cognito atteso; la chiave dello spazio include il proprietario. La persistenza conserva versione e ricevuta atomiche. I test coprono reinvii, conflitti, account/issuer diversi e invarianti monetarie.

La UI valida il documento restituito e il proprietario, non renderizza HTML finanziario nel documento SSR, non usa HTML raw e non include credenziali IAM. Auth usa sessionStorage. I file outputs generati e gli artifact di hosting sono esclusi da Git. In CI il backend del branch genera gli outputs prima della build. Assenza di modalità demo e di importazione dei dati sandbox in produzione.

## Limiti e verifiche di pubblicazione

- La policy AWS AmplifyBackendDeployFullAccess del ruolo di deploy ha permessi ampi per creare backend; esplicitamente approvata dall’utente. Trust limitato ad Amplify per account 565944438128 in eu-west-1. Da restringere all’ARN della singola app quando disponibile.
- Il profilo zapshort ha associato la policy con successo ma non può elencare le policy associate. Non sono stati aggiunti permessi per aggirare il limite.
- Verificare su risorse effettive il nuovo pool, issuer, tabella con PITR/protezione e separazione dagli outputs del sandbox prima dell’uso con dati reali.
- La paginazione dei movimenti è al momento visuale: lo spazio viene caricato per intero. I limiti di transazione e dimensione backend sono già validati; la crescita futura richiederà letture più mirate.
- Dopo setup non è ancora esposta la modifica delle anagrafiche. Nessuna sincronizzazione bancaria o operazione finanziaria reale.

## Validazione

130 test, TypeScript, lint e build SSR Amplify passati. Otto avvisi Fast Refresh preesistenti; nessun errore lint. Avvio compute Node 22 e risposte HTTP 200 controllati sulle cinque aree e sul dettaglio conto. I flussi UI sono testati con persistenza simulata; l’accesso autenticato di produzione deve essere provato dopo l’invito.
