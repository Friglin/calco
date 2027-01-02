// Rendering WebGL2: compone l'inchiostro nella pelle, mostra foto, griglia e vista 3D.
const FULL = `#version 300 es
in vec2 p; out vec2 v; uniform vec4 uView,uCrop; // foto -> schermo: scala.xy, offset.xy; uCrop: il pezzo di foto da disegnare (angolo, misura)
void main(){ v=uCrop.xy+p*uCrop.zw; vec2 q=p*uView.xy+uView.zw; gl_Position=vec4(q,0.,1.); }`;

const UVLIB = `
uniform sampler2D uUV; uniform vec2 uGrid;
// B-spline quadratica pesata sulle celle valide: mappa liscia anche a piena risoluzione
vec3 skinUV(vec2 v){
  vec2 g=v*uGrid-.5, b=floor(g+.5), f=g-b; ivec2 mx=ivec2(uGrid)-1; vec3 s=vec3(0.);
  vec2 w0=.5*(.5-f)*(.5-f), w1=.75-f*f, w2=.5*(.5+f)*(.5+f);
  for(int y=-1;y<2;y++) for(int x=-1;x<2;x++){
    vec3 t=texelFetch(uUV,clamp(ivec2(b)+ivec2(x,y),ivec2(0),mx),0).xyz;
    float w=(x<0?w0.x:x>0?w2.x:w1.x)*(y<0?w0.y:y>0?w2.y:w1.y);
    s+=vec3(t.xy,1.)*t.z*w; }
  return s.z>.2?vec3(s.xy/s.z,s.z):vec3(1e5,1e5,0.);
}
float inkAt(vec2 v){ // quanto inchiostro passa: stessa curva, su tutte le celle
  vec2 g=v*uGrid-.5, b=floor(g+.5), f=g-b; ivec2 mx=ivec2(uGrid)-1; float s=0.;
  vec2 w0=.5*(.5-f)*(.5-f), w1=.75-f*f, w2=.5*(.5+f)*(.5+f);
  for(int y=-1;y<2;y++) for(int x=-1;x<2;x++) s+=texelFetch(uUV,clamp(ivec2(b)+ivec2(x,y),ivec2(0),mx),0).w*(x<0?w0.x:x>0?w2.x:w1.x)*(y<0?w0.y:y>0?w2.y:w1.y);
  return s;
}
uniform vec4 uXf; uniform vec2 uSize; uniform float uFlip; // uXf: cos, sin, griglia/cm
vec2 toTat(vec2 uv){ vec2 c=uv/uXf.z; c=vec2(uXf.x*c.x+uXf.y*c.y,-uXf.y*c.x+uXf.x*c.y); c.x*=uFlip; return c/uSize+.5; }`;

