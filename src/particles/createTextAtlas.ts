import * as THREE from 'three';
import { LOVE_PHRASES, type LovePhrase } from '../data/languages';

export interface TextAtlasResult {
  texture: THREE.DataTexture;
  cols: number;
  rows: number;
  count: number;
  /** True natural width/height aspect ratio for each phrase cell's quad (prevents stretching!) */
  phraseAspects: Float32Array;
  /** Gentle per-phrase scale normalization so short & long phrases feel balanced */
  scaleBoosts: Float32Array;
  renderedPhrases: string[];
  dispose: () => void;
}

const DEFAULT_FONT_STACK =
  '"Noto Sans", "Segoe UI", -apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif';

export async function waitForMultilingualFonts(timeoutMs = 2400): Promise<void> {
  if (typeof document === 'undefined' || !('fonts' in document)) return;

  const probes = [
    '600 28px "Noto Sans"',
    '600 28px "Noto Sans JP"',
    '600 28px "Noto Sans KR"',
    '600 28px "Noto Sans SC"',
    '600 28px "Noto Sans Arabic"',
    '600 28px "Noto Sans Devanagari"',
    '600 28px "Noto Sans Thai"',
    '500 28px "Noto Sans Bengali"',
    '500 28px "Noto Sans Tamil"',
    '500 28px "Noto Sans Hebrew"',
    '500 28px "Noto Sans Georgian"',
    '500 28px "Noto Sans Armenian"',
    '500 28px "Noto Sans Ethiopic"',
  ];

  const loadPromise = Promise.allSettled([
    document.fonts.ready,
    ...probes.map((spec) => document.fonts.load(spec).catch(() => [])),
  ]);

  await Promise.race([
    loadPromise,
    new Promise<void>((resolve) => window.setTimeout(resolve, timeoutMs)),
  ]);
}

