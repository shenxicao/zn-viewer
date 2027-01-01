/* ZN-ADDON
{
  "id": "animal-tracking",
  "name": "Track moving animals",
  "version": "0.4.2",
  "api": 1,
  "app": "2.8.9",
  "purpose": "Finds small animals in a video from a camera that does not move: where they sit, when they move, and the path of every movement.",
  "author": "ZN Viewer contributors",
  "license": "MIT",
  "field": "behavior",
  "references": [
    "Branson K, Robie AA, Bender J, Perona P, Dickinson MH (2009) High-throughput ethomics in large groups of Drosophila. Nature Methods 6:451-457, doi:10.1038/nmeth.1328."
  ],
  "cite": "Branson et al. (2009) Nature Methods, doi:10.1038/nmeth.1328",
  "about": "The way of finding the animals follows that paper: a background made of the middle value of many frames, a threshold that follows each pixel's own variability, shapes made of touching pixels, and paths joined by where an animal was predicted to be. It is simpler in three ways, and none of them is small: no ellipse is fitted to an animal, animals that touch are not told apart, and an animal's identity is not kept from one movement to the next. The authors of that work are not involved in this add-on.",
  "keywords": ["behaviour", "video", "tracking", "insect", "rodent", "activity", "time-lapse"],
  "method": [
    "Background = the middle value of nine frames, one a second, around the current frame, or of 25 frames spread over the recording.",
    "Moving animal = the difference to the background, minus its own local mean, above the contrast you set plus the local noise.",
    "Path = detections joined from frame to frame by predicted position, within 0.8 animal lengths plus 0.9 times the current speed.",
    "Resting animal = a shape that differs from the surface after a closing along four directions, which leaves out long lines such as edges and seams.",
    "Camera check = the shift of each second against the first frame in nine parts of the picture; moved only where at least three parts agree and outnumber the parts that did not move."
  ],
  "tested": "Version 0.4.0 on 25 public videos with labels, length given. Flies, ants in a dish, worms, pigeons: 81 to 100 % of the animals found, 74 to 100 % of the marks right. Black mice: 72 to 82 % and 72 to 84 %, so with care. Not for ants on sand or soil, or white animals on white bedding.",
  "changes": "Since 0.3: the length of the animal is measured on the image and is needed; a preview on the frame shown; contrasts are sliders; all regions drawn are watched, not only the first; resting animals lighter than the ground are searched as light shapes, with a contrast of their own; videos larger than Full HD work; recordings with fewer than 3 frames a second are refused.",
  "numbersSince": "0.4.1",
  "checked": "computed",
  "needs": {"pixels": "frames", "channels": 1, "regions": 0},
  "inputs": [
    {"key": "animalLength", "label": "Animal length (pixels)", "type": "number", "default": null, "min": 3, "max": 2000, "step": 1, "draw": "diameter", "help": "Measure one animal on the image, from head to tail end. Every size and distance follows from it. Measure generously: too long costs little, too short loses animals."},
    {"key": "against", "label": "The animal is", "type": "choice", "options": ["Darker than the background", "Lighter than the background", "Either"], "default": "Darker than the background", "help": "\"Either\" searches for resting animals twice: slower, and more false ones. On bedding or sand, raise both contrasts at rest to about 35."},
    {"key": "darkness", "label": "Contrast when moving (gray levels)", "type": "number", "default": 6, "min": 1, "max": 60, "slider": [2, 40], "help": "How much a moving animal differs from the background, above the noise measured at that place. Lower finds fainter animals and more false ones.", "step": 1, "ends": ["More animals", "Fewer animals"]},
    {"key": "resting", "label": "Find resting animals", "type": "check", "default": true},
    {"key": "restingContrast", "label": "Contrast at rest (gray levels)", "type": "number", "default": 22, "min": 1, "max": 120, "slider": [5, 80], "when": [{"key": "resting", "is": true}, {"key": "against", "is": ["Darker than the background", "Either"]}], "help": "How much a resting animal is darker than the surface around it.", "step": 1, "ends": ["More animals", "Fewer animals"]},
    {"key": "restingLight", "label": "Contrast at rest, light animals (gray levels)", "type": "number", "default": 35, "min": 1, "max": 120, "slider": [5, 80], "when": [{"key": "resting", "is": true}, {"key": "against", "is": ["Lighter than the background", "Either"]}], "help": "How much a resting animal is lighter than the surface around it. On bedding or sand, raise it until the preview shows no marks on the floor. White animals on white bedding are not found reliably.", "step": 1, "ends": ["More animals", "Fewer animals"]},
    {"key": "fromSecond", "label": "First second", "type": "number", "default": 0, "min": 0, "step": 1},
    {"key": "toSecond", "label": "Last second (0 = end)", "type": "number", "default": 0, "min": 0, "step": 1},
    {"key": "background", "label": "Background from", "type": "choice", "more": true, "options": ["Choose for me", "The seconds around", "The whole recording"], "default": "Choose for me", "help": "The whole recording also follows an animal that pauses, as long as it moves at some point. The seconds around follow changing light better and leave no ghost in a short clip. Chosen for you: the whole recording from 60 seconds up."},
    {"key": "minArea", "label": "Smallest area (pixels; 0 = from length)", "type": "number", "more": true, "default": 0, "min": 0, "step": 1, "draw": "area"},
    {"key": "maxArea", "label": "Largest area (pixels; 0 = from length)", "type": "number", "more": true, "default": 0, "min": 0, "step": 1, "draw": "area"},
    {"key": "lineLength", "label": "Ignore lines longer than (pixels; 0 = from length)", "type": "number", "more": true, "default": 0, "min": 0, "max": 199, "step": 1, "when": {"key": "resting", "is": true}, "help": "Edges, seams and wires are long; an animal is not."},
    {"key": "thin", "label": "Ignore long thin shapes", "type": "check", "more": true, "default": false, "when": {"key": "resting", "is": true}, "help": "A tail or a wire can be found as a resting animal of its own. Switch this on for animals with a compact body, such as mice; it also loses a few of them. Leave it off for worms, fish and stick insects."},
    {"key": "cameraShift", "label": "Camera moved above (pixels)", "type": "number", "more": true, "default": 2, "min": 1, "max": 50, "slider": [1, 20], "step": 1},
    {"key": "picture", "label": "Picture of all paths", "type": "check", "more": true, "default": true}
  ],
  "preview": true
}
*/

/**
 * The algorithm works on 8-bit gray frames (Uint8Array, width * height, row by row) that it asks for a few at a time;
 * see analyse() for what it expects. Numbers here are the starting values.
 */
const DEFAULT_SETTINGS = {
  backgroundFrames: 9,        // one-second frames used for the background
  darknessOverNoise: 6,       // threshold = this much above the local noise
  darknessFloor: 9,           // ...but never less than this
  evenLightRadius: 30,        // removes slow shading and reflections (61 px box)
  edgeAllowance: 0.5,         // how much a sharp edge may move without counting
  polarity: 'dark',           // 'dark', 'light' or 'both': the animal against its background
  backgroundOver: 'local',    // 'local' = the nine seconds around; 'recording' = the whole video
  recordingFrames: 25,        // how many frames spread over the recording, for 'recording'
  animalLength: 0,            // px; when given, every size and distance follows it
  minMovingArea: 10,
  maxMovingArea: 700,

  searchRadius: 25,           // plus 0.9 * current speed
  speedFactor: 0.9,
  firstStepRadius: 45,        // a track with no direction yet
  allowedGap: 5,              // frames an animal may be lost for
  minTrackPoints: 6,
  minTrackExtent: 40,         // px between the two furthest points

  lineLength: 25,             // the filter ignores dark lines this long
  restingContrast: 22,
  restingPeak: 38,
  restingLight: 35,           // light animals: bedding and sand have many light grains
  minRestingArea: 25,
  maxRestingArea: 500,
  sameSpotRadius: 12,

  thinnest: 0,                // least share of its own box a resting shape must
  maxCameraShift: 2,          // px; more than this marks the frame disturbed
};

// --- Small image operations ---

