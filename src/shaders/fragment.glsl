uniform sampler2D uAtlas;
uniform vec2 uAtlasGrid; // vec2(8.0, 16.0)
uniform float uMacroClarity;
uniform float uHighlightAmount;

varying vec2 vUv;
varying float vGlyphIndex;
varying vec3 vColor;
varying vec3 vNormal;
varying vec3 vWorldPos;
varying float vAlpha;
varying float vAo;
varying float vRimWeight;
varying float vKind;
varying float vStreamState;
varying float vHero;

void main() {
  if (vAlpha < 0.01) discard;

  // Flip U on back faces so multilingual phrases read forward from BOTH sides of every petal
  float localU = gl_FrontFacing ? vUv.x : (1.0 - vUv.x);
  float localV = 1.0 - vUv.y;

  localU = clamp(localU, 0.02, 0.98);
  localV = clamp(localV, 0.03, 0.97);

  float idx = floor(vGlyphIndex + 0.5);
  float col = mod(idx, uAtlasGrid.x);
  float row = floor(idx / uAtlasGrid.x);
  vec2 cellUv = (vec2(col, row) + vec2(localU, localV)) / uAtlasGrid;

  // True 2D Signed Distance Field lookup (0.50 = exact vector glyph outline)
  float sdf = texture2D(uAtlas, cellUv).a;

  vec3 N = normalize(vNormal);
  if (!gl_FrontFacing) N = -N;
  vec3 V = normalize(cameraPosition - vWorldPos);
  float camDist = length(cameraPosition - vWorldPos);

  // --- Distance-Aware SDF Level-of-Detail (LOD) ---
  // Extreme Macro (00:10-00:14): ultra-clean, vector-sharp calligraphic lines via fwidth(sdf).
  // Hero/Full-flower distance (00:18-00:25): soft optical stroke weight creates gossamer glowing texture.
  float distLod = smoothstep(2.6, 12.5, camDist);
  float fw = fwidth(sdf);
  float threshold = mix(0.498, 0.445, distLod);
  float aaWidth = clamp(fw * mix(0.72, 1.05, distLod), mix(0.012, 0.030, distLod), 0.22);

  float glyphMask = smoothstep(threshold - aaWidth, threshold + aaWidth, sdf);

  // Soft luminous outer halo strictly around the highlighted hero "I Love You" glyph strokes
  float heroActive = vHero * uHighlightAmount;
  float heroHalo = smoothstep(0.24, 0.49, sdf) * heroActive * 0.62;
  float combinedMask = max(glyphMask, heroHalo);
  if (combinedMask < 0.06) discard;

  // --- Luminous Backlit Botanical Shading (matching ethereal glowing pink reference video) ---
  vec3 keyDir = normalize(vec3(0.35, 0.85, 0.62));
  vec3 fillDir = normalize(vec3(-0.68, 0.35, 0.55));
  vec3 rimDir = normalize(vec3(-0.18, 0.62, -0.78));

  float keyDiff = dot(N, keyDir) * 0.5 + 0.5;
  float fillDiff = dot(N, fillDir) * 0.5 + 0.5;
  float rimBack = max(0.0, dot(N, rimDir));

  float lighting = (0.64 + 0.38 * keyDiff + 0.18 * fillDiff) * vAo;

  float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.0);
  float rimGlow = fresnel * (0.24 + vRimWeight * 0.36) + rimBack * 0.16 * vRimWeight;

  vec3 rimTint = vKind < 0.5
    ? vec3(1.0, 0.88, 0.94)   // soft ivory-blush backlit rose highlight
    : vec3(0.65, 1.0, 0.80);  // glowing emerald-mint highlight

  vec3 litColor = vColor * lighting + rimTint * rimGlow * 0.38;

  // Streaming intro words shine crisply in bright luminous pink/mint-white
  vec3 streamHighlight = vKind < 0.5 ? vec3(1.0, 0.82, 0.92) : vec3(0.68, 1.0, 0.82);
  litColor = mix(litColor, mix(vColor, streamHighlight, 0.55) * 1.08, vStreamState * 0.85);

  // Extreme Macro Calligraphy: crisp radiant ivory-white over soft glowing pink depth
  float macroFactor = smoothstep(4.2, 1.45, camDist) * uMacroClarity;
  vec3 macroWhite = vKind < 0.5 ? vec3(1.0, 0.94, 0.97) : vec3(0.84, 1.0, 0.92);
  litColor = mix(litColor, macroWhite, macroFactor * 0.72);

  // --- CINEMATIC HERO "I LOVE YOU" SPOTLIGHT HIGHLIGHT ---
  // Gently dims surrounding phrases so the highlighted "I Love You" shines unmistakably in focus!
  float nonHeroDim = mix(1.0, 0.36, uHighlightAmount * (1.0 - vHero));
  litColor *= nonHeroDim;

  // Radiant luminous pearl-gold-rose highlight + crisp soft bloom halo on the hero "I Love You"
  vec3 heroCoreColor = vec3(1.58, 1.44, 1.50);
  vec3 heroHaloColor = vec3(1.18, 0.62, 0.88);
  vec3 heroFinal = mix(heroHaloColor, heroCoreColor, glyphMask);
  litColor = mix(litColor, heroFinal, heroActive);

  litColor = min(litColor, vec3(mix(1.22, 1.65, heroActive)));

  float finalAlpha = clamp(combinedMask * vAlpha * mix(1.0, 0.52, uHighlightAmount * (1.0 - vHero)), 0.0, 1.0);
  if (heroActive > 0.01) {
    finalAlpha = clamp(combinedMask * max(vAlpha, 0.98), 0.0, 1.0);
  }
  gl_FragColor = vec4(litColor, finalAlpha);
}
