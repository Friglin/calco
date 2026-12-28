# Contesto per Claude

Rispondi in italiano. "Calco" è un'app per studi di tatuaggi: foto del cliente, disegno appoggiato sulla pelle
seguendo volume e centimetri reali, cover-up, studio stencil, stampa a misura. Come funziona è nel `README.md`.

## Dove vive
- **Artefatto** (privato, dell'utente): https://claude.ai/artifact/3PtQgsnKRTLZZQMwgVz81E
  Slug `13645262-7ef0-4ed2-a64d-177416a35a91`, capacità `downloads` e `sample` con immagini. Si aggiorna mandando solo i file cambiati
  (stessi percorsi del repo: `index.html`, `css/`, `js/`, `fonts/`, `samples/home.jpg`, `samples/braccio.jpg`, e da `vendor/` solo
  `body-model.wasm` e i tre file `ort*`).
- **Sito** su GitHub Pages: https://friglin.github.io/calco/ (ramo `gh-pages`, si aggiorna con `sh tools/pubblica.sh`). È quello con Gemini
  collegato direttamente. Artefatto e sito hanno archivi separati. Niente zip. Il repo si chiamava `tatoo` fino al 28 dicembre 2026: il vecchio indirizzo del sito non risponde più. Cambiare ancora nome al repo cambia di nuovo l'indirizzo.

## Regole
- Questo repo è solo di Calco: niente altri progetti, neanche in rami separati.
- Nome e design: Calco, prima il computer e poi il telefono. L'identificativo interno `prova-tatuaggio` (archivio, backup, manifest) resta com'è: cambiarlo farebbe perdere i progetti salvati.
- Una funzione non si toglie per semplificare: si sposta dove si trova meglio.
- `vendor/` non è nel repo: si ricrea con `pip install onnx && sh tools/fetch_ai.sh`. Il modulo del corpo addestrato è `models/body-head.onnx`.
- Mai mettere nel repo o nell'app foto di clienti, screenshot dell'utente o foto usate per le prove.
- Mai chiavi nel codice o in chat: la chiave di Gemini si inserisce nell'app.
- Le correzioni alla rilevazione si misurano su foto diverse, non solo su quella che ha mostrato l'errore.
- Negli artefatti non esistono `alert`, `confirm`, `print` e chiamate ad altri siti: lì Gemini si usa con copia e incolla.
- Si lavora direttamente su `main`, senza pull request. Poi si aggiornano sito e artefatto insieme.
- Prima di aggiornare: `npm test` e una prova nel browser, su schermo grande e da telefono.

## A che punto è (28 dicembre 2026)
Online e funzionanti: home, prova sulla foto con volume e centimetri, zone, cover-up con report, studio stencil con editor, stampa a misura, vista 3D.
- `v: 15` in `js/app.js` (due punti) è la versione delle scansioni salvate: si alza ogni volta che cambia la rete o la lettura, così i progetti vecchi si rileggono.
- La rete del corpo in uso si chiama `mn` nei materiali di addestramento (media di `ma`:1 e `m27`:2).

### Come va l'AI
Percentuale di pelle con la zona giusta, su foto che la rete non ha mai visto. "Prima" è la rete del mattino del 28 dicembre.
| Prova | Prima | Ora |
|---|---|---|
| Foto da studio tenute da parte (28) | 68,3 | 78,1 |
| Open Images, foto `prova` (132) | 76,3 | 78,1 |

Sulle 28 da studio, le zone che si muovono di più: coscia 37 → 66, fianco 29 → 50, braccio 64 → 82; peggiora il polpaccio, 87 → 76. Sono poche foto per zona (8-15): numeri indicativi. Le stesse 28 sono servite a scegliere fra tre varianti, quindi il 78,1 può essere un po' ottimista.
- **L'esame finale è bruciato.** Le 117 foto `esame` con zone segnate valevano per la rete precedente (66,9 → 77,1). Poi sono entrate nell'addestramento di quella attuale: il "77,1 → 80,7" riportato nella vecchia chat non è una misura valida. Prima del prossimo addestramento serve un esame nuovo, con foto mai usate.
- Punti deboli: collo (29), fianco (50), avambraccio (52), mano (60), spalla (63), primi piani senza mano, gomito o ginocchio. Davanti e dietro scambiati in 1 foto dell'utente su 38.
- Falsi tatuaggi: se nella foto nessuna macchia convince (`FIRM`, `DENSE` in `js/ink.js`) l'app chiede invece di affermare. Foto senza tatuaggi affermate per errore: 14 → 0 su quelle di prova, usate per scegliere le soglie, e 13 → 6 sulle altre. Tatuaggi veri che ora chiedono conferma: 7 su 106 e 6 su 107; nessuno sparisce. Restano unghie smaltate, piedi sporchi, insetti, pieghe d'ombra.

### Prossimi passi
1. AI: prima un esame nuovo, poi fianchi, collo e primi piani, senza perdere il polpaccio. Servono foto nuove segnate a mano.
2. Falsi tatuaggi: unghie, oggetti, bordi del corpo in ombra.
3. Prima di vendere: pagina dei crediti delle foto di addestramento, consenso scritto di chi compare nelle foto dello studio, verifica del volume e dei cover-up su casi reali.

## Addestrare di nuovo la rete
Reti, script, segni a mano ed etichette non sono qui (il repo è pubblico): l'utente ha i file `calco-ai.zip` (con `LEGGIMI.md`), `calco-etichette.zip` e `calco-foto-1…5.zip`. Vanno allegati alla chat prima di un nuovo addestramento.
- Solo strumenti con licenza Apache 2.0 o simile e foto CC BY, CC0, di pubblico dominio o dello studio con consenso; solo persone chiaramente adulte. Niente Kaggle, niente etichette fatte da Gemini.
- `tools/esame/foto.json`: le foto `prova` servono a scegliere e non vanno mai usate per addestrare; quelle `esame` sono bruciate (vedi sopra). Prima di ogni misura si controlla che le foto non siano fra quelle di addestramento. Una rete nuova si pubblica solo se migliora l'esame senza peggiorare pelle e tatuaggi.
- I numeri di riferimento vanno rifatti con lo stesso codice dell'app, non con conti a parte.