/** Separable 1-2-1 blur, the small smoothing before thresholding. */
function smooth3(src, w, h, out = new Float32Array(src.length)) {
  const tmp = new Float32Array(src.length);
  for (let y = 0; y < h; y++) {
    const r = y * w;
    for (let x = 0; x < w; x++) {
      const a = src[r + (x > 0 ? x - 1 : 0)];
      const b = src[r + x];
      const c = src[r + (x < w - 1 ? x + 1 : w - 1)];
      tmp[r + x] = (a + 2 * b + c) / 4;
    }
  }
  for (let y = 0; y < h; y++) {
    const r = y * w;
    const up = (y > 0 ? y - 1 : 0) * w;
    const dn = (y < h - 1 ? y + 1 : h - 1) * w;
    for (let x = 0; x < w; x++) {
      out[r + x] = (tmp[up + x] + 2 * tmp[r + x] + tmp[dn + x]) / 4;
    }
  }
  return out;
}

/** Mean over a (2r+1) square, edges repeated. Sliding sums, so size-independent. */
function boxBlur(src, w, h, r, out = new Float32Array(src.length)) {
  const tmp = new Float32Array(src.length);
  const n = 2 * r + 1;
  for (let y = 0; y < h; y++) {
    const row = y * w;
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += src[row + clamp(i, 0, w - 1)];
    for (let x = 0; x < w; x++) {
      tmp[row + x] = sum / n;
      sum -= src[row + clamp(x - r, 0, w - 1)];
      sum += src[row + clamp(x + r + 1, 0, w - 1)];
    }
  }
  for (let x = 0; x < w; x++) {
    let sum = 0;
    for (let i = -r; i <= r; i++) sum += tmp[clamp(i, 0, h - 1) * w + x];
    for (let y = 0; y < h; y++) {
      out[y * w + x] = sum / n;
      sum -= tmp[clamp(y - r, 0, h - 1) * w + x];
      sum += tmp[clamp(y + r + 1, 0, h - 1) * w + x];
    }
  }
  return out;
}

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

/**
 * Per-pixel rank statistics over a few frames: the middle one is the
 * background, the spread of the others is the noise.
 * Returns { median, noise } as Float32Arrays.
 */
function backgroundOf(frames, w, h) {
  const n = frames.length;
  const size = w * h;
  const median = new Float32Array(size);
  const spread = new Float32Array(size);
  const v = new Float32Array(n);
  const loRank = Math.max(0, Math.round((n - 1) * 0.125));
  const hiRank = Math.min(n - 1, Math.round((n - 1) * 0.875));
  const mid = n >> 1;
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < n; k++) v[k] = frames[k][i];
    for (let a = 1; a < n; a++) {
      const key = v[a];
      let b = a - 1;
      while (b >= 0 && v[b] > key) { v[b + 1] = v[b]; b--; }
      v[b + 1] = key;
    }
    median[i] = v[mid];
    spread[i] = v[hiRank] - v[loRank];
  }
  const noise = boxBlur(spread, w, h, 2);
  const steep = new Float32Array(size);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      const l = median[i - (x > 0 ? 1 : 0)], r = median[i + (x < w - 1 ? 1 : 0)];
      const u = median[i - (y > 0 ? w : 0)], d = median[i + (y < h - 1 ? w : 0)];
      steep[i] = (Math.abs(r - l) + Math.abs(d - u)) / 2;
    }
  }
  const edge = boxBlur(steep, w, h, 1);
  return { median, noise, edge };
}

/**
 * Labels the connected groups of true pixels (8-connected) and measures each.
 * mask: Uint8Array of 0/1. Returns an array of blobs.
 */
function connectedBlobs(mask, w, h, value, minArea, maxArea) {
  const labels = new Int32Array(mask.length);
  const parent = [0];
  const find = (a) => { while (parent[a] !== a) { parent[a] = parent[parent[a]]; a = parent[a]; } return a; };
  const union = (a, b) => { a = find(a); b = find(b); if (a !== b) parent[Math.max(a, b)] = Math.min(a, b); };
  let next = 1;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!mask[i]) continue;
      let best = 0;
      for (let dy = -1; dy <= 0; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          if (dy === 0 && dx >= 0) continue;
          const ny = y + dy, nx = x + dx;
          if (ny < 0 || nx < 0 || nx >= w) continue;
          const l = labels[ny * w + nx];
          if (!l) continue;
          if (!best) best = l; else union(best, l);
        }
      }
      if (!best) { best = next; parent[next] = next; next++; }
      labels[i] = best;
    }
  }
  const stats = new Map();
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!labels[i]) continue;
      const l = find(labels[i]);
      let s = stats.get(l);
      if (!s) { s = { area: 0, sx: 0, sy: 0, x0: x, x1: x, y0: y, y1: y, peak: -Infinity }; stats.set(l, s); }
      s.area++; s.sx += x; s.sy += y;
      if (x < s.x0) s.x0 = x; if (x > s.x1) s.x1 = x;
      if (y < s.y0) s.y0 = y; if (y > s.y1) s.y1 = y;
      const v = value[i];
      if (v > s.peak) s.peak = v;
    }
  }
  const out = [];
  for (const s of stats.values()) {
    if (s.area < minArea) continue;
    const blob = {
      x: s.sx / s.area, y: s.sy / s.area, area: s.area, peak: s.peak,
      width: s.x1 - s.x0 + 1, height: s.y1 - s.y0 + 1,
    };
    if (s.area > maxArea) blob.tooBig = true;
    out.push(blob);
  }
  return out;
}

// --- Moving animals ---

/**
 * One frame against its background. Returns detections in frame coordinates.
 */
function detectMoving(frame, background, w, h, settings = DEFAULT_SETTINGS, scratch = {}) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const size = w * h;
  const raw = scratch.raw || (scratch.raw = new Float32Array(size));
  const { median, noise, edge } = background;
  if (s.polarity === 'both') for (let i = 0; i < size; i++) raw[i] = Math.abs(median[i] - frame[i]);
  else if (s.polarity === 'light') for (let i = 0; i < size; i++) raw[i] = frame[i] - median[i];
  else for (let i = 0; i < size; i++) raw[i] = median[i] - frame[i];
  const d = smooth3(raw, w, h, scratch.d || (scratch.d = new Float32Array(size)));
  const low = coarseBlur(d, w, h, s.evenLightRadius, scratch);
  const mask = scratch.mask || (scratch.mask = new Uint8Array(size));
  mask.fill(0);
  const hits = scratch.hits || (scratch.hits = []);
  hits.length = 0;
  for (let i = 0; i < size; i++) {
    const v = d[i] - low[i];
    d[i] = v;
    const plain = s.darknessOverNoise + noise[i] + (edge ? s.edgeAllowance * edge[i] : 0);
    if (v > (plain > s.darknessFloor ? plain : s.darknessFloor)) {
      mask[i] = 1;
      hits.push(i);
    }
  }
  if (!hits.length) return [];
  closeSmallGaps(mask, w, h, hits, scratch);
  return blobsAt(mask, w, h, d, s.minMovingArea, s.maxMovingArea, scratch);
}

/**
 * The slow trend of the picture (shading, a reflection moving over the wall).
 * Measured on a quarter-size copy: 16 times less work.
 */
function coarseBlur(src, w, h, radius, scratch) {
  const f = 4;
  const sw = Math.ceil(w / f), sh = Math.ceil(h / f);
  const small = scratch.small && scratch.small.length === sw * sh ? scratch.small : (scratch.small = new Float32Array(sw * sh));
  for (let y = 0; y < sh; y++) {
    const y0 = y * f, y1 = Math.min(h, y0 + f);
    for (let x = 0; x < sw; x++) {
      const x0 = x * f, x1 = Math.min(w, x0 + f);
      let sum = 0, n = 0;
      for (let yy = y0; yy < y1; yy++) for (let xx = x0; xx < x1; xx++) { sum += src[yy * w + xx]; n++; }
      small[y * sw + x] = sum / n;
    }
  }
  const blurred = scratch.blurred && scratch.blurred.length === sw * sh ? scratch.blurred : (scratch.blurred = new Float32Array(sw * sh));
  boxBlur(small, sw, sh, Math.max(1, Math.round(radius / f)), blurred);
  const out = scratch.low || (scratch.low = new Float32Array(w * h));
  for (let y = 0; y < h; y++) {
    const sy = Math.min(sh - 1, y >> 2);
    const row = sy * sw;
    for (let x = 0; x < w; x++) out[y * w + x] = blurred[row + Math.min(sw - 1, x >> 2)];
  }
  return out;
}