const INK = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform sampler2D uPhoto,uBase,uMask,uTat,uKeep,uStex; uniform float uHasS; uniform vec4 uSrc; // uSrc: che pezzo di foto c'e' in uPhoto
uniform vec3 uSkin; uniform float uOpacity,uAge,uFresh,uSpread,uSkip,uSten; uniform vec2 uOver;
${UVLIB}
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 srgb(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
float h1(vec2 p){ p=fract(p*vec2(.1031,.1137)); p+=dot(p,p.yx+33.33); return fract((p.x+p.y)*p.x*7.13); }
float vn(vec2 p){ vec2 i=floor(p),f=p-i; f=f*f*(3.-2.*f); return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y); }
float dye(vec2 t,vec2 dx,vec2 dy){ if(t.x<0.||t.y<0.||t.x>1.||t.y>1.) return 0.; return textureGrad(uStex,t,dx,dy).a; }
vec4 tat(vec2 t,vec2 dx,vec2 dy){ if(t.x<0.||t.y<0.||t.x>1.||t.y>1.) return vec4(0.); return textureGrad(uTat,t,dx,dy); }
void main(){
  vec3 src=texture(uPhoto,(v-uSrc.xy)/uSrc.zw).rgb; o=vec4(src,1.);
  vec3 s=skinUV(v); vec2 t=toTat(s.xy);
  vec2 dx=dFdx(t), dy=dFdy(t);
  if(s.z<=0.||any(lessThan(t,vec2(-.25)))||any(greaterThan(t,vec2(1.25)))) return;
  float m=smoothstep(.35,.75,texture(uMask,v).r)*smoothstep(.4,.72,s.z)*inkAt(v)*(1.-uSkip*smoothstep(.25,.6,texture(uKeep,v).r)); // il vecchio tatuaggio, se va lasciato libero
  // il pigmento si allarga un poco nel derma: media su un disco misurato in cm
  vec2 rad=uSpread/uSize; vec4 k=tat(t,dx,dy)*1.5; float W=1.5;
  for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/12.); k+=tat(t+rad*r*vec2(cos(a),sin(a)),dx,dy); W+=1.; }
  // «Fondi se» sulla foto: la pelle piu' chiara o piu' scura del solito torna sopra il disegno, con un passaggio graduale
  if(uOver.x+uOver.y>0.){ float T=lum(src), M=lum(srgb(uSkin)), hi=M+mix(.3,-.06,uOver.x), lo=M-mix(.3,-.06,uOver.y); m*=(1.-smoothstep(hi,hi+.18,T)*step(.001,uOver.x))*(1.-(1.-smoothstep(lo-.18,lo,T))*step(.001,uOver.y)); }
  k/=W; { float d=1.-pow(1.-min(k.a,1.),1.5); k*=d/max(k.a,1e-4); } // densita' ottica
  vec3 S=lin(src), low=lin(textureLod(uBase,v,4.).rgb);
  float a=k.a*uOpacity*m; vec3 c=k.a>.002?lin(clamp(k.rgb/k.a,0.,1.)):vec3(0.);
  // stencil: i segni della mappa (o, finche' non e' pronta, le linee scure) nel viola della carta; il trasferimento non e' mai uniforme e lascia un velo attorno
  vec3 sten=S; if(uSten>0.){ float ln=k.a*smoothstep(.55,.92,1.-lum(c)), hz=0.; if(uHasS>.5){ vec2 e=vec2(.006)/uSize; ln=(dye(t,dx,dy)*2.+dye(t+e,dx,dy)+dye(t-e,dx,dy)+dye(t+vec2(e.x,-e.y),dx,dy)+dye(t-vec2(e.x,-e.y),dx,dy))/6.; for(int i=0;i<8;i++){ float q=float(i)*.785; hz+=dye(t+vec2(cos(q),sin(q))*.075/uSize,dx*3.,dy*3.); } hz=hz/8.*.11; }
    vec2 P=t*uSize; ln*=mix(.74,1.,smoothstep(.2,.7,vn(P*1.7+3.)))*(1.-.5*smoothstep(.66,.92,vn(P*34.))); float w=clamp(max(ln*.93,hz)*m*uOpacity,0.,1.); sten=mix(S,S*vec3(.15,.125,.60)+vec3(.014,.010,.095),w); }
  float Ls=lum(uSkin), shade=clamp(lum(S)/Ls,0.,2.5);
  // i riflessi stanno sull'epidermide, sopra l'inchiostro
  float spec=max(0.,min(S.r,min(S.g,S.b))-min(low.r,min(low.g,low.b))*1.12)*.9;
  vec3 D=max(S-spec,0.);
  // invecchiamento: i neri virano al grigio-verde, i colori si spengono
  c=mix(c,vec3(lum(c)),uAge*.45);
  float sat=max(c.r,max(c.g,c.b))-min(c.r,min(c.g,c.b));
  vec3 mult=D*c, pig=c*shade*mix(uSkin,vec3(sqrt(Ls)),.45)*1.05;
  float cover=clamp(.25+sat*.5+lum(c)*.35,0.,.8);
  vec3 veil=mix(vec3(.012,.012,.015),mix(vec3(.024,.026,.031),vec3(.058,.074,.075),uAge),1.-uFresh)*(Ls/.35)*shade;
  vec3 ink=mix(mult,pig,cover)*(1.-.12*uAge)+veil;
  // la pelle non prende il colore in modo uniforme: pori e grana
  float pore=clamp((lum(D)-lum(low))/max(lum(low),.02),-.5,.5);
  a*=1.-clamp(pore*.35,0.,.12)-.05*uAge;
  vec3 r=mix(S,ink+spec*(1.+.5*uFresh),a);
  if(uFresh>0.){ // arrossamento attorno alle linee appena fatte
    float halo=0.; vec2 hr=.35/uSize;
    for(int i=0;i<14;i++){ float q=float(i)*2.39996, d=sqrt((float(i)+.5)/14.); halo+=tat(t+hr*d*vec2(cos(q),sin(q)),dx*4.,dy*4.).a; }
    halo=smoothstep(0.,.3,halo/14.)*(1.-a)*m*uFresh; r*=mix(vec3(1.),vec3(1.03,.83,.82),halo);
  }
  r=mix(r,sten,uSten);
  o=vec4(srgb(r),1.);
}`;

const SHOW = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o; uniform sampler2D uImg,uMask; uniform vec4 uSrc; uniform float uGridOn,uHole,uBox,uTint,uLine;
${UVLIB}
void main(){
  vec3 c=texture(uImg,(v-uSrc.xy)/uSrc.zw).rgb; vec3 s=skinUV(v); float m=smoothstep(.35,.75,texture(uMask,v).r);
  if(uTint>0.){ // uTint: pixel della maschera per ogni pixel dello schermo. La pendenza si ricava dagli stessi campioni, non da fwidth, che lavora a blocchetti di 2 x 2 e da lontano faceva un bordo a quadretti
    float K=max(1.,uTint*1.2),r=0.,W=0.,Q=0.; vec2 px=K/vec2(textureSize(uMask,0)),G=vec2(0.); for(int i=0;i<24;i++){ float a=float(i)*2.39996,k=.35+sqrt(float(i))*1.05,q=exp(-k*k/9.); vec2 d=vec2(cos(a),sin(a))*k; float t=texture(uMask,v+d*px).r; r+=t*q; G+=d*(t-.5)*q; Q+=k*k*q*.5; W+=q; } r/=W; G/=Q;
    float s=length(G),e=(r-.5)/max(s,1e-4)*K/uTint; m=smoothstep(-.7,.7,e); c=mix(mix(c,vec3(dot(c,vec3(.33))),.75)*.38,c,m); c=mix(c,vec3(.62,.5,1.),(1.-smoothstep(uLine-.6,uLine+.6,abs(e)))*smoothstep(.01,.03,s)); }
  if(s.z>0.){
    vec2 q=s.xy/uXf.z, w=fwidth(q);
    if(uGridOn>0.){ vec2 d=abs(fract(q+.5)-.5)/max(w,1e-5); float l=1.-smoothstep(.4,1.3,min(d.x,d.y)); vec2 e=abs(q)/max(w,1e-5); float ax=1.-smoothstep(.8,1.8,min(e.x,e.y));
      float vis=1.-smoothstep(.25,.6,max(w.x,w.y)); float R=max(uSize.x,uSize.y); vis*=1.-smoothstep(R*.8+2.,R+4.,length(q)); vec2 b=abs(toTat(s.xy)-.5); float k=m*uGridOn*(1.-smoothstep(R*.8+2.,R+4.,length(q)))*(1.-uHole*(1.-smoothstep(.49,.53,max(b.x,b.y)))); c=mix(c,vec3(1.),l*.42*vis*k); c=mix(c,vec3(.49,.42,1.),ax*k*.75); }
    if(uBox>0.){ vec2 t=toTat(s.xy), f=max(fwidth(t),1e-5), d=min(abs(t),abs(1.-t))/f; vec2 z=min(1.5*f,vec2(.03)); bool in1=t.x>-z.x&&t.x<1.+z.x&&t.y>-z.y&&t.y<1.+z.y;
      if(in1){ float l=1.-smoothstep(.5,1.5,min(d.x,d.y)); c=mix(c,vec3(1.),l*.95*m); } }
  }
  o=vec4(c,1.);
}`;

