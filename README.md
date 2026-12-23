# Prova tatuaggio

Mostra un tatuaggio sulla foto di un cliente seguendo volume e centimetri reali della pelle.
Gira tutto nel browser: nessun server, la foto non lascia il dispositivo.

    sh tools/fetch_ai.sh   # una volta: scarica l'AI per la pelle in vendor/ (30 MB, non nel repo)
    npm start     # poi apri http://localhost:8080
    npm test      # precisione della geometria

## Come funziona
1. **Pelle** (`js/skin-ai.js`, `fuse` in `js/geometry.js`): una rete neurale Google MediaPipe separa pelle, capelli, vestiti e sfondo; il colore del cliente corregge le zone dubbie. Senza `vendor/` si usa solo il colore. Ritocchi con bacchetta magica e pennello.
2. **Volume** (geometria, non AI): dal profilo ricava la superficie (un arto diventa un cilindro), più il rilievo dei muscoli letto dalle ombre.
3. **Avvolgimento**: mappa esponenziale discreta, misura le distanze camminando sulla superficie. I test verificano un errore < 2% su un cilindro.
4. **Inchiostro** (`js/render.js`, WebGL2): il pigmento sta sotto l'epidermide, quindi luci, pori e riflessi della foto restano sopra. Fresco, guarito, 5 e 15 anni sono resi a occhio, non calibrati su casi reali.
5. **Disegni** (`js/designs.js`): toglie lo sfondo bianco dalle scansioni.

## Limiti
- Il volume è **stimato** da una sola foto. Pose complesse (braccio piegato, dita, torsioni) sono approssimate.
- La scala è indicativa finché non si misura un tratto reale.
- Sfondi color pelle possono confondere il riconoscimento: si corregge con Correggi zona di pelle.

`samples/braccio.jpg` è sintetico, generato da `tools/make_sample.py` (numpy, Pillow).
