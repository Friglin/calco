# Prova tatuaggio

Mostra un tatuaggio sulla foto di un cliente seguendo volume e centimetri reali della pelle.
Gira tutto nel browser: nessun server, la foto non lascia il dispositivo.

    sh tools/fetch_ai.sh   # una volta: scarica le reti AI in vendor/ (circa 85 MB, non nel repo; serve python3)
    npm start     # poi apri http://localhost:8080
    npm test      # precisione della geometria

## Come funziona
1. **Pelle** (`js/skin-ai.js`, `fuse` in `js/geometry.js`): una rete neurale Google MediaPipe separa pelle, capelli, vestiti e sfondo; il colore del cliente corregge le zone dubbie. Senza `vendor/` si usa solo il colore. Ritocchi con bacchetta magica e pennello.
2. **Volume**: dal profilo ricava la superficie (un arto diventa un cilindro), più il rilievo dei muscoli letto dalle ombre.
   **Depth Anything V2 Small** (`js/depth-ai.js`, in un worker) aggiunge la forma vista dalla foto e separa le parti sovrapposte (`splitParts`). La rete non dà misure: la scala si ricava dalle sezioni viste da profilo a profilo (`depthScale`) o, se mancano, dalle pendenze del contorno (`shapeFromDepth`).
   **Parti del corpo** (`js/parts-ai.js`, BodyPix MobileNetV1 di Google in un worker): `bodyParts` unisce il voto della rete alla forma, ripulisce le macchie e deduce spalle e collo. Ogni zona ha la sua curvatura e il suo peso dell'AI; la più grande dà la scala. Si corregge dall'elenco o col pennello.
   `softenDetail` limita i solchi, perché le ombre della spina farebbero sembrare la schiena spaccata.
   Il peso dell'AI dipende dalla parte del corpo: sul braccio sintetico, di cui si conosce la forma, il solo contorno sbaglia lo 0,6–1,6% e l'AI al 75% l'1,3–2,5%.
3. **Avvolgimento**: mappa esponenziale discreta, misura le distanze camminando sulla superficie. I test verificano un errore < 2% su un cilindro.
4. **Inchiostro** (`js/render.js`, WebGL2): il pigmento sta sotto l'epidermide, quindi luci, pori e riflessi della foto restano sopra. Fresco, guarito, 5 e 15 anni sono resi a occhio, non calibrati su casi reali.
5. **Disegni** (`js/designs.js`): toglie lo sfondo bianco dalle scansioni.

## Progetti (`js/projects.js`, `js/store.js`)
Ogni progetto ha cliente, note, stato, appuntamento, zone (automatiche o scelte), foto originale, stencil, composizione e versioni. Si salva da solo.
- Archivio: IndexedDB nel browser. `projects` contiene le schede leggere, `blobs` foto, stencil e risultato della scansione, così riaprire non rifà il riconoscimento.
- File di progetto e backup sono JSON. L'importazione controlla i campi e non sovrascrive mai: se il progetto esiste ed è diverso crea una copia.
- `js/menu.js` è la barra dei menu, `js/info.js` contiene i testi dei pulsanti "i".

## Pelle coperta e proporzioni
- `covered`: dove la pelle finisce sotto elastico, manica o maglia il volume prosegue dritto. Il profilo vero si riconosce dal salto indietro nella profondità.
- `bodyWidth`: la scala usa le corde da profilo a profilo, quindi non si riduce quando i vestiti coprono una parte. Un busto senza collo, spalle o braccia attaccate vale come addome o zona lombare, circa 30 cm.
- `faceNeck`: con il viso in vista, il viso arriva alla mandibola (orecchie comprese), il collo va da lì a dove il profilo si allarga e ai lati ci sono le spalle. Un collo visto intero (11,5 cm) dà la scala al posto di petto o viso.
- `trimEdge`: toglie dal bordo i pezzetti grigi, bianchi o neri che continuano uguali fuori dalla sagoma (sfondo, vestiti).
- Mani e braccia davanti al busto si separano con i salti di profondità (`parts` in `bodyParts`), perché il colore è lo stesso.
- `aiSkinFine` ripassa la foto a riquadri per trovare le mani piccole.

## Limiti
- L'archivio sta in un solo browser, senza password né sincronizzazione: cancellare i dati del sito cancella i progetti. Serve il backup.
- La rete delle parti non distingue schiena e petto: senza un viso nella foto si suppone la schiena. Sui primi piani di un arto spesso sbaglia, e l'app avvisa.
- Destra e sinistra valgono per foto non specchiate.
- Il volume è **stimato** da una sola foto, anche con l'AI. Non è stato verificato su schiene reali.
- La scala è indicativa finché non si misura un tratto reale.
- Sfondi color pelle possono confondere il riconoscimento: si corregge con Correggi zona di pelle.

`samples/home.jpg` è lo stesso braccio con la rosa, esportato dall'app. `samples/braccio.jpg` è sintetico, generato da `tools/make_sample.py` (numpy, Pillow).
