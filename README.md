# Calco

Il software per studi di tatuaggi: mostra un tatuaggio sulla foto di un cliente seguendo volume e centimetri reali della pelle.
Gira tutto nel browser: nessun server, la foto non lascia il dispositivo.

    pip install onnx && sh tools/fetch_ai.sh   # una volta: prepara la rete in vendor/ (circa 57 MB, non nel repo)
    npm start     # poi apri http://localhost:8080
    npm test      # precisione della geometria

## Metterlo online
    sh tools/pubblica.sh   # ricostruisce il sito e lo carica sul ramo gh-pages: https://friglin.github.io/calco/

Sito statico, senza server, installabile come programma su Windows, Mac, iPad e telefoni. `tools/site/` contiene icone, manifest, `sw.js` (copia locale dei file dell'app per l'uso senza internet, e pagina isolata così la rete usa più processori; i 57 MB della rete si riscaricano solo se cambiano) e `_headers`, che limita i collegamenti a questo sito e a Google Gemini (GitHub Pages lo ignora: la stessa regola finisce anche in un `meta` della pagina). `js/install.js` gestisce installazione e aggiornamenti: una versione nuova entra quando l'utente preme Aggiorna o riapre l'app. Il font Inter è in `fonts/` (licenza OFL). Ogni sito ha il proprio archivio: i progetti si spostano con backup e importazione.

## Come funziona
1. **Una rete sola** (`js/body-ai.js`, in un worker con ONNX Runtime): Depth Anything V2 Small legge la foto e il nostro modulo del corpo (`models/`) traduce quello che vede in pelle, zone, lato destro/sinistro, inclinazione della superficie, altezza e centimetri. Addestrato su corpi 3D adulti sintetici.
   Dopo la foto intera la rete riguarda il corpo da vicino (`looks`, `graftSeg` in `js/body.js`): una passata in piu', fino a quattro se la persona e' lontana. Da lontano mani davanti al petto, avambracci, spalle e collo si perdono.
   Una seconda rete piccola trova lo scheletro (MoveNet Thunder, Apache 2.0; `js/pose.js`): dove spalle, gomiti e polsi sono sicuri decide lei braccio, avambraccio, mano e collo, anche davanti al petto. Se manca o non e' sicura, resta la lettura delle zone.
2. **Analisi** (`js/scan.js`, `js/body.js`, senza interfaccia): `fuse` aggancia la pelle ai bordi veri e al colore del cliente; `kindsOf` decide le zone e toglie le macchie; `volumeOf` cerca la superficie che rispetta le inclinazioni; `splitParts` separa le parti sovrapposte. Senza `vendor/` restano il colore e il volume dal contorno.
3. **Avvolgimento**: mappa esponenziale discreta, misura le distanze camminando sulla superficie. I test verificano un errore < 2% su un cilindro.
4. **Inchiostro** (`js/render.js`, WebGL2): il pigmento sta sotto l'epidermide, quindi luci, pori e riflessi della foto restano sopra. Fresco, guarito, 5 e 15 anni sono resi a occhio, non calibrati su casi reali.
5. **Disegni** (`js/designs.js`): toglie lo sfondo bianco dalle scansioni.

## Sezioni
- **Home**: si trascina una foto e si prova subito, senza creare un progetto. La prova si salva da sola (`trial`) e con "Salva" diventa un progetto. Sotto, gli ultimi lavori.
- **Prova** (`js/app.js`): la foto riempie la finestra. A sinistra, sempre in vista, Pelle, Zone, Tatuaggi, Nei e Misure: ognuno apre il suo pannello e mostra sulla foto quello di cui parla. A destra i disegni; accanto alla foto la scheda del tatuaggio (misura, Stencil/Fresco/Guarito, intensità, la zona del corpo, che apre una barra di icone a parte: `js/figure.js`, altre regolazioni). Il menu "···" ha solo esportazione e gestione del progetto. I conti lunghi girano in un worker (`js/calc.js`, operazioni in `js/calc-ops.js`).
- **Nei** (`js/nei.js`, conti in `js/moles.js`), nella Prova: li cerca da solo appena finita la lettura della foto (forma, colore e pelle attorno, nessuna rete); a mano si macchiano di rosso col pennello o si cerchiano col lazo e il bordo lo trova `define`, uguale per i due strumenti: ogni macchia si confronta con la pelle vicina, non con tutto il ritaglio. Il segno a mano vale sempre: se non si distingue niente resta la zona disegnata (`outline`), e la ricerca non lo tocca. Se un disegno ci passa sopra, o a meno di 2 mm, avvisa: il cerchio giallo resta acceso finché si trascina il disegno e si dissolve dopo il rilascio, "Mostra dove" lo riaccende. Si salvano con la scansione. Ricerca da sola su 58 foto mai viste: 28 segnati, circa 19 giusti a occhio, circa 7 evidenti persi. Dice dove sono, mai se sono sani.
- **Stencil** (`js/chat.js`): una chat. Si scrive in basso, si allegano fino a 8 immagini di riferimento, le conversazioni restano a sinistra; sul telefono la loro finestra si apre scorrendo verso destra (`js/drawer.js`) e contiene "Disegna a mano". Dopo la risposta l'AI dà alla chat un titolo che la riassume (`js/titles.js`); un nome scelto a mano non si tocca. Ogni disegno si prova sulla pelle, si ritocca, si stampa a misura, si scarica; il messaggio successivo modifica l'ultimo disegno. All'AI si dice solo che si parla di stencil su sfondo bianco: stile e formato sono preferenze facoltative, spente di partenza (`wording`). Ogni ritocco salvato è una versione, con i suoi livelli, fra i quadratini sotto il disegno: un clic la mette al posto dell'originale (`version`, `addVersion`).
  Dal sito risponde Gemini (`js/gemini.js`), chiamato dal browser con la chiave personale di chi lo usa: la chiave sta in `localStorage`, viaggia solo nell'intestazione verso Google e non è mai nel codice. Le immagini precedenti ripartono come allegati nuovi, perché Google pretende la firma sulle proprie; della conversazione viaggiano solo le parole. Su claude.ai le pagine non possono contattare Google: lì risponde Claude con disegni SVG (`sample`).
