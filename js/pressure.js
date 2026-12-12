/* Volar pressure model.
   One source for every pressure picture on the page: the insole outline, the 16 sensor
   positions, how load moves through a step for each activity, the thermal colour ramp,
   and a 2D "taxel" renderer. All values are sample data for the concept, not measurements. */
(function (root) {
  'use strict';

  /* ---------- outline (right insole) ----------
     Units are fractions of insole length. x: negative = medial, positive = lateral.
     v: 0 at the back of the heel, 1 at the tip of the toes. */
  var CTRL = [
    [0.000, 0.000], [0.085, 0.030], [0.122, 0.110], [0.135, 0.250], [0.150, 0.400],
    [0.176, 0.550], [0.192, 0.660], [0.180, 0.770], [0.140, 0.870], [0.080, 0.950],
    [0.000, 0.993], [-0.075, 1.000], [-0.140, 0.955], [-0.172, 0.860], [-0.180, 0.750],
    [-0.158, 0.640], [-0.118, 0.500], [-0.100, 0.380], [-0.112, 0.250], [-0.118, 0.110],
    [-0.082, 0.030]
  ];

  function catmull(p0, p1, p2, p3, t) {
    var t2 = t * t, t3 = t2 * t;
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
  }

  var POLY = (function () {
    var out = [], n = CTRL.length, seg = 20;
    for (var i = 0; i < n; i++) {
      var a = CTRL[(i - 1 + n) % n], b = CTRL[i], c = CTRL[(i + 1) % n], d = CTRL[(i + 2) % n];
      for (var k = 0; k < seg; k++) {
        var t = k / seg;
        out.push([catmull(a[0], b[0], c[0], d[0], t), catmull(a[1], b[1], c[1], d[1], t)]);
      }
    }
    return out;
  })();

  var V_MIN = Infinity, V_MAX = -Infinity;
  POLY.forEach(function (p) { if (p[1] < V_MIN) V_MIN = p[1]; if (p[1] > V_MAX) V_MAX = p[1]; });

  /* Lookup of the medial and lateral edge for 320 slices along the length. */
  var SL = 320, EDGE_M = new Float32Array(SL + 1), EDGE_L = new Float32Array(SL + 1);
  (function () {
    for (var s = 0; s <= SL; s++) {
      var v = V_MIN + (V_MAX - V_MIN) * (s / SL), lo = Infinity, hi = -Infinity;
      for (var i = 0; i < POLY.length; i++) {
        var a = POLY[i], b = POLY[(i + 1) % POLY.length];
        if ((a[1] <= v && b[1] >= v) || (a[1] >= v && b[1] <= v)) {
          var dv = b[1] - a[1], x = Math.abs(dv) < 1e-9 ? a[0] : a[0] + (b[0] - a[0]) * ((v - a[1]) / dv);
          if (x < lo) lo = x; if (x > hi) hi = x;
        }
      }
      if (lo === Infinity) { lo = hi = 0; }
      EDGE_M[s] = lo; EDGE_L[s] = hi;
    }
  })();

  /* Medial and lateral x of the outline at height v. */
  function edge(v, out) {
    var f = (Math.min(V_MAX, Math.max(V_MIN, v)) - V_MIN) / (V_MAX - V_MIN) * SL;
    var i = Math.min(SL - 1, Math.floor(f)), t = f - i;
    out = out || [0, 0];
    out[0] = EDGE_M[i] + (EDGE_M[i + 1] - EDGE_M[i]) * t;
    out[1] = EDGE_L[i] + (EDGE_L[i + 1] - EDGE_L[i]) * t;
    return out;
  }

  /* ---------- sensors ---------- */
  var SENSORS = [
    { id: 'heel-in',   name: 'Inner heel',      x: -0.045, v: 0.100, s: 0.052 },
    { id: 'heel-out',  name: 'Outer heel',      x:  0.050, v: 0.100, s: 0.052 },
    { id: 'heel-mid',  name: 'Heel centre',     x:  0.003, v: 0.175, s: 0.055 },
    { id: 'mid-out-1', name: 'Outer midfoot',   x:  0.085, v: 0.300, s: 0.045 },
    { id: 'mid-out-2', name: 'Outer midfoot',   x:  0.105, v: 0.420, s: 0.045 },
    { id: 'arch',      name: 'Arch',            x: -0.050, v: 0.410, s: 0.045 },
    { id: 'mid-out-3', name: 'Outer midfoot',   x:  0.125, v: 0.535, s: 0.042 },
    { id: 'ball-5',    name: 'Outer forefoot',  x:  0.148, v: 0.655, s: 0.038 },
    { id: 'ball-4',    name: 'Outer forefoot',  x:  0.093, v: 0.688, s: 0.038 },
    { id: 'ball-3',    name: 'Mid forefoot',    x:  0.034, v: 0.708, s: 0.038 },
    { id: 'ball-2',    name: 'Mid forefoot',    x: -0.030, v: 0.718, s: 0.038 },
    { id: 'ball-1',    name: 'Inner forefoot',  x: -0.105, v: 0.706, s: 0.040 },
    { id: 'big-toe',   name: 'Big toe',         x: -0.105, v: 0.888, s: 0.036 },
    { id: 'toe-2',     name: 'Second toe',      x: -0.032, v: 0.905, s: 0.032 },
    { id: 'toes-3-4',  name: 'Middle toes',     x:  0.044, v: 0.875, s: 0.034 },
    { id: 'toe-5',     name: 'Little toe',      x:  0.108, v: 0.815, s: 0.032 }
  ];
  var N = SENSORS.length;

  /* ---------- activities ----------
     cycle = seconds for one foot to complete a stride; stance = share of the cycle on the ground.
     peak = kPa shown when a sensor reads 1.0. */
  var ACT = {
    walk:  { label: 'Walk',  cycle: 1.06, stance: 0.62, peak: 310, balance: [49, 51] },
    run:   { label: 'Run',   cycle: 0.70, stance: 0.36, peak: 455, balance: [48, 52] },
    court: { label: 'Court', cycle: 0.86, stance: 0.52, peak: 535, balance: [46, 54] },
    stand: { label: 'Stand', cycle: 6.00, stance: 1.00, peak: 130, balance: [51, 49] }
  };
  Object.keys(ACT).forEach(function (k) {
    var a = ACT[k];
    a.cadence = k === 'stand' ? 0 : Math.round(120 / a.cycle);
    a.contact = k === 'stand' ? 0 : Math.round(a.cycle * a.stance * 1000);
  });

  function bump(p, c, w) { var d = (p - c) / w; return Math.exp(-d * d); }
  function sstep(a, b, x) { var t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); }

  /* amplitude, centre and width of each sensor's moment within the stance, per activity */
  var SHAPE = {
    walk: [
      [0.92, 0.10, 0.13], [1.00, 0.09, 0.13], [0.86, 0.14, 0.14], [0.30, 0.30, 0.15],
      [0.26, 0.40, 0.16], [0.06, 0.42, 0.16], [0.28, 0.50, 0.15], [0.52, 0.62, 0.15],
      [0.66, 0.65, 0.15], [0.80, 0.68, 0.15], [0.90, 0.71, 0.15], [0.82, 0.73, 0.14],
      [0.95, 0.86, 0.09], [0.42, 0.85, 0.09], [0.26, 0.83, 0.09], [0.14, 0.80, 0.09]
    ],
    run: [
      [0.40, 0.10, 0.10], [0.58, 0.09, 0.10], [0.44, 0.13, 0.11], [0.52, 0.22, 0.13],
      [0.50, 0.30, 0.14], [0.10, 0.36, 0.15], [0.56, 0.38, 0.15], [0.74, 0.50, 0.19],
      [0.88, 0.53, 0.20], [1.00, 0.56, 0.20], [0.98, 0.60, 0.20], [0.84, 0.63, 0.19],
      [0.86, 0.80, 0.11], [0.40, 0.79, 0.11], [0.26, 0.77, 0.11], [0.16, 0.74, 0.11]
    ],
    court: [
      [0.34, 0.13, 0.13], [0.52, 0.12, 0.13], [0.36, 0.16, 0.14], [0.40, 0.27, 0.16],
      [0.42, 0.35, 0.17], [0.08, 0.40, 0.16], [0.44, 0.42, 0.18], [0.46, 0.50, 0.20],
      [0.56, 0.52, 0.20], [0.74, 0.55, 0.20], [0.94, 0.58, 0.20], [1.00, 0.60, 0.19],
      [0.88, 0.78, 0.12], [0.44, 0.77, 0.12], [0.28, 0.74, 0.12], [0.18, 0.70, 0.12]
    ]
  };
  var STAND = [0.62, 0.66, 0.58, 0.18, 0.16, 0.03, 0.15, 0.30, 0.36, 0.38, 0.36, 0.32, 0.14, 0.06, 0.05, 0.04];

  /* Fill `out` with the 16 sensor readings (0..~1) for an activity at time t (seconds).
     side: +1 right foot, -1 left foot (half a stride later). */
  function weights(activity, t, side, out) {
    out = out || new Float32Array(N);
    var a = ACT[activity] || ACT.walk, i;
    if (activity === 'stand') {
      var sway = Math.sin(t * 2 * Math.PI / a.cycle) * 0.12 * side;
      var rock = Math.sin(t * 2 * Math.PI / (a.cycle * 1.7) + 1) * 0.10;
      for (i = 0; i < N; i++) {
        var fore = SENSORS[i].v > 0.55 ? 1 : -1;
        out[i] = STAND[i] * (1 + sway) * (1 + rock * fore);
      }
      return out;
    }
    var ph = (t / a.cycle + (side < 0 ? 0.5 : 0)) % 1;
    if (ph < 0) ph += 1;
    if (ph >= a.stance) { for (i = 0; i < N; i++) out[i] = 0; return out; }
    var p = ph / a.stance, env = sstep(0, 0.07, p) * (1 - sstep(0.93, 1, p)), sh = SHAPE[activity];
    for (i = 0; i < N; i++) out[i] = sh[i][0] * bump(p, sh[i][1], sh[i][2]) * env;
    return out;
  }

  /* Readings at a point p (0..1) through one stance, without the stride timing. */
  function stance(activity, p, out) {
    out = out || new Float32Array(N);
    var sh = SHAPE[activity] || SHAPE.walk, env = sstep(0, 0.07, p) * (1 - sstep(0.93, 1, p));
    for (var i = 0; i < N; i++) out[i] = (p < 0 || p > 1) ? 0 : sh[i][0] * bump(p, sh[i][1], sh[i][2]) * env;
    return out;
  }

  /* The highest reading each sensor reaches across one stride: the "peak map" for an activity. */
  var PEAKS = {};
  function peaks(activity) {
    if (PEAKS[activity]) return PEAKS[activity];
    var a = ACT[activity], acc = new Float32Array(N), tmp = new Float32Array(N), steps = 160;
    for (var k = 0; k < steps; k++) {
      weights(activity, (k / steps) * a.cycle, 1, tmp);
      for (var i = 0; i < N; i++) if (tmp[i] > acc[i]) acc[i] = tmp[i];
    }
    PEAKS[activity] = acc;
    return acc;
  }

  /* Pressure field at a point, from the sensor readings. */
  function field(x, v, w) {
    var f = 0;
    for (var i = 0; i < N; i++) {
      if (w[i] < 0.004) continue;
      var s = SENSORS[i], dx = x - s.x, dv = v - s.v;
      f += w[i] * Math.exp(-(dx * dx + dv * dv) / (2 * s.s * s.s));
    }
    return f;
  }

  /* ---------- thermal ramp (data only) ---------- */
  var STOPS = [
    [0.00, 58, 43, 214], [0.22, 43, 107, 255], [0.42, 25, 194, 240], [0.60, 63, 224, 138],
    [0.78, 216, 241, 60], [0.92, 255, 201, 60], [1.00, 255, 106, 61]
  ];
  function ramp(t, out) {
    out = out || [0, 0, 0];
    t = Math.min(1, Math.max(0, t));
    for (var i = 1; i < STOPS.length; i++) {
      if (t <= STOPS[i][0]) {
        var a = STOPS[i - 1], b = STOPS[i], k = (t - a[0]) / (b[0] - a[0]);
        out[0] = a[1] + (b[1] - a[1]) * k; out[1] = a[2] + (b[2] - a[2]) * k; out[2] = a[3] + (b[3] - a[3]) * k;
        return out;
      }
    }
    out[0] = 255; out[1] = 106; out[2] = 61;
    return out;
  }
  function rampCss(t, alpha) {
    var c = ramp(t);
    return 'rgba(' + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + ',' + (alpha == null ? 1 : alpha) + ')';
  }

  var GAIN = 0.8;   // keeps summed neighbours inside the ramp; the 3D shader uses the same value

  /* ---------- 2D taxel renderer ----------
     Draws one foot as a grid of pressure cells. ox = centre line, oy = heel baseline (toes up).
     opts: { side, cols, idle, outline, select, dots } */
  var _c = [0, 0, 0], _e = [0, 0];
  function drawFoot(ctx, ox, oy, len, w, opts) {
    opts = opts || {};
    var side = opts.side || 1, rows = opts.rows || 40, g = len / rows, gap = Math.max(1, g * 0.14);
    var half = Math.ceil(0.21 / (1 / rows)) + 1, r, c;
    var idle = opts.idle || 'rgba(255,255,255,.10)';
    for (r = 0; r < rows; r++) {
      var v = (r + 0.5) / rows;
      edge(v, _e);
      for (c = -half; c <= half; c++) {
        var x = (c + 0.5) / rows;
        if (x < _e[0] + 0.004 || x > _e[1] - 0.004) continue;
        var f = field(x, v, w) * GAIN, px = ox + side * x * len - g / 2 + gap / 2, py = oy - (r + 1) * g + gap / 2, sz = g - gap;
        if (f < 0.07) {
          ctx.fillStyle = idle;
          ctx.fillRect(px + sz * 0.36, py + sz * 0.36, sz * 0.28, sz * 0.28);
        } else {
          ramp(Math.min(1, f), _c);
          var al = Math.min(1, 0.35 + f * 1.6);
          ctx.fillStyle = 'rgba(' + (_c[0] | 0) + ',' + (_c[1] | 0) + ',' + (_c[2] | 0) + ',' + al.toFixed(3) + ')';
          ctx.fillRect(px, py, sz, sz);
        }
      }
    }
    if (opts.outline) {
      ctx.beginPath();
      for (var i = 0; i <= POLY.length; i++) {
        var p = POLY[i % POLY.length], X = ox + side * p[0] * len * 1.035, Y = oy - (p[1] * 1.02 - 0.01) * len;
        if (i === 0) ctx.moveTo(X, Y); else ctx.lineTo(X, Y);
      }
      ctx.lineWidth = opts.outlineWidth || 1;
      ctx.strokeStyle = opts.outline;
      ctx.stroke();
    }
    if (opts.dots) {
      for (var k = 0; k < N; k++) {
        var s = SENSORS[k], sx = ox + side * s.x * len, sy = oy - s.v * len, on = opts.select === k;
        ctx.beginPath(); ctx.arc(sx, sy, on ? g * 0.62 : g * 0.2, 0, Math.PI * 2);
        if (on) { ctx.lineWidth = 2; ctx.strokeStyle = '#fff'; ctx.stroke(); ctx.beginPath(); ctx.arc(sx, sy, g * 0.16, 0, Math.PI * 2); }
        ctx.fillStyle = on ? '#fff' : opts.dots; ctx.fill();
      }
    }
  }

  /* Nearest sensor to a point given in foot coordinates (already un-mirrored). */
  function nearest(x, v) {
    var best = -1, bd = Infinity;
    for (var i = 0; i < N; i++) {
      var dx = x - SENSORS[i].x, dv = v - SENSORS[i].v, d = dx * dx + dv * dv;
      if (d < bd) { bd = d; best = i; }
    }
    return best;
  }

  root.VolarPressure = {
    POLY: POLY, CTRL: CTRL, V_MIN: V_MIN, V_MAX: V_MAX, SENSORS: SENSORS, N: N, ACT: ACT, STOPS: STOPS,
    edge: edge, weights: weights, stance: stance, peaks: peaks, field: field, ramp: ramp, rampCss: rampCss,
    drawFoot: drawFoot, nearest: nearest, sstep: sstep, GAIN: GAIN
  };
})(typeof window !== 'undefined' ? window : globalThis);
