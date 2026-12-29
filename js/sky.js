// Sfondo vivo: inchiostro viola che si muove piano dietro Home, Progetti e chat. Un solo disegno in WebGL, a bassa risoluzione, fermo quando non si vede o quando le animazioni sono spente.
import { moto } from './motion.js';
const FS = `precision highp float; uniform vec2 r; uniform float t,k,b; uniform vec2 m; uniform sampler2D g;
float n(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*f*(f*(f*6.-15.)+10.); vec4 c=texture2D(g,(i+.5)/256.); return mix(mix(c.x,c.y,f.x),mix(c.z,c.w,f.x),f.y); }
float f(vec2 p){ return n(p)*.6+n(p*2.03+7.1)*.28+n(p*4.1+3.7)*.12; }
void main(){ vec2 u=gl_FragCoord.xy/r, p=(gl_FragCoord.xy-.5*r)/r.y; float T=t*.026; p+=m*.03;
  vec2 q=vec2(f(p*1.3+vec2(T,-T*.7)),f(p*1.3+vec2(5.2-T*.6,1.3+T))); vec2 w=vec2(f(p*1.5+q*2.1+vec2(1.7,9.2)+T*.8),f(p*1.5+q*2.1+vec2(8.3,2.8)-T*.6));
  float v=f(p*1.2+w*2.4), d=smoothstep(.36,.8,v), low=smoothstep(1.05,-.1,u.y+(q.x-.5)*.55);
  float glow=exp(-dot(p-vec2(m.x*.5,-.42+m.y*.12),p-vec2(m.x*.5,-.42+m.y*.12))*1.7);
  vec3 c=vec3(.078,.078,.088); c+=vec3(.16,.135,.36)*d*(.25+low*.95)*k; c+=vec3(.30,.255,.66)*pow(d,2.6)*glow*1.25*k; c+=vec3(.36,.22,.40)*pow(w.y,3.)*low*.55*k; c+=vec3(.15,.125,.38)*glow*(.55+b*.9)*k; c*=1.-.34*smoothstep(.25,1.05,length(p*vec2(.62,1.)));
  c+=(texture2D(g,(floor(gl_FragCoord.xy)+floor(fract(t*.37)*256.)*vec2(1.,7.)+.5)/256.).x-.5)/170.; gl_FragColor=vec4(c,1.); }`;
/** Il caso e' una tabella 256x256 pronta, non una formula nella scheda grafica: li' gli arrotondamenti cambiano da un modello all'altro e lo sfondo si spezzava in riquadri.
 * Ogni punto porta i quattro angoli della sua casella (qui, destra, sopra, sopra a destra): due caselle vicine leggono lo stesso numero e il bordo combacia sempre. */