/**
 * Binary closing with a 3x3 square, done as two 1-D passes (the same result,
 * a third of the work), and only on the rows that hold a hit.
 */
function closeSmallGaps(mask, w, h, hits, scratch) {
  let y0 = h, y1 = 0;
  for (let k = 0; k < hits.length; k++) {
    const y = (hits[k] / w) | 0;
    if (y < y0) y0 = y;
    if (y > y1) y1 = y;
  }
  y0 = Math.max(0, y0 - 2); y1 = Math.min(h - 1, y1 + 2);
  const tmp = scratch.morph || (scratch.morph = new Uint8Array(w * h));
  for (let y = y0; y <= y1; y++) {
    const r = y * w;
    for (let x = 0; x < w; x++) {
      tmp[r + x] = (mask[r + x] || (x > 0 && mask[r + x - 1]) || (x < w - 1 && mask[r + x + 1])) ? 1 : 0;
    }
  }
  for (let y = y0; y <= y1; y++) {
    const r = y * w, up = Math.max(y0, y - 1) * w, dn = Math.min(y1, y + 1) * w;
    for (let x = 0; x < w; x++) mask[r + x] = (tmp[r + x] || tmp[up + x] || tmp[dn + x]) ? 1 : 0;
  }
  for (let y = y0; y <= y1; y++) {
    const r = y * w;
    for (let x = 0; x < w; x++) {
      tmp[r + x] = (mask[r + x] && (x === 0 || mask[r + x - 1]) && (x === w - 1 || mask[r + x + 1])) ? 1 : 0;
    }
  }
  for (let y = y0; y <= y1; y++) {
    const r = y * w, up = Math.max(y0, y - 1) * w, dn = Math.min(y1, y + 1) * w;
    for (let x = 0; x < w; x++) mask[r + x] = (tmp[r + x] && tmp[up + x] && tmp[dn + x]) ? 1 : 0;
  }
}

/**
 * Connected groups, walked from each hit instead of scanning the whole
 * picture: on a quiet frame this touches a few hundred pixels.
 */
function blobsAt(mask, w, h, value, minArea, maxArea, scratch) {
  const seen = scratch.seen || (scratch.seen = new Uint8Array(w * h));
  const stack = scratch.stack || (scratch.stack = new Int32Array(1 << 16));
  const out = [];
  const size = w * h;
  const touched = [];
  for (let y = 0; y < h; y++) {
    const r = y * w;
    for (let x = 0; x < w; x++) {
      const i = r + x;
      if (!mask[i] || seen[i]) continue;
      let top = 0;
      stack[top++] = i; seen[i] = 1; touched.push(i);
      let area = 0, sx = 0, sy = 0, x0 = x, x1 = x, y0 = y, y1 = y, peak = -Infinity;
      while (top > 0) {
        const p = stack[--top];
        const py = (p / w) | 0, px = p - py * w;
        area++; sx += px; sy += py;
        if (px < x0) x0 = px; if (px > x1) x1 = px;
        if (py < y0) y0 = py; if (py > y1) y1 = py;
        if (value[p] > peak) peak = value[p];
        for (let dy = -1; dy <= 1; dy++) {
          const ny = py + dy;
          if (ny < 0 || ny >= h) continue;
          for (let dx = -1; dx <= 1; dx++) {
            const nx = px + dx;
            if (nx < 0 || nx >= w) continue;
            const q = ny * w + nx;
            if (mask[q] && !seen[q] && top < stack.length) { seen[q] = 1; touched.push(q); stack[top++] = q; }
          }
        }
      }
      if (area >= minArea) {
        const blob = { x: sx / area, y: sy / area, area, peak, width: x1 - x0 + 1, height: y1 - y0 + 1 };
        if (area > maxArea) blob.tooBig = true;
        out.push(blob);
      }
    }
  }
  for (let k = 0; k < touched.length; k++) seen[touched[k]] = 0;
  return out;
}

// --- Resting animals: a small dark shape that is not part of a long line ---

/** Sliding maximum (or minimum) along one line of pixel indices. */
function runFilter(src, idx, len, window, wantMax, out) {
  const half = window >> 1;
  const deque = new Int32Array(len);
  let head = 0, tail = 0;
  const better = wantMax ? (a, b) => a >= b : (a, b) => a <= b;
  let read = 0;
  for (let i = 0; i < len + half; i++) {
    if (read < len) {
      const v = src[idx[read]];
      while (tail > head && better(v, src[idx[deque[tail - 1]]])) tail--;
      deque[tail++] = read;
      read++;
    }
    const pos = i - half;
    if (pos >= 0) {
      while (deque[head] < pos - half) head++;
      out[idx[pos]] = src[idx[deque[head]]];
    }
  }
}

/** Morphological closing along one direction: dilate, then erode. */
function closeAlongLines(src, w, h, lines, window, out, tmp) {
  for (const idx of lines) runFilter(src, idx, idx.length, window, true, tmp);
  for (const idx of lines) runFilter(tmp, idx, idx.length, window, false, out);
}

/** Pixel index lines in one of the four directions. */
function linesFor(w, h, dir) {
  const lines = [];
  if (dir === 0) {
    for (let y = 0; y < h; y++) {
      const a = new Int32Array(w);
      for (let x = 0; x < w; x++) a[x] = y * w + x;
      lines.push(a);
    }
  } else if (dir === 90) {
    for (let x = 0; x < w; x++) {
      const a = new Int32Array(h);
      for (let y = 0; y < h; y++) a[y] = y * w + x;
      lines.push(a);
    }
  } else {
    const down = dir === 135;              // 45 = up-right, 135 = down-right
    for (let start = 0; start < w + h - 1; start++) {
      const pts = [];
      for (let y = 0; y < h; y++) {
        const x = down ? start - y : start - (h - 1 - y);
        if (x >= 0 && x < w) pts.push(y * w + x);
      }
      if (pts.length) lines.push(Int32Array.from(pts));
    }
  }
  return lines;
}

/**
 * Finds resting animals in one frame (usually the median of a few frames
 * around one second). mask: optional Uint8Array of 0/1, the watched area.
 */
function detectResting(frame, w, h, mask, settings = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const size = w * h;
  const base = smooth3(frame, w, h);
  const closed = new Float32Array(size).fill(Infinity);
  const one = new Float32Array(size);
  const tmp = new Float32Array(size);
  const diagWindow = Math.max(3, Math.round(s.lineLength / Math.SQRT2) | 1);
  for (const dir of [0, 45, 90, 135]) {
    const lines = linesFor(w, h, dir);
    const window = dir === 0 || dir === 90 ? s.lineLength : diagWindow;
    closeAlongLines(base, w, h, lines, window, one, tmp);
    for (let i = 0; i < size; i++) if (one[i] < closed[i]) closed[i] = one[i];
  }
  const dark = new Float32Array(size);
  const hit = new Uint8Array(size);
  for (let i = 0; i < size; i++) {
    const v = mask && !mask[i] ? 0 : closed[i] - base[i];
    dark[i] = v;
    hit[i] = v > s.restingContrast ? 1 : 0;
  }
  return connectedBlobs(hit, w, h, dark, s.minRestingArea, s.maxRestingArea)
    .filter((b) => b.peak >= s.restingPeak && !b.tooBig && !tooThin(b, s));
}

/**
 * Too thin to be a whole animal, such as a tail or a wire: how much of its own box a shape fills, measured against the
 * diagonal, so that a slanted tail counts too. 0 switches it off. 0.15 was chosen on four mouse videos.
 */
function tooThin(b, s = DEFAULT_SETTINGS) {
  if (!s.thinnest) return false;
  const bw = b.width, bh = b.height;
  if (!(bw > 0) || !(bh > 0)) return false;          // no box: nothing to judge
  if (Math.max(bw, bh) < 6) return false;            // too small to call thin
  return b.area < s.thinnest * (bw * bw + bh * bh);
}

