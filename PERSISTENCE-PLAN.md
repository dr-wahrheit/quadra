# Quadra — piano della prima versione persistente

Stato: piano di implementazione; nessuna risorsa AWS creata o modificata.

## Obiettivo
Usare Quadra da computer e telefono con dati personali salvati, mantenendo le schermate approvate. Il prototipo attuale conserva tutto soltanto nel FinanceProvider in memoria. I suoi dati dimostrativi non saranno importati automaticamente nello spazio reale.

## Stack concordato
React/TypeScript con il routing TanStack già presente; Amplify Gen 2, AppSync e DynamoDB per il backend. Lambda soltanto dove necessaria per le operazioni di dominio. Accesso personale autenticato; dettagli delle risorse e della configurazione da verificare nella documentazione ufficiale prima dell’implementazione.

## Dati da salvare
- Account: nome, colore, valuta, ruolo operativo/riserva, accessibilità e saldo iniziale con data di riferimento.
- Fund: destinazione, obiettivo e perimetro di copertura. Saldo derivato dal ledger FundEntry.
- Transaction: movimenti reali, trasferimenti e rettifiche, con collegamenti a fondi, rate o occorrenze ricorrenti.
- FundEntry: allocazioni, utilizzi, rilasci e rettifiche virtuali, con collegamento all’operazione di origine.
- Liability e Installment: finanziamento e sue rate residue, senza sottrarre due volte lo stesso impegno. Il prototipo va esteso per distinguere più finanziamenti.
- RecurringRule: spesa prevista, frequenza, conto e fondo eventuale; identificazione stabile di ogni occorrenza pagata.
- ReconciliationSnapshot: saldo osservato, data, differenza e motivazione della rettifica.
- ReserveTransfer: richiesta, transito e ricezione, con conti di origine/destinazione e data prevista.
- Stato del primo utilizzo: consente di interrompere e riprendere la configurazione.

Patrimonio e libero sono valori calcolati; eventuali riepiloghi salvati non sostituiscono i dati da cui derivano. Il saldo conto deve essere ricostruibile dal saldo iniziale e dai movimenti successivi. Saldi iniziali e allocazioni iniziali non sono entrate o spese.

## Primo utilizzo
1. Accesso e creazione dello spazio personale vuoto.
2. Scelta di una data di partenza, inserimento dei conti e dei saldi a quella data.
3. Inserimento dei fondi e delle allocazioni iniziali, verificando la copertura nel perimetro corretto.
4. Inserimento dei soli debiti e delle rate ancora da pagare alla partenza.
5. Inserimento delle ricorrenze attive e della prossima scadenza.
6. Riepilogo di patrimonio, riserva, impegni e libero prima di terminare.

Non è necessario ricostruire lo storico precedente. La data reale sostituirà la data demo nel calcolo della finestra di 30 giorni.

## Sequenza di implementazione
1. Formalizzare i dati persistenti e i comandi finanziari a partire dal modello esistente, con importi in centesimi interi e date civili coerenti. Separare fixture demo e dati reali.
2. Preparare accesso e isolamento dello spazio personale; definire le query per conto/data e la paginazione sul backend. L’attuale pulsante da 25 elementi limita solo la visualizzazione dei dati già in memoria.
3. Implementare i salvataggi delle operazioni collegate come unità indivisibili: movimento e utilizzo fondo, pagamento rata, trasferimenti e rettifiche. Validazione sul server, identificativo idempotente e controllo delle versioni per evitare doppi invii o sovrascritture tra dispositivi.
4. Collegare il frontend: caricamento, invio, successo ed errori espliciti. Confermare il salvataggio soltanto dopo risposta del backend. Per M1, registrazione online: nessuna coda offline implicita.
5. Implementare il primo utilizzo riprendibile e le operazioni quotidiane. Per proposta, una registrazione confermata si corregge con storno collegato e sostituzione, mantenendo lo storico; regola da rendere esplicita nella UI prima dell’uso reale.
6. Verificare su ambiente di sviluppo separato; poi preparare la pubblicazione PWA per l’uso da telefono.