// p: x, y, altezza davanti, altezza dietro (in celle); q: normale x, y e spostamento verso l'interno del colore vicino al profilo
const MESHV = `#version 300 es
in vec4 p; in vec4 q; out vec2 v; out vec2 vt; out vec3 n0; out vec3 n1; out vec3 eye; uniform mat3 uRot; uniform vec4 uCam; uniform vec3 uC; uniform vec2 uCells; uniform float uBack,uPop; uniform vec2 uPick; // uCam: scala.xy, distanza; uPick: spostamento sullo schermo
void main(){ v=(p.xy+.5)/uCells; vt=(p.xy+.5+q.zw)/uCells; float s=uBack>.5?-1.:1.; n0=normalize(vec3(q.xy*uPop,s*sqrt(max(.02,1.-dot(q.xy,q.xy))))); n1=uRot*n0;
  vec3 a=uRot*(vec3(p.x,-p.y,(uBack>.5?p.w:p.z)*uPop)-vec3(uC.xy,uC.z*uPop)); float w=uCam.z-a.z; eye=vec3(-a.xy,w); gl_Position=vec4(a.xy*uCam.xy*uCam.z+uPick*w,(a.z/uCam.z)*-.3*w,w); }`;
const MESHF = `#version 300 es
precision highp float; precision highp sampler2D; in vec2 v; in vec2 vt; in vec3 n0; in vec3 n1; in vec3 eye; out vec4 o; uniform sampler2D uImg,uMask,uRear,uHi; uniform vec4 uHiR; uniform float uBack,uClay,uGridOn,uHole,uBox;
${UVLIB}
const vec3 L=vec3(-.32,.42,.85);
void main(){
  float m=texture(uMask,v).r, a=clamp((m-.5)/max(fwidth(m),1e-4)+.5,0.,1.); if(a<.02) discard;
  vec3 N=normalize(n1), E=normalize(eye); bool inner=uBack<.5&&dot(N,E)<-.02;
  if(uBack>.5||inner){ float e=dot(N,normalize(L)), d=max(0.,e); vec3 k=uClay>.5?vec3(.80,.78,.86)*(.14+.86*pow(d*.5+.5,2.2)):texture(uRear,v).rgb*(.62+.42*(e*.5+.5)); o=vec4(k,a); return; } // quello che la foto non fa vedere e' un'ipotesi: pelle liscia
  float l=max(0.,dot(N,normalize(L))), l0=max(0.,dot(normalize(n0),normalize(L))); vec3 c;
  if(uClay>.5){ float f=pow(1.-max(0.,dot(N,E)),3.); vec3 h=normalize(normalize(L)+E); c=vec3(.80,.78,.86)*(.14+.86*pow(l*.5+.5,2.2))+vec3(.35,.28,.6)*f*.5+pow(max(0.,dot(N,h)),40.)*.12; }
  else { vec2 hv=(vt-uHiR.xy)/max(uHiR.zw,1e-6); vec3 hi=texture(uHi,hv).rgb, im=texture(uImg,vt).rgb; if(uHiR.z>0.&&all(greaterThan(hv,vec2(0.)))&&all(lessThan(hv,vec2(1.)))) im=hi; c=im*clamp((.62+.38*l)/(.62+.38*l0),.66,1.05); } // la luce della foto resta; girando il corpo cambia solo un poco
  vec3 s=skinUV(v);
  if(s.z>0.){ vec2 q=s.xy/uXf.z, w=max(fwidth(q),1e-5);
    if(uGridOn>0.){ vec2 d=abs(fract(q+.5)-.5)/w, e=abs(q)/w; vec2 b=abs(toTat(s.xy)-.5); float R=max(uSize.x,uSize.y), k=uGridOn*(1.-smoothstep(R*.8+4.,R+8.,length(q)))*(1.-uHole*(1.-smoothstep(.49,.53,max(b.x,b.y)))), z=1.-smoothstep(.25,.6,max(w.x,w.y)); vec3 g=uClay>.5?vec3(.22,.2,.34):vec3(1.); c=mix(c,g,(1.-smoothstep(.4,1.3,min(d.x,d.y)))*.55*z*k); c=mix(c,vec3(.42,.26,1.),(1.-smoothstep(.8,1.8,min(e.x,e.y)))*k*.8); }
    if(uBox>0.){ vec2 t=toTat(s.xy), f=max(fwidth(t),1e-5), d=min(abs(t),abs(1.-t))/f, z=min(1.5*f,vec2(.03)); if(t.x>-z.x&&t.x<1.+z.x&&t.y>-z.y&&t.y<1.+z.y){ float k=1.-smoothstep(.5,1.5,min(d.x,d.y)); vec2 u=t*uSize; float al=d.x<d.y?u.y:u.x; c=mix(c,mix(vec3(1.),vec3(.36,.24,.95),step(.5,fract(al/max(uSize.x,uSize.y)*22.))),k*.95); } } }
  o=vec4(c,a);
}`;
const PICKF = `#version 300 es
precision highp float; in vec2 v; in vec3 n1; in vec3 eye; out vec4 o; uniform sampler2D uMask; uniform float uBack;
void main(){ if(texture(uMask,v).r<.5) discard; if(uBack>.5||dot(n1,eye)<0.){ o=vec4(0.); return; } vec2 k=clamp(v,0.,1.)*65535., h=floor(k/256.); o=vec4(h.x,k.x-h.x*256.,h.y,k.y-h.y*256.)/255.; }`;
const BACKF = `#version 300 es
precision highp float; in vec2 v; out vec4 o; uniform float uK;
void main(){ vec2 d=v-vec2(.5,.42); vec3 c=mix(vec3(.215,.215,.225),vec3(.078,.078,.086),smoothstep(.0,.72,length(d*vec2(uK,1.)))); c+=(fract(sin(dot(gl_FragCoord.xy,vec2(12.9898,78.233)))*43758.5453)-.5)/255.; o=vec4(c,1.); }`; // un filo di grana: niente gradini nella sfumatura