/** Resting animals that are darker, lighter or either: light ones are searched on the inverted frame, with their own contrast. */
function restingIn(frame, w, h, mask, s) {
  const out = s.polarity === 'light' ? [] : detectResting(frame, w, h, mask, s);
  if (s.polarity !== 'dark') out.push(...detectResting(frame.map((v) => 255 - v), w, h, mask, { ...s, restingContrast: s.restingLight, restingPeak: s.restingLight * 38 / 22 }));
  return out;
}

// --- Linking detections into tracks ---

/**
 * detections: [{ frame, x, y, area, peak, width, height }, ...], any order.
 * Returns tracks, each an array of those detections in time order.
 */
function linkTracks(detections, settings = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const byFrame = new Map();
  let last = 0;
  for (const d of detections) {
    if (!byFrame.has(d.frame)) byFrame.set(d.frame, []);
    byFrame.get(d.frame).push(d);
    if (d.frame > last) last = d.frame;
  }
  const open = [];
  const done = [];
  const frames = [...byFrame.keys()].sort((a, b) => a - b);
  for (const f of frames) {
    for (let i = open.length - 1; i >= 0; i--) {
      const t = open[i];
      if (f - t[t.length - 1].frame > s.allowedGap) { done.push(t); open.splice(i, 1); }
    }
    const here = byFrame.get(f);
    const pairs = [];
    for (let ti = 0; ti < open.length; ti++) {
      const t = open[ti];
      const p = t[t.length - 1];
      const dt = f - p.frame;
      let vx = 0, vy = 0, speed = 0;
      if (t.length > 1) {
        const q = t[t.length - 2];
        const span = p.frame - q.frame;
        vx = (p.x - q.x) / span; vy = (p.y - q.y) / span;
        speed = Math.hypot(vx, vy);
      }
      const gate = (t.length === 1 ? s.firstStepRadius : s.searchRadius + s.speedFactor * speed)
        * Math.pow(Math.min(dt, 2), 0.7);
      for (let di = 0; di < here.length; di++) {
        const c = here[di];
        const moved = Math.hypot(p.x + vx * dt - c.x, p.y + vy * dt - c.y);
        const stayed = Math.hypot(p.x - c.x, p.y - c.y);
        const cost = speed < 15 ? Math.min(moved, stayed + 10) : moved;
        if (cost < gate) pairs.push({ cost, ti, di });
      }
    }
    pairs.sort((a, b) => a.cost - b.cost);
    const usedTrack = new Set(), usedDet = new Set();
    for (const p of pairs) {
      if (usedTrack.has(p.ti) || usedDet.has(p.di)) continue;
      usedTrack.add(p.ti); usedDet.add(p.di);
      open[p.ti].push(here[p.di]);
    }
    for (let di = 0; di < here.length; di++) if (!usedDet.has(di)) open.push([here[di]]);
  }
  return [...done, ...open]
    .filter((t) => {
      if (t.length < s.minTrackPoints) return false;
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (const p of t) {
        if (p.x < x0) x0 = p.x; if (p.x > x1) x1 = p.x;
        if (p.y < y0) y0 = p.y; if (p.y > y1) y1 = p.y;
      }
      return Math.hypot(x1 - x0, y1 - y0) > s.minTrackExtent;
    })
    .sort((a, b) => a[0].frame - b[0].frame);
}

/** A track per row, for the results table. */
function trackSummary(track, times) {
  const at = (f) => (times ? times[f] : f / 30);
  let path = 0;
  for (let i = 1; i < track.length; i++) path += Math.hypot(track[i].x - track[i - 1].x, track[i].y - track[i - 1].y);
  const xs = track.map((p) => p.x), ys = track.map((p) => p.y);
  const first = track[0], last = track[track.length - 1];
  const spanned = last.frame - first.frame + 1;
  return {
    startSecond: at(first.frame),
    endSecond: at(last.frame),
    framesHeld: track.length,
    framesSpanned: spanned,
    completeness: track.length / spanned,
    pathLength: path,
    extent: Math.hypot(Math.max(...xs) - Math.min(...xs), Math.max(...ys) - Math.min(...ys)),
    medianArea: middle(track.map((p) => p.area)),
    medianDarkness: middle(track.map((p) => p.peak)),
  };
}

function middle(values) {
  const v = [...values].sort((a, b) => a - b);
  return v[v.length >> 1];
}

// --- Resting spots over time ---

/**
 * How alike one patch of two frames is, as a correlation between -1 and 1.
 * Used to tell a mark on the floor from an animal that does not move: the
 * patch around a mark looks the same at the start and at the end, while an
 * animal shifts, turns or breathes and brings the figure down. Where one side
 * has no variation to compare, such as an animal on a bare floor, the average
 * brightness decides instead.
 */
function patchAlike(a, b, w, h, cx, cy, radius) {
  const x0 = Math.max(0, Math.round(cx - radius)), x1 = Math.min(w - 1, Math.round(cx + radius));
  const y0 = Math.max(0, Math.round(cy - radius)), y1 = Math.min(h - 1, Math.round(cy + radius));
  let n = 0, sa = 0, sb = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) { sa += a[y * w + x]; sb += b[y * w + x]; n++; }
  if (n < 9) return 1;
  const ma = sa / n, mb = sb / n;
  let saa = 0, sbb = 0, sab = 0;
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) {
    const da = a[y * w + x] - ma, db = b[y * w + x] - mb;
    saa += da * da; sbb += db * db; sab += da * db;
  }
  if (saa < 1e-6 || sbb < 1e-6) return Math.abs(ma - mb) <= 2 ? 1 : 0;
  return sab / Math.sqrt(saa * sbb);
}

function restingSpots(perSecond, settings = DEFAULT_SETTINGS) {
  const s = { ...DEFAULT_SETTINGS, ...settings };
  const spots = [];
  for (const { second, blobs } of perSecond) {
    for (const b of blobs) {
      let best = null, bestD = Infinity;
      for (const spot of spots) {
        const d = Math.hypot(spot.x - b.x, spot.y - b.y);
        if (d < s.sameSpotRadius && d < bestD) { best = spot; bestD = d; }
      }
      if (best) { best.x = b.x; best.y = b.y; best.seconds.push(second); }
      else spots.push({ x: b.x, y: b.y, firstX: b.x, firstY: b.y, seconds: [second] });
    }
  }
  const secondsSeen = perSecond.length;
  for (const spot of spots) {
    spot.presentFor = spot.seconds.length;
    spot.wholeRecording = secondsSeen < 60 ? null : spot.presentFor >= secondsSeen * 0.98;
  }
  return spots;
}

// --- Camera check ---

/**
 * How far the frame has shifted from the reference, to about a pixel.
 * Coarse search on a downscaled copy; enough to mark a camera that was touched.
 */
function cameraShift(reference, frame, w, h, search = 6) {
  const found = [];
  for (let ty = 0; ty < 3; ty++) {
    for (let tx = 0; tx < 3; tx++) {
      const part = shiftInPart(reference, frame, w, h, search,
        Math.round((tx * w) / 3), Math.round((ty * h) / 3),
        Math.round(((tx + 1) * w) / 3), Math.round(((ty + 1) * h) / 3));
      if (part) found.push(part);
    }
  }
  if (!found.length) return { dx: 0, dy: 0, shift: 0, parts: 0, spread: 0, agree: 0, stayed: 0 };
  const dx = middle(found.map((p) => p.dx));
  const dy = middle(found.map((p) => p.dy));
  let spread = 0;
  for (const p of found) spread = Math.max(spread, Math.hypot(p.dx - dx, p.dy - dy));
  let agree = 0, stayed = 0;
  for (const p of found) {
    if (Math.hypot(p.dx - dx, p.dy - dy) <= 1) agree++;
    if (Math.hypot(p.dx, p.dy) <= 1) stayed++;
  }
  return { dx, dy, shift: Math.hypot(dx, dy), parts: found.length, spread, agree, stayed };
}

