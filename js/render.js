// Rendering WebGL2: compone l'inchiostro nella pelle, mostra foto, griglia e vista 3D.
const FULL = `#version 300 es
in vec2 p; out vec2 v; uniform vec4 uView; // foto -> schermo: scala.xy, offset.xy
void main(){ v=p; vec2 q=p*uView.xy+uView.zw; gl_Position=vec4(q,0.,1.); }`;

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
uniform vec4 uXf; uniform vec2 uSize; uniform float uFlip; // uXf: cos, sin, griglia/cm
vec2 toTat(vec2 uv){ vec2 c=uv/uXf.z; c=vec2(uXf.x*c.x+uXf.y*c.y,-uXf.y*c.x+uXf.x*c.y); c.x*=uFlip; return c/uSize+.5; }`;

const INK = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o;
uniform sampler2D uPhoto,uBase,uMask,uTat;
uniform vec3 uSkin; uniform float uOpacity,uAge,uFresh,uSpread;
${UVLIB}
vec3 lin(vec3 c){ return mix(c/12.92,pow((c+.055)/1.055,vec3(2.4)),step(.04045,c)); }
vec3 srgb(vec3 c){ c=clamp(c,0.,1.); return mix(c*12.92,1.055*pow(c,vec3(1./2.4))-.055,step(.0031308,c)); }
float lum(vec3 c){ return dot(c,vec3(.2126,.7152,.0722)); }
vec4 tat(vec2 t,vec2 dx,vec2 dy){ if(t.x<0.||t.y<0.||t.x>1.||t.y>1.) return vec4(0.); return textureGrad(uTat,t,dx,dy); }
void main(){
  vec3 src=texture(uPhoto,v).rgb; o=vec4(src,1.);
  vec3 s=skinUV(v); vec2 t=toTat(s.xy);
  vec2 dx=dFdx(t), dy=dFdy(t);
  if(s.z<=0.||any(lessThan(t,vec2(-.25)))||any(greaterThan(t,vec2(1.25)))) return;
  float m=smoothstep(.35,.75,texture(uMask,v).r);
  // il pigmento si allarga un poco nel derma: media su un disco misurato in cm
  vec2 rad=uSpread/uSize; vec4 k=tat(t,dx,dy)*1.5; float W=1.5;
  for(int i=0;i<12;i++){ float a=float(i)*2.39996, r=sqrt((float(i)+.5)/12.); k+=tat(t+rad*r*vec2(cos(a),sin(a)),dx,dy); W+=1.; }
  k/=W; { float d=1.-pow(1.-min(k.a,1.),1.5); k*=d/max(k.a,1e-4); } // densita' ottica
  vec3 S=lin(src), low=lin(textureLod(uBase,v,4.).rgb);
  float a=k.a*uOpacity*m; vec3 c=k.a>.002?lin(clamp(k.rgb/k.a,0.,1.)):vec3(0.);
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
  o=vec4(srgb(r),1.);
}`;

const SHOW = `#version 300 es
precision highp float; precision highp sampler2D;
in vec2 v; out vec4 o; uniform sampler2D uImg,uMask; uniform float uGridOn,uBox,uTint;
${UVLIB}
void main(){
  vec3 c=texture(uImg,v).rgb; vec3 s=skinUV(v); float m=smoothstep(.35,.75,texture(uMask,v).r);
  if(uTint>0.){ float r=texture(uMask,v).r, e=abs(r-.5)/max(fwidth(r),1e-4); c=mix(mix(c,vec3(dot(c,vec3(.33))),.75)*.38,c,m); c=mix(c,vec3(.62,.5,1.),(1.-smoothstep(1.,2.2,e))*step(.02,fwidth(r))); }
  if(s.z>0.){
    vec2 q=s.xy/uXf.z, w=fwidth(q);
    if(uGridOn>0.){ vec2 d=abs(fract(q+.5)-.5)/max(w,1e-5); float l=1.-smoothstep(.4,1.3,min(d.x,d.y)); vec2 e=abs(q)/max(w,1e-5); float ax=1.-smoothstep(.8,1.8,min(e.x,e.y));
      float vis=1.-smoothstep(.25,.6,max(w.x,w.y)); float R=max(uSize.x,uSize.y); vis*=1.-smoothstep(R*.8+2.,R+4.,length(q)); m*=1.-smoothstep(R*.8+2.,R+4.,length(q)); c=mix(c,vec3(1.),l*.55*vis*m); c=mix(c,vec3(.36,.24,.95),ax*m); }
    if(uBox>0.){ vec2 t=toTat(s.xy), f=max(fwidth(t),1e-5), d=min(abs(t),abs(1.-t))/f; vec2 z=min(1.5*f,vec2(.03)); bool in1=t.x>-z.x&&t.x<1.+z.x&&t.y>-z.y&&t.y<1.+z.y;
      if(in1){ float l=1.-smoothstep(.5,1.5,min(d.x,d.y)); vec2 u=t*uSize; float along=d.x<d.y?u.y:u.x; float dash=step(.5,fract(along/max(uSize.x,uSize.y)*22.)); c=mix(c,mix(vec3(1.),vec3(.36,.24,.95),dash),l*.95*m); } }
  }
  o=vec4(c,1.);
}`;