function createGlyphSupportChecker(): (text: string, fontFamily: string) => boolean {
  const size = 28;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return () => true;

  const renderSignature = (char: string, fontFamily: string): Uint8ClampedArray => {
    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `600 18px ${fontFamily}`;
    ctx.fillText(char, size * 0.5, size * 0.5);
    return ctx.getImageData(0, 0, size, size).data;
  };

  const buffersEqual = (a: Uint8ClampedArray, b: Uint8ClampedArray): boolean => {
    for (let i = 3; i < a.length; i += 4) {
      if (Math.abs(a[i] - b[i]) > 10) return false;
    }
    return true;
  };

  const hasVisibleInk = (a: Uint8ClampedArray): boolean => {
    let ink = 0;
    for (let i = 3; i < a.length; i += 4) {
      if (a[i] > 24) ink++;
    }
    return ink >= 4;
  };

  const tofuCache = new Map<string, Uint8ClampedArray>();

  return (text: string, fontFamily: string): boolean => {
    let tofuSig = tofuCache.get(fontFamily);
    if (!tofuSig) {
      tofuSig = renderSignature('\u{F0001}', fontFamily);
      tofuCache.set(fontFamily, tofuSig);
    }

    const chars = Array.from(text).filter((ch) => !/\s|['’ʻʼ-]/.test(ch));
    const sample = chars.slice(0, 6);
    if (sample.length === 0) return false;

    let visibleCount = 0;
    for (const ch of sample) {
      const sig = renderSignature(ch, fontFamily);
      if (!hasVisibleInk(sig)) {
        if (/\p{M}/u.test(ch)) continue;
        return false;
      }
      if (hasVisibleInk(tofuSig) && buffersEqual(sig, tofuSig)) {
        return false;
      }
      visibleCount++;
    }
    return visibleCount > 0;
  };
}

/**
 * Exact linear-time 1D squared Euclidean distance transform (Felzenszwalb & Huttenlocher).
 */
function edt1d(
  f: Float32Array,
  n: number,
  v: Int32Array,
  z: Float32Array,
  d: Float32Array
): void {
  v[0] = 0;
  z[0] = -1e20;
  z[1] = 1e20;
  let k = 0;

  for (let q = 1; q < n; q++) {
    let s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    while (s <= z[k]) {
      k--;
      s = ((f[q] + q * q) - (f[v[k]] + v[k] * v[k])) / (2 * q - 2 * v[k]);
    }
    k++;
    v[k] = q;
    z[k] = s;
    z[k + 1] = 1e20;
  }

  k = 0;
  for (let q = 0; q < n; q++) {
    while (z[k + 1] < q) k++;
    const diff = q - v[k];
    d[q] = diff * diff + f[v[k]];
  }
}

/**
 * Computes a high-precision 2D Signed Distance Field (TinySDF / Felzenszwalb EDT)
 * directly on a single glyph cell so fragment shaders get resolution-independent
 * vector-sharp edges at macro zoom AND silky anti-aliased optical blending at distance.
 */
function computeCellSDF(
  alphaPixels: Uint8ClampedArray,
  width: number,
  height: number,
  radius: number,
  cutoff: number,
  scratch: {
    gridOuter: Float32Array;
    gridInner: Float32Array;
    f: Float32Array;
    d: Float32Array;
    z: Float32Array;
    v: Int32Array;
  },
  outCell: Uint8Array
): void {
  const INF = 1e20;
  const len = width * height;
  const { gridOuter, gridInner, f, d, z, v } = scratch;

  for (let i = 0; i < len; i++) {
    const a = alphaPixels[i * 4 + 3] / 255;
    if (a === 1) {
      gridOuter[i] = 0;
      gridInner[i] = INF;
    } else if (a === 0) {
      gridOuter[i] = INF;
      gridInner[i] = 0;
    } else {
      const aDiff = 0.5 - a;
      gridOuter[i] = aDiff > 0 ? aDiff * aDiff : 0;
      gridInner[i] = aDiff < 0 ? aDiff * aDiff : 0;
    }
  }

  const edt2d = (grid: Float32Array) => {
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) f[y] = grid[y * width + x];
      edt1d(f, height, v, z, d);
      for (let y = 0; y < height; y++) grid[y * width + x] = d[y];
    }
    for (let y = 0; y < height; y++) {
      const row = y * width;
      for (let x = 0; x < width; x++) f[x] = grid[row + x];
      edt1d(f, width, v, z, d);
      for (let x = 0; x < width; x++) grid[row + x] = Math.sqrt(d[x]);
    }
  };

  edt2d(gridOuter);
  edt2d(gridInner);

  for (let i = 0; i < len; i++) {
    const dist = gridOuter[i] - gridInner[i];
    const norm = cutoff - dist / radius;
    outCell[i] = Math.max(0, Math.min(255, Math.round(norm * 255)));
  }
}

/**
 * Generates a crisp 2D Signed Distance Field (SDF) GPU texture atlas for all 117
 * multilingual translations of "I Love You".
 *
 * Each cell is 256x128 px (8 cols x 16 rows = 2048x2048 single-channel RedFormat SDF).
 * Because SDF stores smooth continuous signed distance, 256x128 per phrase delivers
 * crisp vector-like strokes even in extreme macro close-ups while using only 4 MB of VRAM!
 */
