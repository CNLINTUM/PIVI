// A small WebGL2 renderer written for PIVI's outputs: a point cloud that can move along its own forecast, screen-space
// track ribbons read from a float texture, the input photo as a plane in the camera frustum, a metric floor grid, and bloom.
const CM = `
vec3 plasma(float t){t=clamp(t,0.,1.);const vec3 a=vec3(.0587,.0233,.5433),b=vec3(2.1765,.2384,.7540),c=vec3(-2.6895,-7.4559,3.1108),d=vec3(6.1303,42.3462,-28.5189),e=vec3(-11.1074,-82.6663,60.1398),f=vec3(10.0231,71.4136,-54.0722),g=vec3(-3.6587,-22.9315,18.1919);return clamp(a+t*(b+t*(c+t*(d+t*(e+t*(f+t*g))))),0.,1.);}
vec3 magma(float t){t=clamp(t,0.,1.);const vec3 a=vec3(-.0021,-.0007,-.0054),b=vec3(.2517,.6775,2.4940),c=vec3(8.3537,-3.5777,.3145),d=vec3(-27.6687,14.2647,-13.6492),e=vec3(52.1761,-27.9436,12.9442),f=vec3(-50.7685,29.0466,4.2342),g=vec3(18.6557,-11.4898,-5.6020);return clamp(a+t*(b+t*(c+t*(d+t*(e+t*(f+t*g))))),0.,1.);}
vec3 lin(vec3 c){return c*c;}`;
const HEAD = `#version 300 es
precision highp float;precision highp int;precision highp sampler2D;
`;
const POINT_VS = HEAD + CM + `
layout(location=0) in vec3 aPos;layout(location=1) in vec3 aPlane;layout(location=2) in vec3 aRgb;layout(location=3) in vec3 aPca;layout(location=4) in float aAff;layout(location=5) in float aCls;layout(location=6) in float aRnd;
uniform mat4 uVP;uniform vec3 uEye;uniform vec2 uRes;uniform float uLift,uSize,uAlpha,uReveal,uMove,uRefine,uDim,uMoving;uniform vec4 uMix;uniform int uHasTrk;uniform sampler2D uRaw,uRef;uniform float uSel;uniform float uFocal;uniform float uWhite;uniform vec3 uSweep;
out vec4 vCol;out float vHard;
void main(){
  vec3 p=aPos;
  if(uHasTrk==1&&uMove>0.){int K=textureSize(uRaw,0).x;float s=clamp(uMove,0.,float(K-1));int i=int(floor(s));int j=min(i+1,K-1);float f=s-float(i);
    vec3 r=mix(texelFetch(uRaw,ivec2(i,gl_VertexID),0).xyz,texelFetch(uRaw,ivec2(j,gl_VertexID),0).xyz,f);
    vec3 h=mix(texelFetch(uRef,ivec2(i,gl_VertexID),0).xyz,texelFetch(uRef,ivec2(j,gl_VertexID),0).xyz,f);p=mix(r,h,uRefine);}
  float l=clamp(uLift*1.35-aRnd*.35,0.,1.);l=l*l*(3.-2.*l);
  p=mix(aPlane,p,l);
  gl_Position=uVP*vec4(p,1.);
  float d=length(p-uEye);
  float rv=smoothstep(aRnd*.8,aRnd*.8+.2,uReveal);
  vec3 c=aRgb;c=mix(c,aPca,uMix.x);c=mix(c,magma(.08+.92*aAff),uMix.y);c=mix(c,vec3(1.),uWhite);
  float a=uAlpha*rv;a*=mix(1.,aCls>.5?1.:uDim,uMoving);
  if(uMix.y>.5)a*=mix(.45,1.,aAff);
  bool sel=abs(float(gl_VertexID)-uSel)<.5;
  gl_PointSize=max(1.5,uSize*uFocal*uRes.y/d)*(sel?2.2:1.)*(.4+.6*rv);
  if(sel){c=vec3(1.);a=1.;}
  vCol=vec4(lin(c)*1.0,a);vHard=sel?1.:0.;
}`;
const POINT_FS = HEAD + `in vec4 vCol;in float vHard;uniform float uGlow;out vec4 o;void main(){vec2 q=gl_PointCoord*2.-1.;float r=dot(q,q);if(r>1.)discard;float a=vCol.a*smoothstep(1.,.62,r);if(a<.01)discard;o=vec4(vCol.rgb*a,a*(1.-uGlow));}`;
const TRACK_VS = HEAD + CM + `
layout(location=0) in float iRow;layout(location=1) in float iAmp;
uniform mat4 uVP;uniform vec2 uRes;uniform sampler2D uRaw,uRef;uniform float uRefine,uHead,uTail,uWidth,uAlpha,uSub,uTint,uHeadGlow;uniform sampler2D uCol;uniform float uRel[20];uniform int uK;
out vec4 vC;out float vSide;
vec3 at(float s){int i=int(floor(s));i=clamp(i,0,uK-1);int j=min(i+1,uK-1);float f=s-float(i);
 int r=int(iRow);vec3 a0=mix(texelFetch(uRaw,ivec2(max(i-1,0),r),0).xyz,texelFetch(uRef,ivec2(max(i-1,0),r),0).xyz,uRefine);
 vec3 a=mix(texelFetch(uRaw,ivec2(i,r),0).xyz,texelFetch(uRef,ivec2(i,r),0).xyz,uRefine);
 vec3 b=mix(texelFetch(uRaw,ivec2(j,r),0).xyz,texelFetch(uRef,ivec2(j,r),0).xyz,uRefine);
 return mix(a,b,f);}
void main(){
  int seg=gl_VertexID/6;int v=gl_VertexID%6;float end=(v==1||v==2||v==4)?1.:0.;float side=(v==0||v==1||v==3)?-1.:1.;if(v==3){end=0.;side=1.;} if(v==4){end=1.;side=-1.;} if(v==5){end=1.;side=1.;}
  if(v==0){end=0.;side=-1.;} if(v==1){end=1.;side=-1.;} if(v==2){end=0.;side=1.;}
  float S=float(uK-1);float n=S*uSub;
  float s0=float(seg)/n*S,s1=float(seg+1)/n*S;
  vec3 P0=at(s0),P1=at(s1);
  vec4 c0=uVP*vec4(P0,1.),c1=uVP*vec4(P1,1.);
  float u=mix(s0,s1,end)/S;
  vec4 c=mix(c0,c1,end);
  vec2 d=(c1.xy/c1.w-c0.xy/c0.w)*uRes;float L=length(d);d=L>1e-4?d/L:vec2(1.,0.);
  vec2 nrm=vec2(-d.y,d.x);
  float w=uWidth*mix(.45,1.,u)*(c.w>.0?1.:0.);
  float vis=smoothstep(uHead,uHead-.015,u)*smoothstep(uTail-.12,uTail,u);
  float hd=exp(-pow((u-uHead)/.05,2.))*uHeadGlow;
  c.xy+=nrm*side*(w+hd*1.2)*c.w/uRes;
  gl_Position=c;
  vec3 col=plasma(.02+.96*pow(u,1.15));
  if(uTint>0.)col=mix(col,texelFetch(uCol,ivec2(0,int(iRow)),0).rgb,uTint);
  col=lin(col)*(1.+hd*1.5);
  vC=vec4(col,uAlpha*iAmp*vis*mix(.45,1.,u));vSide=side;
}`;
const TRACK_FS = HEAD + `in vec4 vC;in float vSide;uniform float uGlow;out vec4 o;void main(){float a=vC.a*smoothstep(1.,.5,abs(vSide));if(a<.004)discard;o=vec4(vC.rgb*a,a*(1.-uGlow));}`;
const SEG_VS = HEAD + `layout(location=0) in vec3 a;layout(location=1) in vec3 b;layout(location=2) in vec4 ca;layout(location=3) in vec4 cb;layout(location=4) in float wd;uniform mat4 uVP;uniform vec2 uRes;out vec4 vC;out float vS;
void main(){int v=gl_VertexID;float e=(v==1||v==4||v==5)?1.:0.;float s=(v==0||v==1||v==4)?-1.:1.;vec4 p0=uVP*vec4(a,1.),p1=uVP*vec4(b,1.);vec4 c=mix(p0,p1,e);vec2 d=(p1.xy/p1.w-p0.xy/p0.w)*uRes;float L=length(d);d=L>1e-4?d/L:vec2(1.,0.);c.xy+=vec2(-d.y,d.x)*s*wd*c.w/uRes;gl_Position=c;vec4 k=mix(ca,cb,e);vC=vec4(k.rgb*k.rgb,k.a);vS=s;}`;
const SEG_FS = HEAD + `in vec4 vC;in float vS;uniform float uGlow;out vec4 o;void main(){float a=vC.a*smoothstep(1.,.4,abs(vS));o=vec4(vC.rgb*a,a*(1.-uGlow));}`;
const PHOTO_VS = HEAD + `layout(location=0) in vec3 p;layout(location=1) in vec2 t;uniform mat4 uVP;out vec2 vT;void main(){vT=t;gl_Position=uVP*vec4(p,1.);}`;
const PHOTO_FS = HEAD + `in vec2 vT;uniform sampler2D uA,uB;uniform float uAlpha,uMixB,uSat,uGain;out vec4 o;void main(){vec3 a=texture(uA,vT).rgb,b=texture(uB,vT).rgb;vec3 c=mix(a,b,uMixB);c=mix(vec3(dot(c,vec3(.3,.59,.11))),c,uSat)*uGain;vec2 e=smoothstep(vec2(0.),vec2(.035),vT)*smoothstep(vec2(0.),vec2(.035),1.-vT);float m=e.x*e.y;o=vec4(c*c,1.)*uAlpha*m;}`;
const GRID_VS = HEAD + `layout(location=0) in vec2 p;uniform mat4 uVP;uniform vec3 uC;uniform float uR;out vec2 vP;void main(){vP=uC.xy+p*uR;gl_Position=uVP*vec4(vP,uC.z,1.);}`;
const GRID_FS = HEAD + `in vec2 vP;uniform vec3 uC;uniform float uR,uAlpha;uniform vec3 uCol;out vec4 o;float ln(vec2 p,float s){vec2 g=abs(fract(p/s-.5)-.5)/fwidth(p/s);return 1.-min(min(g.x,g.y),1.);}void main(){float d=length(vP-uC.xy)/uR;float f=smoothstep(1.,.15,d);float a=(ln(vP,.1)*.35+ln(vP,.5)*.65)*f*uAlpha;o=vec4(uCol*a,a);}`;
const FULL_VS = HEAD + `out vec2 v;void main(){vec2 p=vec2((gl_VertexID<<1)&2,gl_VertexID&2);v=p;gl_Position=vec4(p*2.-1.,0.,1.);}`;
const BG_FS = HEAD + `in vec2 v;uniform vec3 uA,uB;uniform vec2 uCtr;uniform float uAsp;out vec4 o;void main(){vec2 q=(v-uCtr)*vec2(uAsp,1.);float r=length(q);vec3 c=mix(uA,uB,smoothstep(0.,1.15,r));o=vec4(c*c,1.);}`;
const DOWN_FS = HEAD + `in vec2 v;uniform sampler2D uT;uniform vec2 uPx;uniform float uTh;out vec4 o;void main(){vec3 c=vec3(0.);for(int i=0;i<4;i++){vec2 d=vec2(float(i&1)-.5,float(i>>1)-.5)*2.;c+=texture(uT,v+d*uPx).rgb;}c*=.25;float m=max(c.r,max(c.g,c.b));c*=smoothstep(uTh,uTh+.45,m);o=vec4(c,1.);}`;
const BLUR_FS = HEAD + `in vec2 v;uniform sampler2D uT;uniform vec2 uD;out vec4 o;void main(){vec3 c=texture(uT,v).rgb*.227;c+=(texture(uT,v+uD*1.385).rgb+texture(uT,v-uD*1.385).rgb)*.316;c+=(texture(uT,v+uD*3.231).rgb+texture(uT,v-uD*3.231).rgb)*.0703;o=vec4(c,1.);}`;
const COMP_FS = HEAD + `in vec2 v;uniform sampler2D uT,uB1,uB2;uniform float uBloom,uVig,uTime;out vec4 o;float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233))+uTime)*43758.5453);}void main(){vec3 c=texture(uT,v).rgb;c+=(texture(uB1,v).rgb*.6+texture(uB2,v).rgb*.8)*uBloom;vec2 q=v-.5;c*=1.-uVig*smoothstep(.25,.95,dot(q,q)*2.2);c=c/(1.+max(vec3(0.),c-.85)*.6);c=sqrt(max(c,0.));c+=(h(gl_FragCoord.xy)-.5)*.018;o=vec4(c,1.);}`;