- **Editor** (si apre con "Ritocca", "Disegna a mano" o dal cover-up), a tutto schermo e con strumenti, menu e scorciatoie come nei programmi di fotoritocco. `js/editor.js` vista, strumenti e comandi; `js/panels.js` interfaccia; `js/keys.js` scorciatoie personalizzate; `js/psd.js` legge e scrive i file di Photoshop (solo byte) e `js/psdoc.js` li porta nel documento e ritorno; `js/filters.js` filtri modificabili dopo, in una lista sotto il livello; `js/symmetry.js` asse della simmetria; `js/export.js` Esporta come (peso e misura vera nel file); `js/spaces.js` spazi di lavoro; `js/dock.js` pannelli a schede che si staccano in finestre, si riattaccano, si scambiano di posto e si ridimensionano da ogni bordo (agganciati: dal separatore); `js/icons.js` icone (Lucide e Tabler, licenze in `js/ICONE.txt`); `js/document.js` livelli, maschere, metodi di fusione, cronologia e salvataggio; `js/blend.js` «Fondi se» e maschere sfumate; `js/pixels.js` regolazioni, filtri e selezioni; `js/brush.js` pennelli, testo e forme; `js/bezier.js` penna e trasformazioni; `js/warp.js` alterazione a griglia; `js/liquid.js` Fluidifica: pennelli che spingono i pixel con una griglia di spostamenti; `js/puppet.js` Marionetta: una rete di triangoli segue la sagoma del disegno e si piega con le puntine, che restano modificabili; `js/snap.js` aggancio e guide intelligenti; `js/layers.js` gruppi e più livelli insieme; `js/fx.js` effetti di livello; `js/gestures.js` gesti veloci (numeri per l'opacità, un livello da solo, punta trascinata); `js/stencil.js` da immagine a stencil. `js/studio.js` lo collega a chat, stencil salvati, cover-up, misura vera. Il bianco del foglio è carta: non finisce nel disegno.
- **Cover-up** (`js/cover.js`, calcoli in `js/ink.js`, PDF in `js/report.js`), dentro la stessa schermata della Prova: se la foto ha già un tatuaggio lo propone, il pannello si apre a destra e sotto ogni disegno c'è quanto nasconde. *Vecchio tatuaggio*: ricostruisce la pelle nuda, misura l'inchiostro (area, carico, colore rispetto alla pelle di quella foto), dice quanto è difficile e quanto grande serve il disegno; se i tatuaggi sono più di uno si spuntano quelli da coprire. *Disegno che lo copre*: prova tutti i disegni e li ordina, cerca la posizione, rinforza a puntini i punti scoperti, apre lo studio con il vecchio in trasparenza a misura. *Stampa e report*.
- **Stampa a misura** (finestra in `js/printer.js`, conti e fogli in `js/print.js`): carta, orientamento, margini, copie affiancate, scala, posizione trascinando l'anteprima, segni di taglio e di centro, scelta dei fogli. «Stampa» apre il pannello del dispositivo con le stampanti vicine (su iPhone e iPad passa dal menu Condividi); un sito non può elencarle da solo. In alternativa un PDF. Di partenza il disegno grande come sulla pelle (stiramenti, specchio e tagli compresi), riga di controllo da 5 cm, correzione della stampante, vecchio tatuaggio in grigio per allineare. Con "Misura col metro" i centimetri sono quelli veri: si misura lungo la superficie, non in linea d'aria.

I nomi delle zone sulla foto li dispone `js/tags.js`: ognuno sul suo punto, spostato solo quanto basta per non coprirne un altro, mai sotto un pannello aperto. Sul telefono la foto si stringe sopra il pannello e torna grande quando si chiude o si prende uno strumento.

## Aspetto e impostazioni
`css/style.css` ha le variabili di colore in cima: superfici scure, pannelli di vetro, bianco per l'azione principale e la scelta attiva, viola solo per interruttori e stencil. `js/motion.js` tiene le animazioni (scheda che diventa foto, foglio da stencil che si posa e si stacca, selettori che scivolano) e si regola in Impostazioni (`js/settings.js`): complete, ridotte o spente, vetro, testo grande. Senza scelta vale quella del dispositivo.

## Progetti (`js/projects.js`, `js/store.js`)
Ogni progetto ha cliente, note, stato, appuntamento, zone (automatiche o scelte), foto originale, stencil, composizione e versioni. Si salva da solo.
- Archivio: IndexedDB nel browser. `projects` contiene le schede leggere, `blobs` foto, stencil, chat e risultato della scansione, così riaprire non rifà il riconoscimento.
- File di progetto e backup sono JSON. L'importazione controlla i campi e non sovrascrive mai: se il progetto esiste ed è diverso crea una copia.
- `js/menu.js` è il menu "···" con tutti i comandi, `js/info.js` contiene i testi dei pulsanti "i".
- `js/select.js` disegna la lista dei menu a tendina di tutta l'app: il `<select>` vero resta sotto e tiene il valore.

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
