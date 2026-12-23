# Prova tatuaggio

Mostra un tatuaggio sulla foto di un cliente seguendo volume e centimetri reali della pelle.
Gira tutto nel browser: nessun server, la foto non lascia il dispositivo.

    sh tools/fetch_ai.sh   # una volta: scarica le reti AI in vendor/ (circa 70 MB, non nel repo)
    npm start     # poi apri http://localhost:8080
    npm test      # precisione della geometria

## Come funziona
1. **Pelle** (`js/skin-ai.js`, `fuse` in `js/geometry.js`): una rete neurale Google MediaPipe separa pelle, capelli, vestiti e sfondo; il colore del cliente corregge le zone dubbie. Senza `vendor/` si usa solo il colore. Ritocchi con bacchetta magica e pennello.
2. **Volume**: dal profilo ricava la superficie (un arto diventa un cilindro), più il rilievo dei muscoli letto dalle ombre.
   **Depth Anything V2 Small** (`js/depth-ai.js`, in un worker) aggiunge la forma vista dalla foto e separa le parti sovrapposte (`splitParts`). La scala viene sempre dal contorno (`shapeFromDepth`), perché la rete non dà misure.
   Con schiena, petto, addome e fianco le braccia nella stessa foto sono riconosciute dalla larghezza (`thickness`, `trunkness`) e restano tonde.
   Il peso dell'AI dipende dalla parte del corpo: sul braccio sintetico, di cui si conosce la forma, il solo contorno sbaglia lo 0,6–1,6% e l'AI al 75% l'1,3–2,5%.
3. **Avvolgimento**: mappa esponenziale discreta, misura le distanze camminando sulla superficie. I test verificano un errore < 2% su un cilindro.
4. **Inchiostro** (`js/render.js`, WebGL2): il pigmento sta sotto l'epidermide, quindi luci, pori e riflessi della foto restano sopra. Fresco, guarito, 5 e 15 anni sono resi a occhio, non calibrati su casi reali.
5. **Disegni** (`js/designs.js`): toglie lo sfondo bianco dalle scansioni.

## Limiti
- Il volume è **stimato** da una sola foto, anche con l'AI. Non è stato verificato su schiene reali.
- La scala è indicativa finché non si misura un tratto reale.
- Sfondi color pelle possono confondere il riconoscimento: si corregge con Correggi zona di pelle.

`samples/braccio.jpg` è sintetico, generato da `tools/make_sample.py` (numpy, Pillow).
