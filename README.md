# Prova tatuaggio

Mostra un tatuaggio sulla foto di un cliente seguendo volume e centimetri reali della pelle.
Gira tutto nel browser: nessun server, la foto non lascia il dispositivo.

    pip install onnx && sh tools/fetch_ai.sh   # una volta: prepara la rete in vendor/ (circa 42 MB, non nel repo)
    npm start     # poi apri http://localhost:8080
    npm test      # precisione della geometria

## Metterlo online
    sh tools/pubblica.sh   # ricostruisce il sito e lo carica sul ramo gh-pages: https://friglin.github.io/tatoo/

Sito statico, senza server, installabile come programma su Windows, Mac, iPad e telefoni. `tools/site/` contiene icone, manifest, `sw.js` (copia locale dei file dell'app per l'uso senza internet; i 45 MB della rete si riscaricano solo se cambiano) e `_headers`, che limita i collegamenti a questo sito e a Google Gemini (GitHub Pages lo ignora: la stessa regola finisce anche in un `meta` della pagina). `js/install.js` gestisce installazione e aggiornamenti: una versione nuova entra quando l'utente preme Aggiorna o riapre l'app. Il font Inter è in `fonts/` (licenza OFL). Ogni sito ha il proprio archivio: i progetti si spostano con backup e importazione.

## Come funziona
1. **Una rete sola** (`js/body-ai.js`, in un worker con ONNX Runtime): Depth Anything V2 Small legge la foto e il nostro modulo del corpo (`models/`) traduce quello che vede in pelle, zone, lato destro/sinistro, inclinazione della superficie, altezza e centimetri. Addestrato su corpi 3D adulti sintetici.
2. **Analisi** (`js/scan.js`, `js/body.js`, senza interfaccia): `fuse` aggancia la pelle ai bordi veri e al colore del cliente; `kindsOf` decide le zone e toglie le macchie; `volumeOf` cerca la superficie che rispetta le inclinazioni; `splitParts` separa le parti sovrapposte. Senza `vendor/` restano il colore e il volume dal contorno.
3. **Avvolgimento**: mappa esponenziale discreta, misura le distanze camminando sulla superficie. I test verificano un errore < 2% su un cilindro.
4. **Inchiostro** (`js/render.js`, WebGL2): il pigmento sta sotto l'epidermide, quindi luci, pori e riflessi della foto restano sopra. Fresco, guarito, 5 e 15 anni sono resi a occhio, non calibrati su casi reali.
5. **Disegni** (`js/designs.js`): toglie lo sfondo bianco dalle scansioni.

## Sezioni
- **Prova** (`js/app.js`): lo stencil sulla foto.
- **Studio stencil** (`js/studio.js`): foglio a livelli, matita e gomma con simmetria, da immagine a stencil, scritte. L'AI crea, modifica o unisce disegni in SVG con la funzione `sample` di claude.ai; per i disegni realistici l'app prepara la richiesta da incollare nell'app Gemini.
  Dal sito dell'app il motore è Gemini (`js/gemini.js`), chiamato dal browser con la chiave personale di chi lo usa: la chiave sta in `localStorage`, viaggia solo nell'intestazione verso Google e non è mai nel codice. Su claude.ai le pagine non possono contattare Google, quindi lì resta il copia e incolla. Le immagini si pagano (listino in `MODELS`), l'accesso con l'abbonamento Gemini non è consentito da Google alle app esterne.
  Il foglio ha una misura in centimetri: righello, spessore della matita, stampa e prova sulla pelle la seguono. Strumenti: matita stabilizzata, gomma, linea, cerchio, secchiello (nero o puntini), ritaglio. "Controlla il tratto" (`js/line.js`) segna linee e spazi sotto il minimo e sa ispessire, ingrandire o trasformare i grigi in puntini. I minimi, 0,3 e 0,8 mm, sono valori prudenti modificabili: non esiste una norma.
- **Cover-up** (`js/cover.js`, calcoli in `js/ink.js`, PDF in `js/report.js`), in tre passi. *Vecchio tatuaggio*: ricostruisce la pelle nuda, misura l'inchiostro (area, carico, colore rispetto alla pelle di quella foto), dice quanto è difficile e quanto grande serve il disegno; se i tatuaggi sono più di uno si spuntano quelli da coprire. *Disegno che lo copre*: prova tutti i disegni e li ordina, cerca la posizione, rinforza a puntini i punti scoperti, apre lo studio con il vecchio in trasparenza a misura. *Stampa e report*.
- **Stampa a misura** (`js/print.js`): PDF A4 con il disegno grande come sulla pelle (stiramenti, specchio e tagli compresi), riga di controllo da 5 cm, correzione della stampante, vecchio tatuaggio in grigio per allineare. Con "Misura col metro" i centimetri sono quelli veri: si misura lungo la superficie, non in linea d'aria.

## Progetti (`js/projects.js`, `js/store.js`)
Ogni progetto ha cliente, note, stato, appuntamento, zone (automatiche o scelte), foto originale, stencil, composizione e versioni. Si salva da solo.
- Archivio: IndexedDB nel browser. `projects` contiene le schede leggere, `blobs` foto, stencil e risultato della scansione, così riaprire non rifà il riconoscimento.
- File di progetto e backup sono JSON. L'importazione controlla i campi e non sovrascrive mai: se il progetto esiste ed è diverso crea una copia.
- `js/menu.js` è la barra dei menu, `js/info.js` contiene i testi dei pulsanti "i".

## Limiti
- L'archivio sta in un solo browser, senza password né sincronizzazione: cancellare i dati del sito cancella i progetti. Serve il backup.
- Sul primo piano di un arto senza riferimenti (niente mano, gomito, ginocchio) le zone possono confondersi: si correggono dall'elenco o col pennello.
- Il viso di un tatuaggio realistico puo' essere letto come viso.
- Cover-up: carico e copertura sono stime da una foto, non verificate su cover-up reali. Lo schiarimento laser è una simulazione e non dice quante sedute servono.
- Destra e sinistra valgono per foto non specchiate.
- Il volume è **stimato** da una sola foto, anche con l'AI. Non è stato verificato su schiene reali.
- La scala è indicativa finché non si misura un tratto reale.
- Sfondi color pelle possono confondere il riconoscimento: si corregge con Correggi zona di pelle.

`samples/home.jpg` è lo stesso braccio con la rosa, esportato dall'app. `samples/braccio.jpg` è sintetico, generato da `tools/make_sample.py` (numpy, Pillow).
