# Quadra — login e primo utilizzo

## Percorso implementato

`/spazio` è il punto di accesso personale; la demo rimane sulle schermate esistenti e non viene importata nello spazio reale. Il backend è quello indicato da amplify_outputs.json, generato e ignorato da Git. In un checkout senza quel file la pagina segnala il collegamento mancante e la demo continua a funzionare.

Il login usa Cognito tramite il client ufficiale Amplify, senza credenziali IAM nel browser. Sono gestiti password temporanea con scelta della nuova password, conferma tramite codice e recupero password. I metodi di autenticazione non previsti vengono segnalati; non si completano automaticamente challenge sconosciute. Le password non vengono salvate dall’app. La sessione Auth usa sessionStorage e dura nella scheda; non viene salvata in localStorage. La UI personale è client-side e non renderizza dati personali nell’HTML SSR.

Dopo il login si carica lo spazio `personal`, sempre sotto l’identità verificata dal backend. Se non esiste si sceglie la data iniziale e si crea uno spazio vuoto. La configurazione comprende conti con saldi iniziali e colori, fondi e accantonamenti, finanziamenti con righe distinte per ciascuna rata residua, ricorrenze mensili e riepilogo prima della conferma. Ogni elemento confermato viene salvato; il ricaricamento riparte dai dati backend, senza fixture demo. Il riepilogo usa il motore persistente in centesimi e la data civile italiana.

Il completamento mostra un riepilogo personale in lettura. Non sono ancora collegate allo spazio personale le cinque schermate complete e le operazioni quotidiane della demo. Durante la configurazione iniziale i conti possono essere modificati e rimossi con conferma, secondo le protezioni descritte sotto. La modifica di fondi, finanziamenti e regole già salvati resta da estendere.

## Salvataggi e reinvii

Il client valida il comando sullo stato caricato prima dell’invio; il server resta autoritativo. Ogni comando usa identificativo e versione stabili. Durante l’invio e finché un esito rimane incerto i moduli sono disabilitati. Il comando in sospeso è conservato nella sessionStorage della scheda, separato per userId; dopo un ricaricamento si può reinviare lo stesso comando, senza generarne un secondo. La coda non conserva l’intero stato finanziario e non viene letta da altre identità.

I rifiuti espliciti riconosciuti permettono il ricaricamento dello stato e una nuova richiesta. Un errore non riconoscibile rimane prudenzialmente incerto e richiede il reinvio: una futura risposta API con codici di errore strutturati renderà questa distinzione più precisa. Nessuna modalità di registrazione offline è stata introdotta.

## Invito personale

L’utente ha indicato l’email per l’invito. Il tentativo si è fermato prima della creazione perché al profilo zapshort manca AdminGetUser sul solo pool Quadra. Nessun utente o invito è stato creato da quel tentativo. Preparata fuori dal repository una policy con AdminGetUser e AdminCreateUser limitate al pool; non applicata. Dopo l’integrazione autorizzata dei permessi, ricontrollare l’esistenza dell’utente prima di creare l’invito, senza reinvii automatici e senza stampare password temporanee. Password e codici reali saranno inseriti dall’utente.

## Verifica

Test di centesimi, risposte AWSJSON e identità, errori di rete, coda separata per identità, cambio della password temporanea, conto senza dati demo, reinvio dello stesso comando e righe rata con importi/date differenti. Controllo visivo del login a 1280 × 720, 390 × 844 e 320 × 844: nessuno sconfinamento orizzontale. Il percorso autenticato è testato con servizi simulati; la prova end-to-end reale resta in attesa dell’invito e dell’accesso dell’utente.

## Aggiornamento invito

Dopo l’aggiunta dei permessi da parte dell’utente, il controllo e la creazione dell’accesso sono riusciti. Cognito ha richiesto la consegna dell’invito via email e l’utente è nello stato FORCE_CHANGE_PASSWORD. L’utente completa personalmente il cambio della password al primo ingresso. Non registrare email personali, password temporanee o token nel repository.

## Verifica autenticata e compatibilità AWSJSON

La prova dell’utente sul sandbox ha evidenziato la doppia codifica della risposta AWSJSON. Il client ora decodifica al massimo due livelli di trasporto, poi valida sempre l’intero documento e il proprietario. Un test riproduce sia la risposta reale sia il rifiuto di un proprietario diverso o di un documento incompleto. La diagnostica temporanea non è stata conservata. Dopo la correzione, il caricamento autenticato dello spazio già creato è stato verificato dal vivo e mostra il modulo Conti; non è stata ripetuta la creazione né inserito un conto al posto dell’utente.

## Correzione dei conti durante la configurazione

