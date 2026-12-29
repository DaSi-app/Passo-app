<p align="center"><img src="icon.svg" width="96" alt=""></p>
<h1 align="center">Passo</h1>
<p align="center">App Android per attività e routine, pensata per chi fatica a iniziare le cose e a organizzare il tempo.</p>
<p align="center">
  <a href="https://github.com/DaSi-app/Passo-app/releases/latest"><b>Scarica l'APK</b></a> ·
  <a href="https://dasi-app.github.io/Passo-app/"><b>Apri il monitor web</b></a>
</p>

![Schermata Oggi e progressi mensili](docs/app.png)

- Gli orari delle attività seguono i turni di lavoro.
- I promemoria possono restare nella barra finché non rispondi.
- Le attività grandi si dividono in passi piccoli.
- Funziona senza rete e senza account. La sincronizzazione è facoltativa.

## Funzioni

### Attività

| Tipo | A cosa serve |
| --- | --- |
| **Singola** | Una volta sola, oggi o in un altro giorno |
| **Ripetuta** | Ogni giorno, in giorni scelti, oppure tot volte a settimana o al mese senza giorni fissi |
| **Programmata** | Una scadenza precisa, con promemoria ogni giorno fino ad allora se lo vuoi |

- **Passi piccoli**: ogni attività si può spezzare in passi. Per quelle comuni (lavatrice, spesa, cucina…) l'app ne propone di pronti.
- **Gruppi**: Casa, Lavoro, Cura di sé e altri, con nomi e colori modificabili. La schermata Oggi può mostrarne uno alla volta, anche in automatico durante il turno o in un certo luogo.
- **Rimanda**: tra pochi minuti, tra un'ora, a domani, oppure salta per oggi. Se due attività finiscono alla stessa ora, quella rimandata ha la precedenza e l'altra slitta di un'ora.
- **Progressi**: per ogni attività, un riepilogo mensile di giorni fatti, rimandati e saltati.

### Turni

- **Settimana tipo**: mattina, pomeriggio, giornata o riposo, con gli orari di ogni giorno.
- **Eccezioni**: cambio di turno per un solo giorno, ferie per uno o più giorni.
- **Orari relativi**: un'attività può scattare prima, durante o dopo il turno, e si sposta da sola quando il turno cambia.

### Promemoria

- Suono, vibrazione o silenzioso, scelto per ogni attività.
- Tasti **Inizio ora**, **Completato** e **Rimanda** direttamente nella notifica.
- Notifica persistente, che resta finché non rispondi o sparisce dopo il tempo scelto.
- Al lavoro avvisano solo le attività a cui lo permetti.
- **Luoghi**: avviso quando arrivi in un posto o quando esci.

### Concentrazione ed energia

- **Timer focus**: mentre è attivo mette in pausa le app che scegli tu.
- **Umore ed energia**: due tocchi, mattina e sera. Se l'energia è bassa restano in vista solo le attività segnate come essenziali.

### Altro

- **Widget** con le prossime tre attività, da spuntare senza aprire l'app.
- **Calendario**: le attività con orario dei prossimi 7 giorni compaiono nel calendario del telefono, anche in Google Calendar.
- **Backup** su file, da esportare e importare.
- **Suggerimenti**: annota idee e problemi e condividili dall'app.

## Monitor web

![Monitor per tablet](docs/monitor.png)

Una pagina per un tablet sempre acceso, per esempio appeso al muro. Mostra l'attività del momento, quelle del resto della giornata e l'avanzamento. Le attività si segnano come fatte con un tocco, e si può annullare.

Per collegarlo servono la sincronizzazione attiva nell'app e un token GitHub limitato al solo repo dei dati. La procedura è spiegata nella [pagina del monitor](https://dasi-app.github.io/Passo-app/).

## Installazione

Serve **Android 10 o successivo**.

1. Dal telefono apri l'[ultima release](https://github.com/DaSi-app/Passo-app/releases/latest) e scarica il file `.apk`.
2. Aprilo e, se Android lo chiede, consenti l'installazione da questa origine. L'app non è sul Play Store, quindi può comparire un avviso di Play Protect.
3. Al primo avvio un breve tour mostra dove sono le cose.

**Aggiornamenti**: sono automatici e i dati restano.

- L'app cerca una versione nuova quando la apri, al massimo ogni 3 ore, e la scarica con il Wi-Fi.
- La installa quando esci dall'app, se non ci sono promemoria nella barra né un timer attivo. Serve **Android 12 o successivo** e il permesso "Consenti da questa origine", da dare una volta sola. Altrimenti premi tu **Installa**. In qualche caso Android può chiedere comunque conferma.
- Si spengono da **Impostazioni › Aggiornamenti**, dove puoi anche cercare a mano.

### Permessi

Quelli legati a una funzione servono solo se la usi.

| Permesso | Usato per |
| --- | --- |
| Notifiche e sveglie esatte | Promemoria all'orario giusto |
| Posizione, anche in background | Avvisi quando arrivi o esci da un luogo |
| Calendario | Mostrare le attività nel calendario |
| Accessibilità | Timer focus: vede quale app viene aperta, non il contenuto dello schermo |
| Installazione di app | Aggiornamenti |

## Sincronizzazione e privacy

La sincronizzazione usa il **tuo** account GitHub, senza server intermedi.

1. In **Impostazioni › Sync** premi **Accedi con GitHub** e inserisci su GitHub il codice mostrato.
2. Crea il repo privato `passo-dati`. L'app apre la pagina già compilata.
3. Autorizza Passo solo su quel repo, poi premi **Fatto, collega**.

- Nel repo vanno attività, storico, turni, gruppi, suggerimenti, umore ed energia. Li vede solo chi ha accesso al repo.
- I **luoghi salvati restano sul telefono**.
- Senza rete l'app continua a funzionare e si allinea dopo.

## Questo repository

Contiene gli APK, nelle [release](https://github.com/DaSi-app/Passo-app/releases), e i file del monitor web. Il codice dell'app Android non è pubblicato qui. Nessun dato personale di chi usa Passo passa da questo repository.
