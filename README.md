# Prova tatuaggio

Mostra un tatuaggio sulla foto di un cliente seguendo volume e centimetri reali della pelle.
Gira tutto nel browser: nessun server, la foto non lascia il dispositivo.

    npm start     # poi apri http://localhost:8080
    npm test      # precisione della geometria

## Come funziona
1. **Pelle** (`js/geometry.js`): impara il colore della pelle dal punto toccato e isola la zona.
2. **Volume**: dal profilo ricava la superficie (un arto diventa un cilindro), più il rilievo dei muscoli letto dalle ombre.
3. **Avvolgimento**: mappa esponenziale discreta, misura le distanze camminando sulla superficie. I test verificano un errore < 2% su un cilindro.
4. **Inchiostro** (`js/render.js`, WebGL2): il pigmento sta sotto l'epidermide, quindi luci, pori e riflessi della foto restano sopra. Fresco, guarito, 5 e 15 anni sono resi a occhio, non calibrati su casi reali.
5. **Disegni** (`js/designs.js`): toglie lo sfondo bianco dalle scansioni.

## Limiti
- Il volume è **stimato** da una sola foto. Pose complesse (braccio piegato, dita, torsioni) sono approssimate.
- La scala è indicativa finché non si misura un tratto reale.
- Sfondi color pelle possono confondere il riconoscimento: si corregge con Aggiungi / Togli.

`samples/braccio.jpg` è sintetico, generato da `tools/make_sample.py` (numpy, Pillow).