export function createTextAtlas(
  _maxTextureSize = 4096,
  anisotropy = 8
): TextAtlasResult {
  const cols = 8;
  const rows = 16; // 128 cells >= 117 languages
  const cellW = 256;
  const cellH = 128;
  const atlasW = cols * cellW; // 2048
  const atlasH = rows * cellH; // 2048

  const cellCanvas = document.createElement('canvas');
  cellCanvas.width = cellW;
  cellCanvas.height = cellH;
  const ctx = cellCanvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) {
    throw new Error('Could not acquire 2D canvas context for SDF text atlas.');
  }

  const isGlyphSupported = createGlyphSupportChecker();
  const phraseAspects = new Float32Array(LOVE_PHRASES.length);
  const scaleBoosts = new Float32Array(LOVE_PHRASES.length);
  const renderedPhrases: string[] = [];

  // Single-channel RGBA (or RedFormat) GPU buffer — use RGBA for universal WebGL1/2 linear filtering safety
  const atlasData = new Uint8Array(atlasW * atlasH * 4);

  const maxDim = Math.max(cellW, cellH);
  const sdfScratch = {
    gridOuter: new Float32Array(cellW * cellH),
    gridInner: new Float32Array(cellW * cellH),
    f: new Float32Array(maxDim),
    d: new Float32Array(maxDim),
    z: new Float32Array(maxDim + 1),
    v: new Int32Array(maxDim),
  };
  const cellSdf = new Uint8Array(cellW * cellH);

  const sdfRadius = 9.0;
  const sdfCutoff = 0.5;
  const maxTextWidth = cellW * 0.84;
  const baseFontPx = Math.round(cellH * 0.46);
  const minFontPx = Math.round(cellH * 0.22);

  LOVE_PHRASES.forEach((phrase: LovePhrase, index: number) => {
    const col = index % cols;
    const row = Math.floor(index / cols);

    const fontStack = phrase.fontFamily
      ? `${phrase.fontFamily}, ${DEFAULT_FONT_STACK}`
      : DEFAULT_FONT_STACK;

    const nativeSupported = isGlyphSupported(phrase.text, fontStack);
    const label = nativeSupported ? phrase.text : phrase.fallback;
    const isRtl = nativeSupported && Boolean(phrase.rtl);
    renderedPhrases.push(label);

    let fontPx = baseFontPx;
    ctx.clearRect(0, 0, cellW, cellH);
    ctx.direction = isRtl ? 'rtl' : 'ltr';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.font = `500 ${fontPx}px ${fontStack}`;

    let measured = ctx.measureText(label).width;
    if (measured > maxTextWidth && measured > 0) {
      fontPx = Math.max(minFontPx, Math.floor((fontPx * maxTextWidth) / measured));
      ctx.font = `500 ${fontPx}px ${fontStack}`;
      measured = ctx.measureText(label).width;
    }

    // Preserve 100% undistorted native glyph aspect ratio (cell is 2:1, so quad aspect is 2.0)
    // and compensate scale gently so longer phrases stay equally crisp & readable
    phraseAspects[index] = cellW / cellH;
    const ratio = baseFontPx / fontPx;
    scaleBoosts[index] = Math.min(1.26, 0.92 + (ratio - 1.0) * 0.28);

    const cx = cellW * 0.5;
    const cy = cellH * 0.52;

    ctx.save();
    ctx.beginPath();
    ctx.rect(10, 10, cellW - 20, cellH - 20);
    ctx.clip();
    ctx.fillStyle = '#ffffff';
    ctx.fillText(label, cx, cy);
    ctx.restore();

    const imgData = ctx.getImageData(0, 0, cellW, cellH);
    computeCellSDF(imgData.data, cellW, cellH, sdfRadius, sdfCutoff, sdfScratch, cellSdf);

    // Copy cell SDF into the full 2048x2048 atlas buffer
    const destOriginX = col * cellW;
    const destOriginY = row * cellH;
    for (let y = 0; y < cellH; y++) {
      const srcRow = y * cellW;
      const dstRow = ((destOriginY + y) * atlasW + destOriginX) * 4;
      for (let x = 0; x < cellW; x++) {
        const val = cellSdf[srcRow + x];
        const o = dstRow + x * 4;
        atlasData[o] = 255;
        atlasData[o + 1] = 255;
        atlasData[o + 2] = 255;
        atlasData[o + 3] = val; // SDF stored cleanly in alpha channel
      }
    }
  });

  const texture = new THREE.DataTexture(
    atlasData,
    atlasW,
    atlasH,
    THREE.RGBAFormat,
    THREE.UnsignedByteType
  );
  texture.colorSpace = THREE.NoColorSpace;
  texture.flipY = false;
  // Mipmaps + anisotropic filtering keep SDF smooth at every camera distance without shimmer
  texture.generateMipmaps = true;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.magFilter = THREE.LinearFilter;
  texture.wrapS = THREE.ClampToEdgeWrapping;
  texture.wrapT = THREE.ClampToEdgeWrapping;
  texture.anisotropy = Math.min(8, anisotropy);
  texture.needsUpdate = true;

  return {
    texture,
    cols,
    rows,
    count: LOVE_PHRASES.length,
    phraseAspects,
    scaleBoosts,
    renderedPhrases,
    dispose: () => {
      texture.dispose();
    },
  };
}
