// Spiegazioni su richiesta: ogni <i data-i="chiave"> della pagina diventa un pulsante "i".
const INFO = {
  photo: ['Foto del cliente', 'Carica la foto della parte da tatuare. Vengono meglio le foto nitide, con luce uniforme e la pelle ben visibile.', 'La foto resta su questo dispositivo: il riconoscimento avviene nel browser e niente viene inviato.'],
  skin: ['Correggi pelle', 'Il tatuaggio compare solo dove l\'app vede pelle. Se manca un pezzo o ne prende troppo, qui lo aggiungi o lo togli con bacchetta magica e pennello.'],
  zones: ['Zone del corpo', 'L\'app riconosce schiena, braccia, mani e così via, e dà a ogni zona la sua curvatura. La più grande serve anche a stimare i centimetri.', 'Nome sbagliato: cambialo nell\'elenco. Confine sbagliato: usa "Correggi confini". Se nella foto non si vede il viso, il busto viene considerato schiena.'],
  colors: ['Colori sulla foto', 'Mostra ogni zona con il suo colore e il suo nome sopra la foto. Spariscono quando sposti un tatuaggio.'],
  zfix: ['Correggi confini', 'Scegli una zona e colorala sulla foto: quella pelle prende la curvatura della zona scelta.'],
  scale: ['Centimetri', 'Finché non li imposti sono stimati dalla larghezza tipica della zona.', 'Per averli reali, premi "Imposta i centimetri", traccia una linea su qualcosa di cui sai la lunghezza, come un righello sulla pelle, e scrivi quanto misura.'],
  shape: ['Curvatura del corpo', 'Quanto il disegno gira attorno al corpo. Si stringe troppo ai lati? Scegli "Più piatta". Sembra un adesivo? Scegli "Più curva".'],
  depth: ['Curvatura', '0% è un foglio piatto, 100% è tondo come un braccio. Vale per la zona più grande, le altre seguono in proporzione.'],
  rel: ['Muscoli e solchi', 'Quanto il disegno segue i piccoli rilievi della pelle, letti dalle ombre della foto. Abbassalo se il cliente ha già tatuaggi scuri.'],
  ai: ['Uso dell\'AI', 'Quanto conta la profondità stimata dall\'AI rispetto al contorno del corpo. Alto per schiena, petto e mani; basso per braccia e gambe distese. A 0% conta solo il contorno.'],
  auto: ['Torna ad automatico', 'Rimette curvatura, rilievi e uso dell\'AI ai valori consigliati per la zona.'],
  lib: ['Stencil', 'Tocca un disegno per metterlo sulla pelle. Prima trovi quelli del progetto, poi quattro esempi.'],
  design: ['Carica stencil', 'Va bene un\'immagine JPG, PNG, WebP o SVG. Lo sfondo bianco della carta viene tolto da solo.'],
  placed: ['Sulla pelle', 'I tatuaggi già messi sulla foto. Toccane uno per selezionarlo e modificarlo.'],
  width: ['Larghezza', 'Larghezza del tatuaggio in centimetri, misurata sulla pelle seguendo la curva.'],
  height: ['Altezza', 'Altezza in centimetri. Togli "Mantieni le proporzioni" per allungare o schiacciare il disegno, oppure trascina i punti sui lati.'],
  lock: ['Mantieni le proporzioni', 'Se attivo, larghezza e altezza cambiano insieme e il disegno non si deforma.'],
  rot: ['Rotazione', 'Gira il disegno sulla pelle. Puoi anche trascinare il cerchio sopra il tatuaggio.'],
  acts: ['Specchia, duplica, rimuovi', 'Specchia ribalta il disegno. Duplica ne mette una copia vicino. Rimuovi lo toglie dalla pelle, ma lo stencil resta nel progetto.'],
  cut: ['Pulizia dello sfondo', 'Alzala se attorno al disegno restano ombre o grana della carta. Abbassala se spariscono le linee più chiare.'],
  age: ['Età del tatuaggio', 'Fresco è nero e nitido. Con gli anni l\'inchiostro si schiarisce e le linee si allargano. È una resa indicativa.'],
  ink: ['Intensità', 'Quanto è carico l\'inchiostro del tatuaggio selezionato.'],
  vers: ['Versioni', 'Salva la composizione com\'è adesso per confrontare più proposte con il cliente. Aprire una versione sostituisce i tatuaggi sulla foto; con Annulla torni indietro.'],
  view: ['Vista', '"Prima" mostra la pelle senza tatuaggio finché la tieni premuta. "Griglia 1 cm" fa vedere come il disegno segue la pelle. "Vista 3D" gira il volume ricostruito: serve a controllare la forma.'],
  tools: ['Aggiungi o togli pelle', 'Bacchetta magica: un clic prende tutta la zona di colore simile; con la tolleranza alta ne prende di più.', 'Pennello: colori a mano. "Segui i bordi" evita di uscire dal contorno.', 'Tasti: W bacchetta, B pennello, X scambia aggiungi e togli, [ e ] grandezza, Esc fine.'],
  zpaint: ['Colora le zone', 'Scegli la zona, poi trascina sulla pelle. Con Fatto la curvatura si aggiorna.'],
  store: ['Dove stanno i progetti', 'Schede e foto sono salvate solo in questo browser, su questo dispositivo, e non sono protette da password: chi usa questo computer può aprirle.', 'Se cancelli i dati del browser spariscono. Fai spesso un backup: è un file da conservare al sicuro, e serve anche per spostare i progetti su un altro computer.'],
  pzones: ['Zone del progetto', 'Automatico: l\'app riconosce le zone dalla foto. Se le scegli tu, userà solo quelle: è utile nei primi piani, dove spesso l\'AI sbaglia. "Fianco" non viene riconosciuto da solo: se la scegli con altre zone, colorala con "Correggi confini".'],
  pphoto: ['Foto originale', 'Resta salvata com\'è nel progetto, senza tatuaggio. Se la sostituisci, il riconoscimento riparte.'],
  part: ['Stencil del progetto', 'Puoi sceglierne più di uno. Il primo viene messo sulla pelle da solo quando crei il progetto.'],
};
export function initInfo() {
  const tip = document.createElement('div'); tip.id = 'tip'; tip.setAttribute('role', 'note'); tip.tabIndex = -1; tip.hidden = true; let by = null;
  const close = back => { if (!by) return; by.setAttribute('aria-expanded', 'false'); if (back) by.focus(); by = null; tip.hidden = true; };
  for (const e of document.querySelectorAll('i[data-i]')) {
    const [t, ...text] = INFO[e.dataset.i], b = document.createElement('button'); b.type = 'button'; b.className = 'info'; b.textContent = 'i'; b.setAttribute('aria-label', 'Spiegazione: ' + t); b.setAttribute('aria-expanded', 'false'); e.replaceWith(b);
    b.onclick = ev => { ev.preventDefault(); ev.stopPropagation(); if (by === b) return close(); close(); by = b; b.setAttribute('aria-expanded', 'true'); const h = document.createElement('strong'); h.textContent = t; tip.replaceChildren(h, ...text.map(s => { const p = document.createElement('p'); p.textContent = s; return p; }));
      (b.closest('dialog') || document.body).append(tip); tip.hidden = false; const r = b.getBoundingClientRect(), W = tip.offsetWidth, H = tip.offsetHeight; tip.style.left = Math.max(8, Math.min(innerWidth - W - 8, r.left + r.width / 2 - W / 2)) + 'px'; tip.style.top = (r.bottom + H + 10 < innerHeight ? r.bottom + 6 : Math.max(8, r.top - H - 6)) + 'px'; };
  }
  addEventListener('pointerdown', e => { if (by && !tip.contains(e.target) && !by.contains(e.target)) close(); }, true); addEventListener('scroll', () => close(), true); addEventListener('resize', () => close());
  addEventListener('keydown', e => { if (e.key === 'Escape' && by) { e.preventDefault(); e.stopPropagation(); close(true); } }, true);
}