/** The shift of one part of the picture, to a fraction of a pixel. */
function shiftInPart(reference, frame, w, h, search, bx0, by0, bx1, by1) {
  const step = 4;
  const reach = search * step + step + 1;          // never read outside the picture
  const x0 = Math.max(reach, bx0), x1 = Math.min(w - reach, bx1);
  const y0 = Math.max(reach, by0), y1 = Math.min(h - reach, by1);
  if (x1 - x0 < 24 || y1 - y0 < 24) return null;
  const errorAt = (dx, dy, every) => {
    let err = 0, n = 0;
    for (let y = y0; y < y1; y += every) {
      for (let x = x0; x < x1; x += every) {
        const d = reference[y * w + x] - frame[(y + dy) * w + (x + dx)];
        err += d * d; n++;
      }
    }
    return n ? err / n + 1e-6 * (dx * dx + dy * dy) : Infinity;
  };
  let best = { dx: 0, dy: 0, error: Infinity };
  for (let dy = -search * step; dy <= search * step; dy += step) {
    for (let dx = -search * step; dx <= search * step; dx += step) {
      const err = errorAt(dx, dy, 8);
      if (err < best.error) best = { dx, dy, error: err };
    }
  }
  let fine = { dx: best.dx, dy: best.dy, error: Infinity };
  for (let dy = best.dy - step; dy <= best.dy + step; dy++) {
    for (let dx = best.dx - step; dx <= best.dx + step; dx++) {
      const err = errorAt(dx, dy, 3);
      if (err < fine.error) fine = { dx, dy, error: err };
    }
  }
  const peak = (lo, mid, hi) => {
    const bend = lo - 2 * mid + hi;
    if (!(Math.abs(bend) > 1e-9)) return 0;
    return Math.max(-0.5, Math.min(0.5, (lo - hi) / (2 * bend)));
  };
  const here = errorAt(fine.dx, fine.dy, 3);
  const sx = peak(errorAt(fine.dx - 1, fine.dy, 3), here, errorAt(fine.dx + 1, fine.dy, 3));
  const sy = peak(errorAt(fine.dx, fine.dy - 1, 3), here, errorAt(fine.dx, fine.dy + 1, 3));
  return { dx: fine.dx + sx, dy: fine.dy + sy };
}

// --- Putting it together ---
// read(first, count, step) gives frames in the order asked for; times holds the second of every frame as the file
// records it, because phones do not record at a constant rate.

const READ_BATCH = 60;          // frames per read call, fewer where that would pass the cap of 256 MB

/** The frame nearest to each whole second of the recording. */
function secondFrames(times) {
  const out = [];
  const last = Math.floor(times[times.length - 1]);
  let i = 0;
  for (let s = Math.ceil(times[0]); s <= last; s++) {
    while (i + 1 < times.length && Math.abs(times[i + 1] - s) <= Math.abs(times[i] - s)) i++;
    out.push({ second: s, frame: i });
  }
  return out;
}

/**
 * One number the user can measure on the picture, the animal's length, sets
 * every size and distance. The numbers below were chosen in the public-video
 * test (flies, ants, mice, a rat, worms, pigeons) and are not the same as the
 * no-length defaults, which came from one insect video. Anything set by hand
 * still wins. Measure generously: 30 % too long changed little in that test,
 * 30 % too short lost most of the animals.
 */
function settingsFor(given) {
  const L = given && given.animalLength;
  if (!L) return { ...DEFAULT_SETTINGS, ...(given || {}) };
  return {
    ...DEFAULT_SETTINGS,
    minMovingArea: Math.max(6, Math.round(0.06 * L * L)),
    maxMovingArea: Math.round(1.5 * L * L),
    evenLightRadius: Math.max(30, Math.round(1.5 * L)),
    searchRadius: Math.max(10, 0.8 * L),
    firstStepRadius: Math.max(15, 1.2 * L),
    minTrackExtent: L,
    lineLength: Math.max(25, Math.round(1.2 * L) | 1),
    minRestingArea: Math.max(12, Math.round(0.06 * L * L)),
    maxRestingArea: Math.round(1.5 * L * L),
    sameSpotRadius: Math.max(6, L / 2),
    ...given,
  };
}

/** The background of the whole recording: frames spread over it, the noise from nine frames in a row. */
async function wholeBackground(read, marks, w, h, settings) {
  const n = Math.min(settings.recordingFrames | 1, marks.length), spread = [];
  for (let k = 0; k < n; k++) {
    const m = marks[Math.round(((k + 0.5) * marks.length) / n - 0.5)];
    spread.push((await read(m.frame, 1, 1))[0]);
  }
  const out = backgroundOf(spread, w, h);
  out.noise = backgroundOf(await read(marks[marks.length >> 1].frame, 9, 1), w, h).noise;
  return out;
}

/** The two searches on one frame alone, with the background that analyse() uses there. For the preview. */
async function lookAt(frame, { width: w, height: h, times, read, area, settings: given }) {
  const s = settingsFor(given), mask = toMask(area, w, h), marks = secondFrames(times), second = Math.round(times[frame]);
  let i = marks.findIndex((m) => m.second === second);
  if (i < 0) i = marks.length - 1;
  const from = Math.max(0, Math.min(i - (s.backgroundFrames >> 1), marks.length - s.backgroundFrames)), around = [];
  for (const m of marks.slice(from, from + s.backgroundFrames)) around.push((await read(m.frame, 1, 1))[0]);
  const now = (await read(frame, 1, 1))[0], inside = (b) => !mask || mask[Math.round(b.y) * w + Math.round(b.x)];
  const background = s.backgroundOver === 'recording' ? await wholeBackground(read, marks, w, h, s) : around.length < 3 ? null : backgroundOf(around, w, h);
  const moving = background ? detectMoving(now, background, w, h, s).filter(inside) : [];
  const near = threeAt(around, i - from);
  const still = s.skipResting ? [] : restingIn(near.length > 1 ? medianOf(near, w * h) : near[0], w, h, mask, s);
  const single = moving.filter((b) => !b.tooBig), close = (s.animalLength || 10) / 2;
  return { now, moving: single, tooBig: moving.filter((b) => b.tooBig), resting: still.filter((b) => !single.some((m) => Math.hypot(m.x - b.x, m.y - b.y) < close)) };
}

