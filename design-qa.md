# Quadra — verifica della revisione M1

final result: passed

## Riferimento e ambito
Confronto visivo diretto tra `outputs/review-lovable/08-home-mobile.jpg` e `outputs/quadra-revision/home-mobile.jpg`, entrambi 390 × 844, nella cartella di lavoro Esperto di Finanza Personale. Conservati colori, tipografia e linguaggio visivo della bozza Lovable. Differenze intenzionali: marchio Quadra, priorità alle scadenze e ai saldi da verificare, ricorrenze scoperte entro 30 giorni, spiegazione del calcolo, prelievi dalla riserva.

## Controllo visivo
Home verificata a 320 × 844, 390 × 844 e desktop 1280 × 720. Corretto lo sconfinamento a 320 px: larghezza del documento uguale al viewport. Controllate leggibilità, gerarchia, navigazione e colori dei conti. Conti, fondi, movimenti e verifica saldi mantengono i componenti condivisi. Nessun rilievo P0/P1/P2 aperto nel perimetro verificato.

## Flussi verificati
- Pagamento della ricorrenza Streaming: il movimento sostituisce la prenotazione senza doppia sottrazione dal libero.
- Prelievo di 100 euro dalla riserva: richiesta e transito non aumentano il libero; la ricezione lo aumenta una sola volta. Patrimonio invariato.
- Data prevista del prelievo mantenuta dopo il salvataggio; corretta tramite lettura del campo dal modulo.
- Saldo iniziale libero 2.137,01 euro, patrimonio netto 8.220 euro.

## Validazione
35 test superati in 3 file. TypeScript senza errori. Build di produzione riuscita. Lint: zero errori, 8 avvisi Fast Refresh preesistenti. git diff --check senza rilievi.

## Limiti
Prototipo con dati dimostrativi in memoria e data fissa 26 novembre 2026. Il ricaricamento ripristina i dati. Nessuna integrazione bancaria, persistenza o operazione finanziaria reale. Nessun commit, push o deploy effettuato.

## Dettaglio conto come pagina dedicata

Sostituita la consultazione in popup con `/conti/:accountId`. Verificata apertura dalla Home, navigazione Conti attiva, ricerca con aggiornamento URL, filtri e modulo Modifica conto limitato alla configurazione. Layout verificato desktop e mobile 390 × 844: nessuno sconfinamento orizzontale (documento e viewport 390 px). I prelievi sono filtrati per conto. Test con 200 movimenti: 25 elementi iniziali, altri 25 al comando, ricerca sull’intero elenco prima del limite e ripristino del limite quando cambiano i filtri. Il routing genera automaticamente il proprio file; nessuna modifica manuale al file generato.

## Accesso personale

Login verificato visivamente su desktop e a 390/320 px, mantenendo stile e colori Quadra. Documento e viewport hanno la stessa larghezza nei due controlli mobile. Verificati etichette dei campi, pulsante di accesso, recupero e ritorno alla demo. Moduli autenticati verificati tramite test React; controllo visivo end-to-end con identità reale ancora da eseguire dopo l’abilitazione dell’invito. Non è stato inserito alcun dato finanziario reale.

## Prima prova autenticata

Verificato sul sandbox il passaggio dall’errore di formato AWSJSON al modulo iniziale Conti, usando soltanto Aggiorna. Il controllo di identità rimane attivo. La risposta era codificata due volte, non relativa a un’altra sessione. Nessuna registrazione finanziaria effettuata dall’agente.