// ---------- small vector maths (column-major 4x4) ----------
export const V = {
  sub: (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], add: (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul: (a, s) => [a[0] * s, a[1] * s, a[2] * s],
  dot: (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], len: (a) => Math.hypot(a[0], a[1], a[2]), mix: (a, b, t) => a.map((v, i) => v + (b[i] - v) * t),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], norm: (a) => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; },
};
function mul4(a, b) { const o = new Float32Array(16); for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3]; return o; }
function lookAt(e, t, u) { const z = V.norm(V.sub(e, t)), x = V.norm(V.cross(u, z)), y = V.cross(z, x); return new Float32Array([x[0], y[0], z[0], 0, x[1], y[1], z[1], 0, x[2], y[2], z[2], 0, -V.dot(x, e), -V.dot(y, e), -V.dot(z, e), 1]); }
function persp(tanY, asp, n, f, ox, oy) { const o = new Float32Array(16); o[0] = 1 / (tanY * asp); o[5] = 1 / tanY; o[8] = -ox; o[9] = -oy; o[10] = (f + n) / (n - f); o[11] = -1; o[14] = 2 * f * n / (n - f); return o; }

export class Stage {
  constructor(canvas, opt = {}) {
    this.canvas = canvas;
    const gl = this.gl = canvas.getContext('webgl2', { antialias: false, alpha: false, powerPreference: 'high-performance' });
    if (!gl) throw new Error('WebGL2 is not available');
    this.maxDpr = opt.maxDpr || 2;
    this.hdr = !!gl.getExtension('EXT_color_buffer_float') || !!gl.getExtension('EXT_color_buffer_half_float');
    gl.getExtension('OES_texture_float_linear');
    const P = (v, f) => this.program(v, f);
    this.p = { point: P(POINT_VS, POINT_FS), track: P(TRACK_VS, TRACK_FS), seg: P(SEG_VS, SEG_FS), photo: P(PHOTO_VS, PHOTO_FS), grid: P(GRID_VS, GRID_FS), bg: P(FULL_VS, BG_FS), down: P(FULL_VS, DOWN_FS), blur: P(FULL_VS, BLUR_FS), comp: P(FULL_VS, COMP_FS) };
    this.empty = gl.createVertexArray();
    this.segBuf = gl.createBuffer(); this.segVao = gl.createVertexArray();
    gl.bindVertexArray(this.segVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.segBuf);
    [[0, 3, 0], [1, 3, 12], [2, 4, 24], [3, 4, 40], [4, 1, 56]].forEach(([l, n, o]) => { gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, gl.FLOAT, false, 60, o); gl.vertexAttribDivisor(l, 1); });
    this.gridVao = gl.createVertexArray(); gl.bindVertexArray(this.gridVao); const gb = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, gb); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    this.photoVao = gl.createVertexArray(); this.photoBuf = gl.createBuffer(); gl.bindVertexArray(this.photoVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.photoBuf); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 3, gl.FLOAT, false, 20, 0); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 2, gl.FLOAT, false, 20, 12);
    gl.bindVertexArray(null);
    this.nullTex = this.floatTex(1, 1, new Float32Array(4));
    this.frames = 0;
    this.segs = [];
    this.cam = { eye: [1, -1, 1], target: [0, 0, 0], up: [0, 0, 1], tan: 0.56, ox: 0, oy: 0 };
    this.s = { lift: 1, reveal: 1, size: 0.0075, alpha: 1, mixPca: 0, mixAff: 0, dim: 1, moving: 0, move: 0, refine: 1, sel: -1, glow: 0, track: 1, head: 1, tail: 0, width: 1.6, tint: 0, headGlow: 0, photo: 0, photoMix: 0, photoSat: 1, photoGain: 1, grid: 0, gridCol: [1, 1, 1], white: 0, pglow: 0.12, fill: 0, fillSize: 0.0042, fillDim: 1, bgA: [0.15, 0.155, 0.18], bgB: [0.07, 0.07, 0.085], bloom: 0.6, vig: 0.55, ctr: [0.5, 0.5] };
    canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); this.lost = true; });
    canvas.addEventListener('webglcontextrestored', () => location.reload());
  }
  program(vs, fs) {
    const gl = this.gl, pr = gl.createProgram();
    for (const [t, s] of [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]]) { const sh = gl.createShader(t); gl.shaderSource(sh, s); gl.compileShader(sh); if (!gl.getShaderParameter(sh, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(sh)); gl.attachShader(pr, sh); }
    gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
    const u = {}; const n = gl.getProgramParameter(pr, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) { const nm = gl.getActiveUniform(pr, i).name.replace('[0]', ''); u[nm] = gl.getUniformLocation(pr, nm); }
    return { pr, u };
  }
  buffer(data, usage) { const gl = this.gl, b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, usage || gl.STATIC_DRAW); return b; }
  floatTex(w, h, data) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA32F, w, h, 0, gl.RGBA, gl.FLOAT, data); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); return { t, w, h }; }
  updateFloatTex(tex, data) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, tex.t); gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, tex.w, tex.h, gl.RGBA, gl.FLOAT, data); }
  imageTex(img) { const gl = this.gl, t = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); return t; }
  // cloud: {n, pos, plane, rgb(u8), pca(u8), aff(f32), cls(u8)}
  setCloud(c) {
    const gl = this.gl; this.freeCloud();
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const bufs = [];
    const at = (l, data, n, type, norm) => { const b = this.buffer(data, gl.DYNAMIC_DRAW); bufs.push(b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, type, norm, 0, 0); return b; };
    const rnd = new Float32Array(c.n); for (let i = 0; i < c.n; i++) { const s = Math.sin(i * 127.1 + 311.7) * 43758.5453; rnd[i] = s - Math.floor(s); }
    at(0, c.pos, 3, gl.FLOAT, false); at(1, c.plane || c.pos, 3, gl.FLOAT, false); at(2, c.rgb, 3, gl.UNSIGNED_BYTE, true); at(3, c.pca || c.rgb, 3, gl.UNSIGNED_BYTE, true);
    const aff = at(4, c.aff || new Float32Array(c.n), 1, gl.FLOAT, false); at(5, c.cls || new Uint8Array(c.n), 1, gl.UNSIGNED_BYTE, false); at(6, c.rnd || rnd, 1, gl.FLOAT, false);
    gl.bindVertexArray(null); this.cloud = { vao, n: c.n, aff, bufs };
  }
  // dense fill: {n, pos, rgb, cls, K, trk(Float32 [n*K*4]) optional}
  setFill(c) {
    const gl = this.gl; if (this.fill) { this.fill.bufs.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(this.fill.vao); if (this.fill.tex) gl.deleteTexture(this.fill.tex.t); this.fill = null; }
    if (!c) return; const vao = gl.createVertexArray(); gl.bindVertexArray(vao); const bufs = [], at = (l, data, n, type, norm) => { const b = this.buffer(data); bufs.push(b); gl.enableVertexAttribArray(l); gl.vertexAttribPointer(l, n, type, norm, 0, 0); };
    const rnd = new Float32Array(c.n); for (let i = 0; i < c.n; i++) { const q = Math.sin(i * 12.9898) * 43758.5453; rnd[i] = q - Math.floor(q); }
    at(0, c.pos, 3, gl.FLOAT, false); at(1, c.plane, 3, gl.FLOAT, false); at(2, c.rgb, 3, gl.UNSIGNED_BYTE, true); at(3, c.rgb, 3, gl.UNSIGNED_BYTE, true); at(4, new Float32Array(c.n), 1, gl.FLOAT, false); at(5, c.cls, 1, gl.UNSIGNED_BYTE, false); at(6, rnd, 1, gl.FLOAT, false);
    gl.bindVertexArray(null); this.fill = { vao, n: c.n, bufs, tex: c.trk && c.n <= gl.getParameter(gl.MAX_TEXTURE_SIZE) ? this.floatTex(c.K, c.n, c.trk) : null };
  }
  freeCloud() { if (!this.cloud) return; const gl = this.gl; this.cloud.bufs.forEach((b) => gl.deleteBuffer(b)); gl.deleteVertexArray(this.cloud.vao); this.cloud = null; }
  setAff(a) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.cloud.aff); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); }
  // tracks: {N, K, raw Float32 [N*K*4], ref Float32 [N*K*4], rows (index list), amp, rel, col(u8 rgb per row)}
  setTracks(t) {
    const gl = this.gl; this.freeTracks();
    const raw = this.floatTex(t.K, t.N, t.raw), ref = t.ref === t.raw || !t.ref ? raw : this.floatTex(t.K, t.N, t.ref);
    const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
    const rows = this.buffer(Float32Array.from(t.rows)); gl.enableVertexAttribArray(0); gl.vertexAttribPointer(0, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(0, 1);
    const amp = this.buffer(t.amp || new Float32Array(t.rows.length).fill(1), gl.DYNAMIC_DRAW); gl.enableVertexAttribArray(1); gl.vertexAttribPointer(1, 1, gl.FLOAT, false, 0, 0); gl.vertexAttribDivisor(1, 1);
    gl.bindVertexArray(null);
    const ct = gl.createTexture(); gl.bindTexture(gl.TEXTURE_2D, ct); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB8, 1, t.N, 0, gl.RGB, gl.UNSIGNED_BYTE, t.col ? new Uint8Array(t.col) : new Uint8Array(t.N * 3).fill(255)); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.NEAREST);
    this.trk = { vao, rows, amp, n: t.rows.length, K: t.K, N: t.N, raw, ref, rel: Float32Array.from(t.rel), col: ct };
  }
  freeTracks() { const k = this.trk; if (!k) return; const gl = this.gl; gl.deleteTexture(k.raw.t); if (k.ref !== k.raw) gl.deleteTexture(k.ref.t); gl.deleteTexture(k.col); gl.deleteBuffer(k.rows); gl.deleteBuffer(k.amp); gl.deleteVertexArray(k.vao); this.trk = null; }
  setAmp(a) { const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.trk.amp); gl.bufferSubData(gl.ARRAY_BUFFER, 0, a); }
  setPhoto(corners, imgA, imgB) { // corners: [tl, tr, bl, br]
    const gl = this.gl; gl.bindBuffer(gl.ARRAY_BUFFER, this.photoBuf);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([...corners[0], 0, 0, ...corners[1], 1, 0, ...corners[2], 0, 1, ...corners[3], 1, 1]), gl.STATIC_DRAW);
    for (const t of [this.texA, this.texB]) if (t) gl.deleteTexture(t);
    this.texA = this.imageTex(imgA); this.texB = this.imageTex(imgB || imgA); this.hasPhoto = true;
  }
  swapPhoto(img) { const gl = this.gl; gl.bindTexture(gl.TEXTURE_2D, this.texA); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, img); }
  resize() {
    const gl = this.gl, c = this.canvas, d = Math.min(window.devicePixelRatio || 1, this.maxDpr) * (this.scale || 1), w = Math.max(2, Math.round(c.clientWidth * d)), h = Math.max(2, Math.round(c.clientHeight * d));
    if (this.w === w && this.h === h) return; c.width = w; c.height = h; this.w = w; this.h = h;
    const fmt = this.hdr ? gl.RGBA16F : gl.RGBA8, typ = this.hdr ? gl.HALF_FLOAT : gl.UNSIGNED_BYTE, smp = Math.min(4, gl.getParameter(gl.MAX_SAMPLES));
    const del = (o) => { if (!o) return; gl.deleteFramebuffer(o.f); if (o.t) gl.deleteTexture(o.t); if (o.r) gl.deleteRenderbuffer(o.r); if (o.d) gl.deleteRenderbuffer(o.d); };
    [this.ms, this.rs, this.b1, this.b2, this.b3, this.b4].forEach(del);
    const ms = { f: gl.createFramebuffer(), r: gl.createRenderbuffer(), d: gl.createRenderbuffer() }; gl.bindFramebuffer(gl.FRAMEBUFFER, ms.f);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.r); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, fmt, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.RENDERBUFFER, ms.r);
    gl.bindRenderbuffer(gl.RENDERBUFFER, ms.d); gl.renderbufferStorageMultisample(gl.RENDERBUFFER, smp, gl.DEPTH_COMPONENT24, w, h); gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, ms.d);
    const rt = (W, H) => { const o = { f: gl.createFramebuffer(), t: gl.createTexture(), w: W, h: H }; gl.bindTexture(gl.TEXTURE_2D, o.t); gl.texImage2D(gl.TEXTURE_2D, 0, fmt, W, H, 0, gl.RGBA, typ, null); for (const p of [gl.TEXTURE_MIN_FILTER, gl.TEXTURE_MAG_FILTER]) gl.texParameteri(gl.TEXTURE_2D, p, gl.LINEAR); for (const p of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T]) gl.texParameteri(gl.TEXTURE_2D, p, gl.CLAMP_TO_EDGE); gl.bindFramebuffer(gl.FRAMEBUFFER, o.f); gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, o.t, 0); return o; };
    this.ms = ms; this.rs = rt(w, h); const q = (v, s) => Math.max(2, v >> s);
    this.b1 = rt(q(w, 2), q(h, 2)); this.b2 = rt(q(w, 2), q(h, 2)); this.b3 = rt(q(w, 4), q(h, 4)); this.b4 = rt(q(w, 4), q(h, 4));
  }
  seg(a, b, ca, cb, w) { this.segs.push(...a, ...b, ...ca, ...(cb || ca), w); }
  matrices() { const c = this.cam, asp = this.w / this.h; this.VP = mul4(persp(c.tan, asp, 0.02, 30, c.ox, c.oy), lookAt(c.eye, c.target, c.up)); return this.VP; }
  project(p) { const m = this.VP, w = m[3] * p[0] + m[7] * p[1] + m[11] * p[2] + m[15]; return [(m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12]) / w * 0.5 + 0.5, 0.5 - (m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13]) / w * 0.5, w]; }
  draw(time = 0) {
    if (this.lost) return;
    // lower the resolution when frames are slow, so weak GPUs stay smooth
    const nowT = performance.now(), dtT = nowT - (this.lastT || nowT); this.lastT = nowT; if (dtT > 0 && dtT < 250) { this.avg = (this.avg || 16) * 0.94 + dtT * 0.06; if (++this.frames > 50 && this.avg > 30 && (this.scale || 1) > 0.5) { this.scale = Math.max(0.5, (this.scale || 1) - 0.15); this.frames = 0; } }
    this.resize();
    const gl = this.gl, s = this.s, VP = this.matrices(), res = [this.w, this.h], { p } = this;
    const use = (o) => { gl.useProgram(o.pr); return o.u; };
    gl.bindFramebuffer(gl.FRAMEBUFFER, this.ms.f); gl.viewport(0, 0, this.w, this.h); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND); gl.depthMask(true); gl.clear(gl.DEPTH_BUFFER_BIT);
    let u = use(p.bg); gl.bindVertexArray(this.empty); gl.uniform3fv(u.uA, s.bgA); gl.uniform3fv(u.uB, s.bgB); gl.uniform2fv(u.uCtr, s.ctr); gl.uniform1f(u.uAsp, this.w / this.h); gl.drawArrays(gl.TRIANGLES, 0, 3);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    if (this.hasPhoto && s.photo > 0.002) { u = use(p.photo); gl.uniformMatrix4fv(u.uVP, false, VP); gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.texA); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.texB); gl.uniform1i(u.uA, 0); gl.uniform1i(u.uB, 1); gl.uniform1f(u.uAlpha, s.photo); gl.uniform1f(u.uMixB, s.photoMix); gl.uniform1f(u.uSat, s.photoSat); gl.uniform1f(u.uGain, s.photoGain); gl.bindVertexArray(this.photoVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    if (s.grid > 0.002 && this.gridC) { u = use(p.grid); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uC, this.gridC); gl.uniform1f(u.uR, this.gridR || 0.9); gl.uniform1f(u.uAlpha, s.grid); gl.uniform3fv(u.uCol, s.gridCol); gl.bindVertexArray(this.gridVao); gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4); }
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const texs = (u) => { if (!this.trk) { gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.nullTex.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.nullTex.t); gl.uniform1i(u.uRaw, 0); gl.uniform1i(u.uRef, 1); return; } gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, this.trk.raw.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, this.trk.ref.t); gl.uniform1i(u.uRaw, 0); gl.uniform1i(u.uRef, 1); };
    if (this.cloud && s.alpha > 0.002) {
      u = use(p.point); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uEye, this.cam.eye); gl.uniform2fv(u.uRes, res); gl.uniform1f(u.uLift, s.lift); gl.uniform1f(u.uSize, s.size); gl.uniform1f(u.uAlpha, s.alpha); gl.uniform1f(u.uReveal, s.reveal); gl.uniform1f(u.uMove, s.move); gl.uniform1f(u.uRefine, s.refine); gl.uniform1f(u.uDim, s.dim); gl.uniform1f(u.uMoving, s.moving); gl.uniform4f(u.uMix, s.mixPca, s.mixAff, 0, 0); gl.uniform1i(u.uHasTrk, this.trk && this.trk.N === this.cloud.n ? 1 : 0); gl.uniform1f(u.uSel, s.sel); gl.uniform1f(u.uFocal, 0.5 / this.cam.tan); gl.uniform1f(u.uGlow, s.pglow); gl.uniform1f(u.uWhite, s.white); texs(u);
      gl.bindVertexArray(this.cloud.vao); gl.drawArrays(gl.POINTS, 0, this.cloud.n);
    }
    if (this.fill && s.fill > 0.002) {
      const F = this.fill; u = use(p.point); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform3fv(u.uEye, this.cam.eye); gl.uniform2fv(u.uRes, res); gl.uniform1f(u.uLift, s.lift); gl.uniform1f(u.uSize, s.fillSize); gl.uniform1f(u.uAlpha, s.fill); gl.uniform1f(u.uReveal, s.reveal); gl.uniform1f(u.uMove, s.move); gl.uniform1f(u.uRefine, 1); gl.uniform1f(u.uDim, s.fillDim); gl.uniform1f(u.uMoving, 1); gl.uniform4f(u.uMix, 0, 0, 0, 0); gl.uniform1i(u.uHasTrk, F.tex ? 1 : 0); gl.uniform1f(u.uSel, -1); gl.uniform1f(u.uFocal, 0.5 / this.cam.tan); gl.uniform1f(u.uGlow, s.pglow); gl.uniform1f(u.uWhite, 0);
      gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, F.tex ? F.tex.t : this.nullTex.t); gl.activeTexture(gl.TEXTURE1); gl.bindTexture(gl.TEXTURE_2D, F.tex ? F.tex.t : this.nullTex.t); gl.uniform1i(u.uRaw, 0); gl.uniform1i(u.uRef, 1);
      gl.bindVertexArray(F.vao); gl.drawArrays(gl.POINTS, 0, F.n);
    }
    gl.depthMask(false);
    if (this.trk && s.track > 0.002 && s.head > 0.001) {
      u = use(p.track); const k = this.trk, sub = 2; gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2fv(u.uRes, res); gl.uniform1f(u.uRefine, s.refine); gl.uniform1f(u.uHead, s.head * 1.02); gl.uniform1f(u.uTail, s.tail); gl.uniform1f(u.uWidth, s.width * this.h / 900 * (this.trackScale || 1)); gl.uniform1f(u.uAlpha, s.track); gl.uniform1f(u.uSub, sub); gl.uniform1f(u.uTint, s.tint); gl.uniform1f(u.uHeadGlow, s.headGlow); gl.uniform1i(u.uK, k.K); gl.uniform1f(u.uGlow, s.glow); texs(u); gl.activeTexture(gl.TEXTURE2); gl.bindTexture(gl.TEXTURE_2D, k.col); gl.uniform1i(u.uCol, 2);
      gl.bindVertexArray(k.vao); gl.drawArraysInstanced(gl.TRIANGLES, 0, (k.K - 1) * sub * 6, k.n);
    }
    if (this.segs.length) { u = use(p.seg); gl.uniformMatrix4fv(u.uVP, false, VP); gl.uniform2fv(u.uRes, res); gl.uniform1f(u.uGlow, s.glow); gl.bindVertexArray(this.segVao); gl.bindBuffer(gl.ARRAY_BUFFER, this.segBuf); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(this.segs), gl.DYNAMIC_DRAW); gl.disable(gl.DEPTH_TEST); gl.drawArraysInstanced(gl.TRIANGLES, 0, 6, this.segs.length / 15); gl.enable(gl.DEPTH_TEST); this.segs = []; }
    gl.depthMask(true); gl.disable(gl.DEPTH_TEST); gl.disable(gl.BLEND);
    gl.bindFramebuffer(gl.READ_FRAMEBUFFER, this.ms.f); gl.bindFramebuffer(gl.DRAW_FRAMEBUFFER, this.rs.f); gl.blitFramebuffer(0, 0, this.w, this.h, 0, 0, this.w, this.h, gl.COLOR_BUFFER_BIT, gl.NEAREST);
    const pass = (o, tgt, set) => { const uu = use(o); gl.bindFramebuffer(gl.FRAMEBUFFER, tgt ? tgt.f : null); gl.viewport(0, 0, tgt ? tgt.w : this.w, tgt ? tgt.h : this.h); set(uu); gl.drawArrays(gl.TRIANGLES, 0, 3); };
    const tex = (uu, n, t, i) => { gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t); gl.uniform1i(uu[n], i); };
    gl.bindVertexArray(this.empty);
    if (s.bloom > 0.01) {
      const bl = (a, b, r) => { pass(p.blur, b, (x) => { tex(x, 'uT', a.t, 0); gl.uniform2f(x.uD, r / a.w, 0); }); pass(p.blur, a, (x) => { tex(x, 'uT', b.t, 0); gl.uniform2f(x.uD, 0, r / a.h); }); };
      pass(p.down, this.b1, (x) => { tex(x, 'uT', this.rs.t, 0); gl.uniform2f(x.uPx, 1 / this.w, 1 / this.h); gl.uniform1f(x.uTh, 0.28); }); bl(this.b1, this.b2, 1);
      pass(p.down, this.b3, (x) => { tex(x, 'uT', this.b1.t, 0); gl.uniform2f(x.uPx, 1 / this.b1.w, 1 / this.b1.h); gl.uniform1f(x.uTh, 0); }); bl(this.b3, this.b4, 1); bl(this.b3, this.b4, 1.6);
    }
    pass(p.comp, null, (x) => { tex(x, 'uT', this.rs.t, 0); tex(x, 'uB1', this.b1.t, 1); tex(x, 'uB2', this.b3.t, 2); gl.uniform1f(x.uBloom, s.bloom); gl.uniform1f(x.uVig, s.vig); gl.uniform1f(x.uTime, time % 10); });
  }
}