async function analyse({ width: w, height: h, times, read, area, settings: given, progress }) {
  const settings = settingsFor(given);
  const mask = toMask(area, w, h);
  const marks = secondFrames(times);
  const half = settings.backgroundFrames >> 1;
  const chunk = settings.chunkSeconds || 30;

  const detections = [];
  const perSecond = [];
  const disturbed = [];
  let reference = null;
  let lastSampled = null;
  let tooBig = 0;
  const scratch = {};

  if (settings.backgroundOver === 'recording') {
    scratch.recording = await wholeBackground(read, marks, w, h, settings);
  }

  for (let c = 0; c < marks.length; c += chunk) {
    const block = marks.slice(c, c + chunk);
    const lo = Math.max(0, c - half);
    const hi = Math.min(marks.length, c + chunk + half);
    const around = marks.slice(lo, hi);

    const sampled = [];
    for (const m of around) sampled.push((await read(m.frame, 1, 1))[0]);
    if (!reference) reference = sampled[0];
    lastSampled = sampled[sampled.length - 1];

    for (let k = 0; k < block.length; k++) {
      const i = c + k - lo;                    // this second inside `around`
      let blobs = [];
      if (!settings.skipResting) {
        const near = threeAt(sampled, i);
        const median = near.length > 1 ? medianOf(near, w * h) : near[0];
        blobs = restingIn(median, w, h, mask, settings);
      }
      perSecond.push({ second: block[k].second, blobs });
      const shift = cameraShift(reference, sampled[i], w, h);
      const verdict = cameraVerdict(shift, settings);
      if (verdict !== 'steady') disturbed.push({ second: block[k].second, verdict, ...shift });
      if (progress) progress((c + k) / marks.length, `Looking for resting animals, second ${block[k].second}`);
    }

    const first = block[0].frame;
    const end = c + chunk < marks.length ? marks[c + chunk].frame : times.length;
    const batch = Math.max(1, Math.min(READ_BATCH, Math.floor(250e6 / (w * h))));
    for (let start = first; start < end; start += batch) {
      const count = Math.min(batch, end - start);
      const got = await read(start, count, 1);
      for (let j = 0; j < got.length; j++) {
        const frame = start + j;
        const second = Math.round(times[frame]);
        const i = around.findIndex((m) => m.second === second);
        const from = Math.max(0, Math.min(i < 0 ? 0 : i - half, sampled.length - settings.backgroundFrames));
        const use = sampled.slice(from, from + settings.backgroundFrames);
        if (use.length < 3) continue;
        if (scratch.recording) scratch.background = scratch.recording;
        else if (scratch.backgroundFor !== from) {
          scratch.background = backgroundOf(use, w, h);
          scratch.backgroundFor = from;
        }
        for (const b of detectMoving(got[j], scratch.background, w, h, settings, scratch)) {
          if (mask && !mask[Math.round(b.y) * w + Math.round(b.x)]) continue;
          if (b.tooBig) { tooBig++; continue; }
          detections.push({ frame, time: times[frame], ...b });
        }
      }
      if (progress) {
        const done = c + block.length * ((start - first) / Math.max(1, end - first));
        progress(Math.min(1, done / marks.length), `Following movement, second ${Math.round(times[start])}`);
      }
    }
    scratch.backgroundFor = -1;
  }

  const tracks = linkTracks(detections, settings);
  const spots = restingSpots(perSecond, settings);
  const patchRadius = Math.max(4, (settings.animalLength || 10) / 2);
  for (const spot of spots) {
    spot.pictureAlike = spot.wholeRecording === true && reference && lastSampled
      ? patchAlike(reference, lastSampled, w, h, spot.x, spot.y, patchRadius)
      : null;
    spot.fixedMark = spot.pictureAlike !== null && spot.pictureAlike >= 0.95;
  }
  const fixtures = spots.filter((s) => s.fixedMark);
  const onPathAt = new Map(perSecond.map((p) => [p.second, movingPointsAt(tracks, p.second, times)]));
  for (const spot of spots) { // an animal that walks slowly is seen as resting for a moment, again and again along its path
    spot.passing = spot.seconds.every((t) => onPathAt.get(t).some((m) => Math.hypot(m.x - spot.x, m.y - spot.y) < settings.sameSpotRadius + patchRadius));
  }
  const nearPath = (settings.animalLength || 10) / 2;
  const countRested = (blobs, second) => {
    const onPaths = onPathAt.get(second);
    return blobs.filter((b) =>
      !fixtures.some((f) => Math.hypot(f.x - b.x, f.y - b.y) < settings.sameSpotRadius)
      && !onPaths.some((m) => Math.hypot(m.x - b.x, m.y - b.y) < nearPath)).length;
  };
  const atOnce = perSecond.map((p) => countRested(p.blobs, p.second)).sort((a, b) => a - b);
  const crowdedCount = atOnce.length ? atOnce[Math.floor(atOnce.length / 2)] : 0;
  return {
    settings,
    video: { width: w, height: h, frames: times.length, seconds: marks.length },
    restingAtOnce: crowdedCount,
    disturbed,
    detections,
    tracks,
    spots,
    tooBig,
    fixedMarks: fixtures.length,
    stillSpots: spots.filter((s) => s.wholeRecording === true && !s.fixedMark).length,
    crowded: crowdedCount > 100,
    trackTable: tracks.map((t, i) => ({ track: i, ...trackSummary(t, times) })),
    secondTable: perSecond.map((p) => ({
      second: p.second,
      resting: countRested(p.blobs, p.second),
      moving: movingAt(tracks, p.second, times),
      cameraSteady: (() => {
        const d = disturbed.find((x) => x.second === p.second);
        return !d ? 'yes' : d.verdict === 'moved' ? 'no' : 'cannot tell';
      })(),
    })),
  };
}

/** The watched area as a 0/1 mask of the picture, or null for all of it. */
function toMask(area, w, h) {
  if (!area) return null;
  if (!(area instanceof Uint8Array) || area.length !== w * h) throw new Error('the watched area is not a mask of this picture');
  return area;
}

/** Where every path is during one second, so that the same animal is not counted as resting too. */
function movingPointsAt(tracks, second, times) {
  const out = [];
  for (const t of tracks) {
    if (Math.round(times[t[0].frame]) > second || Math.round(times[t[t.length - 1].frame]) < second) continue;
    for (const d of t) if (Math.round(times[d.frame]) === second) out.push(d);
  }
  return out;
}

/**
 * 'steady', 'moved' or 'cannot tell'. A shift is believed when at least three of the nine parts found it and they
 * outnumber the parts that found none. A plain floor gives nothing to match: that is not the same as steady.
 */
function cameraVerdict(shift, settings) {
  if (shift.shift <= settings.maxCameraShift) return 'steady';
  if (shift.agree >= 3 && shift.agree > shift.stayed) return 'moved';
  return 'cannot tell';
}

function movingAt(tracks, second, times) {
  let n = 0;
  for (const t of tracks) {
    const a = times[t[0].frame], b = times[t[t.length - 1].frame];
    if (a <= second && second <= b) n++;
  }
  return n;
}

/** The frame of this second with those beside it; three at both ends too, because the middle of two is the brighter one. */
function threeAt(frames, i) {
  const a = Math.max(0, Math.min(i - 1, frames.length - 3));
  return frames.slice(a, a + 3);
}

function medianOf(frames, size) {
  const out = new Uint8Array(size);
  const n = frames.length;
  const v = new Float32Array(n);
  for (let i = 0; i < size; i++) {
    for (let k = 0; k < n; k++) v[k] = frames[k][i];
    for (let a = 1; a < n; a++) {
      const key = v[a];
      let b = a - 1;
      while (b >= 0 && v[b] > key) { v[b + 1] = v[b]; b--; }
      v[b + 1] = key;
    }
    out[i] = v[n >> 1];
  }
  return out;
}


// --- The add-on: reads the form, runs the analysis, makes tables, plots and pictures ---

