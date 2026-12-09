# Quadra — adattatore server DynamoDB

Stato: codice e test locali; nessuna tabella, funzione Lambda, API AppSync o pool Cognito creato. Nessun test eseguito contro AWS. La UI usa ancora il provider demo.

## Accessi e confine di identità

L’isolamento precede il disegno delle chiavi: il proprietario viene da `identity.sub` nel contesto AppSync verificato e il suo issuer deve coincidere con quello configurato sul server. L’input non contiene ownerId. La partition key combina proprietario e workspace usando componenti codificate senza ambiguità; un workspaceId altrui non cambia il proprietario nella chiave.

`createFinanceResolver` è un adattatore per un evento Lambda proveniente da AppSync, non un verificatore JWT e non un endpoint HTTP pubblico. Il provisioning deve autorizzare il pool Cognito previsto, costruire l’evento da `$ctx.identity` e limitare l’invocazione Lambda ad AppSync. Non inoltrare un campo identity ricevuto dal browser. Il client non deve accedere direttamente alla tabella o poter eseguire scritture CRUD che aggirino i comandi.

| Accesso | Meccanismo |
| --- | --- |
| Creare uno spazio vuoto | Put condizionale sul record META |
| Caricare il dominio per validare un comando | Get META, Query paginata D#, nuovo Get META; letture forti |
| Rieseguire un comando | Get della sua ricevuta R# |
| Salvare un comando | Una TransactWrite con CAS sulla versione META, ricevuta e record cambiati |
| Consultare i movimenti di un conto | Query su F#conto#data#id, ordine decrescente, limite 1–100, cursore |

## Schema fisico proposto e implementato nell’adattatore

Una tabella con chiavi stringa `pk` e `sk`, senza indici secondari per questi accessi. Nome tabella e regione sono parametri obbligatori, non hardcoded.

- `pk = U#base64url(ownerId)#W#base64url(workspaceId)`.
- `sk = META`: intestazione del workspace, versione e configurazione iniziale.
- `sk = D#collection#base64url(entityId)`: una singola entità del dominio come payload JSON, con nome della collezione.
- `sk = R#base64url(commandId)`: ricevuta immutabile con payload canonico e versione applicata. Non si carica tutto lo storico delle ricevute per ogni comando.
- `sk = F#base64url(accountId)#YYYY-MM-DD#base64url(movementId)`: proiezione della registrazione per la consultazione del conto. Un trasferimento ha una proiezione per ciascun conto. Uno storno aggiorna la proiezione con `reversed: true`, conservando l’originale.

La Query del dominio non comprende né ricevute né proiezioni. Per ora un finanziamento contiene l’array delle sue rate e uno snapshot gli ID dei movimenti verificati: operazioni troppo grandi vengono rifiutate prima di inviare la scrittura, senza salvarne una parte. I prelievi restano entità di dominio dedicate; l’elenco paginato dei movimenti non li converte in ulteriori accrediti/addebiti.

## Concorrenza e reinvii

Ogni scrittura di dominio passa dalla stessa versione META. Il commit condiziona l’aggiornamento alla versione letta e la creazione della ricevuta alla sua assenza. Ledger, snapshot, correzioni e proiezioni cambiati sono nella stessa transazione. Una versione superata richiede ricaricamento: non si ricalcola automaticamente un’azione finanziaria su uno stato nuovo.

Se due invii identici si incrociano, il vincitore salva e il secondo riconosce la ricevuta. Se la risposta di una scrittura riuscita viene persa, il client deve riprovare con lo stesso identificativo e payload. Riutilizzare l’identificativo con dati diversi è un conflitto. Le ricevute non hanno TTL: prima di introdurre scadenze va fissato il periodo garantito di idempotenza.

Le Query paginate non vengono trattate come snapshot atomici: una verifica della versione META prima e dopo il caricamento rileva scritture intermedie e ripete la lettura, al massimo tre volte. Questo protocollo richiede che tutti gli scrittori rispettino la stessa versione e che i record non vengano cancellati o aggiornati fuori dall’adattatore. La paginazione dei movimenti per la UI è invece una vista corrente, senza garanzia di snapshot tra richieste; il cursore è vincolato a proprietario, conto e intervallo di date.

## Limiti e scelte M1

L’adattatore applica margini conservativi di 350.000 byte JSON per item, 3.500.000 per operazione e massimo 100 azioni. Sono soglie applicative sotto i limiti AWS, non una stima esatta della dimensione DynamoDB. Non spezza una transazione finanziaria in salvataggi indipendenti.

Il caricamento completo del dominio per validare un comando è ancora proporzionale allo storico, sebbene suddiviso su più record. Per M1 personale è un punto di partenza verificabile; prima di uno storico grande servono aggregati incrementali e archiviazione con invarianti equivalenti. Gli array di rate/snapshot hanno anch’essi un limite di item. Ricerca per descrizione, filtri per stato/tipo sul backend e migrazione della UI ai dati reali non fanno parte di questo adattatore.

