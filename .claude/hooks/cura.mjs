// Ricorda a Claude, al momento giusto, di salvare il punto di ripresa, di passare a una chat nuova e di aggiornare le note. Le regole sono nel CLAUDE.md di Brain.
// Legge solo file locali e non blocca mai il lavoro: se qualcosa manca, tace.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync, writeFileSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';

// Parametri scelti da Claude il 2 gennaio 2027, su richiesta dell'utente, misurando le chat precedenti (motivi in Calco/Decisioni.md).
const SALVA = 320000; // token: poco prima del riassunto automatico (verso 367000) si mette al sicuro il lavoro
const GIRI = 3; // riassunti automatici dopo i quali un lavoro nuovo merita una chat nuova
const ENORME = 450000; // lo stesso, dove il riassunto automatico arriva molto piu' tardi
const NOTE = ['Calco/Stato.md', 'Calco/Da fare.md', 'Calco/Decisioni.md'];

/** Quanto contesto ha usato l'ultima risposta della chat principale. */
function contesto(path) {
  const f = openSync(path, 'r'), size = fstatSync(f).size, n = Math.min(size, 4e6), b = Buffer.alloc(n);
  readSync(f, b, 0, n, size - n); closeSync(f);
  for (const riga of b.toString('utf8').split('\n').reverse()) {
    if (!riga.includes('"usage"')) continue;
    try {
      const d = JSON.parse(riga), u = d.type === 'assistant' && !d.isSidechain && d.message?.usage;
      if (u) return (u.input_tokens || 0) + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0);
    } catch { /* riga tagliata */ }
  }
  return 0;
}
/** Quante volte la chat e' gia' stata riassunta da sola. */
const riassunti = path => readFileSync(path, 'utf8').split('\n').filter(r => {
  if (!r.includes('compact_boundary')) return false;
  try { const d = JSON.parse(r); return d.type === 'system' && d.subtype === 'compact_boundary'; } catch { return false; }
}).length;
const ultimo = (dir, ...file) => Number(execFileSync('git', ['-C', dir, 'log', '-1', '--format=%ct', '--', ...file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) || 0;
const avvisa = (hookEventName, additionalContext) => console.log(JSON.stringify({ hookSpecificOutput: { hookEventName, additionalContext } }));

try {
  const e = JSON.parse(readFileSync(0, 'utf8')), qui = process.env.CLAUDE_PROJECT_DIR || e.cwd, chi = e.hook_event_name;
  if (chi === 'UserPromptSubmit') {
    const g = riassunti(e.transcript_path), t = contesto(e.transcript_path);
    if (g >= GIRI || t >= ENORME) avvisa(chi, `Chat lunga: riassunta ${g} volte, ${Math.round(t / 1000)} mila token a ogni passo. Se questa richiesta apre un lavoro nuovo, passala a una chat nuova come scritto nel CLAUDE.md di Brain, sezione "Chat nuove". Se continua il lavoro in corso o e' una domanda veloce, resta qui.`);
  } else if (chi === 'PostToolUse') {
    const t = contesto(e.transcript_path);
    if (t >= SALVA) { // una volta sola prima di ogni riassunto
      const g = riassunti(e.transcript_path), segno = join(tmpdir(), `cura-${basename(e.transcript_path)}`);
      if (!existsSync(segno) || readFileSync(segno, 'utf8') !== String(g)) {
        writeFileSync(segno, String(g));
        avvisa(chi, `La chat e' a ${Math.round(t / 1000)} mila token e sta per essere riassunta. Appena il codice regge, salva il punto di ripresa: commit e push, e nelle note di Brain cosa e' fatto, cosa manca e cosa ha chiesto l'utente parola per parola. Poi continua qui.`);
      }
    }
  } else if (chi === 'Stop' && !e.stop_hook_active) {
    const brain = ['brain', 'Brain'].map(n => join(dirname(qui), n)).find(p => existsSync(join(p, 'Calco')));
    if (brain && ultimo(qui, '.') > ultimo(brain, ...NOTE)) console.log(JSON.stringify({ decision: 'block', reason: 'In calco ci sono commit piu\' recenti delle note di Brain. Aggiorna Calco/Stato.md, Calco/Da fare.md e, se serve, Calco/Decisioni.md, poi commit e push di Brain. Se il lavoro e\' a meta\' o non cambia nulla per le note, chiudi pure senza scrivere.' }));
  }
} catch { /* mai d'intralcio */ }
