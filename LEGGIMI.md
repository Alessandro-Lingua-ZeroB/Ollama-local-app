# LamaDesk · Studio locale

## Navigazione rapida

- **Inizio** · Premi `/` e cerca per nome una repository recente, una conversazione o un modello installato. Usa le frecce e Invio per aprire un risultato. Puoi filtrare le conversazioni per bozze, preferite e segnalibri. Un segnalibro riapre il messaggio originale. Le chat private, archiviate e cestinate restano fuori da Inizio.
- **Riprendi** · Se hai già aperto una repository, la scheda del progetto mostra il ramo e le bozze. Premila per ritornare alla vista corrente oppure usa **Agente**, **Git** o **Test**. Il pulsante Test apre la scheda senza avviare comandi. Per cambiare progetto usa **Chiudi repo** in Workspace Dev.
- **Impostazioni → All’avvio** · Puoi scegliere Inizio, Libreria modelli, Workspace Dev o l’ultima chat. Per impostazione predefinita, LamaDesk riapre l’ultima conversazione disponibile oppure mostra Inizio.
- **Libreria** · Cerca anche con più parole, per esempio `qwen immagini`. Premi un’attività per filtrare e ripremila per rimuoverla. Combina il filtro con Installati o Da installare. Ordina per nome, dimensione o ultimo utilizzo. Quest’ultimo considera la data di modifica delle chat salvate che usano il modello, esclusi cestino e chat private. La freccia in chat riporta alla stessa selezione. **Azzera** cancella ricerca e filtri.
- **Ctrl+P** · Cerca azioni, titoli di conversazioni e modelli locali. Spostati con le frecce e premi Invio. Il pulsante accanto a Nuova chat avvia una conversazione privata. I modelli di chat installati hanno un collegamento ad Arena nel proprio profilo.
- **Chat** · Il pulsante di invio si attiva quando il messaggio è pronto. In caso di allegato incompatibile puoi cambiare modello conservando testo e file. Con `/` scegli un comando usando le frecce e inseriscilo con Tab o Invio. Esc chiude il menu. L’anello accanto al contatore stima il contesto testuale. Per tornare in fondo, usa **Ultimo messaggio**.
- **Workspace Dev** · Le ultime cinque cartelle aperte vengono ricordate nell’archivio locale, con nome, percorso e ultimo ramo rilevato all’apertura. La × accanto alla cartella la rimuove dai recenti, mantenendo file e conversazioni. Le schede dell’editor conservano posizione e selezione durante la sessione. Prima di chiudere una bozza, verificala o scartala. Con una repo aperta, Ctrl+P attiva il filtro file e Invio apre il primo risultato. Ctrl+Maiusc+P apre i comandi generali. In una finestra stretta passa tra Esplora, Editor e Assistente.
- Esegui `node test-guide.mjs` per verificare filtri, compatibilità e lista dei recenti.

## Workspace Dev

Apri **LamaDesk.exe** e scegli **Workspace Dev** dal menu laterale. Usa **Sfoglia** o incolla il percorso assoluto della cartella che contiene `.git`, poi premi **Apri progetto**. L'app richiede Git per Windows e una copia locale della repo. Non esegue clone, fetch, commit o push.

### Dalla richiesta al test con l’agente locale

1. La repo si apre sulla scheda **Agente**. Scegli un modello installato, ad esempio Qwen 2.5 Coder 7B o Qwen 3.5 4B. In **Istruzioni della repo** indica i vincoli del progetto e premi **Salva istruzioni**. Per esempio «Usa Java 8 e Oracle. Mantieni le API esistenti e non aggiungere dipendenze». Se nella repo esiste `AGENTS.md`, al primo accesso le sue istruzioni vengono caricate in **Istruzioni della repo** (fino a 4.000 caratteri) e salvate con il progetto; puoi modificarle o cancellarle.
2. Scrivi un obiettivo verificabile, ad esempio «In OrderService.java il totale è errato se manca lo sconto. Trattalo come zero e aggiungi un test di regressione». Premi **Crea piano** o **Ctrl+Invio**. Per partire da un errore, apri **Test**, esegui un comando o incolla un log ripulito e scegli **Correggi con l’agente**.
3. La ricerca locale dà priorità ai file indicati e alle righe dello stack trace. Il modello riceve estratti dei sorgenti candidati per preparare il piano. Cambia i passaggi, controlla le fonti e scegli fino a sette file da usare per la proposta. Con **+** puoi aggiungerne altri all’elenco. Per indicare un punto preciso apri il file, posiziona il cursore sulla riga interessata e premi **Agente**.
4. Premi **Prepara modifiche**. Il modello può proporre sostituzioni nei file selezionati e creare nuovi file. Se il formato o un blocco di codice sono errati, l’agente riprova una sola volta. Le righe numerate mostrano cosa cambia rispetto al disco. Se hai modificato il file nell’editor, espandi **Confronta con la tua bozza** per isolare il contributo del modello.
5. Per ritoccare il codice usa **Modifica proposta** sul singolo file. **Aggiorna confronto** o **Ctrl+S** ricalcola le differenze e mantiene la selezione. **Annulla** o **Esc** abbandona il ritocco. Solo **Scrivi** salva i file spuntati, comprese le loro bozze. Gli altri restano in attesa.
6. In **Test** controlla il comando, il percorso e il ramo prima di confermare. I test possono accedere alla rete ed eseguire il codice del progetto con i tuoi permessi. Se un test fallisce puoi riusare il log per una nuova correzione. **Git** mostra le differenze rispetto a HEAD e **Versioni** consente di ripristinare ogni scrittura confermata dopo un nuovo confronto.