const ids = new WeakMap(); let last = 0; const idOf = t => { if (!t) return 0; if (!ids.has(t)) ids.set(t, ++last); return ids.get(t); };
/** Tutto quello da cui dipende la foto tatuata: versione delle texture (rev), quali sono e i valori di ogni disegno. */
export const composeKey = (R, photo, layers, g, look) => [R.rev, idOf(photo), idOf(R.maskT), idOf(R.keepT), g.perCm, ...g.skin, ...layers.flatMap(l => { const q = l.look || look; return [idOf(l.uvT), idOf(l.tex), idOf(l.stex), ...l.grid || [], l.rot, l.w, l.h, l.flip ? 1 : 0, l.skip ? 1 : 0, l.opacity, l.fade ?? 1, l.lit || 0, l.dim || 0, q.age, q.fresh, q.spread, q.sten || 0]; })].join();
/** Rettangolo della foto (in celle: x0, y0, x1, y1) che un disegno puo' toccare, con un margine per i bordi sfumati e il rossore; null se non tocca niente. */
export function spanOf(l, perCm) {
  const [w, h] = l.grid, c = Math.cos(l.rot) / perCm, s = Math.sin(l.rot) / perCm, a = l.w / 2 + .45, b = l.h / 2 + .45, uv = l.uv; let x0 = w, y0 = h, x1 = -1, y1 = -1;
  for (let i = 0, n = w * h; i < n; i++) { const u = uv[i * 2], v = uv[i * 2 + 1]; if (!(Math.abs(c * u + s * v) < a && Math.abs(c * v - s * u) < b)) continue; const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return x1 < 0 ? null : [Math.max(0, x0 - 2), Math.max(0, y0 - 2), Math.min(w, x1 + 3), Math.min(h, y1 + 3)];
}
/** Riquadri che si toccano diventano uno solo. R: [x0, y0, x1, y1, ...] */
export function unite(R) { const L = R.map(r => [...r]); for (let i = 0; i < L.length; i++) for (let j = i + 1; j < L.length; j++) { const a = L[i], b = L[j]; if (a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3]) { L[i] = [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])]; L.splice(j, 1); i = -1; break; } } return L; }
/** Quante volte piu' fitto della foto va dipinto un riquadro largo w x h pixel: quanto serve allo schermo, a passi di due, finche' sta nei pixel concessi. */
export function denser(w, h, need, room, max) { let k = 1; while (k < need && k < 32) k *= 2; return Math.max(1, Math.min(k, Math.sqrt(room / (w * h)), max / Math.max(w, h))); }
const ALL = [0, 0, 1, 1], SHARP = 3200; // SHARP: lato lungo minimo di una foto esportata con un tatuaggio sopra
export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: true, premultipliedAlpha: true, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 non disponibile');
    this.canvas = canvas; this.max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.ink = this.prog(FULL, INK); this.show = this.prog(FULL, SHOW); this.mesh = this.prog(MESHV, MESHF); this.pickP = this.prog(MESHV, PICKF); this.backP = this.prog(FULL, BACKF);
    this.quad = gl.createVertexArray(); gl.bindVertexArray(this.quad);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer()); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.empty = this.uvTexture(new Float32Array([NaN, NaN]), 1, 1);
  }
  prog(vs, fs) {
    const gl = this.gl, p = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) {
      const q = gl.createShader(t); gl.shaderSource(q, s); gl.compileShader(q);
      if (!gl.getShaderParameter(q, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(q)); gl.attachShader(p, q);
    }
    gl.bindAttribLocation(p, 0, 'p'); gl.bindAttribLocation(p, 1, 'q'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  tex(src, { mip = false, premul = false } = {}) { this.rev = (this.rev || 0) + 1;
    const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, premul); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, src); gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    this.par(mip); if (mip) { gl.generateMipmap(gl.TEXTURE_2D); if (this.aniso) gl.texParameterf(gl.TEXTURE_2D, this.aniso.TEXTURE_MAX_ANISOTROPY_EXT, 8); }
    return t;
  }
  par(mip) {
    const gl = this.gl; gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mip ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  }
  del(t) { if (t) this.gl.deleteTexture(t); }
  setPhoto(full, work) { this.rev = (this.rev || 0) + 1; // canvas a piena risoluzione e di lavoro
    this.setAlt(null);
    this.del(this.photoFull); this.del(this.photo); this.photo = this.tex(work, { mip: true }); this.photoFull = full === work ? null : this.tex(full, { mip: true });
    this.work = [work.width, work.height]; this.full = [full.width, full.height]; this.fbo = this.targets(...this.work, this.fbo);
  }
  /** Foto al posto dell'originale (stessa misura di lavoro), per esempio con il vecchio tatuaggio schiarito; null per tornare all'originale. */
  setAlt(c) { this.del(this.alt); this.alt = c ? this.tex(c, { mip: true }) : null; }
  targets(w, h, old) { this.rev = (this.rev || 0) + 1;
    const gl = this.gl; if (old) for (const o of old) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); }
    return [0, 1].map(() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); this.par(true);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f };
    });
  }
  setMask(m, w, h) { this.rev = (this.rev || 0) + 1;
    const gl = this.gl, d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) d[i * 4] = m[i] * 255;
    this.maskW = w; this.del(this.maskT); this.maskT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.maskT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); this.par(false);
  }
  /** Solo un pezzo della maschera (x, y, w, h): mentre si passa il pennello non si rimanda tutta. */
  patchMask(d, x, y, w, h) { this.rev = (this.rev || 0) + 1; const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.maskT); gl.texSubImage2D(gl.TEXTURE_2D, 0, x, y, w, h, gl.RGBA, gl.UNSIGNED_BYTE, d); }
  /** Zona dei tatuaggi gia' presenti da lasciare libera (0..1), o null. */
  setKeep(m, w, h) { this.rev = (this.rev || 0) + 1; const gl = this.gl; this.del(this.keepT); this.keepT = null; if (!m) return; const d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) d[i * 4] = m[i] * 255; this.keepT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.keepT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); this.par(false); }
  uvTexture(uv, w, h, old, ink = null) { this.rev = (this.rev || 0) + 1; // ink: quanto inchiostro passa in ogni cella (0..1), vedi fade in area.js
    const gl = this.gl, d = new Float32Array(w * h * 4); for (let i = 0; i < w * h; i++) if (uv[i * 2] === uv[i * 2]) { d[i * 4] = uv[i * 2]; d[i * 4 + 1] = uv[i * 2 + 1]; d[i * 4 + 2] = 1; }
    for (let i = 0; i < w * h; i++) d[i * 4 + 3] = ink ? ink[i] : 1;
    const t = old || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t;
  }
  /** H, back: altezza davanti e dietro in celle; nrm: normale x, y e spostamento del colore per cella; on: celle da disegnare. */
  setMesh({ H, back, side, on }, w, h) {
    const gl = this.gl, v = new Float32Array(w * h * 4), id = new Uint32Array((w - 1) * (h - 1) * 6); let top = 0, k = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
    for (let i = 0; i < w * h; i++) { if (on[i]) { const x = i % w, y = (i / w) | 0; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } v[i * 4] = i % w; v[i * 4 + 1] = (i / w) | 0; v[i * 4 + 2] = H[i]; v[i * 4 + 3] = back[i]; if (on[i] && H[i] > top) top = H[i]; }
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = y * w + x, l = on[a]; if (!l || on[a + 1] !== l || on[a + w] !== l || on[a + w + 1] !== l) continue; id[k++] = a; id[k++] = a + 1; id[k++] = a + w; id[k++] = a + 1; id[k++] = a + w + 1; id[k++] = a + w; }
    if (!this.mv) { this.mv = gl.createVertexArray(); this.mb = gl.createBuffer(); this.ms = gl.createBuffer(); this.mi = gl.createBuffer(); }
    gl.bindVertexArray(this.mv); [[this.mb, v], [this.ms, side]].forEach(([b, d], n) => { gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, d, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(n); gl.vertexAttribPointer(n, 4, gl.FLOAT, false, 0, 0); });
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.mi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, id.subarray(0, k), gl.DYNAMIC_DRAW); this.mn = k; this.mtop = top; this.mbox = k ? [(x0 + x1 + 1) / 2, (y0 + y1 + 1) / 2, Math.min(1.7, w / (x1 - x0 + 1), h / (y1 - y0 + 1))] : [w / 2, h / 2, 1]; gl.bindVertexArray(null);
  }
  /** Colore del retro per cella (RGBA). */
  setRear(d, w, h) { const gl = this.gl; this.del(this.rearT); this.rearT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.rearT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); this.par(false); }
  bind(P, list) { const gl = this.gl; gl.useProgram(P.p); list.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[n], i); }); gl.activeTexture(gl.TEXTURE0); }
  xf(P, l, g) {
    const gl = this.gl; gl.uniform2f(P.u.uGrid, ...(l ? l.grid : [1, 1]));
    gl.uniform4f(P.u.uXf, l ? Math.cos(l.rot) : 1, l ? Math.sin(l.rot) : 0, l ? g.perCm : 1, 0); gl.uniform2f(P.u.uSize, l ? l.w : 1, l ? l.h : 1); gl.uniform1f(P.u.uFlip, l && l.flip ? -1 : 1);
  }
  /** Dipinge i disegni uno sopra l'altro nei due riquadri fb (w x h pixel); crop: quale pezzo della foto coprono. */
  passes(layers, g, look, photo, fb, w, h, crop = ALL) {
    const gl = this.gl; let src = photo, dst = null, k = 0; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad); gl.viewport(0, 0, w, h);
    for (const l of layers) {
      if (!l.uvT || !l.tex) continue; dst = fb[k & 1]; gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f);
      this.bind(this.ink, [['uPhoto', src], ['uBase', photo], ['uMask', this.maskT], ['uTat', l.tex], ['uUV', l.uvT], ['uKeep', this.keepT || this.empty], ['uStex', l.stex || this.empty]]); gl.uniform1f(this.ink.u.uHasS, l.stex ? 1 : 0); gl.uniform1f(this.ink.u.uSkip, l.skip && this.keepT ? 1 : 0); this.xf(this.ink, l, g); const u = this.ink.u;
      gl.uniform4f(u.uView, 2, 2, -1, -1); gl.uniform4f(u.uCrop, ...crop); gl.uniform4f(u.uSrc, ...(k ? crop : ALL)); gl.uniform3f(u.uSkin, ...g.skin); gl.uniform1f(u.uOpacity, l.opacity * (l.fade ?? 1)); gl.uniform2f(u.uOver, l.lit || 0, l.dim || 0); const q = l.look || look; gl.uniform1f(u.uAge, q.age); gl.uniform1f(u.uFresh, q.fresh); gl.uniform1f(u.uSpread, q.spread); gl.uniform1f(u.uSten, q.sten || 0);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); src = dst.t; k++;
    }
    return { src, dst };
  }
  /** I pezzi di foto con i tatuaggi, dipinti piu' fitti della foto: cosi' un disegno resta nitido anche su una foto piccola o ingrandita. need: pixel dello schermo per pixel della foto; room: pixel concessi in tutto; one: un riquadro solo (3D). Torna [{ tex, r }], r in parti della foto; vuoto se la foto basta. */
  patches(layers, g, look, need, { room = 6e6, one = false } = {}) {
    const on = layers.filter(l => l.uvT && l.tex && l.uv), photo = this.alt || this.photo, [W, H] = this.work; if (need <= 1.01 || !on.length) return [];
    let k = 1; while (k < need && k < 32) k *= 2; const key = [composeKey(this, photo, on, g, look), k, room, one].join('|'); if (this.hi?.key === key) return this.hi.list;
    const cut = on.map(l => { const s = spanOf(l, g.perCm); if (!s) return null; const [w, h] = l.grid, q = 32; return [Math.floor(s[0] / w * W / q) * q, Math.floor(s[1] / h * H / q) * q, Math.min(W, Math.ceil(s[2] / w * W / q) * q), Math.min(H, Math.ceil(s[3] / h * H / q) * q)]; }).filter(Boolean);
    const R = one && cut.length ? [cut.reduce((a, b) => [Math.min(a[0], b[0]), Math.min(a[1], b[1]), Math.max(a[2], b[2]), Math.max(a[3], b[3])])] : unite(cut), old = this.hi?.list || [], gl = this.gl, rev = this.rev;
    const list = R.map((c, i) => { const w = c[2] - c[0], h = c[3] - c[1], d = denser(w, h, k, room / R.length, this.max), pw = Math.round(w * d), ph = Math.round(h * d), r = [c[0] / W, c[1] / H, w / W, h / H]; let o = old[i]; if (!o || o.w !== pw || o.h !== ph) o = { w: pw, h: ph, fb: this.targets(pw, ph, o?.fb) }; const { src } = this.passes(on, g, look, photo, o.fb, pw, ph, r); gl.bindTexture(gl.TEXTURE_2D, src); gl.generateMipmap(gl.TEXTURE_2D); return { ...o, tex: src, r }; });
    for (const o of old.slice(R.length)) this.drop(o.fb); this.rev = rev; gl.bindFramebuffer(gl.FRAMEBUFFER, null); this.hi = { key, list }; return list;
  }
  drop(fb) { for (const o of fb) { this.gl.deleteTexture(o.t); this.gl.deleteFramebuffer(o.f); } }
  /** Applica tutti i tatuaggi. Ritorna la texture risultante. Se dall'ultima volta non e' cambiato niente (si sposta solo la vista) vale quella gia' pronta: rifarla a ogni fotogramma rallentava le animazioni. */
  compose(layers, g, look, full = false) {
    const gl = this.gl, fine = full && this.photoFull && !this.alt, photo = fine ? this.photoFull : this.alt || this.photo, base = fine ? this.full : this.work, grow = full && layers.length ? Math.max(1, Math.min(4, Math.min(SHARP, this.max) / Math.max(...base))) : 1, big = fine || grow > 1, [w, h] = base.map(n => Math.round(n * grow)), fb = big ? this.targets(w, h) : this.fbo;
    const key = full ? '' : composeKey(this, photo, layers, g, look); if (key && this.done?.key === key) return this.done.out;
    if (full) this.done = null; // l'esportazione puo' usare gli stessi riquadri
    const { src, dst } = this.passes(layers, g, look, photo, fb, w, h);
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (!full && dst) { gl.bindTexture(gl.TEXTURE_2D, src); gl.generateMipmap(gl.TEXTURE_2D); }
    const out = { tex: src, w, h, fb: big ? fb : null, dst }; if (key) this.done = { key, out }; return out;
  }
  clear(bg) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(...(bg || [0, 0, 0]), bg ? 1 : 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  /** view: {x,y,s} in pixel del canvas: angolo in alto a sinistra e scala rispetto alla foto di lavoro. */
  /** o.cut: ridisegna solo la parte a sinistra di questo pixel, senza pulire il resto (confronto prima/dopo). */
  draw(tex, view, sel, g, o) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height; if (o.cut === undefined) this.clear(o.bg); else { gl.enable(gl.SCISSOR_TEST); gl.scissor(0, 0, Math.max(0, Math.round(o.cut)), H); } gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad);
    this.bind(this.show, [['uImg', tex], ['uMask', this.maskT], ['uUV', sel ? sel.uvT : this.empty]]); this.xf(this.show, sel, g); const u = this.show.u;
    gl.uniform1f(u.uGridOn, +o.grid || 0); gl.uniform1f(u.uHole, o.hole || 0); gl.uniform1f(u.uBox, o.box ? 1 : 0); gl.uniform1f(u.uTint, o.tint ? this.maskW / (this.work[0] * view.s) : 0); gl.uniform1f(u.uLine, 1.1 * Math.min(2, globalThis.devicePixelRatio || 1)); const sx = 2 * view.s * this.work[0] / W, sy = -2 * view.s * this.work[1] / H, ox = 2 * view.x / W - 1, oy = 1 - 2 * view.y / H;
    for (const { tex: t, r } of [{ tex, r: ALL }, ...(o.hi || [])]) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform4f(u.uCrop, ...r); gl.uniform4f(u.uSrc, ...r); gl.uniform4f(u.uView, sx * r[2], sy * r[3], ox + sx * r[0], oy + sy * r[1]); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.disable(gl.SCISSOR_TEST);
  }
  /** c: { rx, ry, z, x, y, pop }: angoli, zoom, spostamento in quote dello schermo, 0 = foto piatta e 1 = volume pieno. */
  /** Pixel per cella; il corpo si centra e riempie la vista man mano che esce dalla foto (pop). */
  scale3(c, g, W, H) { return c.z * .92 * Math.min(W / g.grid[0], H / g.grid[1]) * (1 + (this.mbox[2] - 1) * c.pop); }
  cam(P, c, g, W, H, pick) {
    const gl = this.gl, u = P.u, [gw, gh] = g.grid, a = Math.cos(c.ry), b = Math.sin(c.ry), e = Math.cos(c.rx), d = Math.sin(c.rx), s = 2 * this.scale3(c, g, W, H), [X, Y] = this.mbox;
    gl.uniformMatrix3fv(u.uRot, false, [a, b * d, -b * e, 0, e, d, b, -a * d, a * e]); gl.uniform4f(u.uCam, s / W, s / H, Math.max(gw, gh) * 3, 0); gl.uniform3f(u.uC, gw / 2 + (X - gw / 2) * c.pop, -gh / 2 - (Y - gh / 2) * c.pop, this.mtop * .5); gl.uniform2f(u.uCells, gw, gh); gl.uniform1f(u.uPop, c.pop);
    if (pick) { gl.uniform4f(u.uCam, s, s, Math.max(gw, gh) * 3, 0); gl.uniform2f(u.uPick, c.x * W - pick[0] * 2 + W, c.y * H + pick[1] * 2 - H); } else gl.uniform2f(u.uPick, c.x, c.y);
  }
  sheets(P) { const gl = this.gl; gl.bindVertexArray(this.mv); for (const k of [0, 1]) { gl.uniform1f(P.u.uBack, k); gl.drawElements(gl.TRIANGLES, this.mn, gl.UNSIGNED_INT, 0); } gl.bindVertexArray(null); }
  draw3d(tex, c, sel, g, o) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height; this.clear([.078, .078, .086]); gl.colorMask(true, true, true, false); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad); gl.useProgram(this.backP.p); gl.uniform4f(this.backP.u.uView, 2, -2, -1, 1); gl.uniform4f(this.backP.u.uCrop, ...ALL); gl.uniform1f(this.backP.u.uK, W / H); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); gl.enable(gl.SAMPLE_ALPHA_TO_COVERAGE); const P = this.mesh; this.bind(P, [['uImg', tex], ['uMask', this.maskT], ['uRear', this.rearT], ['uUV', sel ? sel.uvT : this.empty], ['uHi', o.hi?.[0]?.tex || this.empty]]); gl.uniform4f(P.u.uHiR, ...(o.hi?.[0]?.r || [0, 0, 0, 0])); this.xf(P, sel, g); this.cam(P, c, g, W, H);
    gl.uniform1f(P.u.uClay, o.clay ? 1 : 0); gl.uniform1f(P.u.uGridOn, +o.grid || 0); gl.uniform1f(P.u.uHole, o.hole || 0); gl.uniform1f(P.u.uBox, o.box ? 1 : 0); this.sheets(P); gl.disable(gl.SAMPLE_ALPHA_TO_COVERAGE); gl.disable(gl.DEPTH_TEST); gl.colorMask(true, true, true, true);
  }
  /** Punto della foto (0..1) sotto un pixel della vista 3D, o null. */
  pick3d(c, g, x, y) {
    const gl = this.gl; if (!this.mn) return null; if (!this.pf) { this.pf = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, this.pf); for (const [a, f] of [[gl.COLOR_ATTACHMENT0, gl.RGBA8], [gl.DEPTH_ATTACHMENT, gl.DEPTH_COMPONENT16]]) { const b = gl.createRenderbuffer(); gl.bindRenderbuffer(gl.RENDERBUFFER, b); gl.renderbufferStorage(gl.RENDERBUFFER, f, 1, 1); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, a, gl.RENDERBUFFER, b); } }
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.pf); gl.viewport(0, 0, 1, 1); gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL); this.bind(this.pickP, [['uMask', this.maskT]]); this.cam(this.pickP, c, g, this.canvas.width, this.canvas.height, [x, y]); this.sheets(this.pickP);
    const d = new Uint8Array(4); gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.disable(gl.DEPTH_TEST); return d[0] + d[1] + d[2] + d[3] ? [(d[0] * 256 + d[1]) / 65535, (d[2] * 256 + d[3]) / 65535] : null;
  }
  /** Immagine finale a piena risoluzione. */
  export(layers, g, look, big = true) {
    const gl = this.gl, r = this.compose(layers, g, look, big), d = new Uint8ClampedArray(r.w * r.h * 4); let f = r.dst && r.dst.f, tmp;
    if (!f) { tmp = f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, r.tex, 0); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.readPixels(0, 0, r.w, r.h, gl.RGBA, gl.UNSIGNED_BYTE, d); gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    if (r.fb) for (const o of r.fb) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); } if (tmp) gl.deleteFramebuffer(tmp);
    const c = document.createElement('canvas'); c.width = r.w; c.height = r.h; c.getContext('2d').putImageData(new ImageData(d, r.w, r.h), 0, 0); return c;
  }
}