Il client SDK viene costruito solo sul server, con regione esplicita e catena credenziali del runtime; nessuna credenziale viene scritta o trasmessa al browser. Gli errori SDK non vengono restituiti grezzi. Le dipendenze SDK sono fissate alla versione 3.1181.0, rispettando la minimumReleaseAge già presente in bunfig.toml, con bun.lock aggiornato.

## Prima del provisioning

Restano da fissare ambiente e regione e scrivere le risorse Amplify Gen 2, lo schema AppSync, il mapping degli eventi e i permessi minimi della funzione. Per la tabella: cifratura predefinita AWS-owned come proposta M1, TLS mantenuto, PITR e deletion protection abilitati; valutare una chiave KMS gestita dal cliente se servono audit o controllo specifico delle chiavi. Preparare allarmi per errori/throttling e valutare CloudTrail data events per i dati finanziari. Nessuna di queste impostazioni è stata applicata.

Prima dell’uso reale: test integrato in ambiente di sviluppo su AWS, verifica dell’isolamento tra identità Cognito, transazioni concorrenti, limiti, recupero e costi effettivi. I test attuali usano uno storage simulato e verificano il protocollo, non il servizio AWS.

## Documentazione di riferimento

- [Scritture condizionali con SDK JavaScript](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/programming-with-javascript.html)
- [Transazioni DynamoDB e limiti delle operazioni](https://docs.aws.amazon.com/amazondynamodb/latest/developerguide/transaction-apis.html)
- [Identità nel contesto AppSync](https://docs.aws.amazon.com/appsync/latest/devguide/resolver-context-reference.html)

## Validazione locale completata

75 test superati in 8 file, inclusi 10 test dell’adattatore/resolver. Verificati commit multiplo, fallimento senza scritture parziali, risposta persa, invii concorrenti identici e diversi, caricamento con versione cambiata e cursori isolati. TypeScript e build di produzione riusciti; lint con zero errori e 8 avvisi preesistenti. Installazione verificata con bun.lock congelato, senza modificare la minimumReleaseAge.

## Carte a saldo e reintegri

Le collezioni `creditCards`, `cardPurchases`, `cardSettlements`, `topUpRules`, `topUpTransfers` sono record D# aggiuntivi, con default vuoto per gli spazi esistenti. Lo stesso controllo di versione e la stessa ricevuta proteggono configurazione, acquisto, saldo, invio, arrivo e storno. Le modifiche dei metadati non riscrivono saldi e scadenze degli acquisti esistenti. I conti collegati e i salvadanai con storico sono protetti da rimozioni/cambi di ruolo incompatibili.

I saldi carta e i reintegri sono proiettati nel feed del conto: i primi con `kind=card_settlement`, i secondi con `kind=topup` e direzione in/out. Il conto di origine vede la data invio; la destinazione vede la data ricezione. Lo storno mantiene le proiezioni con `reversed=true`. Gli acquisti carta sono uno storico di debito separato, non movimenti bancari. Le riconciliazioni includono gli identificativi delle scritture effettive e impediscono di stornare un saldo o reintegro già verificato. L’arrivo dopo una verifica della banca resta consentito perché modifica soltanto il conto di destinazione.

## Quote automatiche dei salvadanai

`fundContributionRules` è una nuova collezione D# con default vuoto per gli spazi precedenti. Il piano contiene importo, frequenza, prima data, gruppo derivato dal salvadanaio, versione di creazione e ultima scadenza accantonata (`throughDate`). Il gruppo non viene accettato come parametro del piano. Modifiche disattivano il vecchio piano senza cancellarlo. I comandi createFund/updateSetupFund accettano il piano opzionale; setFundContribution lo configura dopo il primo utilizzo; accrueFundContributions richiede il recupero senza una data fornita dal client.

Ogni quota genera un FundEntry di allocazione con ID deterministico piano/scadenza, contributionRuleId, scheduledDate e data effettiva server. Ledger, avanzamento del piano, versione e ricevuta sono salvati insieme. Il controllo del libero è ripetuto a ogni quota, includendo il debito carta e gli altri impegni. Un comando applica al massimo 25 quote (al massimo 25 nuovi record ledger e 25 aggiornamenti di piano, oltre alle normali scritture) e mantiene i limiti transazionali esistenti. La sincronizzazione prosegue in più comandi, usando le stesse protezioni di versione e reinvio.

Un accrueFundContributions senza quote coperte restituisce lo stato con versione invariata senza scrivere né ricevuta né dati finanziari; se quel medesimo tentativo viene riprovato quando una quota è divenuta esigibile può applicarla, sempre una volta sola. Le letture getFinanceWorkspace restano prive di scritture. La UI non invia nuovi comandi automatici in presenza di un esito incerto; in caso di rifiuto definitivo per concorrenza ricarica lo stato. Nessun nuovo job, ruolo IAM, tabella o servizio viene creato per l’aggiornamento periodico.