Se modifichi una bozza dopo aver generato la proposta, scarta la proposta e rigenerala sulla bozza aggiornata. Se cambi ramo, premi **Aggiorna**. Per riprendere una bozza o una proposta torna sul ramo originale e aggiorna la repo. Per iniziare sul nuovo ramo, riformula il piano. Un cambio di ramo tra il confronto e la scrittura o tra la conferma e l’avvio di un test interrompe l’operazione.

Il piano corrente, le fonti scelte, il riepilogo delle verifiche e le istruzioni sono salvati per repo nell’archivio locale. **Nuova attività** sostituisce il piano corrente. Proposte in sospeso, bozze e log grezzi dell’agente restano in memoria durante la sessione. Se riapri un piano che usava un log, puoi allegarne un altro dalla scheda **Test**. I dati copiati nel testo di un piano o in una conversazione vengono salvati insieme a quel testo.

### Strumenti dell’editor

| Comando | Risultato |
| --- | --- |
| Ctrl+F | Cerca nel file. Puoi distinguere le maiuscole e cercare parole intere. |
| Invio o Maiusc+Invio nella ricerca | Passa alla corrispondenza successiva o precedente. Funzionano anche F3 e Maiusc+F3 con la ricerca aperta. |
| Ctrl+H | Sostituisci una o tutte le occorrenze nella bozza. La ricerca è letterale. |
| Ctrl+Z nell’editor | Annulla l’ultima modifica, comprese le operazioni su righe e commenti. Dopo una sostituzione in blocco annulla la sostituzione; puoi anche riaprire Ctrl+H e premere **Annulla**. |
| Ctrl+G | Vai a una riga oppure a una posizione come `42:8` per la riga 42, colonna 8. |
| Ctrl+Maiusc+E | Nascondi o ripristina i pannelli laterali dell’editor. |
| Tab, Maiusc+Tab | Rientra o riduce di due spazi le righe selezionate. Con un cursore senza selezione Tab inserisce due spazi. |
| Ctrl+/ | Commenta o toglie il commento dalle righe selezionate nei linguaggi supportati. |
| Ctrl+D | Duplica le righe selezionate o la riga corrente e seleziona la copia. |
| Alt+Freccia su, Alt+Freccia giù | Sposta su o giù le righe selezionate o la riga corrente mantenendo la selezione. |
| Ctrl+Maiusc+K | Elimina le righe selezionate o la riga corrente. |
| Invio | Mantiene il rientro corrente e aggiunge due spazi dopo parentesi aperte o due punti. Maiusc+Invio va a capo senza rientro automatico. |
| Esc | Chiudi la ricerca o esci dalla vista estesa. |

Seleziona un frammento per mostrare **Spiega**, **Refactoring** e **Crea test**. Spiega invia al modello locale la selezione con il riferimento al file e le istruzioni configurate. La risposta rimane nella chat della repository. Le altre due azioni preparano un obiettivo modificabile nell’agente, che può cercare altri sorgenti quando crei il piano. Controlla il confronto con **Ctrl+S** prima di scrivere su disco.

### Completamento nell’editor

Con un modello di completamento installato, ad esempio Qwen 2.5 Coder 1.5B Base, apri **File** e posiziona il cursore nel codice o seleziona il testo da sostituire. Usa **Completa** oppure **Ctrl+Invio**. Funziona anche **Ctrl+Spazio** quando il sistema inoltra la combinazione all’editor. **Tab** inserisce il suggerimento nella bozza, **Esc** lo scarta e **Ctrl+S** apre il confronto prima della scrittura.

### Primo esercizio con l’assistente della chat

