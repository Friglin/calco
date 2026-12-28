// Ricorda a Claude, al momento giusto, di passare a una chat nuova e di aggiornare le note. Le regole sono nel CLAUDE.md di Brain.
// Legge solo file locali e non blocca mai il lavoro: se qualcosa manca, tace.
import { closeSync, existsSync, fstatSync, openSync, readFileSync, readSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { dirname, join } from 'node:path';

const PIENA = 300000; // token riletti a ogni passo: scelta dell'utente, chat piu' lunghe. Il massimo e' 400000 e verso 367000 la chat viene riassunta da sola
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
const ultimo = (dir, ...file) => Number(execFileSync('git', ['-C', dir, 'log', '-1', '--format=%ct', '--', ...file], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] })) || 0;

try {
  const e = JSON.parse(readFileSync(0, 'utf8')), qui = process.env.CLAUDE_PROJECT_DIR || e.cwd;
  if (e.hook_event_name === 'UserPromptSubmit') {
    const t = contesto(e.transcript_path);
    if (t >= PIENA) console.log(JSON.stringify({ hookSpecificOutput: { hookEventName: 'UserPromptSubmit', additionalContext: `Questa chat rilegge circa ${Math.round(t / 1000)} mila token a ogni passo. Appena il lavoro in corso e' a un punto fermo, fai il passaggio a una chat nuova come scritto nel CLAUDE.md di Brain, sezione "Chat nuove".` } }));
  } else if (e.hook_event_name === 'Stop' && !e.stop_hook_active) {
    const brain = ['brain', 'Brain'].map(n => join(dirname(qui), n)).find(p => existsSync(join(p, 'Calco')));
    if (brain && ultimo(qui, '.') > ultimo(brain, ...NOTE)) console.log(JSON.stringify({ decision: 'block', reason: 'In calco ci sono commit piu\' recenti delle note di Brain. Aggiorna Calco/Stato.md, Calco/Da fare.md e, se serve, Calco/Decisioni.md, poi commit e push di Brain. Se il lavoro e\' a meta\' o non cambia nulla per le note, chiudi pure senza scrivere.' }));
  }
} catch { /* mai d'intralcio */ }
