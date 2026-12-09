# Quadra — prima produzione

## Destinazione

Account AWS 565944438128, regione eu-west-1, credenziali locali profilo zapshort. Repository dr-wahrheit/quadra, branch di produzione main. Il sandbox quadra-dev resta per sviluppo e test: nessuna importazione dei suoi dati o utenti in produzione.

## Pacchetto

amplify.yml usa Bun 1.4.5 e bun.lock con installazione frozen, poi ampx pipeline-deploy per app/branch e i controlli del repository prima della build. Gli outputs sono generati per il backend di quel branch e non versionati. Il preset Nitro aws-amplify produce .amplify-hosting con runtime Node 22. Verificati avvio del compute e risposta HTTP 200 sulle cinque aree e sul dettaglio conto.

## Dati e autenticazione

Login Cognito su invito, registrazione pubblica disabilitata. Verifica proprietario lato server e lettura coerente del documento versionato; scritture transazionali con ricevuta per reinvii. Le viste non montano il provider demo e non salvano copie finanziarie in localStorage. I token restano in sessionStorage. I dati personali non sono renderizzati nel documento SSR; il caricamento avviene dopo il login nel browser.

La tabella definisce PITR, cifratura AWS, retention e protezione dalla cancellazione; Cognito ha retention e protezione. Devono essere verificati sulle risorse effettive prima dell’uso con denaro reale. Il ripristino PITR crea una nuova tabella: richiede un intervento di ripristino e aggiornamento del backend, non un pulsante nell’app.

## Limiti M1

Dopo il completamento, creazione/modifica delle anagrafiche di conti, salvadanai, finanziamenti e regole ricorrenti non è ancora esposta. Configurarle nel primo utilizzo. Non c’è sincronizzazione bancaria, importazione CSV o modalità offline. Le viste caricano lo spazio completo: i movimenti sono mostrati progressivamente ma il caricamento backend non è ancora limitato alla sola pagina visualizzata. La riconciliazione usa la data odierna del server; i movimenti già inclusi non sono stornabili.

## Controllo manuale delle modifiche sensibili

Esaminati confine JWT/proprietario, separazione degli outputs, assenza di credenziali IAM client, uso dei soli comandi del contratto persistente nelle nuove form e gestione dei reinvii. Le nuove viste non introducono CRUD dirette, ordini bancari o HTML non sanitizzato. Non è stato eseguito un servizio esterno di scansione sicurezza. Test di integrazione UI con backend simulato verificano pagamento rata, ledger, movimento dopo ricaricamento, riconciliazione e assenza di fixture.

## Passaggi esterni ancora necessari

Dopo approvazione esplicita dell’utente, il ruolo amplify-quadra-production è stato creato con il profilo zapshort e l’associazione di AmplifyBackendDeployFullAccess è stata accettata da AWS. ARN: arn:aws:iam::565944438128:role/amplify-quadra-production. Fiducia verificata con GetRole: solo amplify.amazonaws.com, SourceAccount 565944438128 e SourceArn arn:aws:amplify:eu-west-1:565944438128:apps/*. Il profilo non ha iam:ListAttachedRolePolicies: non è stato possibile verificare l’elenco delle policy dopo l’associazione, pur conclusa senza errori. Nessuna app di produzione ancora creata.

Passaggi successivi: collegare repo/branch Amplify, pubblicare le modifiche attraverso il workflow GitHub autorizzato, distribuire backend/frontend, verificare gli outputs e le protezioni effettive, invitare l’utente nel nuovo pool e provare login/configurazione. Non riutilizzare l’utente Cognito del sandbox come se fosse quello di produzione.

L’utente ha autorizzato temporaneamente, per questo progetto, di bypassare il passaggio tramite PR.

## Primo tentativo Amplify

App d17bj6ya3xm1rh creata dall’utente in eu-west-1. Il primo job si è fermato su npm ci perché il progetto versiona bun.lock e non package-lock.json. Corretta la pipeline per usare Bun con frozen lockfile e rendere Bun disponibile anche durante pipeline-deploy. L’app è stata creata come WEB: il pacchetto SSR richiede WEB_COMPUTE. Prima di rilanciare occorre allineare anche il buildSpec eventualmente salvato nella console, che può prevalere sul file del repository.

## Aggiornamento preparato — 9 dicembre 2026

Modifiche locali da pubblicare nel prossimo deploy: carte a saldo con due periodi iniziali distinti, reintegri periodici, riepiloghi di carte e finanziamenti, quota automatica settimanale/mensile dei salvadanai e favicon Quadra. La quota è configurabile nel primo utilizzo o dopo l’apertura. Il calcolo autorevole avviene nel backend e conserva copertura per gruppo, data effettiva e scadenza, idempotenza e versionamento. Nessun processo giornaliero AWS o nuova risorsa infrastrutturale viene introdotto.

Verifica locale: 185 test superati; TypeScript e build AWS_BRANCH=main riusciti; lint zero errori e otto avvisi Fast Refresh preesistenti. Coperti arretrati, copertura insufficiente, gruppi separati, debito carta, prelievi prenotati, cambio giorno, ritorno nell’app, due dispositivi, risposte incerte e assenza di scritture negli aggiornamenti vuoti. Verificati nel browser i campi della quota e i riferimenti alle nuove icone, senza salvare dati di prova; assente overflow orizzontale nella finestra osservata.

Backend di sviluppo quadra-dev aggiornato con successo, solo funzione finanziaria. Produzione non aggiornata da questo giro. Prima dell’uso in produzione occorre pubblicare client e funzione insieme e ricaricare il frontend. Le verifiche automatiche usano storage simulato: il prossimo controllo dell’utente può configurare una quota nel proprio ambiente di test. Le quote non vengono applicate durante il setup; modificare o disattivare un piano annulla quelle ancora da accantonare del piano precedente mantenendo il ledger già scritto.