1. Apri una classe o un componente dall'albero. Seleziona un metodo nell'editor. Aggiungi al contesto fino a sei altri file premendo + accanto al nome. I file selezionati compaiono sopra la conversazione.
2. Scegli Qwen 3.5 4B. In **Istruzioni** puoi specificare ad esempio «Mantieni Java 8, SmartClient e Oracle. Rispetta le dipendenze in uso e la struttura dei test esistenti».
3. In **Pianifica** scrivi «Individua perché la lista è vuota quando il filtro è nullo. Proponi la correzione minima e un test di regressione». Verifica l'analisi e le fonti. Per proseguire usa **Modifica** e indica esattamente il cambiamento. Puoi usare anche **Genera test** o **Documenta** per proporre nuovi file.
4. Premi **Rivedi proposta** per leggere il confronto. Scrivi solo dopo aver verificato ogni riga. Le sostituzioni richiedono un blocco testuale univoco. Se il modello non lo trova, seleziona un frammento più piccolo e riprova. Puoi scartare una proposta in blocco.
5. Le modifiche manuali sono bozze in memoria. Ctrl+S apre il diff del file corrente, **Modifiche** mostra le bozze insieme. Il salvataggio avviene solo premendo **Scrivi**. Verifica prima di chiudere la scheda. Se il file sul disco cambia, la scrittura viene bloccata. Copia la bozza, scartala e ricarica il file per applicarla alla versione nuova.
6. In **Test** avvia un comando solo per progetti di cui ti fidi. L'esecuzione usa i file sul disco. Controlla il log prima di inviarlo a **Debug**. Usa **Versioni** per vedere le ultime 60 scritture e ripristinare una modifica dopo il confronto. I file creati da quella modifica saranno rimossi se sono ancora identici. Le cartelle vuote possono restare. Il ripristino riguarda le scritture di LamaDesk, non i cambiamenti di altri programmi.

### Ricerca, Git e strumenti

- **Cerca** cerca nei sorgenti sul disco. Seleziona un modello di embedding installato per indicizzare in memoria fino a 4.096 frammenti. L'indice dura per la sessione. Ricostruiscilo dopo aver aggiornato il repository o cambiato modello. Le domande possono includere automaticamente estratti di altri file della stessa repo. Verifica sempre i risultati e i riferimenti.
- **Git** confronta i file sul disco con l'ultimo commit. Il risultato include le modifiche in staging e quelle successive, i file nuovi e le eliminazioni. Le bozze aperte restano separate. Usa **Diff** per leggere un confronto e **Aggiorna** per rileggere il progetto dopo modifiche esterne.
- Seleziona fino a otto file e premi **Rivedi con Ollama**. Il modello riceve solo le modifiche scelte, poche righe di contesto e le istruzioni configurate. Se vedi **Revisione parziale**, riduci la selezione o aumenta il contesto. In modalità **Code review** puoi anche fare domande sui diff scelti. Ogni domanda in questa modalità è indipendente dalla cronologia della chat.
- **Vai alla riga** apre il sorgente. **Prepara correzione** porta la segnalazione nell'agente come obiettivo da verificare. Puoi modificarlo prima di creare il piano. Se il ramo, il commit o i file selezionati cambiano, ripeti la revisione. Per i file eliminati puoi consultare il diff. **Copia titolo** copia un suggerimento per il commit. Verifica sia le segnalazioni sia il titolo. La revisione resta in memoria durante la sessione. Se usi una segnalazione in un piano, verrà salvata con il piano.
- **Dipendenze** legge fino a 80 manifest Maven, Gradle, npm, Python o .NET e fino a 250 voci per manifest. La vista è una stima statica delle dichiarazioni. Non risolve dipendenze transitive, profili o script dinamici.
- **Test** propone i comandi riconosciuti sulla macchina, tra cui node --test, npm --offline test, mvn -o test, gradle --offline test, Python unittest, pytest, dotnet test --no-restore, go test ./..., cargo test --offline, swift test, mix test, deno test e phpunit. I runner vengono mostrati in base ai file e ai manifest presenti (per esempio go.mod, Cargo.toml, Package.swift, mix.exs) e ai comandi trovati nel PATH. Non si installano strumenti o dipendenze. I test possono eseguire codice arbitrario del progetto con i permessi dell'utente, accedere alla rete e modificare altri file. Non sono isolati. Ogni avvio richiede conferma. Tempo massimo 120 secondi e ultimi 60.000 caratteri di output.
- **IDE** esporta un file .code-workspace per la repo corrente. Aprilo da VS Code, quindi usa **Terminale → Esegui attività → LamaDesk · Piano locale**. L'attività avvia Claude Code tramite Ollama con il modello selezionato. Scegli Qwen 3.5 4B prima dell'esportazione. Il primo avvio può chiedere autorizzazioni. Rifiuta eventuali download sulla rete a consumo. Per Continue controlla il profilo locale con Qwen 3.5 4B per chat, edit e apply e Qwen 2.5 Coder 1.5B Base per autocomplete. Il workspace imposta la disattivazione della telemetria di Continue. Controlla anche le preferenze utente. I programmi esterni hanno autorizzazioni e impostazioni di rete proprie.

### Limiti e riservatezza

