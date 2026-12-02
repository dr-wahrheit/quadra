# Quadra — definizioni Amplify Gen 2

Stato: sandbox quadra-dev distribuito il 2 dicembre 2026 con profilo zapshort in eu-west-1. Stack principale e stack annidati CREATE_COMPLETE. Accesso e dati reali non sono ancora collegati alla UI.

## Composizione

- `amplify/auth/resource.ts`: accesso via email. `backend.ts` rende il pool su invito, con protezione dalla cancellazione e conservazione della risorsa; disabilita identità anonime.
- `amplify/data/resource.ts`: quattro operazioni AppSync, tutte autorizzate con Cognito user pool; nessun modello CRUD pubblico o API key.
- `amplify/functions/finance/resource.ts`: funzione di dominio Node.js 22, timeout 30 secondi e memoria 512 MB, nel gruppo `data` per evitare dipendenze circolari con AppSync.
- `amplify/finance-resources.ts`: tabella pk/sk on-demand, cifratura AWS-owned predefinita, PITR, deletion protection e conservazione in caso di rimozione dello stack. Prepara allarmi su errori della funzione e throttling delle operazioni DynamoDB usate; notifiche degli allarmi da collegare prima dell’uso reale.
- `amplify/functions/finance/handler.ts`: inizializzazione lazy del client server e collegamento all’adattatore già testato. Regione dal runtime Lambda; tabella e issuer dal backend, senza credenziali nel frontend.

La sintesi include anche risorse di supporto gestite da Amplify/CDK (ruoli, layer, bucket e funzioni di deployment): la funzione di dominio non è l’unica risorsa che verrà creata. Pool e tabella sono conservati: la rimozione di un sandbox non va considerata una cancellazione completa dei dati o dei relativi costi.

## Contratto API

| Operazione | Tipo | Argomenti |
| --- | --- | --- |
| createFinanceWorkspace | Mutation | workspaceId, startDate |
| getFinanceWorkspace | Query | workspaceId |
| executeFinanceCommand | Mutation | input AWSJSON contenente il comando completo |
| listAccountMovements | Query | workspaceId, accountId, limit/from/to/cursor opzionali |

Le risposte sono scalari AWSJSON serializzati dal handler. Il mapping generato da Amplify passa `fieldName` al primo livello dell’evento, insieme ad arguments e identity: questo payload è stato verificato nei template sintetizzati. Il wrapper `input` viene estratto soltanto per executeFinanceCommand; le null opzionali della paginazione vengono normalizzate senza alterare i collegamenti null interni al comando. L’identità del client non è accettata come argomento GraphQL.

La verifica dei token è responsabilità di AppSync/Cognito, non del parser dell’evento. Non pubblicare la funzione con una Function URL o un endpoint che accetti identity dal chiamante. Il collegamento Lambda viene gestito da a.handler.function; la funzione non ha permessi amministrativi Cognito o accesso alle tabelle di altri backend tramite questa policy.

## IAM generato

`amplify/iam/finance-baseline.json` è l’output di IAM Policy Autopilot 0.4.0, ottenuto con:

```sh
uvx iam-policy-autopilot@latest generate-policies /Users/ste/Workspace/wLabs/prj/quadra/pixel-perfect-replay-37003/src/server/finance/dynamodb.server.ts --service-hints dynamodb --pretty
```

Il generatore non conosce account, regione o nome della tabella prima del deploy. Il costrutto CDK usa la sua dichiarazione DynamoDB sostituendo l’ARN wildcard con l’ARN della sola tabella creata; la dichiarazione KMS opzionale non viene collegata perché non è configurata una CMK. Non è stato eseguito alcun upload IAM.

La baseline include il sovrainsieme di azioni delle transazioni DynamoDB (anche UpdateItem/DeleteItem e azioni di replica), sebbene il contratto attuale prepari scritture Put. Il riferimento generato e il template sono disponibili per la revisione dei permessi prima del primo deploy; non rappresentano una verifica IAM sul servizio reale.