async function run(input) {
  const p = input.params, w = input.image.width, h = input.image.height;
  if (typeof input.readFrames !== 'function') throw new Error('Open a video first.');
  if (!(p.animalLength > 0)) throw new Error('Measure the length of one animal first: press "Measure on the image" and drag from its head to its tail end.');
  const times = input.time && input.time.values ? input.time.values : [];
  const timed = !!input.time && input.time.unit === 's', seconds = timed ? times : times.map((v, i) => i / 30);
  const last0 = seconds[seconds.length - 1], rate = (seconds.length - 1) / (last0 - seconds[0]);
  if (!(seconds.length >= 30)) throw new Error('This needs a recording of at least 30 frames.');
  if (!(rate >= 3)) throw new Error('This recording has ' + round(rate, 2) + ' frames a second. Following an animal from frame to frame needs at least 3.');

  const first = Math.max(0, p.fromSecond || 0), last = p.toSecond > 0 ? p.toSecond : last0;
  let offset = 0, end = seconds.length;
  while (offset < end && seconds[offset] < first) offset++;
  while (end > offset && seconds[end - 1] > last) end--;
  const window = seconds.slice(offset, end);
  if (window.length < 3 || window[window.length - 1] - window[0] < 2) throw new Error('That part of the video is shorter than two seconds.');

  // every region that is drawn is watched, not only the first
  const drawn = (input.regions || []).filter((r) => !r.background);
  let area = null;
  if (drawn.length) {
    const mask = new Uint8Array(w * h);
    for (const r of drawn) for (const i of r.pixels) mask[i] = 1;
    if (!mask.includes(1)) throw new Error('The region that is drawn holds no pixel of this picture.');
    area = mask;
  }
  const job = {
    width: w, height: h, times: window, area,
    read: (start, count, step) => input.readFrames(offset + start, count, { step: step || 1, channel: 'gray' }),
    settings: {
      animalLength: p.animalLength,
      darknessOverNoise: p.darkness,
      darknessFloor: p.darkness + 3,
      polarity: p.against === 'Lighter than the background' ? 'light' : p.against === 'Either' ? 'both' : 'dark',
      backgroundOver: p.background === 'The whole recording' ? 'recording'
        : p.background === 'The seconds around' ? 'local'
        : (window[window.length - 1] - window[0] >= 60 ? 'recording' : 'local'),
      restingContrast: p.restingContrast,
      restingPeak: p.restingContrast * 38 / 22,
      restingLight: p.restingLight,
      ...(p.minArea ? { minMovingArea: p.minArea, minRestingArea: p.minArea } : {}),
      ...(p.maxArea ? { maxMovingArea: p.maxArea, maxRestingArea: p.maxArea } : {}),
      ...(p.lineLength ? { lineLength: p.lineLength | 1 } : {}),
      maxCameraShift: p.cameraShift,
      thinnest: p.thin ? 0.15 : 0,
      skipResting: !p.resting,
    },
    progress: typeof progress === 'function' ? progress : null,
  };
  if (input.preview) return preview(input.preview.frame - offset, job);
  const result = await analyse(job);

  const perSecond = {
    name: 'Per second',
    columns: ['second', 'resting animals', 'animals moving', 'camera steady'],
    rows: result.secondTable.map((r) => [r.second, p.resting ? r.resting : NaN, r.moving, r.cameraSteady]),
  };
  const perTrack = {
    name: 'Movements',
    columns: ['path', 'x_px', 'y_px', 'end x (px)', 'end y (px)', 'from (s)', 'to (s)', 'seconds', 'frames held', 'frames spanned',
      'distance (px)', 'area covered (px)', 'median size (px)', 'median darkness'],
    rows: result.trackTable.map((t) => [
      t.track + 1, ...ends(result.tracks[t.track]), round(t.startSecond, 2), round(t.endSecond, 2), round(t.endSecond - t.startSecond, 2),
      t.framesHeld, t.framesSpanned, Math.round(t.pathLength), Math.round(t.extent),
      Math.round(t.medianArea), Math.round(t.medianDarkness),
    ]),
  };
  const spots = {
    name: 'Resting places',
    columns: ['place', 'x_px', 'y_px', 'seconds present', 'there the whole time'],
    rows: result.spots.filter((s) => !s.passing).map((s, i) => [i + 1, Math.round(s.firstX), Math.round(s.firstY),
      s.presentFor, s.wholeRecording === null ? 'too short to tell' : s.wholeRecording ? 'yes' : 'no']),
  };

  const plots = [{
    title: 'Animals over time',
    xLabel: 'second',
    yLabel: 'animals',
    kind: 'line',
    series: [
      { name: 'moving', x: result.secondTable.map((r) => r.second), y: result.secondTable.map((r) => r.moving) },
    ],
  }];
  if (p.resting) {
    plots[0].series.push({
      name: 'resting', x: result.secondTable.map((r) => r.second), y: result.secondTable.map((r) => r.resting),
    });
  }

  const notes = [
    result.tracks.length + ' movements were followed'
    + (p.resting ? '; ' + result.restingAtOnce + ' animals sat still at one time (middle value).' : '.'),
    'A movement is one run that was followed without losing the animal for more than 5 frames. It is not one animal: '
    + 'an animal that is hidden for longer starts a new path, and nothing tells which animal made which path.',
  ];
  if (p.resting) {
    notes.push('A resting animal is found by its shape, so a dark mark is found too. A place that is there the whole '
      + 'recording is said so in the table; under a minute of video that cannot be told.');
  }
  if (!timed) notes.push('The file holds no times, so 30 frames a second were assumed. All seconds follow from that.');
  if (result.tooBig) {
    notes.push(result.tooBig + ' dark shapes were larger than one animal and were left out of the paths. '
      + 'They are usually animals touching each other, or an animal larger than the length you gave. '
      + 'If there are many, give a longer animal, or read the paths as "at least this many".');
  }
  if (result.crowded) {
    notes.push('About ' + result.restingAtOnce + ' resting places were marked at one time, which is more than '
      + 'a reader can check. Either the animals are that many, or the surface itself is being found, '
      + 'as happens on soil, sand, bedding, grass and in marked dishes: look at the picture before you '
      + 'use the resting count, and consider the paths instead, or switch resting off.');
  }
  if (p.background === 'Choose for me') {
    notes.push('The background was taken from ' + (result.settings.backgroundOver === 'recording'
      ? 'the whole recording, which is the better choice from a minute up: an animal that pauses stays visible'
      : 'the seconds around, because this piece is under a minute: a still animal would become part of a '
        + 'background made of the whole of it. The first and last body length of a walk can be missed this way') + '.');
  }
  if (result.settings.backgroundOver === 'recording' && result.secondTable.length < 60) {
    notes.push('The background was taken from the whole recording, but this piece is only '
      + result.secondTable.length + ' seconds long. An animal that stands still through most of a short '
      + 'clip is part of that background and leaves a ghost: a pale shape that is found where the animal '
      + 'no longer is. Use a minute or more, or take the background from the seconds around.');
  }
  if (result.stillSpots) {
    notes.push(result.stillSpots + ' places were marked for the whole recording and the picture around them '
      + 'changed, so they were counted as animals that stay in one spot. An animal that never moves at all '
      + 'cannot be told from a mark on the floor by this method, in either direction: look at the picture '
      + 'if the count matters.');
  }
  if (result.fixedMarks) {
    notes.push(result.fixedMarks + ' places were there the whole recording with an unchanged picture around '
      + 'them, so they were taken for marks on the surface and left out of the count.');
  }
  const moved = result.disturbed.filter((d) => d.verdict === 'moved');
  const unclear = result.disturbed.filter((d) => d.verdict !== 'moved');
  if (moved.length) {
    notes.push('The camera moved in ' + moved.length + ' of ' + result.secondTable.length
      + ' seconds, by up to ' + Math.round(Math.max(...moved.map((d) => d.shift)))
      + ' px. Those seconds give false movement: leave them out.');
  }
  if (unclear.length) {
    notes.push('In ' + unclear.length + ' of ' + result.secondTable.length + ' seconds it cannot be told '
      + 'whether the camera moved, because the parts of the picture disagree. This is what a plain '
      + 'surface such as a white dish or an empty floor looks like, where there is nothing to match, '
      + 'and those seconds are marked "cannot tell" rather than steady.');
  }
  if (!area) notes.push('No region was drawn, so the whole picture was searched, the walls and edges of the arena included.');

  const used = [
    { name: 'frames looked at', value: window.length },
    { name: 'seconds', value: result.secondTable.length },
    { name: 'detections before joining', value: result.detections.length },
    { name: 'paths kept', value: result.tracks.length },
    { name: 'frames a second', value: round(rate, 3) },
    { name: 'moving threshold (gray levels above the local noise)', value: p.darkness },
    { name: 'moving threshold, at least (gray levels)', value: result.settings.darknessFloor },
    { name: 'darkest point of a resting animal, at least (gray levels)', value: p.against[0] === 'L' ? 'not searched' : round(result.settings.restingPeak, 1) },
    { name: 'lightest point of a resting animal, at least (gray levels)', value: p.against[0] === 'D' ? 'not searched' : round(p.restingLight * 38 / 22, 1) },
    { name: 'watched area', value: area ? drawn.map((r) => r.name).join(', ') : 'the whole picture' },
    { name: 'animal length used (px)', value: result.settings.animalLength },
    { name: 'smallest and largest animal (px of area)', value: result.settings.minMovingArea + ' to ' + result.settings.maxMovingArea },
    { name: 'search distance between frames (px)', value: Math.round(result.settings.searchRadius) },
    { name: 'shortest path kept (px across)', value: Math.round(result.settings.minTrackExtent) },
    { name: 'shapes too large for one animal', value: result.tooBig },
    { name: 'resting places marked at one time', value: result.restingAtOnce },
    { name: 'places taken for marks on the surface', value: result.fixedMarks },
    { name: 'animals that stayed in one spot', value: result.stillSpots },
    { name: 'background from', value: result.settings.backgroundOver === 'recording' ? 'the whole recording' : 'the seconds around' },
  ];

  const out = { notes, tables: [perSecond, perTrack, spots], plots, used };
  if (p.picture) {
    const frame = (await input.readFrames(offset, 1, { channel: 'gray' }))[0];
    out.images = [pathPicture(frame, input.image.width, input.image.height, result)];
  }
  return out;
}

function round(v, places) {
  const f = Math.pow(10, places);
  return Math.round(v * f) / f;
}

/** Where a path begins and ends. */
function ends(track) {
  const a = track[0], b = track[track.length - 1];
  return [Math.round(a.x), Math.round(a.y), Math.round(b.x), Math.round(b.y)];
}