`updateSetupAccount` mantiene l’ID del conto e permette di correggere nome, colore, accessibilità, ruolo e saldo iniziale riferito alla stessa data di partenza. I campi vengono precompilati nel modulo. `removeSetupAccount` richiede conferma nella UI e archivia il record invece di cancellarlo fisicamente; il conto archiviato non appare tra le scelte e non contribuisce ai totali. Non può essere usato per nuovi movimenti o impegni. L’archiviazione non è esposta come campo del payload client.

Non si rimuove un conto con rate, ricorrenze, movimenti, snapshot o prelievi collegati. Cambi di ruolo incompatibili con i fondi di rate/ricorrenze vengono rifiutati. Modifica e rimozione non possono consumare coperture già disponibili. Se una bozza è già scoperta, sono consentite correzioni migliorative e modifiche ai soli metadati; il completamento continua a richiedere copertura integrale. I due comandi sono limitati allo stato draft: dopo la conferma non si riscrive il saldo iniziale attraverso questi comandi.

I conti già salvati senza archived vengono letti come attivi: nessuna reinizializzazione o migrazione distruttiva. Anche la rimozione è un Put transazionale con ricevuta e versione: non servono DeleteItem o cancellazioni fisiche della tabella. La funzione del sandbox quadra-dev è stata aggiornata. Verifica autenticata eseguita con il solo conto fittizio «TEST Quadra temporaneo»: creazione a 100,00 €, modifica a 125,50 €, ricaricamento con saldo confermato, rimozione e nuovo ricaricamento senza conti attivi. Il record di prova resta archiviato; non sono stati inseriti dati reali né completato l’onboarding.

## Terminologia dei salvadanai

La UI chiama i fondi virtuali «salvadanai»; modello e identificativi persistenti restano invariati. In configurazione, «Dove si trova il denaro da accantonare?» distingue conti per le spese e riserva, spiegando l’effetto dell’accantonamento sul rispettivo libero e l’assenza di trasferimenti fisici. La data obiettivo è facoltativa, anche quando si indica un importo obiettivo.

## Data iniziale e ricaricamento durante la configurazione

La data iniziale è in evidenza e formattata in italiano. «Ricarica dati» rilegge il cloud senza salvare i campi non confermati. `updateSetupStartDate` è limitato alle bozze senza storico: aggiorna atomicamente la data di partenza, le date dei saldi iniziali e degli accantonamenti, mantenendo gli importi. Rifiuta date future o successive a una scadenza già inserita. Le scadenze non vengono spostate. Il cambio reimposta i moduli non salvati, come spiegato prima della conferma.

Verifica: 109 test superati, TypeScript e build riusciti, lint senza errori (8 avvisi preesistenti). Funzione aggiornata nel sandbox quadra-dev. Verificati dal browser testi, gerarchia della data e apertura/annullamento del modulo; la data dei dati di prova dell’utente non è stata modificata. Salvataggio, reinvio e ricaricamento sono coperti dai test di dominio, UI e adattatore transazionale.

## Creazione dei salvadanai con accantonamento iniziale

Il modulo unico comprende l’importo già accantonato, facoltativo e pari a zero quando vuoto. `createFund` accetta una voce iniziale opzionale: salvadanaio e allocazione vengono validati e salvati nella stessa transazione con la stessa ricevuta, senza creazioni parziali o duplicati al reinvio. Restano compatibili i comandi precedenti senza voce iniziale. Il modulo separato di accantonamento è stato rimosso; sotto il form compare l’elenco dei salvadanai creati con il saldo. La successiva revisione descritta sotto introduce anche modifica e rimozione durante la configurazione.

Verificato il modulo unico nel browser con l’elenco esistente, senza scrivere altri dati nel sandbox. 113 test superati; TypeScript e build riusciti, lint senza errori (8 avvisi preesistenti). Funzione aggiornata nel sandbox quadra-dev per il salvataggio atomico.

## Elenchi uniformi e correzione dei salvadanai in bozza

Conti e salvadanai mostrano elenco e azioni nella stessa posizione, prima del modulo. Modifica e rimozione hanno icone accompagnate dal testo. `updateSetupFund` precompila e corregge nome, perimetro, obiettivo, scadenza e importo iniziale; le voci iniziali conservano gli identificativi e possono essere azzerate, senza cancellazioni fisiche. Se esistono più accantonamenti iniziali, il nuovo totale è registrato sulla prima voce e le altre vengono azzerate. Le nuove allocazioni continuano a richiedere importi positivi.

`removeSetupFund` archivia il salvadanaio e libera il suo accantonamento nel medesimo perimetro, senza cambiare saldi fisici e patrimonio. I dati precedenti senza archived vengono letti come attivi. Modifica e rimozione sono limitate alle bozze; lo storico impedisce riscritture, rate e ricorrenze collegate impediscono la rimozione e cambi di perimetro incompatibili. Le modifiche non possono peggiorare coperture esistenti. I record archiviati scompaiono da elenchi, riepiloghi e selettori e non accettano nuovi movimenti/allocazioni. La conferma è obbligatoria nell’interfaccia prima della rimozione.

