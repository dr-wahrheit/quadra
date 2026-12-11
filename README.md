# Quadra

Tesoreria personale: conti, fondi virtuali, rate, ricorrenze e riconciliazione. L’app usa lo spazio personale autenticato; login e configurazione iniziale sono in `/spazio`; le cinque schermate operative condividono lo stesso spazio autenticato. Le cinque schermate operative usano il backend personale dopo la configurazione iniziale. Nessun collegamento bancario automatico.

This project was built with [Lovable](https://lovable.dev).

## Repository

Il repository principale è [dr-wahrheit/quadra](https://github.com/dr-wahrheit/quadra). Il progetto deriva da una bozza Lovable, ma le modifiche a questo repository non sincronizzano automaticamente il precedente progetto Lovable. Il backend corrente usa Amplify Gen 2.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone https://github.com/dr-wahrheit/quadra.git
cd quadra
npm i
npm run dev
```

## Validation

Run `npm run test`, `npm run lint`, `npx tsc --noEmit` and `npm run build`. Use the existing `npm run dev` for the local preview.

## Regole M1 aggiornate

- Data demo: 26 novembre 2026. Il libero per le spese sottrae fondi operativi, rate residue non coperte e ricorrenze non già coperte nei 30 giorni di calendario dal 26 novembre al 25 dicembre inclusi. I risparmi restano esclusi. La finestra è deterministica nella demo.
- Le ricorrenze supportano frequenza mensile o annuale. Ogni pagamento guidato conserva il collegamento all'occorrenza; la spesa reale sostituisce l'accantonamento. Il semplice testo della descrizione non prova che una scadenza è pagata. Un fondo condiviso tra più ricorrenze copre al massimo il suo saldo, in ordine di scadenza. Le regole collegate a rate esistenti non vengono accantonate due volte.
- Valori iniziali: patrimonio netto 8.220 euro, libero 2.137,01 euro, inclusi 12,99 euro per Streaming; la bolletta Gas da 39 euro è già coperta dal fondo. Destinare altri soldi al fondo può ridurre la quota scoperta della ricorrenza, senza doppia sottrazione.
- Il prelievo dalla riserva è una registrazione, non un ordine bancario. Richiesto: saldo invariato e importo prenotato. In viaggio: addebito del conto di origine e patrimonio conservato tramite un'attività in transito. Arrivato: accredito del conto operativo una sola volta; aumenta il libero, non il patrimonio. Solo una richiesta non ancora uscita può essere annullata. Gli importi destinati a fondi o altri prelievi sono protetti.
- La data di arrivo prevista è un promemoria, non una garanzia bancaria e non determina accrediti automatici. M1 aggiunge questo percorso soltanto dalla riserva ai conti per le spese. Gli altri trasferimenti già conclusi restano nello stesso perimetro.
- Il prototipo non crea risorse AWS o migrazioni. Commit locale autorizzato; push e pubblicazione restano passaggi separati.

## Dettaglio conto

Ogni conto si apre nella pagina `/conti/:accountId`, anche dalla Home. I movimenti sono raggruppati per giorno, con ricerca e filtri per tipo, stato e periodo; vengono mostrati 25 alla volta. Filtri e quantità visualizzata restano nell’URL durante la navigazione. Modifica conto e registrazioni brevi restano finestre di dialogo. I prelievi mostrati nel dettaglio riguardano soltanto quel conto.

## Prossima fase

Il piano della versione con dati salvati è in [PERSISTENCE-PLAN.md](./PERSISTENCE-PLAN.md). È presente un primo adattatore server, ancora da collegare alle risorse AWS e alla UI.

## Contratto del primo utilizzo

`src/features/finance/persistence.ts` definisce uno spazio personale vuoto e versionato, distinto dal modello demo. Gli importi sono centesimi interi sicuri, le date sono date civili validate. I comandi di configurazione creano conti e fondi, registrano allocazioni iniziali e chiudono la configurazione. Una ripetizione dello stesso comando restituisce lo stato senza duplicare le registrazioni; lo stesso identificativo con contenuto diverso viene rifiutato. Le allocazioni non cambiano i saldi fisici e devono essere coperte nel proprio perimetro.

Il modulo non salva dati: prepara e valida un nuovo documento senza mutare l’originale. L’adattatore server dovrà ricavare il proprietario dall’identità autenticata e salvare documento e ricevuta insieme, condizionando la scrittura alla versione corrente. La validazione pura non sostituisce autenticazione o transazioni del database. Il contratto include ora finanziamenti con più rate, ricorrenze mensili e registrazioni confermate di entrate, spese e trasferimenti tra conti dello stesso perimetro. Il contratto comprende anche allocazioni successive all’apertura, correzioni tracciate, snapshot di riconciliazione e ciclo dei prelievi dalla riserva. Non è collegato alla UI e non importa le fixture demo. Le ricevute sono senza scadenza in questo contratto iniziale; il loro archivio e i limiti dimensionali vanno definiti nell’adattatore backend.

## Comandi finanziari persistenti

`applyFinanceCommand` riceve il proprietario e la data civile dal contesto server attendibile; il client non può scegliere il proprietario o aggirare i controlli inviando una data diversa. `applySetupCommand` resta l’ingresso di compatibilità per i soli comandi iniziali.

- I finanziamenti contengono le rate ancora da pagare alla data di partenza. Ogni rata ha un identificativo unico nello spazio personale e un conto/fondo di pagamento. Il debito M1 è la somma delle rate residue registrate; la distinzione tra capitale e interessi non è ancora modellata.
- Le ricorrenze hanno una prima scadenza dalla data di partenza e frequenza mensile o annuale. Il giorno originale viene ripristinato dopo i mesi più corti. Le rate si registrano nel finanziamento, senza creare una seconda regola ricorrente per gli stessi addebiti.
- `recordMovement` registra solo operazioni concluse, dalla data di partenza alla data server. I collegamenti a rata o ricorrenza sono espliciti. La rata va pagata per l’importo previsto; una ricorrenza può avere un importo effettivo diverso.
- Una spesa coperta produce nel nuovo documento sia il movimento reale sia un `fundEntries` negativo collegato. Il saldo fondo deriva dalle allocazioni iniziali più questo ledger, senza un campo saldo autoritativo. Nessuna modifica viene applicata al documento originale quando un comando fallisce.
- `persistentAvailability` calcola importi in centesimi: fondi e tutte le rate residue sono impegnati; per le ricorrenze, sono impegnate soltanto le quote scoperte dalla data server al giorno +29 incluso. La copertura dei fondi viene consumata una sola volta tra gli impegni. I pagamenti collegati sostituiscono le rispettive prenotazioni.
- Il saldo di ogni conto deriva dal saldo iniziale più entrate, uscite e trasferimenti. Il passaggio dalla riserva all’operativo usa il percorso dedicato di richiesta, invio e ricezione.

Questo è ancora un contratto di dominio, non un backend o una migrazione dei dati demo. L’adattatore server prepara salvataggi condizionali atomici, paginazione per conto e ricevute separate; resta da collegarlo alle risorse AWS; i comandi non vanno esposti come scritture CRUD indipendenti.

## Operazioni successive alla configurazione

- `allocateFund` aggiunge un’allocazione positiva o un rilascio negativo al ledger. Non modifica saldi fisici e rifiuta saldi fondo negativi o impegni senza copertura.
- `reconcile` registra lo snapshot alla data server, compresi saldo ricostruito, saldo osservato, motivazione e movimenti inclusi. La differenza entra nella ricostruzione del saldo; la verifica senza differenza conserva comunque lo snapshot. I movimenti antecedenti all’ultima verifica non possono essere aggiunti retroattivamente; nuovi movimenti nello stesso giorno sono consentiti.
- `correctMovement` conserva l’originale e registra uno storno motivato, con eventuale sostituzione atomica avente un nuovo identificativo. Il ledger del fondo riceve la voce inversa e una rata/ricorrenza collegata torna aperta. Non si può stornare due volte né invalidare un movimento già incluso in uno snapshot: in quel caso si registra una rettifica tramite riconciliazione. Uno storno che consumerebbe denaro già speso o prenotato viene rifiutato.
- `requestReserveTransfer` prenota soltanto la liquidità libera della riserva e del conto scelto. `advanceReserveTransfer` permette invio, poi ricezione; l’annullamento è possibile soltanto prima dell’invio. I saldi derivano dai passaggi registrati e le somme in transito rimangono nel patrimonio, escluse dal libero operativo. La data prevista non attiva azioni automatiche. La cronologia del prelievo conserva data di richiesta/invio/ricezione e stato; l’adattatore UI dovrà presentarla accanto ai movimenti senza creare ulteriori addebiti o accrediti.

Tutti questi comandi condividono controllo del proprietario, versione e ricevuta idempotente. Il nuovo documento viene restituito soltanto se tutta l’operazione è valida; il backend deve ancora salvarlo atomicamente. Contratto e test sono locali: nessuna nuova schermata o scrittura AWS è stata aggiunta. La creazione di nuovi conti, fondi, finanziamenti o regole dopo la configurazione iniziale non è ancora esposta da questo contratto.

## Adattatore server

`src/server/finance/` contiene l’adattatore DynamoDB e l’ingresso per eventi AppSync/Lambda. Il progetto non espone ancora queste operazioni al browser. Schema fisico, confine dell’identità, accessi, protocollo di concorrenza e limiti sono descritti in [SERVER-PERSISTENCE.md](./SERVER-PERSISTENCE.md). I test usano uno storage simulato senza credenziali o chiamate AWS.

## Definizioni Amplify Gen 2

La cartella amplify/ definisce Cognito, operazioni custom AppSync e funzione finanziaria con tabella DynamoDB. Il sandbox quadra-dev è stato distribuito in eu-west-1 con il profilo zapshort; la UI non è ancora collegata. [AMPLIFY-BACKEND.md](./AMPLIFY-BACKEND.md) descrive schema API, risorse, verifiche e il passaggio al primo sandbox. La UI continua a usare dati demo finché non viene collegata al backend reale. `npx tsc --noEmit` controlla anche le definizioni Amplify; npm run test comprende la sintesi locale dei costrutti CDK. Non eseguire ampx sandbox come controllo locale: crea risorse.

## Accesso personale e primo utilizzo

La pagina `/spazio` collega login e configurazione iniziale al sandbox AWS. La demo rimane separata e non viene salvata o importata automaticamente. Il file generato amplify_outputs.json serve per configurare il client; non è incluso nel repository. In sua assenza il collegamento personale è disabilitato. Dettagli, sessione, reinvii e limiti correnti sono in [FIRST-USE.md](./FIRST-USE.md). Il riepilogo personale è collegato; le operazioni quotidiane delle schermate demo non lo sono ancora.

Durante il primo utilizzo i conti sono modificabili e rimovibili con conferma. La rimozione è bloccata quando esistono collegamenti o coperture da proteggere; il saldo iniziale non è modificabile con questi comandi dopo il completamento. Le modifiche richiedono che il codice del backend e del client sia aggiornato alla stessa feature.

La data di partenza è modificabile durante la configurazione iniziale, mantenendo gli importi dei saldi e degli accantonamenti. Le scadenze non vengono spostate e non possono precedere la nuova data. Il cambio è bloccato dopo il completamento o in presenza di storico. «Ricarica dati» rilegge i dati salvati nel cloud senza salvare i moduli non confermati.

Durante la configurazione iniziale anche i salvadanai possono essere modificati e rimossi con conferma, rispettando coperture e collegamenti. Conti e salvadanai condividono la posizione dell’elenco e azioni con sole icone, etichette accessibili e suggerimenti al passaggio del puntatore. La rimozione archivia i record e libera le somme nel rispettivo perimetro, mantenendo invariati i saldi dei conti.

I finanziamenti supportano anche «Rate tutte uguali»: numero di rate residue, importo e prima scadenza generano un piano mensile con riepilogo. La modalità manuale resta disponibile per importi o date diversi.

## Carte di credito e reintegri periodici

In Conti, anche dopo la configurazione iniziale, si possono configurare carte a saldo e reintegri tra conti operativi. Gli acquisti carta si registrano da Nuovo movimento; Panoramica e Conti mostrano estratti da saldare, reintegri stimati, somme in viaggio e addebiti previsti per conto. Lo storico dedicato è disponibile in Movimenti e nel dettaglio conto, con ricerca, filtro e storni motivati.

La chiusura carta include il giorno scelto; l’addebito è nel mese successivo. Nei mesi più corti i giorni sono limitati alla fine del mese, poi ripristinati. Il debito iniziale permette di partire senza ricostruire acquisti precedenti. Il plafond non entra nelle disponibilità. Un acquisto riduce subito patrimonio e libero; il saldo dell’estratto chiude il debito e addebita il conto senza una seconda spesa. La copertura di un salvadanaio viene consumata all’acquisto. Una ricorrenza collegata all’acquisto non viene prenotata di nuovo.

I reintegri settimanali o mensili stimano la differenza dal saldo obiettivo, tenendo conto di rimborsi, entrate e ricariche già in viaggio. Una sola regola attiva può reintegrare una destinazione. L’invio confermato addebita la banca e crea denaro in transito; la conferma di arrivo accredita la destinazione. Il trasferimento conserva patrimonio e libero; non è una spesa ricorrente. Si può registrare direttamente una ricarica già arrivata. Le stime non inviano ordini né generano scritture automatiche; gli importi reali vanno confermati. Non vengono accumulate ricariche omesse delle settimane precedenti: la previsione usa l’ultima scadenza del periodo corrente o la successiva già non registrata.

Le nuove collezioni sono opzionali nei documenti precedenti e persistite come record DynamoDB dello stesso spazio, senza migrazioni dei saldi o nuove risorse AWS. Client e funzione devono essere aggiornati insieme; dopo il deploy ricaricare il frontend. M1 gestisce saldi integrali degli estratti, non credito revolving o rimborsi del negoziante; lo storno corregge una registrazione errata. Le previsioni per conto includono addebiti noti, non entrate future né spese non ancora registrate.

Nel modulo carta, la situazione iniziale è separata in «Estratto conto già chiuso e ancora da pagare» e «Spese del periodo in corso già effettuate alla partenza», ognuno con importo e data di addebito. Entrambi sono opzionali, impegnano denaro una volta sola e sono modificabili durante la configurazione. Il periodo in corso mantiene la propria chiusura: non può essere saldato prima. Un eventuale importo unico precedente è conservato nella prima voce, con invito a verificarne il periodo. Gli acquisti già compresi negli importi iniziali non devono essere reinseriti singolarmente.

Il riepilogo iniziale e la Panoramica mostrano anche le carte con totale ancora da saldare, conto di addebito e dettaglio delle scadenze. Questi importi sono già compresi nei totali del motore finanziario: il dettaglio non aggiunge una seconda prenotazione. I salvadanai del riepilogo hanno la relativa icona.

Nel riepilogo, dopo le carte e prima dei salvadanai, ogni finanziamento mostra nome, finanziatore, debito e rate residue, prima rata ancora da pagare e relativo conto. Il piano è espandibile e caricato nell’interfaccia 25 righe alla volta, con stato pagata/da pagare e conto per ciascuna rata. Pagamenti stornati riaprono la rata nel dettaglio; i finanziamenti saldati restano visibili con residuo zero. Questa sezione è di sola lettura e non modifica i totali finanziari.

## Quote automatiche dei salvadanai

Ogni salvadanaio può avere una quota settimanale o mensile con prima scadenza. Si configura insieme al salvadanaio durante il primo utilizzo e dalla pagina Salvadanai dopo il completamento. Le quote iniziano soltanto dopo la conferma della configurazione. Il saldo già accantonato e la quota periodica sono distinti; l’obiettivo resta indicativo e non disattiva il piano automaticamente.

All’apertura, al ritorno nell’app e al cambio di giorno mentre è visibile, il client rilegge lo spazio e richiede al backend gli accantonamenti scaduti. Il controllo del cambio giorno avviene ogni minuto solo nell’app; non esiste un processo giornaliero AWS. Ogni operazione finanziaria applica anche le quote divenute coperte, per esempio dopo un’entrata o un rilascio. Una richiesta dall’esito incerto rimane nella coda esistente e sospende la sincronizzazione fino alla verifica.

Il server usa la data civile Europe/Rome e accantona quote intere solo quando il libero del gruppo del salvadanaio è almeno pari alla quota. Considera prima salvadanai esistenti, finanziamenti, carte, ricorrenze e prelievi prenotati. Non prende denaro dall’altro gruppo di conti. Quote scoperte rimangono in attesa; gli arretrati sono elaborati in ordine di scadenza e, a parità di data, di creazione del piano. Si registrano scadenza originaria e data effettiva: il saldo bancario resta invariato. Si recuperano al massimo 25 quote per comando; il client prosegue finché ci sono quote coperte. Gli aggiornamenti senza accantonamenti non scrivono una nuova versione.

La modifica di un piano conserva le allocazioni precedenti e disattiva le quote future o scoperte del vecchio piano, come indicato nel modulo. Il nuovo piano parte dalla nuova data scelta (dopo l’apertura non antecedente a oggi). Il rilascio manuale di un accantonamento non fa riapplicare la stessa quota nello stesso periodo.

La favicon usa il simbolo Quadra a tre barre, con SVG, fallback ICO e icona Home Apple; il file Lovable è stato sostituito.

La creazione dei conti si apre con «Aggiungi conto»; creazione e modifica di conti e carte usano le modali Radix già presenti. Sotto 768 px i moduli occupano lo schermo intero, con intestazione e chiusura sempre visibili, contenuto scorrevole e azioni nel modulo. I controlli sono disabilitati durante l’invio, ma è possibile chiudere la modale per verificare una richiesta dall’esito incerto dalla pagina principale. Il salvataggio riuscito chiude il modulo e aggiorna l’elenco; l’annullamento non salva i campi compilati.


Le ricorrenze annuali ripetono mese e giorno della prima scadenza. Il 29 febbraio viene adattato al 28 negli anni non bisestili e ripristinato nei bisestili. Nella finestra dei prossimi 30 giorni si considera l’intero importo dovuto, con le stesse coperture e gli stessi collegamenti ai pagamenti delle ricorrenze mensili. Gli abbonamenti esistenti conservano la propria frequenza; nessuna conversione degli importi o migrazione dei saldi. Frontend e funzione finanziaria devono essere distribuiti insieme prima di salvare ricorrenze annuali nel cloud.

Anche salvadanai, finanziamenti, ricorrenze, reintegri, quote automatiche e operazioni quotidiane seguono il percorso pulsante → modale responsive. Gli elenchi rimangono nella pagina. Il modulo si chiude dopo un salvataggio riuscito; chiusura e annullamento non salvano dati. Le modali mantengono gli errori visibili e consentono di chiudere per verificare richieste dall’esito incerto.


Durante la configurazione iniziale i finanziamenti hanno azioni Modifica ed Elimina con sole icone. La modifica precompila descrizione, finanziatore, conti/salvadanai e rate; i piani mensili di importo costante si aprono nella modalità compatta. L’eliminazione richiede conferma e archivia il finanziamento, escludendolo da debito, impegni, previsioni e riepiloghi senza modificare i saldi fisici. Modifica ed eliminazione sono vietate dopo completeSetup o in presenza di storico finanziario. Il server valida scadenze, identificativi e riferimenti e conserva versione e ricevuta idempotente. Questi comandi richiedono il backend aggiornato nello stesso ambiente del frontend.

Anche le ricorrenze mensili e annuali hanno azioni Modifica ed Elimina durante la configurazione: il modulo precompila descrizione, importo, frequenza, prima scadenza, conto e salvadanaio. L’eliminazione richiede conferma e archivia la regola, escludendola da impegni, previsioni e pagamenti proposti senza modificare i saldi o disdire il servizio presso il fornitore. Il server blocca modifiche ed eliminazioni dopo la conferma della configurazione o in presenza di storico. Sono necessari frontend e backend aggiornati insieme.


Le ricorrenze possono scegliere un conto o una carta attiva nel campo Metodo di pagamento. Il cardId opzionale conserva la compatibilità delle regole precedenti. Le nuove regole su carta richiedono un acquisto sulla carta scelta; quelle impostate esplicitamente su conto richiedono un movimento bancario. Il libero riserva la ricorrenza alla scadenza, poi l’acquisto sostituisce la prenotazione con il debito carta. Le previsioni bancarie usano la data di addebito dell’estratto. Una carta collegata a ricorrenze non può cambiare conto di addebito prima di aggiornare quei collegamenti. Il deploy deve aggiornare insieme backend e frontend.

## Gestione successiva alla configurazione

La pagina `/gestione` riusa i moduli della configurazione, con schede Conti, Salvadanai, Rate e Ricorrenze. I nuovi comandi operativi sono distinti dai comandi iniziali, che restano vietati dopo completeSetup. L’identità, la versione e la ricevuta idempotente continuano a proteggere ogni modifica.

- Conti: aggiunta con saldo alla data di oggi; modifica di nome, colore e disponibilità. Saldo iniziale, data e gruppo restano immutabili; le rettifiche passano da Verifica saldi. Non si può rimuovere un conto con saldo, storico o collegamenti.
- Salvadanai: aggiunta con eventuale accantonamento dal denaro libero di oggi, registrato nel ledger corrente. Nome, obiettivo, scadenza e quota possono cambiare; gruppo, aperture e ledger precedente restano invariati. Accantonamenti/rilasci restano nella pagina Salvadanai. La rimozione è limitata a salvadanai vuoti senza storico o collegamenti.
- Finanziamenti: nuove rate devono scadere da oggi. Le rate che sono mai state collegate a un pagamento non possono essere cambiate o eliminate, anche dopo uno storno; le altre rate future sono modificabili. Un piano con pagamenti registrati non è eliminabile.
- Ricorrenze: nuove regole da oggi; una modifica crea una nuova versione con prima scadenza da domani o successiva. La precedente conserva dati e identificativo, con endedOn pari a oggi; la nuova riporta replacesId. L’interruzione ferma le scadenze successive a oggi, senza disdire il servizio esterno. Pagamenti, storni e scadenze fino a oggi restano nel piano originario, consultabile nello storico.

Le registrazioni non possono precedere l’apertura di un conto o la creazione di un nuovo salvadanaio. Nessuna modifica riscrive movimenti, snapshot di riconciliazione o allocazioni precedenti. Il backend deve essere aggiornato insieme al frontend prima dell’uso di questa gestione in un ambiente remoto.

## Trasferisci e accantona

Dalla pagina Salvadanai, «Trasferisci e accantona» registra con data di oggi un trasferimento già uscito dal conto di origine e arrivato a destinazione, insieme al relativo accantonamento. Non invia ordini bancari e non va registrato una seconda volta nei Movimenti. Un trasferimento ancora in viaggio non va confermato con questa azione.

Il modulo distingue importo trasferito e quota già nel salvadanaio. La quota già accantonata viene spostata tra i due gruppi senza aumentare il totale del salvadanaio; soltanto la differenza è un nuovo accantonamento. Il conto non è dedicato al salvadanaio: la quota esistente è verificata sull'intero gruppo del conto di origine. Il saldo fisico del conto scelto e le altre coperture devono comunque bastare.

Un salvadanaio può ora avere copertura sia nei conti per le spese sia in riserva; la pagina mostra entrambe le quote. Il gruppo originario resta il gruppo delle quote automatiche e delle voci storiche prive di gruppo esplicito, non un vincolo a tenere tutto il denaro in quel gruppo. Le quote automatiche restano virtuali e non generano trasferimenti. Il modulo di accantonamento/rilascio permette di scegliere il gruppo; spese e impegni consumano la sola copertura del gruppo del conto di pagamento.

Trasferimento reale e voci di rilascio/accantonamento sono salvati atomicamente con versione e ricevuta idempotente. Il trasferimento appare nello storico di entrambi i conti e nel salvadanaio. Lo storno da Movimenti annulla insieme i due effetti ed è bloccato se già riconciliato o se le somme non sono più disponibili. Per correggere i dettagli occorre stornare e registrare nuovamente dall'azione dedicata. Nessuna voce precedente viene riscritta; nessuna nuova risorsa AWS o migrazione dei saldi è necessaria. Backend e frontend devono essere aggiornati insieme prima dell'uso remoto.