## Criteri di accettazione
- Ricaricamento e nuovo accesso conservano i dati; un secondo dispositivo mostra gli stessi saldi dopo aggiornamento.
- Lo spazio personale è isolato; i dati demo non compaiono nello spazio reale e il reset demo non cancella dati reali.
- Nessuna scrittura parziale o duplicata cambia saldi, fondi, rate o patrimonio.
- Una ricorrenza pagata non riduce due volte il libero.
- Richiesta e transito di un prelievo non aumentano il libero; la ricezione lo aumenta una volta sola.
- Primo utilizzo interrotto e ripreso senza duplicare saldi iniziali o allocazioni.
- Movimenti caricati per conto in ordine cronologico con cursore e filtri sul backend.
- Prove di correzione, riconciliazione e accesso concorrente verificano i saldi ricostruiti.

## Confini
Questo documento non autorizza deploy, push, modifiche a credenziali o configurazioni di produzione. Regione e ambiente AWS saranno fissati prima di creare risorse. La preparazione dei dati e dei comandi precede il provisioning. Import CSV, collegamenti bancari automatici, app Capacitor e registrazione offline restano passi successivi.

## Avanzamento — 27 novembre 2026

Implementato il primo contratto TypeScript/Zod per lo spazio personale e i comandi iniziali di conti, fondi e allocazioni. Testati centesimi, date, proprietà dello spazio, ripetizioni, conflitti di versione, copertura e chiusura della configurazione. Il contratto è indipendente dalla demo e non esegue salvataggi. Restano da estendere i dati e i comandi a finanziamenti, ricorrenze e operazioni quotidiane prima dell’integrazione Amplify. L’atomicità tra richieste concorrenti richiede una scrittura condizionale nell’adattatore server, non soltanto il controllo locale del contratto. Nessuna risorsa AWS o migrazione creata.

## Avanzamento — 1 dicembre 2026

Prima fase consolidata nel commit `4fe02c7` (`feat: add persistent setup data contract`). Esteso il contratto di dominio con finanziamenti e rate residue, ricorrenze mensili e movimenti confermati (entrate, spese, trasferimenti nello stesso perimetro). Implementati saldi ricostruibili, ledger degli utilizzi dei fondi, collegamenti ai pagamenti e disponibilità in centesimi con finestra di 30 giorni. Testati duplicati, versioni superate, errori senza aggiornamenti parziali e invarianti di patrimonio/libero. Queste estensioni non sono ancora collegate alla UI o ad AWS.

Restano correzioni/storni, riconciliazioni, allocazioni successive all’apertura e prelievi persistenti; poi il collegamento al backend con identità autenticata e scritture condizionali atomiche. Prima del provisioning vanno ancora fissati ambiente e regione. La memorizzazione del documento intero e delle ricevute nel contratto non è un progetto fisico DynamoDB: lo schema fisico dovrà gestire dimensioni, indici e storico.

## Avanzamento — 2 dicembre 2026

Aggiunti comandi di allocazione/rilascio, snapshot di riconciliazione con rettifiche del saldo, storno motivato con sostituzione e ciclo completo dei prelievi dalla riserva. Lo storico originale è conservato; i movimenti riconciliati non si possono riscrivere. I prelievi richiesti proteggono sia il conto sorgente sia la copertura della riserva. Testati patrimonio invariato fino alla ricezione, accredito una sola volta, annullamento, rettifiche successive e rollback di sostituzioni invalide.

Il contratto resta separato dalla UI demo e non salva ancora su database. Prossimo blocco: definire schema fisico, paginazione e ricevute, implementare l’adattatore server con identità attendibile e salvataggio condizionale atomico, quindi accesso e primo utilizzo nella UI. La gestione di nuove anagrafiche dopo l’onboarding richiede ancora l’estensione dei comandi; il reset demo non dovrà mai cancellare uno spazio reale.