Verifica della revisione: 119 test superati, TypeScript senza errori, lint senza errori (8 avvisi preesistenti). Funzione aggiornata sul sandbox quadra-dev. Nel browser verificati i due elenchi, le icone, la precompilazione e l’annullamento della modifica e della rimozione; nessun dato esistente dell’utente è stato cambiato nella prova visiva.

Rifinitura visiva: le azioni negli elenchi usano solo icone con aria-label e title specifici per elemento; area cliccabile 44 × 44 px. Il colore del conto è mostrato con un cerchio da 18 px. Le conferme di rimozione conservano il testo esplicito.

## Rate tutte uguali

Nel modulo dei finanziamenti si può attivare «Rate tutte uguali» e indicare numero di rate residue (1–1200), importo unitario e prima rata da pagare. Le scadenze sono mensili, ancorate al giorno della prima rata: nei mesi più corti usano l’ultimo giorno disponibile e poi riprendono il giorno originario. Il riepilogo mostra numero, importo, totale e prima/ultima scadenza, senza renderizzare centinaia di campi. La modalità manuale conserva righe e valori quando si cambia modalità. Il salvataggio genera rate distinte nello stesso comando createLiability e usa il backend già esistente; nessun nuovo schema o deploy AWS è necessario.

Verifica: 124 test superati, TypeScript e build riusciti, lint senza errori (8 avvisi preesistenti). Coperti cento rate, fine mese/anno bisestile, reinvio e ricaricamento dell’adattatore, passaggio tra modalità senza perdita dei campi. Anteprima riavviata su 4175; la nuova scheda mostra il login, quindi la prova visiva autenticata resta all’utente. Nessun finanziamento di prova aggiunto al cloud.

## Rimozione dell’accesso dimostrativo in preparazione alla produzione

L’app non monta più FinanceProvider/FinanceShell dimostrativi. Home e vecchie rotte delle cinque schermate, compreso dettaglio conto, reindirizzano a /spazio; il collegamento «Esplora la demo» è rimosso. Vale anche in locale, senza fallback a fixture in assenza del backend. Restano login, configurazione e riepilogo persistenti. Il collegamento delle cinque schermate operative al modello persistente resta da completare prima di presentare la produzione come app completa. Nessun dato del sandbox è importato o cancellato.

## Schermate operative persistenti

Dopo completeSetup, Panoramica, Conti (con dettaglio), Salvadanai, Movimenti e Verifica saldi leggono lo spazio personale autenticato. Ogni scrittura usa la coda di comandi idempotenti già esistente e la versione caricata; non vengono riattivati FinanceProvider o fixture demo. Disponibili entrate/uscite/trasferimenti conclusi nello stesso perimetro, pagamenti esplicitamente collegati a rate/occorrenze ricorrenti, storni motivati di movimenti non riconciliati, accantonamenti e rilasci, snapshot con rettifica, richieste/prelievi in transito e conferma di arrivo. Tutti gli importi transitano come centesimi interi e il backend resta autoritativo. Nessuna chiamata bancaria.

I movimenti hanno ricerca per descrizione, filtro conto e visualizzazione progressiva di 25 elementi; il dettaglio conto limita l’elenco ai movimenti di quel conto. Dopo il completamento non è ancora esposta la creazione/modifica delle anagrafiche di conti, salvadanai, finanziamenti e regole ricorrenti: configurarle nel percorso iniziale. Gli storni conservano l’originale e la riconciliazione blocca storni retroattivi.

La pipeline amplify.yml usa pipeline-deploy sul branch per generare il backend e gli outputs specifici prima della build frontend. Il preset Nitro aws-amplify produce .amplify-hosting e usa Node 22. In locale resta il sandbox indicato dal proprio amplify_outputs.json, che non è versionato e non viene copiato in produzione.

Rifinitura finale: finanziamenti e ricorrenze mostrano un’icona per voce. In tutte le sezioni della configurazione, elenco e modulo hanno riquadri distinti; il modulo ha un bordo superiore verde. Validazione completa: 130 test superati, TypeScript e build Amplify riusciti, lint senza errori (8 avvisi preesistenti).

Il colore del conto si sceglie con un picker con anteprima oppure inserendo un codice #RRGGBB. I colori personalizzati sono validati anche dal backend e condivisi tra configurazione, riepilogo, conti e movimenti. I valori della palette precedente rimangono leggibili; occorre distribuire il backend aggiornato prima di usare i nuovi colori in un ambiente remoto. Le select native condividono una freccia distanziata dal bordo, conservando il controllo nativo in modalità contrasto forzato.

L’identità visiva dei conti combina colore e disponibilità: portafoglio per immediata, sacchetto di monete per differita, edificio per vincolata. La stessa icona compare nell’elenco di configurazione, nel riepilogo, nelle schede conto e nei movimenti, con etichetta accessibile e descrizione al passaggio del puntatore.