Vengono considerati fino a 12.000 percorsi con estensioni supportate e file UTF-8 fino a 512 KiB. Sono ammessi anche sorgenti e manifest di ecosistemi aggiuntivi, tra cui Zig, Elixir, Erlang, Clojure, Haskell, OCaml, Terraform, Solidity, Prisma, Astro, TOML e vari formati di build. I controlli escludono percorsi ignorati, cartelle nascoste, output di build, collegamenti simbolici, giunzioni Windows, sotto-repository e nomi tipici di file sensibili. La lettura filtra anche alcune credenziali riconoscibili. I controlli non identificano tutti i segreti. La lista può mostrare nomi di file che la lettura esclude successivamente. Usa solo repository affidabili e tieni i segreti fuori dai sorgenti. I filtri non sono applicati ai programmi esterni, ai test o al testo incollato manualmente.

Conversazione della repo (ultimi 80 messaggi), istruzioni, percorsi e copie dei file prima e dopo le scritture sono contenuti nell'archivio SQLite e nei backup, anche dopo aver chiuso il progetto. Per dati sensibili configura la password prima di iniziare. **Svuota chat** rimuove i messaggi della repo dal database corrente. La cronologia dei file e i backup restano disponibili. Il blocco automatico è sospeso mentre ci sono bozze o proposte da verificare. Proteggi la sessione Windows se ti allontani. Le proposte non confermate non sopravvivono alla chiusura della pagina.

Per verificare il workspace esegui `node test-work.mjs`, `node test-agent.mjs`, `node test-git-review.mjs` e `node test-git-compat.mjs` nella cartella dell'app. Usano dati sintetici, una repo temporanea e un’interfaccia simulata. Per provare l’agente con Ollama usa `node test-agent.mjs --real` con Qwen 2.5 Coder 7B oppure `node test-agent.mjs --real --small` con Qwen 3.5 4B. Le due prove richiedono il modello già installato e la porta locale 11446 libera. Lanciane una alla volta. Il test verifica la revisione di una somma errata, controlla la correzione proposta prima di eseguirla e verifica il ripristino del file iniziale.

## API per sviluppatori

**API** nel menu laterale mostra come chiamare Ollama dal tuo codice con il modello che scegli. Puoi aprirla anche da **Ctrl+P** o con **Usa via API** nel profilo di un modello installato.

1. Scegli il modello e il formato. **Ollama** usa l'API nativa su `http://127.0.0.1:11434/api`. **Compatibile OpenAI** usa `http://127.0.0.1:11434/v1/` ed è adatto agli strumenti che accettano un indirizzo OpenAI personalizzato. In questo caso inserisci una chiave qualsiasi, perché Ollama in locale la ignora.
2. Scegli **Risposta completa**, **Streaming**, **Chiamata a strumento** o **Embedding**. Se il modello non dichiara la capacità richiesta, la pagina propone i modelli installati compatibili.
3. Scrivi il messaggio e premi **Invia richiesta** o **Ctrl+Invio**. Il riquadro mostra la risposta, la durata e il JSON inviato e ricevuto. Il corpo della richiesta è lo stesso dell'esempio da copiare.
4. Copia il codice per curl, Python o JavaScript. Modello, messaggio e indirizzo sono già compilati.

- **curl** ha una versione per Bash e Zsh e una per PowerShell, che usa `curl.exe` perché in Windows PowerShell 5.1 `curl` è un altro comando.
- Gli esempi **Python** e **JavaScript** in formato Ollama non hanno dipendenze e funzionano con Python 3.8 e Node.js 18 o successivi. Quelli in formato OpenAI usano il pacchetto `openai`, che oggi richiede Python 3.10 o Node.js 22. Installalo una volta con il comando indicato. L'installazione usa la rete.
- **Chiamata a strumento** usa `get_temperature`, una funzione dimostrativa con valori fissi per Roma, Milano e Napoli. Il modello sceglie se chiamarla e con quali argomenti. Nel tuo programma sostituisci la funzione con una fonte reale. Con curl il secondo comando contiene una chiamata già compilata, utile per vedere il formato del risultato.
- Nei modelli che ragionano, gli esempi chiedono una risposta diretta, più rapida, con `"think": false` nel formato Ollama e `"reasoning_effort": "none"` nel formato OpenAI. Togli il campo se vuoi che il modello ragioni prima di rispondere.
- Le prove passano dal server di LamaDesk, che accetta solo modelli locali e queste richieste. Gli esempi copiati chiamano Ollama direttamente e non passano dai controlli di LamaDesk. Il testo della prova non viene salvato.
- Una pagina web pubblicata su un altro dominio può chiamare Ollama solo se la sua origine è indicata nella variabile `OLLAMA_ORIGINS`.

Per verificare gli esempi esegui `node test-api.mjs`. Il test li avvia davvero con i linguaggi disponibili, contro un Ollama simulato. Gli esempi OpenAI richiedono i pacchetti `openai` per Python e Node.js, altrimenti vengono saltati. Con `node test-api.mjs --real=qwen3.5:4b --embed=qwen3-embedding:0.6b` usi i modelli installati nel tuo Ollama.