## Verifiche locali

82 test superati in 10 file. Testati mapping dell’evento effettivo, input JSON, null opzionali, autorizzazione del resolver e template CDK della tabella, policy, environment e allarmi. TypeScript include anche amplify/**/*.ts. Completata la sintesi dell’intero backend Amplify, con bundling della funzione, in `/tmp/quadra-amplify-synth`; nessun deploy o lookup dell’account.

Comando di sola sintesi usato con un contesto locale, senza selezionare un account/regione reale:

```sh
CDK_CONTEXT_JSON='{"amplify-backend-name":"local-check","amplify-backend-namespace":"quadra","amplify-backend-type":"sandbox"}' CDK_OUTDIR=/tmp/quadra-amplify-synth AWS_EC2_METADATA_DISABLED=true npx bun --eval 'const {backend}=await import("./amplify/backend.ts"); const assembly=backend.stack.node.root.synth(); console.log(assembly.directory);'
```

Amplify emette quattro avvisi generici sulle direttive auth dei campi root. Le operazioni usano allow.authenticated, non regole owner basate sull’oggetto sorgente root; l’isolamento dello spazio è implementato dalle chiavi derivate dall’identità nel server. La verifica end-to-end con utenti Cognito reali resta necessaria nel sandbox.

## Primo sandbox: passaggio successivo

Prima dell’esecuzione: scegliere profilo/account e regione di sviluppo, verificare l’identità AWS e le risorse target, rivedere template e baseline IAM e confermare la creazione delle risorse. L’avvio del sandbox effettua provisioning e può generare costi; non è stato eseguito.

Comando da completare e rivedere dopo tali scelte:

```sh
AWS_REGION=<regione> npx ampx sandbox --profile <profilo-sviluppo> --identifier quadra-dev --once
```

Non inserire credenziali nei file del progetto. amplify_outputs.json è generato e ignorato da Git. Dopo il sandbox: verifica reale di accesso, isolamento, salvataggi e reinvii, poi integrazione UI e percorso di primo utilizzo. Gli allarmi sono definiti ma non hanno ancora un destinatario; CloudTrail data events e una eventuale CMK restano scelte da completare prima dell’uso di dati finanziari reali.

## Fonti

- [Query e mutation custom Amplify](https://docs.amplify.aws/react/build-a-backend/data/custom-business-logic/)
- [Configurazione delle funzioni](https://docs.amplify.aws/flutter/build-a-backend/functions/configure-functions/)
- [Override delle risorse](https://docs.amplify.aws/flutter/build-a-backend/add-aws-services/overriding-resources/)

## Primo deploy completato — 2 dicembre 2026

Deploy autorizzato dall’utente ed eseguito con zapshort in eu-west-1. Nessuna integrazione ai permessi del profilo è stata applicata. Il primo tentativo si è fermato nel bundling perché Bun non era nel PATH; il comando riuscito rende disponibile Bun soltanto al processo, senza installazioni globali:

```sh
AWS_REGION=eu-west-1 npx --yes --package=bun -c 'ampx sandbox --profile zapshort --identifier quadra-dev --once'
```

Stack: `amplify-tanstackstartts-quadradev-sandbox-911915914c`. Verifiche live: stack principale e tutte le risorse CREATE_COMPLETE, tabella ACTIVE con deletion protection, richiesta API senza autenticazione respinta con HTTP 401. amplify_outputs.json è stato generato e resta escluso da Git. Nessun utente Cognito o dato finanziario reale è stato inserito. Nessun test autenticato end-to-end eseguito in questa fase.

Il template distribuito richiede il PITR, ma la lettura del suo stato tramite DescribeContinuousBackups è negata al profilo. L’eventuale integrazione è `dynamodb:DescribeContinuousBackups` sulla sola tabella Quadra: preparata come artefatto locale fuori dal repository, non applicata. Questo limite di verifica non ha bloccato il provisioning o l’API. Restano login/UI, primo utilizzo e prove autenticate.