/** What the settings find on the frame that is shown, before the whole video is calculated. */
async function preview(frame, job) {
  if (frame < 0 || frame >= job.times.length) throw new Error('This frame is outside the seconds you chose.');
  const r = await lookAt(frame, job), w = job.width, h = job.height, data = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) data[i * 3] = data[i * 3 + 1] = data[i * 3 + 2] = r.now[i];
  for (const [list, c] of [[r.moving, [255, 120, 0]], [r.resting, [60, 230, 60]], [r.tooBig, [255, 40, 90]]]) {
    for (const b of list) for (const d of [0, 1]) ring(data, w, h, b.x, b.y, Math.max(b.width, b.height) / 2 + 3 + d, c);
  }
  return {
    notes: [r.moving.length + ' moving (orange), ' + r.resting.length + ' resting (green), ' + r.tooBig.length + ' too large for one animal (red)'],
    images: [{ name: 'This frame', width: w, height: h, data }],
  };
}

/** The first frame in gray, with every path drawn over it. */
function pathPicture(frame, w, h, result) {
  const data = new Uint8Array(w * h * 3);
  for (let i = 0; i < w * h; i++) {
    const v = 60 + frame[i] * 0.65;          // paler, so the paths stand out
    data[i * 3] = v; data[i * 3 + 1] = v; data[i * 3 + 2] = v;
  }
  const colors = [[255, 110, 0], [0, 140, 255], [230, 0, 200], [250, 210, 0], [0, 190, 120], [255, 60, 60]];
  result.tracks.forEach((track, n) => {
    const c = colors[n % colors.length];
    for (let i = 1; i < track.length; i++) line(data, w, h, track[i - 1], track[i], c);
  });
  for (const s of result.spots) {
    if (s.fixedMark || s.passing) continue;
    ring(data, w, h, s.firstX, s.firstY, Math.max(8, result.settings.animalLength * 0.7), [60, 230, 60]);
  }
  return { name: 'Paths and resting places', width: w, height: h, data };
}

function dot(data, w, h, x, y, c) {
  if (x < 0 || y < 0 || x >= w || y >= h) return;
  const i = (y * w + x) * 3;
  data[i] = c[0]; data[i + 1] = c[1]; data[i + 2] = c[2];
}

function line(data, w, h, a, b, c) {
  let x = Math.round(a.x), y = Math.round(a.y);
  const x1 = Math.round(b.x), y1 = Math.round(b.y);
  const dx = Math.abs(x1 - x), dy = -Math.abs(y1 - y);
  const sx = x < x1 ? 1 : -1, sy = y < y1 ? 1 : -1;
  let err = dx + dy;
  for (let guard = 0; guard < 4000; guard++) {
    dot(data, w, h, x, y, c);
    if (x === x1 && y === y1) break;
    const e2 = 2 * err;
    if (e2 >= dy) { err += dy; x += sx; }
    if (e2 <= dx) { err += dx; y += sy; }
  }
}

function ring(data, w, h, cx, cy, r, c) {
  for (let a = 0; a < 360; a += Math.min(3, 50 / Math.max(1, r))) {
    const t = (a * Math.PI) / 180;
    dot(data, w, h, Math.round(cx + r * Math.cos(t)), Math.round(cy + r * Math.sin(t)), c);
  }
}

/**
 * Its own check: small pictures made here, whose answer is known without
 * running the add-on's own code.
 *
 * 1. One dark square of 7 x 7 px slides 4 px a frame across a flat bright
 *    field, 60 frames, two seconds. By hand: one path, 60 points, 59 steps of
 *    4 px = 236 px travelled, size 49 px.
 * 2. A dark square that never moves, plus a long dark line. By hand: the
 *    square is one resting place, the line is none (it is longer than the
 *    filter), and nothing moves.
 */
async function check() {
  const w = 240, h = 120, fps = 30, frames = 60;
  const moving = [];
  for (let f = 0; f < frames; f++) {
    const img = new Uint8Array(w * h).fill(200);
    const x0 = 20 + 4 * f, y0 = 50;
    for (let y = y0; y < y0 + 7; y++) for (let x = x0; x < x0 + 7; x++) img[y * w + x] = 60;
    moving.push(img);
  }
  const still = new Uint8Array(w * h).fill(200);
  for (let y = 30; y < 37; y++) for (let x = 40; x < 47; x++) still[y * w + x] = 60;
  for (let x = 10; x < 230; x++) for (let y = 80; y < 83; y++) still[y * w + x] = 60;

  const background = backgroundOf([moving[0], moving[0], moving[0]], w, h);
  const atFrame30 = detectMoving(moving[30], background, w, h, {});
  const restingFound = detectResting(still, w, h, null, {});
  const steady = cameraShift(moving[0], moving[0], w, h).shift;

  const detections = [];
  for (let f = 0; f < frames; f++) {
    detections.push({ frame: f, x: 20 + 4 * f + 3, y: 53, area: 49, peak: 140, width: 7, height: 7 });
  }
  const tracks = linkTracks(detections, {});
  const summary = tracks.length ? trackSummary(tracks[0], Array.from({ length: frames }, (_, i) => i / fps)) : {};

  // The whole way through run(): the square walks for six seconds past the still one.
  const film = (f) => {
    const img = still.slice(), x0 = 5 + f;
    for (let y = 100; y < 107; y++) for (let x = x0; x < x0 + 7; x++) img[y * w + x] = 60;
    return img;
  };
  const input = {
    params: { animalLength: 10, against: 'Darker than the background', darkness: 6, resting: true, restingContrast: 22, restingLight: 35, fromSecond: 0, toSecond: 0,
      background: 'Choose for me', minArea: 0, maxArea: 0, lineLength: 0, thin: false, cameraShift: 2, picture: true },
    image: { width: w, height: h }, regions: [], time: { unit: 's', values: Array.from({ length: 181 }, (_, i) => i / 30) },
    readFrames: async (a, n) => Array.from({ length: Math.min(n, 181 - a) }, (_, k) => film(a + k)),
  };
  const swapped = await run({ ...input, params: { ...input.params, against: 'Lighter than the background', picture: false },
    readFrames: async (a, n) => (await input.readFrames(a, n)).map((f) => f.map((v) => 255 - v)) });
  const all = await run(input), one = await run({ ...input, preview: { frame: 90 } });

  return [
    { name: 'One movement in a whole video', got: all.tables[1].rows.length, expected: 1, tolerance: 0 },
    { name: 'It is 180 px long', got: all.tables[1].rows[0]?.[10] ?? 0, expected: 180, tolerance: 6 },
    { name: 'One animal rests beside it', got: all.tables[0].rows[3][1], expected: 1, tolerance: 0 },
    { name: 'Black and white swapped: the same number of places in every second', got: swapped.tables[0].rows.filter((r, i) => r[1] !== all.tables[0].rows[i][1]).length, expected: 0, tolerance: 0 },
    { name: 'The preview of one frame finds the same two', got: +/^1 moving.* 1 resting.* 0 too/.test(one.notes[0]), expected: 1, tolerance: 0 },
    { name: 'A moving square is found once', got: atFrame30.length, expected: 1, tolerance: 0 },
    { name: 'Its size in pixels', got: atFrame30.length ? atFrame30[0].area : 0, expected: 65, tolerance: 16 },
    { name: 'Its place across the picture', got: atFrame30.length ? atFrame30[0].x : 0, expected: 143, tolerance: 2 },
    { name: 'A still square is one resting place', got: restingFound.length, expected: 1, tolerance: 0 },
    { name: 'A long line is not a resting animal', got: restingFound.filter((b) => b.width > 40).length, expected: 0, tolerance: 0 },
    { name: 'Sixty detections make one path', got: tracks.length, expected: 1, tolerance: 0 },
    { name: 'The path is 236 px long', got: Math.round(summary.pathLength || 0), expected: 236, tolerance: 1 },
    { name: 'The path lasts two seconds', got: round((summary.endSecond || 0) - (summary.startSecond || 0), 2), expected: 1.97, tolerance: 0.05 },
    { name: 'A frame against itself shows no camera movement', got: steady, expected: 0, tolerance: 0 },
  ];
}