## Primo avvio e aggiornamenti

1. Se la vecchia versione è aperta, attendi il salvataggio, chiudi le schede e arresta il suo terminale con Ctrl+C. Se usi lo ZIP estrai l'intero pacchetto. Per gli aggiornamenti futuri conserva la cartella nascosta `.lamadesk` insieme al server.
2. Fai doppio clic su **LamaDesk.exe** nella cartella del progetto. Puoi creare un collegamento o aggiungerlo alla barra delle applicazioni. Lascia l'eseguibile accanto a `server.mjs`. La finestra Windows usa WebView2 e avvia il server locale in background. Alla chiusura attende i salvataggi e termina il proprio server. Se Ollama era già avviato rimane disponibile.
3. Le conversazioni e gli allegati in SQLite sono condivisi con la versione web. Il profilo WebView2 è separato. Per recuperare vecchi dati ancora solo nel browser, chiudi l'app, avvia `Avvia.cmd` e scegli **Archivio e backup → Recupera dal browser** nel profilo originale. Termina il server con Ctrl+C prima di riaprire l'app desktop.
4. In Workspace Dev premi **Sfoglia…**, seleziona la cartella contenente `.git` e premi **Apri progetto**. Puoi annullare la selezione e incollare il percorso manualmente.

### Guida al primo avvio di Ollama

Se Ollama non è pronto, **Inizio** mostra il passo successivo per il sistema in uso. La stessa guida si apre dal pulsante di stato in alto, da **Nuova chat** e dall'avviso nella libreria.

| Situazione | Indicazione |
| --- | --- |
| Ollama non trovato | Pagina di download per Windows e macOS, script ufficiale per Linux. |
| Ollama è fermo | Menu Start su Windows, app o Homebrew su macOS, `systemctl` su Linux con systemd. Per le altre installazioni `ollama serve`. |
| Ollama non risponde | Un processo occupa la porta ma non dà la risposta attesa. La guida propone il riavvio. |
| Nessun modello | Un modello di chat scelto con il catalogo e la stima di compatibilità. Con **Rete a consumo** attiva indica come sbloccare il download o il comando da usare nel terminale. |

LamaDesk cerca Ollama nelle cartelle di installazione abituali e nel PATH, senza eseguirlo. Una copia in un'altra cartella o in un container risulta non trovata finché non è attiva su 127.0.0.1:11434. La guida non installa programmi e non avvia download senza conferma. Dopo ogni passo premi **Riprova**. Lo stato si aggiorna anche quando torni alla finestra.

### Compilazione Windows x64

Esegui `desktop\build.ps1` da PowerShell con LamaDesk chiuso. L'eseguibile usa .NET Framework, il runtime WebView2 e i componenti Microsoft.Web.WebView2.Core.dll, Microsoft.Web.WebView2.WinForms.dll e WebView2Loader.dll x64. Su questo PC sono disponibili con Microsoft Office 16, nella cartella di Power Query. In alternativa metti i tre componenti della stessa versione del relativo SDK in `desktop/sdk` prima di compilare e mantienili lì durante l'uso. Node.js, Ollama e i file del progetto restano necessari. L'avvio web con `Avvia.cmd` rimane disponibile per lo sviluppo.

## Privacy e rete a consumo

L'interfaccia comunica con il server su 127.0.0.1 e il server inoltra le richieste a Ollama su 127.0.0.1, porta 11434. Se deve avviare Ollama lo fa con OLLAMA_NO_CLOUD=1. Un servizio già in esecuzione mantiene la sua configurazione. LamaDesk rifiuta i nomi cloud e verifica i metadati dei modelli prima di usarli. Non richiede chiavi né accesso. Il server invia intestazioni restrittive (CSP, X-Frame-Options, Referrer-Policy, Cross-Origin-Resource-Policy) e accetta solo richieste locali con host consentito.

**Rete a consumo** è attiva per impostazione iniziale. Il pulsante **Copia comando** copia soltanto il testo. Quando vorrai scaricare un modello, disattiva il blocco nelle impostazioni e conferma esplicitamente il download nella scheda del modello. Segui il progresso da **Strumenti → Trasferimenti**. Il blocco riguarda LamaDesk, non i comandi che lanci nel terminale o gli aggiornamenti di altre app. I collegamenti esterni nelle risposte si aprono solo se li selezioni.