// ---------- orbit controls: pointer drag + wheel (with Ctrl or when focused) + keyboard ----------
export class Orbit {
  constructor(el, get, opt = {}) {
    this.v = [0, 0]; this.el = el; this.get = get; this.on = true; this.user = 0; const st = new Map();
    el.style.touchAction = 'pan-y';
    el.addEventListener('pointerdown', (e) => { if (!this.on || e.target.closest('button,input,a,label,[data-noorbit]')) return; st.set(e.pointerId, [e.clientX, e.clientY]); el.setPointerCapture(e.pointerId); el.classList.add('grabbing'); });
    el.addEventListener('pointermove', (e) => {
      const o = st.get(e.pointerId); if (!o) return; const dx = e.clientX - o[0], dy = e.clientY - o[1], c = get();
      if (st.size === 2) { const [a, b] = [...st.entries()].map(([i, p]) => (i === e.pointerId ? [e.clientX, e.clientY] : p)), [pa, pb] = [...st.values()]; const d0 = Math.hypot(pa[0] - pb[0], pa[1] - pb[1]), d1 = Math.hypot(a[0] - b[0], a[1] - b[1]); if (d0 > 10) this.zoom(c, d0 / d1, opt); } else { c.az -= dx * 0.006; c.el = Math.max(opt.minEl ?? -0.1, Math.min(opt.maxEl ?? 1.45, c.el + dy * 0.005)); }
      st.set(e.pointerId, [e.clientX, e.clientY]); this.user = performance.now();
    });
    const up = (e) => { st.delete(e.pointerId); if (!st.size) el.classList.remove('grabbing'); };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('wheel', (e) => { if (!this.on || !(e.ctrlKey || e.metaKey)) return; e.preventDefault(); this.zoom(get(), Math.exp(e.deltaY * 0.002), opt); this.user = performance.now(); }, { passive: false });
    el.addEventListener('keydown', (e) => { const c = get(); const k = { ArrowLeft: [-0.12, 0], ArrowRight: [0.12, 0], ArrowUp: [0, 0.08], ArrowDown: [0, -0.08] }[e.key]; if (k && e.target === el) { c.az += k[0]; c.el = Math.max(-0.1, Math.min(1.45, c.el + k[1])); e.preventDefault(); this.user = performance.now(); } else if (e.target === el && (e.key === '+' || e.key === '=')) this.zoom(c, 0.9, opt); else if (e.target === el && e.key === '-') this.zoom(c, 1.1, opt); });
  }
  zoom(c, f, opt) { c.dist = Math.max(opt.min ?? 0.25, Math.min(opt.max ?? 2.6, c.dist * f)); }
}
export const sph = (c) => [c.pivot[0] + c.dist * Math.cos(c.el) * Math.cos(c.az), c.pivot[1] + c.dist * Math.cos(c.el) * Math.sin(c.az), c.pivot[2] + c.dist * Math.sin(c.el)];
export const toSph = (eye, pivot) => { const d = V.sub(eye, pivot), dist = V.len(d); return { pivot, dist, el: Math.asin(d[2] / dist), az: Math.atan2(d[1], d[0]) }; };
