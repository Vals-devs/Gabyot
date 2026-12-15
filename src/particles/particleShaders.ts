import vertexShader from '../shaders/vertex.glsl?raw';
import fragmentShader from '../shaders/fragment.glsl?raw';

export const PARTICLE_VERTEX_SHADER = vertexShader;
export const PARTICLE_FRAGMENT_SHADER = fragmentShader;

/**
 * Gossamer translucent backlit rose-petal & foliage veil shaders.
 * Recreates the ethereal, semi-transparent, glowing pink silk petals of the reference
 * video (00:06, 00:18, 00:21, 00:24) where inner petal layers softly shine through outer petals.
 */
export const OCCLUSION_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aPosBud;
  attribute vec3 aPosBloom;
  attribute vec3 aNormBud;
  attribute vec3 aNormBloom;
  attribute vec3 aSurfColor;
  attribute vec3 aSurfMeta; // x: bloomDelay, y: ao, z: rimWeight

  uniform float uBloomProgress;

  varying vec3 vNorm;
  varying vec3 vWorldPos;
  varying vec3 vColor;
  varying float vAo;
  varying float vRim;

  float smootherstep(float edge0, float edge1, float x) {
    float t = clamp((x - edge0) / (edge1 - edge0), 0.0, 1.0);
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0);
  }

  void main() {
    float bloomDelay = aSurfMeta.x;
    float localBloom = smootherstep(bloomDelay * 0.45, bloomDelay * 0.45 + 0.55, uBloomProgress);

    vec3 pos = mix(aPosBud, aPosBloom, localBloom);
    float unfoldArc = sin(localBloom * 3.14159265359) * 0.065;
    vec3 radialDir = normalize(vec3(pos.x, 0.0, pos.z) + vec3(0.0001));
    pos += radialDir * unfoldArc;
    pos.y += unfoldArc * 0.35;

    vNorm = normalize(mix(aNormBud, aNormBloom, localBloom));
    vWorldPos = (modelMatrix * vec4(pos, 1.0)).xyz;
    vColor = aSurfColor;
    vAo = aSurfMeta.y;
    vRim = aSurfMeta.z;

    vec4 viewPos = modelViewMatrix * vec4(pos, 1.0);
    // Keep subtly behind the petal's own luminous text rows from both inner & outer angles
    viewPos.z -= 0.032;
    gl_Position = projectionMatrix * viewPos;
  }
`;

export const OCCLUSION_FRAGMENT_SHADER = /* glsl */ `
  uniform float uOcclusionOpacity;

  varying vec3 vNorm;
  varying vec3 vWorldPos;
  varying vec3 vColor;
  varying float vAo;
  varying float vRim;

  void main() {
    if (uOcclusionOpacity < 0.01) discard;

    vec3 N = normalize(vNorm);
    if (!gl_FrontFacing) N = -N;
    vec3 V = normalize(cameraPosition - vWorldPos);

    vec3 keyDir = normalize(vec3(0.35, 0.85, 0.62));
    vec3 fillDir = normalize(vec3(-0.68, 0.35, 0.55));
    float keyDiff = dot(N, keyDir) * 0.5 + 0.5;
    float fillDiff = dot(N, fillDir) * 0.5 + 0.5;

    // Translucent backlit rose-silk glow: airy, luminous, soft rose-pink (never heavy opaque dark plastic!)
    float fresnel = pow(1.0 - clamp(abs(dot(N, V)), 0.0, 1.0), 2.1);
    float shade = (0.28 + 0.34 * keyDiff + 0.14 * fillDiff) * vAo;
    vec3 silkColor = vColor * shade + mix(vColor, vec3(1.0, 0.88, 0.94), 0.45) * fresnel * (0.24 + vRim * 0.32);

    // Gossamer semi-transparency allows glowing inner petals to shine softly through outer layers
    float alpha = clamp(uOcclusionOpacity * (0.26 + 0.24 * fresnel + 0.12 * vRim), 0.0, 0.58);
    gl_FragColor = vec4(silkColor, alpha);
  }
`;
