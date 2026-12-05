// Semua shader dunia: dua-nada, kabut + hamburan matahari, angin, tinta, kartu karakter, partikel.
const FOG = `
uniform vec3 uFog, uSunCol, uAmb, uSunDir, uCam;
uniform float uFogNear, uFogFar, uSplit, uGlow, uMist;
// sisi kanan dunia (jalur bijak) lebih hangat
float warmSide(vec3 w){ return uSplit * smoothstep(0.0, 9.0, w.x) * smoothstep(2.0, -12.0, w.z); }
vec3 applyFog(vec3 c, vec3 w){
  vec3 v = w - uCam; float d = length(v);
  float f = smoothstep(uFogNear, uFogFar, d);
  float low = uMist * 0.26 * exp(-max(w.y, 0.0) * 1.15) * smoothstep(5.0, 26.0, d); // kabut menempel tanah
  float sun = pow(max(dot(v / d, uSunDir), 0.0), 5.0);
  vec3 fog = mix(uFog, vec3(1.0, 0.77, 0.52), warmSide(w) * 0.75);
  fog += uSunCol * sun * 0.28 * uGlow;
  return mix(c, fog, clamp(f + low, 0.0, 0.96));
}`;

export const WORLD_VS = `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aCol; layout(location=3) in float aSway;
layout(location=4) in vec4 iPos; layout(location=5) in vec3 iVar;
uniform mat4 uVP; uniform float uTime, uInk; uniform vec3 uCam;
out vec3 vW, vN, vC; out float vH, vTint;
void main(){
  float c = cos(iVar.x), s = sin(iVar.x);
  mat3 R = mat3(c,0.0,-s, 0.0,1.0,0.0, s,0.0,c);
  vec3 w = R * aPos * iPos.w + iPos.xyz;
  vec3 n = R * aNrm;
  float gust = sin(uTime*1.7 + iPos.x*0.55 + iPos.z*0.4 + iVar.y*0.35) + 0.45*sin(uTime*3.1 + iVar.y + iPos.x*1.7);
  float k = aSway * iPos.w;
  w.x += (gust*0.085 + 0.06) * k; w.z += gust*0.035 * k; w.y -= abs(gust)*0.015 * k;
  if (uInk > 0.0) w += n * uInk * (0.55 + 0.045*min(distance(w, uCam), 60.0)) * 0.0048;
  vW = w; vN = n; vC = aCol; vH = aSway; vTint = iVar.z;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const WORLD_FS = `
