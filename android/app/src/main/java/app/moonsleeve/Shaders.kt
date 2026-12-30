package app.moonsleeve

/** The drawing programs for the graphics chip. They are the ones in src/stage.js, in the form Android wants: change both together. */
object Shaders {
    private const val V = "#version 300 es\nprecision highp float;\nin vec3 position; in vec2 uv; uniform mat4 modelMatrix, viewMatrix, projectionMatrix;\n"
    // Android stores pictures from the top down, so covers are read upside down.
    private const val F = "#version 300 es\nprecision highp float; precision highp sampler2D;\nout vec4 colour_;\nvec4 art_(sampler2D m, vec2 p){ return texture(m, vec2(p.x, 1.0 - p.y)); }\nvec4 art_(sampler2D m, vec2 p, float soft){ return texture(m, vec2(p.x, 1.0 - p.y), soft); }\n"
    val CARD_V = V + """
out vec2 vUv; out float vDepth; out vec3 vWorld;
uniform float uFlat;
void main(){
  vUv = uv; vec3 p = position;
  p.z -= 0.100 * p.x * p.x * (1.0 - uFlat);
  vec4 w = modelMatrix * vec4(p, 1.0); vWorld = w.xyz;
  vec4 v = viewMatrix * w; vDepth = -v.z; gl_Position = projectionMatrix * v;
}
"""
    val CARD_F = F + """
in vec2 vUv; in float vDepth; in vec3 vWorld;
uniform sampler2D uMap; uniform vec3 uAccent, uBg, uGlow, uLight; uniform float uFade, uOpen, uDim, uPulse, uHover, uEdge, uZ;
const vec2 SIZE = vec2(1.720, 1.720); const float FRAME = 0.062, ROUND = 0.150, SHADOW = 0.420;
const vec2 SUN = vec2(-0.50, 0.866);
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r; }
void main(){
  vec2 p = (vUv - 0.5) * (SIZE + 2.0 * SHADOW);
  float d = box(p, SIZE * 0.5, ROUND), aa = max(fwidth(d), 0.0006);
  float shape = 1.0 - smoothstep(-aa, aa, d);
  float under = box(p + vec2(-0.03, 0.10), SIZE * 0.5 - 0.05, ROUND), shade = 0.62 * pow(1.0 - smoothstep(-0.10, SHADOW - 0.12, under), 2.0) * (1.0 - uOpen * 0.5);
  if (max(shape, shade) * uFade < 0.004) discard;
  // The cover sits inside a frame of clear glass, which bends and softens its edge.
  float inner = box(p, SIZE * 0.5 - FRAME, ROUND - FRAME * 0.7), cover = 1.0 - smoothstep(-aa, aa, inner);
  vec2 uv = p / (SIZE - 2.0 * FRAME) + 0.5;
  vec3 art = art_(uMap, uv).rgb;
  vec2 bent = 0.5 + (uv - 0.5) * 0.80;
  vec3 clear = art_(uMap, bent, 4.5).rgb * 0.72 + 0.075;
  vec2 g = vec2(dFdx(d), dFdy(d)); vec2 n = g / max(length(g), 1e-5);
  float sun = dot(n, SUN), rim = 0.16 + 0.95 * pow(max(sun, 0.0), 1.6) + 0.42 * pow(max(-sun, 0.0), 3.0);
  clear += 0.13 * sun;
  vec3 c = mix(clear, art, cover);
  c *= 1.0 - 0.30 * (1.0 - smoothstep(0.0, 0.028, abs(inner + 0.010))) * cover;                     // the cover's own thin shadow under the glass
  float line = 1.0 - smoothstep(0.0, 0.0085 + aa, abs(d + 0.0085));
  vec3 light = mix(vec3(1.0, 0.985, 0.96), uAccent, 0.22);
  c += light * line * rim * (0.78 + uPulse * 0.7 + uEdge * 0.15);
  // One soft reflection that slides over the glass as the tile travels round the ring.
  float s = p.x * 0.55 + p.y * 0.9 + vWorld.x * 0.26 - 0.35;
  c += light * (0.085 * exp(-s * s * 3.2) + 0.05 * exp(-pow(s - 0.62, 2.0) * 42.0)) * (1.0 - uOpen * 0.6);
  float reach = distance(vWorld, uLight);
  c *= mix(mix(0.80, 1.06, smoothstep(6.0, 1.5, reach)) + uPulse * 0.07, 1.0, uOpen);
  float fog = smoothstep(-1.0, 4.8, vDepth - uZ) * 0.66 * (1.0 - uOpen);
  c = mix(c, mix(uBg, uGlow, 0.10), fog);
  c = mix(c, uBg, uDim * (1.0 - uOpen));
  c = mix(c, c * 1.1 + 0.03, uHover);
  float alpha = shape + shade * (1.0 - shape);
  colour_ = vec4(c * shape / max(alpha, 0.001), alpha * uFade);
}
"""
    val DISC_F = F + """
in vec2 vUv; uniform sampler2D uMap; uniform float uFade, uDim, uTurn, uTime, uBeat, uHas; uniform vec3 uBg, uAccent;
// blue, cyan, white, gold, ember: the way light leaves a prism
vec3 prism(float x){ x = fract(x) * 5.0; vec3 a = vec3(0.13, 0.22, 0.72), b = vec3(0.24, 0.70, 0.95), c = vec3(1.0, 0.98, 0.94), d = vec3(1.0, 0.72, 0.36), e = vec3(0.82, 0.27, 0.16); return x < 1.0 ? mix(a, b, x) : x < 2.0 ? mix(b, c, x - 1.0) : x < 3.0 ? mix(c, d, x - 2.0) : x < 4.0 ? mix(d, e, x - 3.0) : mix(e, a, x - 4.0); }
float gleam(float a, float at, float tight){ return pow(max(cos(a - at), 0.0), tight); }
void main(){
  vec2 p = (vUv - 0.5) * 2.0 * 1.34; float r = length(p), a = atan(p.y, p.x), aa = max(fwidth(r), 0.0008);
  float body = 1.0 - smoothstep(1.0 - aa, 1.0 + aa, r);
  vec3 c = vec3(0.020, 0.021, 0.024);
  float run = a / 6.28318, groove = 0.5 + 0.5 * sin(r * 520.0), wave = 0.5 + 0.5 * sin(r * 61.0 + sin(r * 23.0) * 2.0);
  float gap = smoothstep(0.012, 0.0, abs(r - 0.60)) + smoothstep(0.010, 0.0, abs(r - 0.79));
  float shine = gleam(a, 2.25, 26.0) + gleam(a, -0.89, 26.0) + 0.45 * (gleam(a, 1.25, 60.0) + gleam(a, -1.89, 60.0)) + 0.10;
  vec3 tint = mix(vec3(1.0), 0.35 + prism(run * 2.0 + r * 0.8), 0.30);
  c += tint * shine * (0.17 + 0.11 * wave + 0.05 * groove) * (1.0 - 0.75 * gap) * smoothstep(0.40, 0.52, r);
  // the label: the song's cover, turning
  float t = uTurn, label = 1.0 - smoothstep(0.415 - aa, 0.415 + aa, r); vec2 q = mat2(cos(t), -sin(t), sin(t), cos(t)) * p / 0.83 + 0.5;
  vec3 art = mix(mix(uAccent * 0.35, uAccent * 0.75, q.y), art_(uMap, q).rgb, uHas);
  art *= 0.86 + 0.22 * gleam(a, 2.25, 6.0) + 0.10 * gleam(a, -0.89, 6.0);
  c = mix(c, art, label);
  c += vec3(0.62) * smoothstep(0.006 + aa, 0.0, abs(r - 0.418)) * (0.25 + 0.75 * gleam(a, 2.1, 2.0));
  float hole = 1.0 - smoothstep(0.030 - aa, 0.030 + aa, r); c = mix(c, vec3(0.015), hole); c += 0.5 * smoothstep(0.005 + aa, 0.0, abs(r - 0.034)) * (0.3 + 0.7 * gleam(a, 2.1, 2.0));
  // the rim: white light split into colours
  float lit = 0.10 + pow(0.5 + 0.5 * sin(a * 2.0 + uTime * 0.5), 3.0) + 0.55 * pow(0.5 + 0.5 * sin(a * 3.0 - uTime * 0.33 + 1.0), 6.0);
  vec3 split = mix(prism(run * 2.0 + uTime * 0.03), vec3(1.0), 0.12);
  float edge = smoothstep(0.016 + aa, 0.002, abs(r - 0.985));
  c += split * lit * edge * (0.95 + uBeat * 0.8);
  float halo = exp(-max(r - 1.0, 0.0) * 15.0) * step(0.0, r - 0.0) * (1.0 - body) * lit * (0.34 + uBeat * 0.55);
  float shade = 0.55 * pow(1.0 - smoothstep(0.86, 1.30, length(p + vec2(-0.02, 0.09))), 2.0) * (1.0 - body);
  float alpha = body + (1.0 - body) * clamp(shade + halo * 0.8, 0.0, 1.0);
  vec3 rgb = (c * body + split * halo) / max(alpha, 0.001);
  if (alpha * uFade < 0.004) discard;
  colour_ = vec4(mix(rgb, uBg, uDim * 0.8), alpha * uFade);
}
"""
    val SCENE_F = F + """
in vec2 vUv; uniform sampler2D uA, uB; uniform vec3 uBg, uAcc; uniform float uMix, uScene, uSilk, uTime, uAspect, uBeat;
void main(){
  vec2 w = vUv + 0.035 * vec2(sin(uTime * 0.13 + vUv.y * 5.0), cos(uTime * 0.11 + vUv.x * 4.0));
  vec3 c = mix(texture(uA, w).rgb, texture(uB, w).rgb, uMix);
  float grey = dot(c, vec3(0.3, 0.55, 0.15)); c = mix(vec3(grey), c, 1.25); c *= 0.56 / (0.72 + grey);
  float edge = smoothstep(1.05, 0.25, length((vUv - vec2(0.52, 0.56)) * vec2(1.0, 0.92)));
  vec3 base = mix(uBg, c * mix(0.32, 0.92, edge), uScene);
  vec2 p = (vUv - 0.5) * vec2(uAspect, 1.0) * 2.1;
  for (float i = 1.0; i < 4.0; i++) { p.x += 0.52 / i * sin(i * 1.6 * p.y + uTime * 0.22 + i); p.y += 0.46 / i * cos(i * 1.4 * p.x + uTime * 0.17); }
  float s = 0.5 + 0.5 * sin(p.x * 2.1 + p.y * 1.5), soft = pow(s, 5.0), crest = pow(s, 46.0);
  base += (mix(uAcc, vec3(1.0), 0.25) * soft * 0.13 + mix(uAcc, vec3(1.0), 0.7) * crest * 0.15) * uSilk * edge * (0.75 + uBeat * 0.55);
  base += (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 160.0; // keeps the gradients smooth
  colour_ = vec4(base, 1.0);
}
"""
    val PLANE_V = V + "out vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * viewMatrix * modelMatrix * vec4(position, 1.0); }"
    val SCENE_V = V + "out vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }"
    // Words on the lock screen
    val WORDS_F = F + "in vec2 vUv; uniform sampler2D uMap; uniform float uFade; void main(){ vec4 c = art_(uMap, vUv); colour_ = vec4(c.rgb / max(c.a, 0.001), c.a * uFade); }"
}