export function noiseTable(N = 256) {
  const F = Math.fround, fr = x => F(x - Math.floor(x)), v = new Uint8Array(N * N), out = new Uint8Array(N * N * 4), at = (x, y) => v[(y % N) * N + x % N];
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) { let a = fr(F((x < N / 2 ? x : x - N) * F(123.34))), b = fr(F((y < N / 2 ? y : y - N) * F(456.21))); const d = F(F(a * F(a + F(45.32))) + F(b * F(b + F(45.32)))); a = F(a + d); b = F(b + d); v[y * N + x] = Math.round(fr(F(a * b)) * 255); }
  for (let y = 0, o = 0; y < N; y++) for (let x = 0; x < N; x++) { out[o++] = at(x, y); out[o++] = at(x + 1, y); out[o++] = at(x, y + 1); out[o++] = at(x + 1, y + 1); }
  return out;
}
/** Il disegno in WebGL. Niente se il browser non lo concede. */
function shader(cv) {
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null; let U = null;
  const setup = () => { U = null; const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }')); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(P, 0, 'a'); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return false;
    gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.bindTexture(gl.TEXTURE_2D, gl.createTexture()); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, noiseTable()); for (const k of ['MIN_FILTER', 'MAG_FILTER']) gl.texParameteri(gl.TEXTURE_2D, gl['TEXTURE_' + k], gl.NEAREST); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); U = Object.fromEntries(['r', 't', 'k', 'b', 'm'].map(n => [n, gl.getUniformLocation(P, n)])); return true; };
  return { setup, paint(T, k, b, mx, my) { if (!U) return; gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.r, cv.width, cv.height); gl.uniform1f(U.t, T); gl.uniform1f(U.k, k); gl.uniform1f(U.b, b); gl.uniform2f(U.m, mx, my); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
}
/** Segue anche il mouse. Se i fotogrammi rallentano si disegna piu' piccolo e, se non basta, a 20 al secondo: il movimento resta. Con le animazioni spente e' fermo. */
export function initSky(cv, level) {
  const D = shader(cv); if (!D?.setup()) return { wake() {}, busy() {} };
  let raf = 0, last = 0, T = 40, k = 0, b = 0, want = 0, scale = .5, slow = 0, mx = 0, my = 0, tx = 0, ty = 0, lost = false; const size = () => { const w = Math.max(1, Math.round(innerWidth * scale)), h = Math.max(1, Math.round(innerHeight * scale)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }, paint = () => { size(); D.paint(T, k, b, mx, my); };
  function step(now) {
    raf = 0; if (lost) return; const to = level(), how = moto(); if (document.hidden || (!to && k < .01)) { last = 0; cv.hidden = !to; return; } cv.hidden = false; if (how === 'off') { k = to; b = want; mx = my = 0; paint(); last = 0; return; }
    const dt = last ? now - last : 33; if (dt < (scale <= .25 ? 48 : 30)) { raf = requestAnimationFrame(step); return; } last = now; const e = Math.min(1, dt / 420), lim = scale <= .25 ? 80 : 55; k += (to - k) * e; b += (want - b) * e; mx += (tx - mx) * e * .35; my += (ty - my) * e * .35; T += Math.min(dt, 100) / 1000 * (1 + b * 1.6); if (dt > lim) { if (++slow > 12 && scale > .25) { scale = Math.max(.25, scale * .7); slow = 0; } } else slow = Math.max(0, slow - .3); paint(); raf = requestAnimationFrame(step);
  }
  const wake = () => { raf ||= requestAnimationFrame(step); }; addEventListener('resize', wake); document.addEventListener('visibilitychange', wake); addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth - .5; ty = .5 - e.clientY / innerHeight; } }, { passive: true });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; cv.hidden = true; }); cv.addEventListener('webglcontextrestored', () => { lost = !D.setup(); last = 0; wake(); }); // un portatile che cambia scheda grafica o si risveglia perde il disegno: si rifa'
  wake(); return { wake, busy(v) { want = v ? 1 : 0; wake(); } };
}
/** Le schede seguono il mouse: si inclinano appena e prendono luce dove passa il puntatore. */
export function tilt(root, pick, deg = 1.8) {
  let now = null, box = null, raf = 0, P = null; const off = () => { cancelAnimationFrame(raf); raf = 0; if (!now) return; now.classList.remove('tilt'); for (const p of ['--rx', '--ry', '--tx', '--ty']) now.style.removeProperty(p); now = null; };
  const put = () => { raf = 0; if (!now) return; box ||= { r: now.parentElement.getBoundingClientRect(), h: now.offsetHeight }; const x = (P[0] - box.r.left) / box.r.width, y = (P[1] - box.r.top) / box.h, s = now.style; s.setProperty('--ry', (x - .5) * 2 * deg + 'deg'); s.setProperty('--rx', (.5 - y) * 2 * deg + 'deg'); s.setProperty('--tx', (.5 - x) * 3 + 'px'); s.setProperty('--ty', (.5 - y) * 3 + 'px'); s.setProperty('--mx', x * 100 + '%'); s.setProperty('--my', y * 100 + '%'); };
  root.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || moto() === 'off') return off(); const c = e.target.closest(pick); if (c !== now) { off(); now = c; box = null; c?.classList.add('tilt'); } if (!c) return; P = [e.clientX, e.clientY]; raf ||= requestAnimationFrame(put); }, { passive: true });
  root.addEventListener('pointerleave', off); addEventListener('scroll', () => { box = null; }, { capture: true, passive: true }); addEventListener('resize', () => { box = null; });
}
