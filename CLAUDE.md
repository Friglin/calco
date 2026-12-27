# Contesto per Claude

Rispondi in italiano. "Calco" è un'app per studi di tatuaggi: foto del cliente, disegno appoggiato sulla pelle
seguendo volume e centimetri reali, cover-up, studio stencil, stampa a misura. Come funziona è nel `README.md`.

## Dove vive
- **Artefatto** (privato, dell'utente): https://claude.ai/artifact/3PtQgsnKRTLZZQMwgVz81E
  Slug `13645262-7ef0-4ed2-a64d-177416a35a91`, capacità `downloads` e `sample` con immagini. Si aggiorna mandando solo i file cambiati
  (stessi percorsi del repo: `index.html`, `css/`, `js/`, `fonts/`, `samples/home.jpg`, `samples/braccio.jpg`, e da `vendor/` solo
  `body-model.wasm` e i tre file `ort*`).
- **Sito** su GitHub Pages: https://friglin.github.io/tatoo/ (ramo `gh-pages`, si aggiorna con `sh tools/pubblica.sh`). È quello con Gemini
  collegato direttamente. Artefatto e sito hanno archivi separati. Niente zip.
- Il progetto è nato dentro il repo `trade`, nella cartella `tattoo-studio/`: qui c'è la stessa cronologia.

## Regole
- Nome e design: Calco, prima il computer e poi il telefono. L'identificativo interno `prova-tatuaggio` (archivio, backup, manifest) resta com'è: cambiarlo farebbe perdere i progetti salvati.
- Una funzione non si toglie per semplificare: si sposta dove si trova meglio.
- `vendor/` non è nel repo: si ricrea con `pip install onnx && sh tools/fetch_ai.sh`. Il modulo del corpo addestrato è `models/body-head.onnx`.
- Mai mettere nel repo o nell'app foto di clienti, screenshot dell'utente o foto usate per le prove.
- Mai chiavi nel codice o in chat: la chiave di Gemini si inserisce nell'app.
- Le correzioni alla rilevazione si misurano su foto diverse, non solo su quella che ha mostrato l'errore.
- Negli artefatti non esistono `alert`, `confirm`, `print` e chiamate ad altri siti: lì Gemini si usa con copia e incolla.
- Prima di aggiornare: `npm test` e una prova nel browser, su schermo grande e da telefono.
