// Sfondo vivo: inchiostro viola che si muove piano dietro Home, Progetti e chat. Un solo disegno in WebGL, a bassa risoluzione, fermo quando non si vede o quando le animazioni sono spente.
import { moto } from './motion.js';
const FS = `precision highp float; uniform vec2 r; uniform float t,k,b; uniform vec2 m;
float h(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*f*(f*(f*6.-15.)+10.); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
float f(vec2 p){ return n(p)*.6+n(p*2.03+7.1)*.28+n(p*4.1+3.7)*.12; }
void main(){ vec2 u=gl_FragCoord.xy/r, p=(gl_FragCoord.xy-.5*r)/r.y; float T=t*.026; p+=m*.03;
  vec2 q=vec2(f(p*1.3+vec2(T,-T*.7)),f(p*1.3+vec2(5.2-T*.6,1.3+T))); vec2 w=vec2(f(p*1.5+q*2.1+vec2(1.7,9.2)+T*.8),f(p*1.5+q*2.1+vec2(8.3,2.8)-T*.6));
  float v=f(p*1.2+w*2.4), d=smoothstep(.36,.8,v), low=smoothstep(1.05,-.1,u.y+(q.x-.5)*.55);
  float glow=exp(-dot(p-vec2(m.x*.5,-.42+m.y*.12),p-vec2(m.x*.5,-.42+m.y*.12))*1.7);
  vec3 c=vec3(.078,.078,.088); c+=vec3(.16,.135,.36)*d*(.25+low*.95)*k; c+=vec3(.30,.255,.66)*pow(d,2.6)*glow*1.25*k; c+=vec3(.36,.22,.40)*pow(w.y,3.)*low*.55*k; c+=vec3(.15,.125,.38)*glow*(.55+b*.9)*k; c*=1.-.34*smoothstep(.25,1.05,length(p*vec2(.62,1.)));
  c+=(h(gl_FragCoord.xy+fract(t))-.5)/170.; gl_FragColor=vec4(c,1.); }`;
/** Il disegno in WebGL. Niente se il browser non lo concede. */
function shader(cv) {
  const gl = cv.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' }); if (!gl) return null; let U = null;
  const setup = () => { U = null; const sh = (k, s) => { const o = gl.createShader(k); gl.shaderSource(o, s); gl.compileShader(o); return o; }, P = gl.createProgram(); gl.attachShader(P, sh(gl.VERTEX_SHADER, 'attribute vec2 a; void main(){ gl_Position=vec4(a,0.,1.); }')); gl.attachShader(P, sh(gl.FRAGMENT_SHADER, FS)); gl.bindAttribLocation(P, 0, 'a'); gl.linkProgram(P); if (!gl.getProgramParameter(P, gl.LINK_STATUS)) return false;
    gl.useProgram(P); gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0); U = Object.fromEntries(['r', 't', 'k', 'b', 'm'].map(n => [n, gl.getUniformLocation(P, n)])); return true; };
  return { setup, paint(T, k, b, mx, my) { if (!U) return; gl.viewport(0, 0, cv.width, cv.height); gl.uniform2f(U.r, cv.width, cv.height); gl.uniform1f(U.t, T); gl.uniform1f(U.k, k); gl.uniform1f(U.b, b); gl.uniform2f(U.m, mx, my); gl.drawArrays(gl.TRIANGLES, 0, 3); } };
}
/** Animazioni complete: segue anche il mouse. Ridotte (anche quando lo chiede il dispositivo): si muove soltanto, piu' piano. Spente: fermo. */
export function initSky(cv, level) {
  const D = shader(cv); if (!D?.setup()) return { wake() {}, busy() {} };
  let raf = 0, last = 0, T = 40, k = 0, b = 0, want = 0, scale = .5, slow = 0, mx = 0, my = 0, tx = 0, ty = 0, lost = false; const size = () => { const w = Math.max(1, Math.round(innerWidth * scale)), h = Math.max(1, Math.round(innerHeight * scale)); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } }, paint = () => { size(); D.paint(T, k, b, mx, my); };
  function step(now) {
    raf = 0; if (lost) return; const to = level(), how = moto(); if (document.hidden || (!to && k < .01)) { last = 0; cv.hidden = !to; return; } cv.hidden = false; if (how === 'off') { k = to; b = want; mx = my = 0; paint(); last = 0; return; }
    const dt = last ? now - last : 33; if (dt < 30) { raf = requestAnimationFrame(step); return; } last = now; const e = Math.min(1, dt / 420), full = how === 'full'; k += (to - k) * e; b += (want - b) * e; mx += ((full ? tx : 0) - mx) * e * .35; my += ((full ? ty : 0) - my) * e * .35; T += Math.min(dt, 100) / 1000 * (full ? 1 + b * 1.6 : .7); if (dt > 55) { if (++slow > 12 && scale > .16) { scale *= .7; slow = 0; } } else slow = Math.max(0, slow - .3); paint(); raf = requestAnimationFrame(step);
  }
  const wake = () => { raf ||= requestAnimationFrame(step); }; addEventListener('resize', wake); document.addEventListener('visibilitychange', wake); addEventListener('pointermove', e => { if (e.pointerType === 'mouse') { tx = e.clientX / innerWidth - .5; ty = .5 - e.clientY / innerHeight; } }, { passive: true });
  cv.addEventListener('webglcontextlost', e => { e.preventDefault(); lost = true; cancelAnimationFrame(raf); raf = 0; cv.hidden = true; }); cv.addEventListener('webglcontextrestored', () => { lost = !D.setup(); last = 0; wake(); }); // un portatile che cambia scheda grafica o si risveglia perde il disegno: si rifa'
  wake(); return { wake, busy(v) { want = v ? 1 : 0; wake(); } };
}
/** Le schede seguono il mouse: si inclinano appena e prendono luce dove passa il puntatore. */
export function tilt(root, pick, deg = 1.8) {
  let now = null; const off = () => { if (!now) return; now.classList.remove('tilt'); for (const p of ['--rx', '--ry', '--tx', '--ty']) now.style.removeProperty(p); now = null; };
  root.addEventListener('pointermove', e => { if (e.pointerType !== 'mouse' || moto() !== 'full') return off(); const c = e.target.closest(pick); if (c !== now) { off(); now = c; c?.classList.add('tilt'); } if (!c) return; const r = c.parentElement.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / c.offsetHeight, s = c.style; s.setProperty('--ry', (x - .5) * 2 * deg + 'deg'); s.setProperty('--rx', (.5 - y) * 2 * deg + 'deg'); s.setProperty('--tx', (.5 - x) * 3 + 'px'); s.setProperty('--ty', (.5 - y) * 3 + 'px'); s.setProperty('--mx', x * 100 + '%'); s.setProperty('--my', y * 100 + '%'); }, { passive: true }); root.addEventListener('pointerleave', off);
}
