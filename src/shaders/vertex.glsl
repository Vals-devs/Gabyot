attribute vec3 aStartPos;
attribute vec3 aPosBud;
attribute vec3 aPosBloom;
attribute vec4 aQuatBud;
attribute vec4 aQuatBloom;
attribute vec3 aColor;
attribute vec4 aMeta1; // x: glyphIndex, y: size, z: ao, w: opacity
attribute vec4 aMeta2; // x: formDelay, y: bloomDelay, z: rimWeight, w: seed
attribute float aKind; // 0: petal, 1: stem, 2: leaf, 3: sepal/stamen
attribute float aHero; // 1.0 for the single spotlighted "I Love You" phrase, 0.0 otherwise

uniform float uTime;
uniform float uIntroProgress;
uniform float uFormProgress;
uniform float uBloomProgress;
uniform float uAmbientMotion;
uniform float uGlobalOpacity;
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

const float PI = 3.14159265359;

float smootherstep(float edge0, float edge1, float x) {
  float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
  return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
}

vec3 rotateByQuat(vec4 q, vec3 v) {
  vec3 t = 2.0 * cross(q.xyz, v);
  return v + q.w * t + cross(q.xyz, t);
}

vec4 nlerpQuat(vec4 q1, vec4 q2, float t) {
  vec4 target = dot(q1, q2) < 0.0 ? -q2 : q2;
  return normalize(mix(q1, target, t));
}

mat2 rot2D(float a) {
  float c = cos(a);
  float s = sin(a);
  return mat2(c, -s, s, c);
}

void main() {
  vUv = uv;
  vGlyphIndex = aMeta1.x;
  vColor = aColor;
  vAo = aMeta1.z;
  vRimWeight = aMeta2.z;
  vKind = aKind;

  float baseSize = aMeta1.y;
  float baseOpacity = aMeta1.w;
  float formDelay = aMeta2.x;
  float bloomDelay = aMeta2.y;
  float seed = aMeta2.w;

  // --- 0.0s - 5.6s: Rose builds organically from bottom-up out of flowing multilingual "I Love You" words ---
  // Nothing is pre-formed at t=0: green words first weave the stem & leaves from the bottom,
  // then pink words swirl gracefully inward to form the spiral heart and layered rose petals!
  float arriveStart = formDelay * 0.64;
  float arriveEnd = min(1.0, arriveStart + 0.36);
  float localForm = smootherstep(arriveStart, arriveEnd, uFormProgress);

  // Words materialize cleanly in space just before sweeping into their botanical position
  float appearStart = max(0.0, arriveStart - 0.14);
  float wordAppear = smootherstep(appearStart, appearStart + 0.12, uFormProgress) *
    smootherstep(0.0, 0.25, uIntroProgress);

  // --- 5.2s - 9.4s: Progressive botanical blooming (formed bud -> wide translucent rose) ---
  float localBloom = smootherstep(bloomDelay * 0.45, bloomDelay * 0.45 + 0.55, uBloomProgress);

  vec3 rosePos = mix(aPosBud, aPosBloom, localBloom);
  float unfoldArc = sin(localBloom * PI) * (aKind < 0.5 ? 0.065 : 0.02);
  vec3 radialDir = normalize(vec3(rosePos.x, 0.0, rosePos.z) + vec3(0.0001));
  rosePos += radialDir * unfoldArc;
  rosePos.y += unfoldArc * 0.35;

  // Flowing starting position for each multilingual word before it joins the rose:
  // Words emerge gently from flanking streams slightly below their target height and rise into place!
  vec3 streamOrigin = vec3(
    aStartPos.x,
    mix(aStartPos.y, rosePos.y - 0.65, 0.55) + sin(uTime * 0.9 + seed * 6.2831) * 0.14,
    aStartPos.z * 0.85
  );

  vec3 centerPos = mix(streamOrigin, rosePos, localForm);

  // Graceful spiral swirl as words weave together into the rose petals and stem
  float swirlEnv = sin(localForm * PI) * (1.0 - localForm * 0.35);
  float swirlAngle = swirlEnv * (aKind < 0.5 ? 0.78 : 0.32) * (seed > 0.5 ? 1.0 : -1.0);
  centerPos.xz = rot2D(swirlAngle) * centerPos.xz;
  centerPos.y += swirlEnv * 0.20 * sin(seed * 9.42);

  // Words read horizontally facing the camera while floating in, then lock onto the exact petal/leaf surface
  vec4 streamQuat = vec4(0.0, 0.0, 0.0, 1.0);
  vec4 roseQuat = nlerpQuat(aQuatBud, aQuatBloom, localBloom);
  vec4 finalQuat = nlerpQuat(streamQuat, roseQuat, smootherstep(0.32, 0.95, localForm));

  vec3 rightVec = rotateByQuat(finalQuat, vec3(1.0, 0.0, 0.0));
  vec3 upVec = rotateByQuat(finalQuat, vec3(0.0, 1.0, 0.0));
  vec3 normalVec = rotateByQuat(finalQuat, vec3(0.0, 0.0, 1.0));

  // Delicate living micro-breath after formation
  float phase = seed * 62.8318;
  float breathe = sin(uTime * 0.78 + phase * 0.17) * 0.009 * uAmbientMotion * localForm;
  float sway = cos(uTime * 0.55 + phase * 0.23 + centerPos.y * 0.35) * 0.007 * uAmbientMotion * localForm;
  centerPos += normalVec * breathe + rightVec * sway * 0.6 + upVec * sway * 0.4;

  // Words are generously readable as they stream in from 117 languages before condensing onto the petals
  float streamScaleBoost = mix(2.45, 1.0, smootherstep(0.18, 0.96, localForm));

  // Hero "I Love You" spotlight elevation & graceful focus enlargement during the macro highlight beat
  float heroFocus = aHero * uHighlightAmount;
  centerPos += normalVec * (0.095 * heroFocus);
  float heroScaleBoost = 1.0 + 0.68 * heroFocus;

  float quadH = baseSize * streamScaleBoost * heroScaleBoost;
  float quadW = quadH * 2.0;

  vec3 worldPos = centerPos + rightVec * (position.x * quadW) + upVec * (position.y * quadH);

  float shimmer = 0.94 + 0.06 * sin(uTime * 1.1 + phase * 0.5) * (0.35 + 0.65 * uAmbientMotion);

  vNormal = normalVec;
  vWorldPos = worldPos;
  vAlpha = baseOpacity * wordAppear * uGlobalOpacity * shimmer;
  vStreamState = 1.0 - localForm;
  vHero = aHero;

  gl_Position = projectionMatrix * viewMatrix * vec4(worldPos, 1.0);
}
