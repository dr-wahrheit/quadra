# Quadra — login e primo utilizzo

## Percorso implementato

`/spazio` è il punto di accesso personale; la demo rimane sulle schermate esistenti e non viene importata nello spazio reale. Il backend è quello indicato da amplify_outputs.json, generato e ignorato da Git. In un checkout senza quel file la pagina segnala il collegamento mancante e la demo continua a funzionare.

Il login usa Cognito tramite il client ufficiale Amplify, senza credenziali IAM nel browser. Sono gestiti password temporanea con scelta della nuova password, conferma tramite codice e recupero password. I metodi di autenticazione non previsti vengono segnalati; non si completano automaticamente challenge sconosciute. Le password non vengono salvate dall’app. La sessione Auth usa sessionStorage e dura nella scheda; non viene salvata in localStorage. La UI personale è client-side e non renderizza dati personali nell’HTML SSR.

Dopo il login si carica lo spazio `personal`, sempre sotto l’identità verificata dal backend. Se non esiste si sceglie la data iniziale e si crea uno spazio vuoto. La configurazione comprende conti con saldi iniziali e colori, fondi e accantonamenti, finanziamenti con righe distinte per ciascuna rata residua, ricorrenze mensili e riepilogo prima della conferma. Ogni elemento confermato viene salvato; il ricaricamento riparte dai dati backend, senza fixture demo. Il riepilogo usa il motore persistente in centesimi e la data civile italiana.

Il completamento mostra un riepilogo personale in lettura. Non sono ancora collegate allo spazio personale le cinque schermate complete e le operazioni quotidiane della demo. Non è ancora possibile modificare o rimuovere un’anagrafica salvata durante l’onboarding: le estensioni server necessarie vanno implementate prima dell’uso continuativo con dati reali.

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