## Avanzamento — adattatore server

Implementato l’adattatore SDK v3 per DynamoDB, con record separati per dominio, ricevute e movimenti per conto; commit transazionale con versione, ripetizioni idempotenti e caricamento del dominio con controllo della versione tra pagine. Aggiunto un ingresso AppSync/Lambda che deriva il proprietario dal contesto Cognito atteso e la data dal giorno italiano. Schema e limiti sono in SERVER-PERSISTENCE.md. Nessuna risorsa AWS è stata creata e nessun endpoint è esposto. Restano provisioning Amplify, schema/mapping AppSync, accesso utente, integrazione UI e test reali in un ambiente di sviluppo scelto.

## Avanzamento — definizioni Amplify Gen 2

Aggiunti backend/auth/data/function, tabella e allarmi CDK, policy baseline generata con IAM Policy Autopilot e mapping AppSync/Lambda allineato al payload verificato nella sintesi completa. Preparati test del contratto API e delle risorse, con 82 test complessivi. Nessun ambiente AWS avviato. Restano scelta del target di sviluppo, revisione del template e della baseline, conferma provisioning, test reali e collegamento della UI. Dettagli in AMPLIFY-BACKEND.md.

## Avanzamento — primo sandbox AWS

Distribuito quadra-dev in eu-west-1 con il profilo zapshort, dopo conferma esplicita. Stack e risorse completati; tabella attiva, deletion protection e rifiuto API senza autenticazione verificati. Non sono stati aggiunti permessi al profilo. Lettura dello stato PITR negata, pur essendo configurato nel template distribuito; proposta una sola azione di lettura limitata alla tabella, senza applicarla. amplify_outputs.json generato e ignorato da Git. La UI resta demo: successivi accesso, primo utilizzo e test autenticati.

## Avanzamento — login e configurazione iniziale

Backend consolidato nel commit `3502c8f`. Aggiunta pagina /spazio con client Amplify Auth e trasporto GraphQL autenticato, selezione della data iniziale e configurazione di conti, fondi, rate e ricorrenze. Sessione e richieste in sospeso sono separate per identità; salvataggi non confermati vengono reinviati con lo stesso identificativo. Nessuna copia della demo nel backend.

Tentativo di invito fermato da AdminGetUser negato al profilo; richiesta una policy circoscritta a verifica/creazione dell’utente nel solo pool Quadra, senza applicarla. Restano prova autenticata reale, modifica delle anagrafiche durante l’onboarding e collegamento delle operazioni quotidiane alle schermate complete.

## Consolidamento del repository Quadra

Nuovo repository principale dr-wahrheit/quadra. Il backend è già nel checkpoint 3502c8f; login e primo utilizzo vengono consolidati nel commit successivo. Dopo l’aggiunta dei permessi Cognito autorizzata dall’utente, l’accesso personale è stato creato e l’invio dell’invito richiesto; la prima password viene scelta dall’utente nell’app. Nessuna credenziale o dato personale è incluso nel repository.

## Modifica e rimozione dei conti di configurazione

Implementati updateSetupAccount e removeSetupAccount, modulo precompilato, conferma/annullamento, archiviazione e protezione di fondi e riferimenti. Valido solo durante onboarding draft. Il nuovo campo archived è opzionale nei dati precedenti e assume false. Testati dominio, reinvii, persistenza su storage simulato e flussi React; 102 test superati. Lambda aggiornata sul sandbox quadra-dev, senza ricreare tabella o reinserire dati. Prova autenticata completata: creazione di un conto fittizio, modifica persistente dopo ricaricamento e rimozione confermata dopo un secondo ricaricamento. Il conto di prova è archiviato e non ci sono conti attivi; onboarding lasciato in bozza. Sandbox destinato ai test, produzione non ancora creata.