const MESHV = `#version 300 es
in vec4 p; out vec2 v; out float rim; uniform mat3 uRot; uniform vec4 uCam; uniform vec3 uC; uniform vec2 uGrid; // uCam: scala.xy, distanza
void main(){ v=(p.xy+.5)/uGrid; rim=p.w; vec3 q=uRot*(vec3(p.x,-p.y,p.z)-uC); float w=uCam.z-q.z; gl_Position=vec4(q.xy*uCam.xy*uCam.z,(q.z/uCam.z)*-.3*w,w); }`;
const MESHF = `#version 300 es
precision highp float; in vec2 v; in float rim; out vec4 o; uniform sampler2D uImg,uMask;
void main(){ if(rim<.3||texture(uMask,v).r<.62) discard; o=vec4(texture(uImg,v).rgb,1.); }`;

export class Renderer {
  constructor(canvas) {
    const gl = this.gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
    if (!gl) throw new Error('WebGL2 non disponibile');
    this.canvas = canvas; this.max = Math.min(gl.getParameter(gl.MAX_TEXTURE_SIZE), 8192);
    this.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
    this.ink = this.prog(FULL, INK); this.show = this.prog(FULL, SHOW); this.mesh = this.prog(MESHV, MESHF);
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
    gl.bindAttribLocation(p, 0, 'p'); gl.linkProgram(p); if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
    const u = {}; for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) { const n = gl.getActiveUniform(p, i).name; u[n] = gl.getUniformLocation(p, n); }
    return { p, u };
  }
  tex(src, { mip = false, premul = false } = {}) {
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
  setPhoto(full, work) { // canvas a piena risoluzione e di lavoro
    this.setAlt(null);
    this.del(this.photoFull); this.del(this.photo); this.photo = this.tex(work, { mip: true }); this.photoFull = full === work ? null : this.tex(full, { mip: true });
    this.work = [work.width, work.height]; this.full = [full.width, full.height]; this.fbo = this.targets(...this.work, this.fbo);
  }
  /** Foto al posto dell'originale (stessa misura di lavoro), per esempio con il vecchio tatuaggio schiarito; null per tornare all'originale. */
  setAlt(c) { this.del(this.alt); this.alt = c ? this.tex(c, { mip: true }) : null; }
  targets(w, h, old) {
    const gl = this.gl; if (old) for (const o of old) { gl.deleteTexture(o.t); gl.deleteFramebuffer(o.f); }
    return [0, 1].map(() => {
      const t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texStorage2D(gl.TEXTURE_2D, Math.floor(Math.log2(Math.max(w, h))) + 1, gl.RGBA8, w, h); this.par(true);
      const f = gl.createFramebuffer(); gl.bindFramebuffer(gl.FRAMEBUFFER, f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0); return { t, f };
    });
  }
  setMask(m, w, h) {
    const gl = this.gl, d = new Uint8Array(w * h * 4); for (let i = 0; i < w * h; i++) d[i * 4] = m[i] * 255;
    this.del(this.maskT); this.maskT = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, this.maskT); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, d); this.par(false);
  }
  uvTexture(uv, w, h, old) {
    const gl = this.gl, d = new Float32Array(w * h * 4); for (let i = 0; i < w * h; i++) if (uv[i * 2] === uv[i * 2]) { d[i * 4] = uv[i * 2]; d[i * 4 + 1] = uv[i * 2 + 1]; d[i * 4 + 2] = 1; }
    const t = old || gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, d);
    for (const k of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, k, gl.NEAREST); return t;
  }
  setMesh(H, w, h, lab, rim) { // rim: 0 sul profilo, 1 al centro del corpo; sotto .3 la pelle e' di taglio e non si disegna
    const gl = this.gl, v = new Float32Array(w * h * 4); let top = 0;
    for (let i = 0; i < w * h; i++) { v[i * 4] = i % w; v[i * 4 + 1] = (i / w) | 0; v[i * 4 + 2] = H[i]; v[i * 4 + 3] = rim[i]; if (H[i] > top) top = H[i]; }
    const id = new Uint32Array((w - 1) * (h - 1) * 6); let k = 0;
    for (let y = 0; y < h - 1; y++) for (let x = 0; x < w - 1; x++) { const a = y * w + x; const c = [a, a + 1, a + w, a + w + 1], on = c.filter(j => lab[j]); if (!on.length || on.some(j => lab[j] !== lab[on[0]])) continue; id.set([a, a + 1, a + w, a + 1, a + w + 1, a + w], k); k += 6; }
    if (!this.mv) { this.mv = gl.createVertexArray(); this.mb = gl.createBuffer(); this.mi = gl.createBuffer(); }
    gl.bindVertexArray(this.mv); gl.bindBuffer(gl.ARRAY_BUFFER, this.mb); gl.bufferData(gl.ARRAY_BUFFER, v, gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 4, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, this.mi); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, id.subarray(0, k), gl.DYNAMIC_DRAW); this.mn = k; this.mtop = top; gl.bindVertexArray(null);
  }
  bind(P, list) { const gl = this.gl; gl.useProgram(P.p); list.forEach(([n, t], i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(P.u[n], i); }); gl.activeTexture(gl.TEXTURE0); }
  xf(P, l, g) {
    const gl = this.gl; gl.uniform2f(P.u.uGrid, ...(l ? l.grid : [1, 1]));
    gl.uniform4f(P.u.uXf, l ? Math.cos(l.rot) : 1, l ? Math.sin(l.rot) : 0, l ? g.perCm : 1, 0); gl.uniform2f(P.u.uSize, l ? l.w : 1, l ? l.h : 1); gl.uniform1f(P.u.uFlip, l && l.flip ? -1 : 1);
  }
  /** Applica tutti i tatuaggi. Ritorna la texture risultante. */
  compose(layers, g, look, full = false) {
    const gl = this.gl, big = full && this.photoFull && !this.alt, photo = big ? this.photoFull : this.alt || this.photo, [w, h] = big ? this.full : this.work, fb = big ? this.targets(w, h) : this.fbo;
    let src = photo, dst = null, k = 0; gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad); gl.viewport(0, 0, w, h);
    for (const l of layers) {
      if (!l.uvT || !l.tex) continue; dst = fb[k & 1]; k++; gl.bindFramebuffer(gl.FRAMEBUFFER, dst.f);
      this.bind(this.ink, [['uPhoto', src], ['uBase', photo], ['uMask', this.maskT], ['uTat', l.tex], ['uUV', l.uvT]]); this.xf(this.ink, l, g); const u = this.ink.u;
      gl.uniform4f(u.uView, 2, 2, -1, -1); gl.uniform3f(u.uSkin, ...g.skin); gl.uniform1f(u.uOpacity, l.opacity); gl.uniform1f(u.uAge, look.age); gl.uniform1f(u.uFresh, look.fresh); gl.uniform1f(u.uSpread, look.spread);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); src = dst.t;
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null); if (!full && dst) { gl.bindTexture(gl.TEXTURE_2D, src); gl.generateMipmap(gl.TEXTURE_2D); }
    return { tex: src, w, h, fb: big ? fb : null, dst };
  }
  clear(bg) { const gl = this.gl; gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, this.canvas.width, this.canvas.height); gl.clearColor(...bg, 1); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT); }
  /** view: {x,y,s} in pixel del canvas: angolo in alto a sinistra e scala rispetto alla foto di lavoro. */
  draw(tex, view, sel, g, o) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height; this.clear(o.bg); gl.disable(gl.DEPTH_TEST); gl.bindVertexArray(this.quad);
    this.bind(this.show, [['uImg', tex], ['uMask', this.maskT], ['uUV', sel ? sel.uvT : this.empty]]); this.xf(this.show, sel, g); const u = this.show.u;
    gl.uniform4f(u.uView, 2 * view.s * this.work[0] / W, -2 * view.s * this.work[1] / H, 2 * view.x / W - 1, 1 - 2 * view.y / H);
    gl.uniform1f(u.uGridOn, o.grid ? 1 : 0); gl.uniform1f(u.uBox, o.box ? 1 : 0); gl.uniform1f(u.uTint, o.tint ? 1 : 0); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }
  draw3d(tex, rx, ry, zoom, g, bg) {
    const gl = this.gl, W = this.canvas.width, H = this.canvas.height, [gw, gh] = g.grid; this.clear(bg); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    this.bind(this.mesh, [['uImg', tex], ['uMask', this.maskT]]); const u = this.mesh.u, a = Math.cos(ry), b = Math.sin(ry), c = Math.cos(rx), d = Math.sin(rx);
    gl.uniformMatrix3fv(u.uRot, false, [a, b * d, -b * c, 0, c, d, b, -a * d, a * c]); const s = zoom * 2 * .92 * Math.min(W / gw, H / gh);
    gl.uniform4f(u.uCam, s / W, s / H, Math.max(gw, gh) * 3, 0); gl.uniform3f(u.uC, gw / 2, -gh / 2, this.mtop * .5); gl.uniform2f(u.uGrid, gw, gh);
    gl.bindVertexArray(this.mv); gl.drawElements(gl.TRIANGLES, this.mn, gl.UNSIGNED_INT, 0); gl.bindVertexArray(null);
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