I dati sono in `.lamadesk/lamadesk.sqlite` accanto a server.mjs. Verifica che la cartella non sia sincronizzata da programmi esterni se vuoi mantenere tutto offline. Il server è pensato per un solo utente. Avviando il server web con `node server.mjs` puoi cambiare porta e cartella dati con `--port=3300` oppure `LAMADESK_PORT`, e con `--data=...` oppure `LAMADESK_HOME`. L'eseguibile desktop resta sulla porta 3210. La migrazione dello schema SQLite è automatica e conserva dati e backup esistenti; un archivio creato da una versione più recente viene rifiutato. Evita modifiche contemporanee alla stessa chat. In caso di conflitto esporta la copia in Markdown prima di ricaricare.

- **Archivio e backup** mostra il percorso e lo spazio occupato. La prima apertura giornaliera con dati crea una copia completa in `.lamadesk/backup`. Le copie restano su disco. Crea un backup manuale dopo una sessione importante. Controlla periodicamente lo spazio disponibile.
- **Esporta ZIP** include file e conversazioni persistenti, impostazioni, note e indici. **Importa ZIP** aggiunge gli elementi mancanti. Il ripristino di un backup locale sostituisce l'archivio dopo una copia di sicurezza. Per archivi oltre 256 MiB di dati serializzati usa le copie locali e, a server spento, copia tutta la cartella `.lamadesk` su un altro supporto. Usa solo backup che hai creato tu.
- **Proteggi con password** cifra i contenuti in SQLite e le nuove copie. La password è facoltativa, minimo 10 caratteri, senza recupero. Restano leggibili identificativi, tipi dei record e dimensioni. Le vecchie copie e i dati nel browser mantengono la protezione originale. Dopo l'importazione vale la protezione dell'archivio di destinazione. Impostala prima di importare se vuoi conservare la cifratura. Usa lo scudo per bloccare subito la sessione. Il blocco automatico interviene dopo circa 30 minuti di inattività a operazioni concluse.
- **Strumenti → Chat privata** tiene chat e file nella scheda fino a chiusura o ricarica. Se scegli esplicitamente Ricorda o esporti un file, quella copia resta. I file scaricati come originali e i Markdown non sono cifrati dall'app.

## Conversazioni e strumenti

- Usa il pulsante con i tre punti della conversazione per rinominarla, fissarla, colorarla, etichettarla, archiviarla o spostarla nel cestino. Il + accanto a Conversazioni gestisce anche le sottocartelle. Trascina una chat per spostarla.
- Sotto un messaggio trovi copia, citazione, segnalibro, memoria e ramificazioni. Modifica e Rigenera creano un ramo che conserva la versione precedente. Puoi cambiare chat durante la generazione. La coda lavora in sequenza finché la scheda resta aperta.
- Il contatore stima il contesto testuale. Il modello riceve fino agli ultimi 12 messaggi, le istruzioni, i messaggi fissati, le memorie pertinenti e il riassunto. Gli allegati inviati in precedenza restano consultabili. Per riesaminarli puoi allegarli di nuovo. Titoli e riassunti automatici sono facoltativi e usano il modello locale.
- Trascina, incolla o seleziona fino a 10 allegati, 24 MiB ciascuno, 48 MiB totali. Le foto JPEG, PNG e WebP si aprono con un clic. Puoi scorrere con le frecce, ingrandire, ruotare, affiancare due foto o salvare una copia ritagliata. Per trascrivere usa un solo WAV e un modello audio. Il microfono richiede il permesso del browser.
- Le anteprime comprendono PDF, DOCX, XLSX, CSV, JSON, XML, testo, codice e ZIP. Vengono estratti al massimo 400.000 caratteri dai documenti strutturati, fino a 300 pagine PDF o 20 fogli da 500 righe e 40 colonne. I PDF scansionati richiedono OCR su immagini. Per allegati lunghi il modello riceve una selezione di estratti. Controlla sempre gli originali.
- **Canvas** apre il codice accanto alla chat. Le modifiche all'ultimo documento vengono salvate con la conversazione. Salva su disco prima di modificare un secondo documento. Cerca e sostituisci, confronta le differenze e scegli se applicare una proposta del modello. La formattazione integrata è essenziale. Verifica il risultato prima di riutilizzarlo.
- **Assistenti** include modelli per Jarvis, Java, SQL, SmartClient, studio, traduzione, scrittura e immagini. Scegli un modello installato, imposta le istruzioni e aggiungi documenti all'assistente o al progetto. Puoi scegliere un modello di embedding per documento. Se il modello manca o è cambiato, il recupero usa parole chiave. I vecchi indici restano associati a Qwen3 Embedding 0.6B.
- **Arena** misura un modello alla volta, confronta due risposte e salva i tuoi voti. **Strumenti** mostra CPU, RAM e GPU se disponibile. Le indicazioni di compatibilità sono stime. **Crea variante** accetta le direttive FROM, SYSTEM e PARAMETER temperature su singole righe con una base già installata.
- **Impostazioni** gestisce tema, accento, testo, densità e lingua dei menu principali tra dieci lingue: italiano, inglese, spagnolo, francese, tedesco, portoghese, catalano, giapponese, cinese e turco. Le finestre avanzate restano in italiano. Ridimensiona il pannello trascinando il bordo destro. Le modalità Focus e schermo intero sono nel menu della chat.