in vec3 vW, vN, vC; in float vH, vTint; out vec4 o;
uniform float uInk, uLeaf;
${FOG}
void main(){
  if (uInk > 0.0) { o = vec4(applyFog(vec3(0.035,0.025,0.045), vW), 1.0); return; }
  vec3 n = normalize(vN); if (!gl_FrontFacing && uLeaf > 0.5) n = -n;
  float ndl = dot(n, uSunDir);
  float lit = smoothstep(-0.02, 0.14, ndl);                 // dua nada bertepi tegas
  vec3 base = vC * (0.86 + 0.28*vTint);
  if (uLeaf > 0.5) {
    lit = 0.35 + 0.65*smoothstep(0.0, 0.7, vH);              // pangkal gelap, ujung terang
    base *= 0.72 + 0.42*smoothstep(0.0, 0.9, vH);
  }
  base = mix(base, base*vec3(1.16,1.02,0.78), warmSide(vW));
  vec3 col = base * mix(uAmb, uSunCol, lit);
  if (uLeaf > 0.5) {                                          // tembus cahaya saat backlight
    float back = pow(max(dot(normalize(vW - uCam), uSunDir), 0.0), 3.0);
    col += uSunCol * back * vH * 0.32 * (0.4 + uGlow);
  }
  o = vec4(applyFog(col, vW), 1.0);
}`;

export const GROUND_FS = `
in vec3 vW, vN, vC; in float vH, vTint; out vec4 o;
uniform sampler2D uMap; uniform vec4 uBounds; uniform vec3 uHole;
${FOG}
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  float hd = distance(vW.xz, uHole.xy);
  if (hd < uHole.z) discard;
  vec2 uv = (vW.xz - uBounds.xy) / uBounds.zw;
  vec3 base = texture(uMap, uv).rgb;
  float near = 1.0 - smoothstep(10.0, 40.0, distance(vW, uCam));
  base *= 1.0 + near * ((noise(vW.xz*9.0)-0.5)*0.16 + (noise(vW.xz*31.0)-0.5)*0.13);
  base *= 0.93 + 0.14*noise(vW.xz*0.23);
  base *= mix(0.5, 1.0, smoothstep(uHole.z, uHole.z + 0.35, hd));
  base = mix(base, base*vec3(1.16,1.02,0.78), warmSide(vW));
  float lit = smoothstep(-0.05, 0.28, dot(normalize(vN), uSunDir));
  vec3 col = base * mix(uAmb, uSunCol, 0.25 + 0.75*lit);
  o = vec4(applyFog(col, vW), 1.0);
}`;

export const CARD_VS = `
layout(location=0) in vec3 aPos;
uniform mat4 uVP; uniform vec3 uOrigin, uRight, uUp; uniform vec2 uSize, uAnchor; uniform float uRot;
out vec2 vUv; out vec3 vW;
void main(){
  vec2 p = (aPos.xy - uAnchor) * uSize;
  float c = cos(uRot), s = sin(uRot);
  p = mat2(c, s, -s, c) * (p - vec2(0.0, uSize.y*0.4)) + vec2(0.0, uSize.y*0.4);
  vec3 w = uOrigin + uRight * p.x + uUp * p.y;
  vUv = vec2(aPos.x, 1.0 - aPos.y); vW = w;
  gl_Position = uVP * vec4(w, 1.0);
}`;

export const CARD_FS = `
in vec2 vUv; in vec3 vW; out vec4 o;
uniform sampler2D uMap; uniform vec3 uTint;
${FOG}
void main(){
  vec4 t = texture(uMap, vUv);
  if (t.a < 0.35) discard;
  vec3 c = t.rgb / t.a * uTint;
  if (vW.y < 0.0) c *= mix(0.25, 1.0, clamp(1.0 + vW.y/0.9, 0.0, 1.0)); // makin gelap di dalam lubang
  o = vec4(applyFog(c, vW), smoothstep(0.35, 0.65, t.a));
}`;

/** Sprite lunak: bayangan kontak, kabut, debu, partikel cahaya, daun. */
export const SOFT_FS = `
in vec2 vUv; in vec3 vW; out vec4 o;
uniform sampler2D uMap; uniform vec4 uColor;
${FOG}
void main(){
  vec4 t = texture(uMap, vUv);
  float a = t.a * uColor.a;
  if (a < 0.004) discard;
  a *= smoothstep(0.6, 2.4, distance(vW, uCam));
  o = vec4(uColor.rgb * a, a);
}`;

export const QUAD_VS = `
layout(location=0) in vec3 aPos; out vec2 vUv;
void main(){ vUv = aPos.xy; gl_Position = vec4(aPos.xy*2.0-1.0, 0.0, 1.0); }`;

export const SKY_FS = `
in vec2 vUv; out vec4 o;
uniform vec3 uRight, uUp, uFwd, uSkyTop, uSkyHor, uSunDir, uSunCol, uFog; uniform vec2 uTan; uniform float uGlow, uTime;
float hash(vec2 p){ return fract(sin(dot(p, vec2(41.3, 289.1)))*43758.5453); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
void main(){
  vec2 n = (vUv*2.0-1.0)*uTan;
  vec3 d = normalize(uFwd + uRight*n.x + uUp*n.y);
  vec3 c = mix(uSkyHor, uSkyTop, smoothstep(0.0, 0.42, d.y));
  vec2 q = d.xz / max(d.y + 0.16, 0.06) * 1.5 + vec2(uTime*0.012, 0.0);
  float cl = noise(q)*0.55 + noise(q*2.3)*0.3 + noise(q*5.1)*0.15;
  cl = smoothstep(0.52, 0.72, cl) * smoothstep(0.02, 0.16, d.y);
  c = mix(c, mix(vec3(1.0), uSunCol, 0.45)*0.98, cl*0.6);
  c = mix(c, uFog, 1.0 - smoothstep(-0.02, 0.12, d.y));
  float s = max(dot(d, uSunDir), 0.0);
  c += uSunCol * (pow(s, 900.0)*2.2 + pow(s, 40.0)*0.28 + pow(s, 6.0)*0.14) * (0.35 + 0.65*uGlow);
  o = vec4(c, 1.0);
}`;

export const BRIGHT_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uMap; uniform vec2 uStep; uniform float uThreshold;
void main(){
  vec3 s = vec3(0.0);
  for (int x = -1; x <= 1; x += 2) for (int y = -1; y <= 1; y += 2) {
    vec3 c = texture(uMap, vUv + vec2(x, y)*uStep).rgb;
    s += c * max(max(c.r, max(c.g, c.b)) - uThreshold, 0.0);
  }
  o = vec4(s*0.25, 1.0);
}`;

export const BLUR_FS = `
in vec2 vUv; out vec4 o; uniform sampler2D uMap; uniform vec2 uStep;
void main(){
  vec3 s = texture(uMap, vUv).rgb * 0.227;
  float w[4] = float[](0.194, 0.121, 0.054, 0.016);
  for (int i = 0; i < 4; i++) s += (texture(uMap, vUv + uStep*float(i+1)).rgb + texture(uMap, vUv - uStep*float(i+1)).rgb) * w[i];
  o = vec4(s, 1.0);
}`;

/** DOF berbasis kedalaman, bloom, pendar volumetrik matahari, saturasi, vignette, transisi. */
export const POST_FS = `
in vec2 vUv; out vec4 o;
uniform sampler2D uMap, uDepth, uBloom; uniform vec2 uPx, uSun; uniform vec3 uSunCol;
uniform float uNear, uFar, uFocus, uDof, uSat, uGlow, uVignette, uFade, uAlpha;
float lin(vec2 uv){ float z = texture(uDepth, uv).r*2.0-1.0; return 2.0*uNear*uFar/(uFar+uNear - z*(uFar-uNear)); }
float coc(float d){ float k = abs(d - uFocus)/max(d, 0.1); return uDof * clamp((k - 0.07)*1.9, 0.0, 1.0); }
void main(){
  float d = lin(vUv);
  float r = coc(d);
  vec3 col = texture(uMap, vUv).rgb;
  if (uDof > 0.5) {
    vec3 sum = col; float wsum = 1.0;
    for (int i = 1; i < 56; i++) {
      float t = sqrt(float(i)/56.0), a = float(i)*2.39996;
      vec2 off = vec2(cos(a), sin(a))*t*uDof;
      vec2 uv = vUv + off*uPx;
      float sd = lin(uv), sr = coc(sd);
      if (sd > d) sr = min(sr, r);               // latar belakang tidak bocor ke subjek tajam
      float w = smoothstep(t*uDof - 1.5, t*uDof + 1.5, sr);
      sum += mix(sum/wsum, texture(uMap, uv).rgb, w); wsum += 1.0;
    }
    col = sum/wsum;
  }
  col += texture(uBloom, vUv).rgb * 0.7;
  // sinar tipis dari arah matahari
  vec2 v = (uSun - vUv); float len = length(v * vec2(0.5625, 1.0));
  float ang = atan(v.y, v.x*0.5625);
  float rays = 0.55 + 0.25*sin(ang*17.0) + 0.2*sin(ang*7.0 + 1.7);
  col += uSunCol * uGlow * exp(-len*2.3) * (0.07 + 0.09*rays);
  col = col / (1.0 + max(col - 0.82, 0.0)*0.75);  // bahu lembut untuk highlight
  float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
  col = mix(vec3(l), col, uSat);
  vec2 c = vUv - 0.5;
  col *= 1.0 - uVignette * smoothstep(0.18, 0.68, length(c*vec2(1.0, 0.85)));
  col *= 1.0 - uFade;
  col += (fract(sin(dot(vUv, vec2(12.9898,78.233)))*43758.5453) - 0.5)/255.0;
  o = vec4(col, uAlpha);
}`;
