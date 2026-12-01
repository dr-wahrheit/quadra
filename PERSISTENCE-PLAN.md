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
