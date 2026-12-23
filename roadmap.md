- [x] v0.8.48-alpha: telefono/email nelle notifiche al ristorante e risposta diretta al cliente; verifiche automatiche senza inviare email reali.
- [x] v0.8.47-alpha: scorrimento completo delle pagine agenda verificato con gesti touch su telefono/tablet orizzontali, rotella desktop e tema E-Ink, su prenotazioni reali senza modificarle; 4 test superati e build OK.
- [x] Ripristinare Arrivato sulle righe e segnalazione manuale No-Show.
- [x] Calcolare storico per telefono e mostrare avvisi in creazione, ricerca e dettagli.
- [x] Verificare regole e flusso completo su smartphone e desktop.
- [x] Sincronizzazione condivisa prenotazioni/clienti e feedback sulle righe.
- [x] Avvisi date con presa visione, audit operatore e icone singole.
- [x] Protezione delle micro-disconnessioni e download del piano di emergenza (avvio offline completo verificabile dopo pubblicazione).
- [x] Versione v0.7.0-alpha richiesta, changelog e verifica end-to-end.
- [x] v0.8.0-alpha: unico hub Sala & Servizio e rimozione duplicati.
- [x] Passanti rapidi con disponibilità corrente, arrivo automatico e rotazione 90+15.
- [x] Cestino condiviso del giorno, annulla per 8 secondi e ripristino con controllo tavoli.
- [x] Test delle regole e verifica autenticata dei nuovi flussi.- [x] v0.9.0-alpha: link Termini e Privacy in accesso e sezione legale nel menù.
- [x] Eliminazione account operatore con conferma, revoca immediata e audit storico conservato.
- [x] v0.10.0-alpha: pallini affluenza Pranzo/Cena nel calendario con riepilogo e margine di riserva.
- [x] v0.11.0-alpha: calendario con selettore turno, titolo dinamico, pallino singolo e regole Doppio Turno per sala.
- [x] v0.12.0-alpha: Super Admin con pannello /admin, modalità Assistenza sui ristoranti e banner dedicato.
- [x] Profilo completo e cambio password protetto; contatti staff e accesso assistenza sicuro.
- [x] Menù riorganizzato, hub Sala & Servizio condiviso, versione richiesta v0.8.0-alpha.
- [x] Verifica test, salvataggio profilo e navigazione autenticata.
- [x] Isolamento esplicito del ristorante attivo in tutte le letture e cache operative.
- [x] Turni e giorni delle sale modificabili anche con mappa bloccata, salvataggio e conferma.
- [x] 138 test superati; verifica autenticata del locale proprio, assistenza su altro locale e salvataggio/rilettura di turni, giorni e doppi turni con valori originali ripristinati.
- [ ] Conferma email di sicurezza cambio password: impostazione/invio non verificabili con i controlli disponibili; messaggio limitato all’aggiornamento riuscito.
- [x] Canale online: impostazioni Master/Assistenza, slug, link e iframe.
- [x] Pagina pubblica e salvataggio atomico con capienza, finestre temporali e consensi separati.
- [x] Verifica prenotazione online e rilettura nell’agenda; 152 test e versione v0.8.4-alpha.
- [x] Disponibilità online per orario, limite comitiva e selezione coperti dinamica.
- [x] Richieste pending, banner condiviso, accettazione con assegnazione e rifiuto motivato; verifica autenticata con rilettura in agenda.
- [x] Configurazione SMTP cifrata per ristorante, prova all’operatore e messaggi per i tre stati; scelta del servizio predefinito.
- [ ] Invio email reale: mancano credenziali SMTP e verifica sul servizio pubblicato; dominio Email Lovable e collegamento Resend assenti. Servizi predefiniti non ancora collegati all’invio. Host SMTP dedicati fuori elenco richiedono protezione e verifica destinazione.
- [x] Test delle regole, contatori e isolamento; versione v0.8.5-alpha e controlli dell’app riusciti.
- [x] Nuova gerarchia suggerimenti: contigui prioritari e una prolunga per tavolo solo oltre 8 pax.
- [x] Oggetto/corpo email personalizzati e notifica al maître per richiesta e conferma; salvataggio/rilettura autenticati verificati, invio reale resta bloccato dalle credenziali mancanti.
- [x] Campi numerici vuoti durante digitazione, conversione su uscita/salvataggio.
- [x] Doppi turni web raggruppati senza slot intermedi; richiesta reale e blocco invio diretto verificati, v0.8.6-alpha; suite completa di 176 test e ulteriore test priorità tavoli superati.
- [x] v0.8.7-alpha: dettatura vocale con revisione testo e chiave IA per ristorante (OpenAI/Gemini)
- [x] v0.8.8-alpha: contesto locale, calcoli delle date vocali e fallback agenda; 25 test superati, inclusi conferma e contesto inviato ai due provider; build OK.
- [ ] Prova vocale reale sul telefono con provider: non verificata; la sessione locale di prova non ha mostrato l’agenda, il flusso è coperto da test con riconoscimento e provider simulati.
- [x] v0.8.9-alpha: calendario con tap consultazione, pressione 500 ms e doppio tap entro 300 ms per aprire il giorno; 22 test superati e build OK.
- [ ] Verifica calendario nell’agenda autenticata: la sessione locale ripristinata non rende la schermata; gesti e soppressione click verificati nei test del calendario reale.
- [x] v0.8.10-alpha: riorganizzazione automatica della sala con doppia capienza tavoli, ordine di riempimento, lucchetto prenotazioni e switch globale; 14 test del motore superati.
- [x] Prova reale della riorganizzazione in agenda autenticata: pulsanti a fondo turno e anteprima con spostamento proposto verificati (applicazione non eseguita per non toccare i dati reali).
- [x] v0.8.11-alpha: protezioni Master e proprietà isola/seduta lunga; schema e policy verificate.
- [x] Regole manuali condivise dai motori; salvataggio/rilettura autenticati e ripristino valori originali verificati.
- [x] Selettore tavoli condiviso a card/mappa: desktop e smartphone verificati, selezione confermata e riletta senza creare prenotazioni.
- [x] Bozza Gemini validata e coperta da test; nessuna persistenza automatica.
- [x] Prova Gemini reale delle regole: anteprima riconosciuta nell’account del richiedente e scartata senza attivare modifiche.
- [x] v0.8.12-alpha: anteprima esplicita regole con conferma, modifica e scarto senza salvataggio automatico; 243 test superati.
- [x] Mappa planimetrica predefinita condivisa, tab sale, zoom/pan touch, stati tavoli e raccordi; lista alternativa.
- [x] Selettore reale autenticato verificato su desktop e smartphone: zoom, passaggio alla lista e conferma locale riletta, nessuna prenotazione creata.
- [ ] Verifica dall’ingresso Agenda: in Playwright la rotta resta vuota con la sessione ripristinata; verificato il selettore condiviso montato temporaneamente nel browser con le query reali autenticate, non il flusso completo dall’agenda.
- [x] v0.8.13-alpha: Modalità Sala Live solo orizzontale con mappa in tempo reale, contatori e tab sale.
- [x] Sposta/scambia tavoli al volo e accomoda su tavolo appena liberato (RPC seat_walkin_freed con chiusura uscita all'orario attuale).
- [x] v0.8.14-alpha: Sala Live riprogettata a due colonne — gestione arrivi con spunta sincronizzata e griglia tavoli ordinata per sala con zoom, focus dalla riga e sale chiuse nascoste.
- [x] v0.8.15-alpha: permanenza massima vincolata (walk-in su tavolo prenotato), badge ⏳, non-sovrapposizione rigida nella riorganizzazione
- [x] v0.8.16-alpha: Foglio di Sala cronologico con contatti, note e stampa A4; 7 test superati e verifica autenticata su 23 prenotazioni, senza modificare dati.
- [x] v0.8.21-alpha: regole senza duplicati, schema rigoroso Gemini compatibile con regole esistenti e motore deterministico condiviso.
- [x] 296 test superati; antiduplicato verificato nel database, regola di prova spenta riletta e cancellata dalla UI; anteprima Gemini reale scartata, desktop/mobile senza overflow, nessuna prenotazione modificata.
- [x] v0.8.22-alpha: meteo per data/turno con cache 30 minuti, badge e dettaglio orario; fallback città ricavata dall’indirizzo pubblico.
- [x] Coordinate e soglie meteo Master; chiusura dehors e riorganizzazione interna atomica con report, riapertura nella configurazione sale.
- [x] 310 test superati; meteo reale Pistoia, avviso Cena e Annulla verificati nell’agenda autenticata; campi Master e telefono senza overflow. Chiusura per data/turno e divieto accesso anonimo verificati nel database; build OK.
- [ ] Applicazione reale della chiusura e rilettura del report: non eseguita perché modifica sale/prenotazioni operative del locale; necessita un servizio di prova autorizzato.

## v0.8.24-alpha — Prenotazioni online e riconferma
- [x] Impostazioni Master, testo pubblico e vincoli atomici di data/doppi turni; impostazioni salvate/rilette e attivazione online originale ripristinata.
- [x] Riconferma/disdetta sicure provate e rilette con prenotazione temporanea rimossa; promemoria singolo indipendente dalle email esistenti e pianificazioni predisposte.
- [x] Badge agenda e ritardo comunicato, 322 test superati, pagina pubblica desktop/telefono senza overflow; correzione disponibilità meteo su tipo sala.
- [ ] Invio mattutino reale: richiede pubblicazione delle nuove funzioni e servizio SMTP funzionante; servizio predefinito non collegato, invio non provato. SMTP attuale consente solo testo: link alla pagina con pulsanti, non pulsanti dentro l’email.

## v0.8.26-alpha — Anagrafica, gestione cliente e notifiche
- [x] Anagrafica e contatti centralizzati con override online, sito web e compatibilità precedente; schema verificato.
- [x] Link gestione: richiesta modifica e disdetta salvate/rilette nel browser con prenotazione temporanea rimossa; notifica persistente ed email al locale predisposte.
- [x] Alert a 60 minuti in Agenda/Sala Live con azioni RPC autorizzate; regole temporali coperte da test.
- [x] Riepilogo cronologico con note e canale online, presa atomica per data locale e callback mattutino esistente (entro il minuto dopo le 09:00).
- [x] Impostazioni a due colonne senza contatti duplicati; anagrafica e nuove sezioni verificate con account reale; telefono senza overflow.
- [x] 338 test superati, build OK, versione v0.8.26-alpha.
- [ ] Invio reale delle nuove email e riepilogo: manca l’email destinataria principale/dedicata; riepilogo lasciato spento. Richiede anche pubblicazione delle modifiche. SMTP disponibile solo testo, senza tabella HTML/badge grafici.
- [ ] Verifica visiva del centro notifiche e azioni alert su servizio di prova: avvisi persistiti verificati, ma il pulsante non è stato raggiunto nella seconda navigazione automatizzata; nessuna azione applicata alle prenotazioni reali.

## Nuova richiesta — Notifiche, modifiche e calendario online
- [x] Email al locale sulle conferme opt-in: default false, attivazione e rilettura verificati su ristorante temporaneo.
- [x] Modifiche cliente con slot condivisi: richiesta, rifiuto con motivazione, nuova richiesta e approvazione verificati nel browser; riepilogo aggiornato riletto dal cliente.
- [x] Turni ereditati/override verificati: orario 13:00 personalizzato, ritorno alle 12:00 generali; capienza coerente.
- [x] Eccezioni salvate/rilette: apertura lunedì e chiusura solo pranzo verificate; richiesta diretta al servizio chiuso bloccata.
- [x] 348 test superati, build OK, smartphone senza overflow; versione e changelog v0.8.27-alpha.
- [ ] Invio effettivo email: non eseguito; richiede destinatario di prova autorizzato e servizio email configurato. Nessuna email inviata durante i controlli.

## v0.8.29-alpha — Agenda portrait e promemoria
- [x] Barra azioni senza sovrapposizioni, testata data unica, meteo/coperti affiancati e note comprimibili.
- [x] Segnaposto telefono/email e template promemoria condiviso, anteprima con dati di esempio.
- [x] Preferenza canale locale/prenotazione, invio email autorizzato e WhatsApp precompilato con registro esiti.
- [ ] WhatsApp automatico e ricevute per ristorante: approvati collegamenti distinti gestiti in Lovable dall’amministratore, ma collegamento La BotteGaia rifiutato. Implementazione bloccata finché un collegamento WhatsApp esclusivo del locale non viene completato; nessuna credenziale disponibile, app invariata.
- [x] Verifica autenticata telefono/desktop, calendario, note e dettaglio con prenotazioni reali; 359 test superati.
- [ ] Invio email reale: richiede destinatario di prova autorizzato; nessuna email inviata durante la verifica.

## v0.8.59-alpha — Sala Live e permanenza
- [x] Pressione prolungata e scelta tavoli per zona nella versione completa; verificati nel browser con comitive simulate.
- [x] Sposta/scambia atomico e registrazione di arrivo/uscita Live; provati con tavoli e prenotazioni temporanei poi rimossi.
- [x] Media cliente non vincolante solo su visite Live complete; test di media, campioni mancanti, no-show e mezzanotte.

- [ ] Verifica sul terminale RCH fisico: non disponibile nel sandbox.

## v0.8.61-alpha — No-Show visibili
- [x] Mantenere i ritardi online come No-Show visibili, senza occupare tavoli; funzione aggiornata e verificata.
- [x] Ripristinare Federica Papi nel solo ristorante La BotteGaia; riletta con customer_id e telefono corretti, No-Show e senza cancellazione.
- [x] Lite e Rubrica verificate nel browser con account del richiedente; 413 test superati, compilazione OK.
- [ ] Verifica visiva Agenda/Sala Live completa: la pagina Agenda resta vuota nella sessione automatizzata; regole condivise verificate nei test.

## v0.8.64-alpha — Riorganizzazione eventi privati
- [x] Consentire il comando a turno chiuso con prenotazioni, rispettando l’impostazione del ristorante.
- [x] Spostare il comando sopra l’elenco, fissato durante lo scorrimento su schermi grandi.
- [x] 426 test superati, inclusi quattro casi di disponibilità del comando; compilazione OK.
- [ ] Verifica visiva autenticata: /agenda mostra soltanto l’area notifiche nella sessione automatizzata, quindi posizione e anteprima non verificabili qui; nessuna prenotazione reale modificata.

## v0.8.63-alpha — Prossimo arrivo nelle caselle
- [x] Mostrare sempre il prossimo orario sui tavoli liberi, in Sala Live completa e lite, mantenendo occupazione e azioni attuali.
- [x] Selezione del prossimo cliente verificata: 422 test superati e visualizzazione lite controllata sui tavoli reali senza modifiche ai dati.
- [ ] Verifica visiva Sala Live completa: /agenda resta vuota nella sessione automatizzata, impedendo di aprire la Sala Live; selezione condivisa coperta dai test.

## v0.8.65-alpha — Password dell'invito
- [x] Regola password e barra di robustezza nel modulo di invito; motivo reale dell’errore di registrazione. Verificato nel browser con un invito di prova poi rimosso.

## v0.8.66-alpha — Foglio Situazione Tavoli
- [x] Nuova stampa per sala → tavolo con prenotazioni, fasce libere bianche da compilare a penna, caratteri grandi su due colonne A4. Verificata con i dati reali del 17 dicembre in sola lettura: pranzo e cena su 1 foglio.

## v0.8.67-alpha — Foglio di Sala Gantt
- [x] Stampa Situazione Tavoli sostituita dal Gantt A4 orizzontale: scelta sale, tavoli liberi compattati, riallestimento, scala oraria, unioni in un solo blocco, note in legenda. Verificata in sola lettura con i dati del 18 dicembre: pranzo e cena su 1 foglio, anche con tutti i 31 tavoli.
- [x] Gruppo "Stampe" dentro Strumenti di Servizio (non aperto nel browser: l'agenda resta vuota nella sessione automatizzata).

## v0.8.68-alpha — Gantt Live
- [x] Motore di spostamento separato dall'interfaccia (unioni, lucchetti stretto/doppia conferma, riorganizzazione senza sovrapposizioni) con test.
- [x] Salvataggio atomico degli spostamenti nel database con controllo di sovrapposizione.
- [x] Gantt Live in Sala Live completa (con trascinamento) e leggera (senza), con passaggio alla griglia classica.
- [x] Blocco manuale di una fascia: non richiesto dall'utente, non costruito.
- [x] Verificato nel browser con i dati del 18 dicembre e salvataggi bloccati: Gantt in Lite (pannelli blocco e spazio libero, ritorno alla griglia) e nella completa (trascinamento con proposta di riorganizzazione). Non provato su schermo tattile reale né sul terminale RCH; nessun salvataggio reale eseguito dal Gantt.

## v0.8.69-alpha — Sala Live per qualsiasi giorno
- [x] Eliminare Situazione & Disponibilità, conservando calcoli della stampa e rimandi alle note.
- [x] Navigazione Adesso / giorno / turno nella Sala Live completa e leggera, con eventi reali solo nel servizio corrente.
- [x] Inserimento e modifica rapidi dal Gantt sul giorno scelto; mantenere i salvataggi e la sincronizzazione.
- [x] Verificare test, compilazione e flusso nel browser senza modificare prenotazioni reali.

- [x] Browser: menu senza duplicato, giorno futuro, Adesso, apertura inserimento e modifica in completa e lite, senza salvare dati reali. Salvataggio su giorno/tavolo selezionati verificato nei test simulati, non su prenotazioni operative.

## v0.8.70-alpha — Inserimento rapido Lite
- [x] Completare il pannello prenotazione con ricerca clienti, giorno/turno e selezione tavoli.
- [x] 468 test superati, compilazione OK; browser desktop e telefono: ricerca e selezione multipla, apertura da Arrivi/Sala Live. Nessuna prenotazione reale modificata; terminale RCH fisico non disponibile. Versione v0.8.70-alpha.

## v0.8.71-alpha — Modulo Lite compatto
- [x] Compattare i campi e rendere richiudibile la scelta dei tavoli, con filtro sala e occupati opzionali.
- [x] Escludere sale chiuse senza nascondere tavoli già selezionati; 473 test superati, compilazione OK e browser verificato su desktop, schermo 800×600 e telefono senza salvataggi reali. Il terminale RCH fisico resta da provare sul posto.

## v0.8.72-alpha — Backup a sezioni
- [x] Finestra a spunte nel pannello Admin con tutte le sezioni del ristorante e conteggi; segreti esclusi; backup parziale non ripristinabile.
- [x] Ripristino delle nuove sezioni: fatto nella v0.8.73-alpha per regole e impostazioni del locale.

## v0.8.73-alpha — Ripristino completo
- [x] Esportazione dei tavoli corretta (prima finiva nel file solo un numero per tavolo) e file vecchi rifiutati con messaggio chiaro.
- [x] Ripristino di tutti i campi di tavoli e prenotazioni, regole di assegnazione e impostazioni del locale; provato su una copia temporanea della BotteGaia poi annullata.
- [ ] Ripristino di email, WhatsApp, staff e storici: non richiesto; restano quelli del ristorante di destinazione.
