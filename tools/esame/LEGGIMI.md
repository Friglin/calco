# Esame dell'AI

## Esame nuovo: `nuovo.json`
58 foto di Open Images (CC BY, autore e pagina nel file), scelte il 28 dicembre 2026 fra quelle con pelle scoperta, 44 dal gruppo `train` e 14 da `test` e `validation`. I codici sono stati confrontati con l'elenco di tutte le foto gia' scaricate o usate per l'app: nessuna in comune, ne' con `foto.json`. Le foto con tatuaggi sono poche. **Servono solo a misurare: non si usano per addestrare, ne' per scegliere fra due reti ritoccando finche' il numero sale.** Le etichette sono messe a occhio da Claude.

Su ogni foto c'e' una griglia di 6 x 6 punti, con un inizio a caso (`griglia`), decisa e segnata prima di guardare le risposte della rete. `segni` ha 36 voci, riga per riga: `.` non e' pelle, `?` non si capisce o e' sul bordo (non conta), altrimenti la zona. Due lettere = punto di confine, vanno bene entrambe.

T testa, C collo, S spalla, B braccio, A avambraccio, M mano, D schiena, P petto, V addome, F fianco, K coscia, G polpaccio, E piede.

`node tools/esame/misura.mjs <cartella foto fuori dal repo> [letture.json]` scarica le foto, le legge con il codice dell'app (`banco.html`) e confronta. Con `--escludi elenco.csv` toglie le foto i cui codici compaiono nell'elenco di quelle di addestramento; con `--rete` prova un'altra rete; con `--letture letture.json` rifa' solo i conti.

## Esame vecchio: `foto.json`
326 foto di Open Images con licenza CC BY, con autore e pagina originale. Le foto non sono nel repository: si riscaricano da `oi` e `sp`.

- `uso: prova` si guarda per capire gli errori e scegliere cosa migliorare. Non vanno usate per addestrare.
- `uso: esame`: 117 di queste foto, quelle con le zone segnate a mano, sono state usate per addestrare la rete del 28 dicembre 2026. Per quella rete e le successive non valgono piu' come esame delle zone.