| Scorciatoia | Funzione |
|---|---|
| Ctrl+K, Ctrl+P, Ctrl+B | Nuova chat, comandi, barra laterale |
| Ctrl+Shift+F, Ctrl+F in chat | Ricerca globale, ricerca nella conversazione |
| Ctrl+Shift+M, Ctrl+Shift+C | Cambia modello, copia ultima risposta |
| Invio, Shift+Invio | Invia, vai a capo |
| Esc | Chiudi finestra o interrompi la risposta |
| / | Cerca modelli nella libreria o apri comandi nel messaggio |

## Modelli e attività

**Modelli** apre il catalogo locale della [libreria ufficiale](https://ollama.com/library). La copia del 28 dicembre 2026 contiene 286 famiglie e 7.797 tag, inclusi alias, varianti quantizzate e tag cloud. Il catalogo è consultabile anche senza avviare Ollama. I pesi si scaricano separatamente.

1. Cerca un nome o un tag, ad esempio `llama3.2`, `qwen3:8b` o `q4_K_M`. Il catalogo mostra ogni modello installato e propone una variante per le altre famiglie. **Da installare** include anche le varianti mancanti di famiglie già presenti.
2. Premi il numero di **tag** per confrontare peso, contesto massimo e memoria stimata. **Adatti adesso** restringe l'elenco in base alle risorse disponibili. Una stima prudente può escludere modelli utilizzabili con una parte dei pesi sulla CPU.
3. Per scaricare, avvia Ollama, disattiva **Impostazioni → Rete a consumo** e conferma il tag con **Scarica ora**. Puoi interrompere il trasferimento. Un modello già installato in Ollama compare anche senza scaricarlo da LamaDesk.
4. **Aggiungi da tag** accetta anche `autore/modello:tag` dal registro di Ollama. Se ometti il tag viene usato `latest`. Controlla l'autore e il peso dei modelli della community. Il nome manuale funziona anche per uscite successive alla copia inclusa.

**Aggiorna elenco** consulta i nomi delle famiglie su ollama.com. **Aggiorna tag** legge la pagina dei tag della singola famiglia. Entrambi chiedono conferma, rispettano il blocco di rete e conservano i metadati pubblici nel profilo locale dell'interfaccia. Non inviano chat, codice o caratteristiche del PC. Se il sito cambia formato o non risponde, rimangono disponibili i dati già presenti. Un tag ritirato può non essere più scaricabile.

Su Node.js 24 le richieste al catalogo verificano HTTPS con i certificati attendibili di Node e del sistema operativo. LamaDesk non modifica le impostazioni del PC e non segue i reindirizzamenti. Se il certificato non è verificabile, puoi continuare a usare il catalogo offline.

I tag cloud sono solo informativi. MLX richiede Apple Silicon. Le capacità effettive vengono verificate con Ollama locale. La disponibilità in catalogo non garantisce il supporto di ogni modalità specialistica o della versione di Ollama installata.

### Alcuni esempi

| Modello | Uso |
|---|---|
| qwen3.5:4b | Chat e immagini. Il ragionamento è facoltativo. |
| qwen3.5:2b | Domande rapide e formattazione. |
| qwen3.5:9b | Ragionamento attivo di default. |
| qwen2.5-coder:7b | Programmazione, refactoring e debug. |
| qwen2.5-coder:1.5b-base | Inserisci il codice e usa il segnaposto `<CURSOR>` per indicare il punto da completare. Senza segnaposto il completamento avviene in coda. |
| gemma4:e2b | Immagini e audio. Per trascrivere allega un WAV e lascia il messaggio vuoto. |
| translategemma:4b | Scegli lingua di origine e destinazione, quindi incolla il testo. |
| ministral-3:3b | Scrittura e revisione. |
| nemotron-3.5-bolt:e2b | Progettazione di automazioni. Nessuna esecuzione di comandi o strumenti sul PC. |
| glm-ocr:q8_0 | Allega l'immagine di una pagina e scegli testo, tabella o formula. |
| qwen3-embedding:0.6b | Allega un testo e scrivi la domanda. Vengono restituiti i tre passaggi più simili, senza creare un indice permanente. |

## Prestazioni locali

Apri **Strumenti** per vedere la RAM disponibile, il processore e le schede grafiche rilevate su Windows. Il tipo di scheda è stimato dal nome del dispositivo. CPU, GPU e CPU + GPU indicano dove Ollama ha caricato i modelli, in base alla quota di memoria video. I dati si aggiornano a intervalli di alcuni secondi mentre il pannello resta aperto.

**Modelli → Profili PC** propone tre configurazioni. **Leggero** usa Risparmio e 2.048 token. **Quotidiano** usa Bilanciato e da 2.048 a 16.384 token, in base a CPU, RAM e VRAM. **Contesto esteso** usa Massime prestazioni e da 4.096 a 16.384 token. Puoi controllare i parametri, applicarli e ripristinare quelli precedenti. I profili dei singoli modelli e degli assistenti hanno precedenza sul contesto generale. Per eliminare la sola eccezione di un modello scegli **Usa contesto generale** nei dettagli.

I consigli considerano dimensioni dei pesi, contesto e margine per il sistema. Per gli intervalli di peso si usa l'estremo superiore. RAM e memoria video dedicata vengono valutate separatamente, senza sommare le GPU. Se disponibile, `nvidia-smi` fornisce anche la VRAM libera. Quando manca il dato sulla VRAM dedicata, la valutazione si basa sulla RAM. Per un riscontro sul PC usa il benchmark in **Strumenti**.

Il profilo salvato vale dalla generazione successiva. I tre comandi rapidi in **Strumenti** cambiano solo la politica di prestazioni, lasciando invariato il contesto.

| Profilo | Thread logici richiesti | Inattività | Margine RAM |
|---|---|---|---|
| Risparmio | Circa un terzo | 45 secondi | 25% |
| Bilanciato (predefinito) | Metà | 5 minuti | 16% |
| Massime prestazioni | Tutti | 15 minuti | 10% |

Il margine minimo è 2 GiB. La gestione usa una stima del carico, senza prenotare fisicamente la RAM. Prima di caricare un modello, LamaDesk può liberare i modelli inattivi caricati dalla sessione, partendo dal meno recente. In Risparmio lo fa anche al semplice cambio di modello. Con memoria insufficiente richiede il rilascio a fine risposta. Il pulsante **Libera** agisce sul modello selezionato.

**Benchmark automatico → Avvia test** prova i modelli di testo locali in sequenza con contesto 2048 e fino a 32 token. Salta i modelli che superano il margine stimato. Il tempo al primo token include il caricamento. I token al secondo misurano la generazione. Il suggerimento distingue la chat dal completamento e non valuta la correttezza delle risposte. È possibile interrompere la prova oppure attivare la ripetizione automatica all'apertura di Strumenti dopo un cambio di profilo o modelli. Il risultato più recente viene salvato nelle preferenze locali.

Per completare il codice inserisci `<CURSOR>` nel punto desiderato. Quando segue altro codice, LamaDesk raccoglie la risposta prima di mostrarla per rimuovere eventuali ripetizioni del testo già presente. Per un'espressione dopo `return` seguita da una nuova riga si ferma alla prima riga.

## Componenti e controlli

Il client usa moduli JavaScript, HTML e CSS locali. Il server richiede Node.js con node:sqlite, verificato su Node 24. Per anteprime strutturate e ZIP serve Python 3 nel PATH. I PDF usano PyMuPDF oppure pypdf. I fogli Excel usano openpyxl. Sono già presenti su questo computer. Nessuna installazione automatica.

Canvas cerca Monaco in `node_modules/monaco-editor/min/vs` e poi nell'installazione locale di Microsoft Office 16 (ACCMonaco). Se il caricamento fallisce resta disponibile l'editor di base. Evidenziazione avanzata, formule e diagrammi vengono cercati nella cartella locale rich dell'estensione Markdown nettrash.md-vscode oppure in vendor. Non sono inclusi nello ZIP. In loro assenza resta il testo sorgente. Per i PDF si usa il visualizzatore del browser con il testo estratto a seguire.

Per verifiche dalla cartella del progetto usa `npm run verify` (oppure `npm run check` per la sintassi di JavaScript e Python, le risorse HTML, i file serviti e gli import, poi `npm test` per eseguire tutti i file di test in sequenza). I singoli test restano disponibili: `node test.mjs`, `node test-catalog.mjs`, `node test-client.mjs`, `node test-performance.mjs`, `node test-work.mjs`, `node test-vault.mjs`, `node test-hardening.mjs`, `node test-api.mjs` e gli altri file `test-*.mjs`. Questi test usano cartelle temporanee, dati sintetici e un'interfaccia simulata. Il workflow GitHub Actions in `.github/workflows/ci.yml` esegue gli stessi controlli su Windows, Ubuntu e macOS con Node.js 24.

- `node test-setup.mjs` verifica la guida al primo avvio per ogni sistema con percorsi e servizi simulati.
- `node test-registry.mjs` simula un aggiornamento di tutti i tag inclusi e verifica pesi, contesti, compatibilità e gestione degli errori.
- `node test-registry.mjs --online` controlla anche l'elenco pubblico e i tag di Gemma 3 su ollama.com. Il comando usa la rete senza scaricare pesi o modificare le preferenze dell'app.
- `node test.mjs --real` apre un server Ollama temporaneo sulla porta 11442 e richiede il modello qwen3.5:4b già installato.

