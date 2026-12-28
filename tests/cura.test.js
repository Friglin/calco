import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const base = mkdtempSync(join(tmpdir(), 'cura-')), calco = join(base, 'calco'), brain = join(base, 'brain');
const git = (d, t, ...a) => execFileSync('git', ['-C', d, '-c', 'user.name=t', '-c', 'user.email=t@t', '-c', 'commit.gpgsign=false', ...a], { env: { ...process.env, GIT_COMMITTER_DATE: `${t} +0000`, GIT_AUTHOR_DATE: `${t} +0000` }, stdio: 'ignore' });
const salva = (d, f, t) => { writeFileSync(join(d, f), String(t)); git(d, t, 'add', '-A'); git(d, t, 'commit', '-m', f); };
const lancia = (e, dir = calco) => { const r = spawnSync('node', [new URL('../.claude/hooks/cura.mjs', import.meta.url).pathname], { input: typeof e === 'string' ? e : JSON.stringify(e), env: { ...process.env, CLAUDE_PROJECT_DIR: dir }, encoding: 'utf8' }); assert.equal(r.status, 0); return r.stdout ? JSON.parse(r.stdout) : null; };
mkdirSync(calco); mkdirSync(join(brain, 'Calco'), { recursive: true }); for (const d of [calco, brain]) git(d, 1700000000, 'init', '-q');
salva(brain, 'Calco/Stato.md', 1700000100); salva(calco, 'a.js', 1700000200);

const chat = (nome, ...righe) => { const p = join(base, nome); writeFileSync(p, righe.map(r => JSON.stringify(r)).join('\n')); return { hook_event_name: 'UserPromptSubmit', transcript_path: p }; };
const risposta = (n, extra = {}) => ({ type: 'assistant', message: { usage: { input_tokens: 5, cache_read_input_tokens: n, cache_creation_input_tokens: 10 } }, ...extra });

test('chat leggera: nessun avviso; chat piena: avviso con la misura', () => {
  assert.equal(lancia(chat('a', risposta(90000), { type: 'user' })), null);
  assert.match(lancia(chat('b', risposta(90000), risposta(250000))).hookSpecificOutput.additionalContext, /250 mila/);
});
test('conta la chat principale, non gli aiutanti, e solo l\'ultima risposta', () => {
  assert.equal(lancia(chat('c', risposta(90000), risposta(300000, { isSidechain: true }))), null);
  assert.equal(lancia(chat('d', risposta(300000), risposta(80000))), null);
});
test('note piu\' vecchie del codice: le chiede una volta sola, poi tace quando sono aggiornate', () => {
  const stop = { hook_event_name: 'Stop', stop_hook_active: false };
  assert.equal(lancia(stop).decision, 'block');
  assert.equal(lancia({ ...stop, stop_hook_active: true }), null);
  salva(brain, 'Calco/Idee.md', 1700000300); assert.equal(lancia(stop).decision, 'block', 'le idee dell\'utente non sono le note di Claude');
  salva(brain, 'Calco/Stato.md', 1700000400); assert.equal(lancia(stop), null);
});
test('senza Brain, senza chat o con dati rotti non intralcia', () => {
  assert.equal(lancia({ hook_event_name: 'Stop' }, brain + '-altro/x'), null);
  assert.equal(lancia({ hook_event_name: 'UserPromptSubmit', transcript_path: '/non/esiste' }), null);
  assert.equal(lancia('non json'), null);
});
