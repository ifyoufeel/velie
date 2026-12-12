/* Volar 3D insole.
   A procedural insole built from the same outline and sensor layout as the 2D pressure maps.
   Story  : scroll-driven pair (scan cloud -> printed lattice -> live pressure -> second pair).
   Tuner  : one insole the visitor reshapes, re-skins and takes apart.
   Requires THREE r128 (global) and VolarPressure. */
(function (root) {
  'use strict';
  var THREE = root.THREE, P = root.VolarPressure;
  if (!THREE || !P) { root.VolarInsole = null; return; }

  var S = 2.7;            // world units per insole length
  var MM = 270;           // insole length in millimetres, for readouts
  var NS = 34, NV = 120;  // grid: across, along
  var XSPAN = 0.42;       // width of the planar texture, in outline units
  var N = P.N, sstep = P.sstep, e2 = [0, 0];
  var V0 = P.V_MIN + 0.004, V1 = P.V_MAX - 0.004;

  function clamp(x, a, b) { return x < a ? a : x > b ? b : x; }
  function lerp(a, b, t) { return a + (b - a) * t; }
  function gauss(x, c, w) { var d = (x - c) / w; return Math.exp(-d * d); }

  /* ---------- shape: height of the top and bottom surface (outline units) ----------
     s runs -1 (medial edge) to +1 (lateral edge); v runs heel 0 to toe 1. */
  function topH(par, s, v) {
    var th = 0.024 - 0.013 * sstep(0.30, 0.85, v);
    var toe = 0.030 * Math.pow(sstep(0.72, 1.0, v), 2);
    var rim = Math.pow(sstep(0.42, 1.0, Math.abs(s)), 2.2);
    var heel = 1 - sstep(0.20, 0.42, v);
    var back = 1 - sstep(0.0, 0.085, v);
    var cup = par.cup * Math.max(rim, back) * heel;
    var med = clamp((0.35 - s) / 1.35, 0, 1);
    var arch = par.arch * gauss(v, 0.43, 0.145) * Math.pow(med, 1.5);
    var lat = 0.012 * gauss(v, 0.40, 0.16) * Math.pow(clamp((s - 0.2) / 0.8, 0, 1), 2);
    var met = 0.006 * Math.exp(-(Math.pow((v - 0.60) / 0.05, 2) + Math.pow((s + 0.05) / 0.45, 2)));
    return th + toe + cup + arch + lat + met;
  }
  function botH(par, s, v) {
    var toe = 0.030 * Math.pow(sstep(0.72, 1.0, v), 2);
    var med = clamp((0.35 - s) / 1.35, 0, 1);
    return toe + par.arch * 0.62 * gauss(v, 0.43, 0.13) * Math.pow(med, 1.7);
  }
  function shellTh(v) { return 0.0075 * (1 - sstep(0.54, 0.655, v)); }
  function sAt(x, v) { P.edge(v, e2); return clamp((x - e2[0]) / Math.max(1e-5, e2[1] - e2[0]) * 2 - 1, -1, 1); }

  /* ---------- a layer: top grid, bottom grid and a wall, or just a sheet ---------- */
  function Layer(o) {
    var cols = NS + 1, rows = NV + 1, nt = cols * rows, i, j, k;
    var v0 = o.v0 == null ? V0 : o.v0, v1 = o.v1 == null ? V1 : o.v1;
    var per = [];
    if (!o.sheet) {
      for (j = 0; j < rows; j++) per.push(j * cols);
      for (i = 1; i < cols; i++) per.push((rows - 1) * cols + i);
      for (j = rows - 2; j >= 0; j--) per.push(j * cols + cols - 1);
      for (i = cols - 2; i >= 1; i--) per.push(i);
    }
    var np = per.length, total = o.sheet ? nt : nt * 2 + np * 2;
    var pos = new Float32Array(total * 3), uv = new Float32Array(total * 2), xv = new Float32Array(total * 2);
    var sArr = new Float32Array(nt), vArr = new Float32Array(nt), xArr = new Float32Array(nt);
    for (j = 0; j < rows; j++) {
      var v = lerp(v0, v1, j / (rows - 1));
      P.edge(v, e2);
      for (i = 0; i < cols; i++) {
        k = j * cols + i;
        var x = lerp(e2[0], e2[1], i / (cols - 1));
        sArr[k] = -1 + 2 * i / (cols - 1); vArr[k] = v; xArr[k] = x;
        uv[k * 2] = x / XSPAN + 0.5; uv[k * 2 + 1] = v; xv[k * 2] = x; xv[k * 2 + 1] = v;
        if (!o.sheet) { uv[(nt + k) * 2] = uv[k * 2]; uv[(nt + k) * 2 + 1] = v; }
      }
    }
    if (!o.sheet) for (i = nt * 2; i < total; i++) { uv[i * 2] = 0.004; uv[i * 2 + 1] = 0.004; }
    var idx = [];
    for (j = 0; j < rows - 1; j++) for (i = 0; i < cols - 1; i++) {
      var a = j * cols + i, b = a + 1, c = a + cols, d = c + 1;
      idx.push(a, b, c, b, d, c);
      if (!o.sheet) idx.push(nt + a, nt + c, nt + b, nt + b, nt + c, nt + d);
    }
    var w0 = nt * 2;
    for (k = 0; k < np; k++) {
      var k1 = (k + 1) % np;
      idx.push(w0 + np + k, w0 + k, w0 + k1, w0 + np + k, w0 + k1, w0 + np + k1);
    }
    var geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
    geo.setAttribute('aXV', new THREE.BufferAttribute(xv, 2));
    geo.setIndex(new THREE.BufferAttribute(new Uint16Array(idx), 1));
    this.geometry = geo;
    this.update = function (par) {
      for (var q = 0; q < nt; q++) {
        var s = sArr[q], vv = vArr[q], yt = o.top(par, s, vv), p3 = q * 3;
        pos[p3] = xArr[q] * S; pos[p3 + 2] = (0.5 - vv) * S;
        if (o.sheet) { pos[p3 + 1] = yt * S; continue; }
        var yb = o.bot(par, s, vv);
        if (yt < yb + 0.0005) yt = yb + 0.0005;
        pos[p3 + 1] = yt * S;
        var b3 = (nt + q) * 3;
        pos[b3] = pos[p3]; pos[b3 + 1] = yb * S; pos[b3 + 2] = pos[p3 + 2];
      }
      for (var m = 0; m < np; m++) {
        var src = per[m] * 3, t3 = (w0 + m) * 3, u3 = (w0 + np + m) * 3, sb = (nt + per[m]) * 3;
        pos[t3] = pos[src]; pos[t3 + 1] = pos[src + 1]; pos[t3 + 2] = pos[src + 2];
        pos[u3] = pos[sb]; pos[u3 + 1] = pos[sb + 1]; pos[u3 + 2] = pos[sb + 2];
      }
      geo.attributes.position.needsUpdate = true;
      geo.computeVertexNormals();
      geo.computeBoundingSphere();
    };
  }

  /* ---------- textures ---------- */
  function drawDimples(c, z) {
    var g = c.getContext('2d'), cw = c.width, ch = c.height;
    g.fillStyle = '#fff'; g.fillRect(0, 0, cw, ch);
    var pitch = 0.0235, row = pitch * 0.866, q = 0;
    for (var v = 0.03; v < 0.985; v += row, q++) {
      P.edge(v, e2);
      for (var x = -0.2 + (q % 2 ? pitch / 2 : 0); x < 0.2; x += pitch) {
        var dm = Math.min(x - e2[0], e2[1] - x);
        if (dm < 0.012) continue;
        var inner = 1 - sstep(-0.11, 0.03, x);
        var zone = z.heel * (1 - sstep(0.24, 0.36, v)) + z.arch * gauss(v, 0.46, 0.10) +
          lerp(z.fore, z.foreIn == null ? z.fore : z.foreIn, inner) * sstep(0.54, 0.64, v) * (1 - sstep(0.86, 0.98, v));
        var rad = pitch * (0.13 + 0.35 * clamp(zone, 0, 1)) * sstep(0.012, 0.05, dm);
        if (rad < 0.0012) continue;
        var px = (x / XSPAN + 0.5) * cw, py = (1 - v) * ch, pr = rad / XSPAN * cw;
        var gr = g.createRadialGradient(px, py, 0, px, py, pr);
        gr.addColorStop(0, '#79829a'); gr.addColorStop(0.6, '#b3b9c8'); gr.addColorStop(1, '#ffffff');
        g.fillStyle = gr; g.beginPath(); g.arc(px, py, pr, 0, 6.2832); g.fill();
      }
    }
  }
  function dimpleTexture(z) {
    var c = document.createElement('canvas'); c.width = 384; c.height = Math.round(384 / XSPAN);
    drawDimples(c, z);
    var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding; t.anisotropy = 4;
    return t;
  }
  function rnd(seed) { var s = seed; return function () { s = (s * 16807) % 2147483647; return (s - 1) / 2147483646; }; }
  function swatch(kind) {
    var c = document.createElement('canvas'); c.width = c.height = 128;
    var g = c.getContext('2d'), r = rnd(kind.length * 977 + 13), i;
    if (kind === 'knit') {
      g.fillStyle = '#c9ceda'; g.fillRect(0, 0, 128, 128);
      for (var y = 0; y < 128; y += 4) for (var x = (y / 4 % 2) * 4; x < 128; x += 8) {
        g.fillStyle = 'rgba(70,82,112,' + (0.26 + r() * 0.3) + ')'; g.fillRect(x, y, 4, 2);
        g.fillStyle = 'rgba(255,255,255,.55)'; g.fillRect(x + 4, y + 2, 4, 2);
      }
    } else if (kind === 'suede') {
      g.fillStyle = '#2c303b'; g.fillRect(0, 0, 128, 128);
      for (i = 0; i < 5200; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.05)' : 'rgba(0,0,0,.10)'; g.fillRect(r() * 128, r() * 128, 1.4, 1.4); }
    } else if (kind === 'cork') {
      g.fillStyle = '#c9a57f'; g.fillRect(0, 0, 128, 128);
      for (i = 0; i < 520; i++) {
        g.fillStyle = r() > 0.4 ? 'rgba(120,86,54,' + (0.18 + r() * 0.3) + ')' : 'rgba(255,236,208,.5)';
        g.beginPath(); g.ellipse(r() * 128, r() * 128, 1 + r() * 3.2, 0.8 + r() * 2, r() * 3.14, 0, 6.2832); g.fill();
      }
    } else if (kind === 'carbon') {
      g.fillStyle = '#14161b'; g.fillRect(0, 0, 128, 128);
      for (var yy = 0; yy < 16; yy++) for (var xx = 0; xx < 16; xx++) {
        g.fillStyle = ((xx + yy) % 4 < 2) ? '#2b303b' : '#1a1d24'; g.fillRect(xx * 8, yy * 8, 8, 8);
        g.fillStyle = 'rgba(255,255,255,.05)'; g.fillRect(xx * 8, yy * 8, 8, 1);
      }
    } else {
      g.fillStyle = '#9aa5bf'; g.fillRect(0, 0, 128, 128);
      for (i = 0; i < 1800; i++) { g.fillStyle = r() > 0.5 ? 'rgba(255,255,255,.10)' : 'rgba(20,30,70,.08)'; g.fillRect(r() * 128, r() * 128, 1.5, 1.5); }
    }
    var t = new THREE.CanvasTexture(c);
    t.encoding = THREE.sRGBEncoding; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = 4;
    return t;
  }
  function shadowTexture() {
    var c = document.createElement('canvas'); c.width = c.height = 256;
    var g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 8, 128, 128, 128);
    gr.addColorStop(0, 'rgba(28,40,92,.34)'); gr.addColorStop(0.55, 'rgba(28,40,92,.12)'); gr.addColorStop(1, 'rgba(28,40,92,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  }

  /* ---------- materials ---------- */
  var HEAT_VS = 'attribute vec2 aXV; varying vec2 vXV; void main(){ vXV=aXV; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0); }';
  var HEAT_FS = [
    'precision highp float;',
    'uniform vec3 uS[' + N + ']; uniform float uW[' + N + ']; uniform float uAlpha; uniform float uGain;',
    'varying vec2 vXV;',
    'vec3 ramp(float t){',
    ' vec3 c=mix(vec3(.227,.169,.839),vec3(.169,.420,1.),smoothstep(0.,.22,t));',
    ' c=mix(c,vec3(.098,.761,.941),smoothstep(.22,.42,t)); c=mix(c,vec3(.247,.878,.541),smoothstep(.42,.60,t));',
    ' c=mix(c,vec3(.847,.945,.235),smoothstep(.60,.78,t)); c=mix(c,vec3(1.,.788,.235),smoothstep(.78,.92,t));',
    ' return mix(c,vec3(1.,.416,.239),smoothstep(.92,1.,t)); }',
    'void main(){',
    ' float f=0.;',
    ' for(int i=0;i<' + N + ';i++){ vec2 d=vXV-uS[i].xy; f+=uW[i]*exp(-dot(d,d)/(2.*uS[i].z*uS[i].z)); }',
    ' f*=uGain;',
    ' float bands=f*9.; float w=fwidth(bands);',
    ' float iso=1.-smoothstep(0.,w*1.4,abs(fract(bands-.5)-.5));',
    ' vec3 col=ramp(clamp(f,0.,1.));',
    ' col=mix(col,vec3(1.),iso*.42*smoothstep(.08,.2,f));',
    ' float a=smoothstep(.035,.2,f)*uAlpha;',
    ' gl_FragColor=vec4(col,a*.94);',
    '}'
  ].join('\n');
  function heatMaterial() {
    var su = [];
    for (var i = 0; i < N; i++) su.push(new THREE.Vector3(P.SENSORS[i].x, P.SENSORS[i].v, P.SENSORS[i].s));
    var w = []; for (i = 0; i < N; i++) w.push(0);
    return new THREE.ShaderMaterial({
      uniforms: { uS: { value: su }, uW: { value: w }, uAlpha: { value: 0 }, uGain: { value: 0.8 } },
      vertexShader: HEAT_VS, fragmentShader: HEAT_FS, transparent: true, depthWrite: false,
      extensions: { derivatives: true }, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2
    });
  }
  function nodeMaterial(px) {
    return new THREE.ShaderMaterial({
      uniforms: { uIn: { value: 0 }, uSize: { value: 14.5 * px }, uCount: { value: N } },
      vertexShader: 'attribute float aIdx; uniform float uIn; uniform float uSize; uniform float uCount; varying float vOn;' +
        'void main(){ vOn=clamp(uIn*(uCount+4.)-aIdx,0.,1.); vec4 mv=modelViewMatrix*vec4(position,1.); gl_PointSize=uSize*(.35+.65*vOn)*6./-mv.z; gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'precision mediump float; varying float vOn; void main(){ if(vOn<.01) discard; float r=length(gl_PointCoord-.5)*2.;' +
        ' if(r>1.) discard; vec3 c=mix(vec3(1.),vec3(1.,.294,.169),smoothstep(.36,.46,r)); c=mix(c,vec3(1.),smoothstep(.7,.8,r));' +
        ' float a=(1.-smoothstep(.9,1.,r))*vOn; gl_FragColor=vec4(c,a); }',
      transparent: true, depthWrite: false, depthTest: false
    });
  }
  function cloudMaterial(px) {
    return new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uFade: { value: -1 }, uSize: { value: 4.6 * px }, uOpacity: { value: 1 } },
      vertexShader: 'attribute vec3 aSeed; attribute float aV; uniform float uT; uniform float uFade; uniform float uSize; varying float vA;' +
        'void main(){ float t=smoothstep(aV*.72,aV*.72+.28,uT); float e=1.-pow(1.-t,3.);' +
        ' vec3 p=position+aSeed*(1.-e)*1.5+vec3(0.,(1.-e)*.8,0.); vec4 mv=modelViewMatrix*vec4(p,1.);' +
        ' gl_PointSize=uSize*(.6+.4*e)*6./-mv.z; float hgt=clamp(position.y*4.2,0.,1.); vA=(.1+.9*e)*mix(.34,1.,hgt)*smoothstep(uFade-.02,uFade+.05,aV); gl_Position=projectionMatrix*mv; }',
      fragmentShader: 'precision mediump float; uniform float uOpacity; varying float vA; void main(){ float r=length(gl_PointCoord-.5)*2.; if(r>1.) discard;' +
        ' gl_FragColor=vec4(.137,.251,.91,(1.-smoothstep(.55,1.,r))*vA*uOpacity); }',
      transparent: true, depthWrite: false
    });
  }

  /* ---------- sensor film: nodes, traces, pod ---------- */
  var POD = { x: -0.012, v: 0.455 };
  function filmGeometry(par, lift, heightFn) {
    var nodes = new Float32Array(N * 3), idx = new Float32Array(N), seg = 14, tr = new Float32Array(N * seg * 2 * 3), o = 0;
    function put(arr, at, x, v) {
      var y = heightFn(par, sAt(x, v), v) + lift;
      arr[at] = x * S; arr[at + 1] = y * S; arr[at + 2] = (0.5 - v) * S;
    }
    for (var i = 0; i < N; i++) {
      var sn = P.SENSORS[i];
      put(nodes, i * 3, sn.x, sn.v); idx[i] = i;
      for (var k = 0; k < seg; k++) {
        var t0 = k / seg, t1 = (k + 1) / seg;
        /* route: along the length first, then across, so traces read as a harness */
        var ax = lerp(sn.x, POD.x, sstep(0.45, 1, t0)), av = lerp(sn.v, POD.v, sstep(0, 0.75, t0));
        var bx = lerp(sn.x, POD.x, sstep(0.45, 1, t1)), bv = lerp(sn.v, POD.v, sstep(0, 0.75, t1));
        put(tr, o, ax, av); o += 3; put(tr, o, bx, bv); o += 3;
      }
    }
    return { nodes: nodes, idx: idx, traces: tr };
  }

  /* ---------- shared: projection of a point on the insole to canvas pixels ---------- */
  var _v = new THREE.Vector3();
  function projectTo(camera, canvas, group, x, v, par, lift, out) {
    var y = topH(par, sAt(x, v), v) + (lift || 0);
    _v.set(x * S, y * S, (0.5 - v) * S);
    group.localToWorld(_v); _v.project(camera);
    out = out || {};
    out.x = (_v.x * 0.5 + 0.5) * canvas.clientWidth; out.y = (-_v.y * 0.5 + 0.5) * canvas.clientHeight;
    return out;
  }
  function makeRenderer(canvas) {
    var r = new THREE.WebGLRenderer({ canvas: canvas, antialias: true, alpha: true });
    r.setClearColor(0x000000, 0);
    r.outputEncoding = THREE.sRGBEncoding;
    return r;
  }
  function lights(scene) {
    scene.add(new THREE.HemisphereLight(0xffffff, 0x8794bd, 0.86));
    var key = new THREE.DirectionalLight(0xffffff, 0.74); key.position.set(-2.6, 5, 3.4); scene.add(key);
    var rim = new THREE.DirectionalLight(0xb7c8ff, 0.42); rim.position.set(3.2, 1.8, -4); scene.add(rim);
  }
  function orbit(camera, az, el, dist, ty) {
    camera.position.set(dist * Math.cos(el) * Math.sin(az), ty + dist * Math.sin(el), dist * Math.cos(el) * Math.cos(az));
    camera.lookAt(0, ty, 0);
  }

  /* =====================================================================
     STORY
     ===================================================================== */
  var PAIR_A = { arch: 0.078, cup: 0.040 }, PAIR_B = { arch: 0.092, cup: 0.053 };
  var ZONE_A = { heel: 0.55, arch: 0.22, fore: 0.42, foreIn: 0.42 }, ZONE_B = { heel: 0.50, arch: 0.18, fore: 0.50, foreIn: 0.98 };
  var KEYS = [
    { az: 0.00, el: 1.28, d: 8.4, ty: 0.05 },
    { az: -0.66, el: 0.50, d: 9.4, ty: 0.06 },
    { az: 0.26, el: 1.02, d: 8.0, ty: 0.05 },
    { az: -0.40, el: 0.70, d: 9.2, ty: 0.06 }
  ];

  function Story(canvas, opts) {
    opts = opts || {};
    var px = Math.min(root.devicePixelRatio || 1, opts.maxDpr || 1.75);
    var renderer = makeRenderer(canvas);
    renderer.localClippingEnabled = true;
    renderer.setPixelRatio(px);
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
    lights(scene);

    var par = { arch: PAIR_A.arch, cup: PAIR_A.cup }, zone = { heel: ZONE_A.heel, arch: ZONE_A.arch, fore: ZONE_A.fore, foreIn: ZONE_A.foreIn };
    var core = new Layer({ top: topH, bot: botH });
    var heat = new Layer({ sheet: true, top: function (p, s, v) { return topH(p, s, v) + 0.0016; } });
    core.update(par); heat.update(par);

    var dimples = dimpleTexture(zone);
    var clip = new THREE.Plane(new THREE.Vector3(0, 0, 1), 99);
    var coreMat = new THREE.MeshStandardMaterial({ color: 0xeceff5, roughness: 0.8, metalness: 0, map: dimples, bumpMap: dimples, bumpScale: 0.02, clippingPlanes: [clip] });
    var nodesMat = nodeMaterial(px), cloudMat = cloudMaterial(px);
    var traceMat = new THREE.LineBasicMaterial({ color: 0x1a2340, transparent: true, opacity: 0, depthWrite: false });
    var ghostMat = new THREE.LineBasicMaterial({ color: 0x2340e8, transparent: true, opacity: 0, depthWrite: false });

    /* film */
    var film = filmGeometry(par, 0.003, topH);
    var nodeGeo = new THREE.BufferGeometry();
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(film.nodes, 3));
    nodeGeo.setAttribute('aIdx', new THREE.BufferAttribute(film.idx, 1));
    var traceGeo = new THREE.BufferGeometry();
    traceGeo.setAttribute('position', new THREE.BufferAttribute(film.traces, 3));

    /* scan cloud: rows of points, like passes of a scanner */
    var rows = 150, perRow = 46, cn = rows * perRow, cp = new Float32Array(cn * 3), cs = new Float32Array(cn * 3), cv = new Float32Array(cn), r = rnd(7), q = 0;
    for (var j = 0; j < rows; j++) {
      var v = lerp(V0, V1, (j + 0.5) / rows);
      P.edge(v, e2);
      for (var i = 0; i < perRow; i++, q++) {
        var s = -1 + 2 * (i + r()) / perRow, x = lerp(e2[0], e2[1], (s + 1) / 2);
        cp[q * 3] = x * S; cp[q * 3 + 1] = topH(par, s, v) * S; cp[q * 3 + 2] = (0.5 - v) * S + (r() - 0.5) * 0.004;
        cs[q * 3] = (r() - 0.5) * 1.6; cs[q * 3 + 1] = r() * 1.2; cs[q * 3 + 2] = (r() - 0.5) * 1.6;
        cv[q] = (v - V0) / (V1 - V0);
      }
    }
    var cloudGeo = new THREE.BufferGeometry();
    cloudGeo.setAttribute('position', new THREE.BufferAttribute(cp, 3));
    cloudGeo.setAttribute('aSeed', new THREE.BufferAttribute(cs, 3));
    cloudGeo.setAttribute('aV', new THREE.BufferAttribute(cv, 1));
    cloudGeo.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 0.3, 0), 4);

    /* ghost of the first pair: rim line plus three cross-sections */
    var gp = [];
    function gline(fn, n) { for (var k = 0; k < n; k++) { var a = fn(k / n), b = fn((k + 1) / n); gp.push(a[0], a[1], a[2], b[0], b[1], b[2]); } }
    function pt(sv, v) { P.edge(v, e2); var x = lerp(e2[0], e2[1], (sv + 1) / 2); return [x * S, (topH(PAIR_A, sv, v) + 0.0025) * S, (0.5 - v) * S]; }
    gline(function (t) { return pt(-1, lerp(V0, V1, t)); }, 90);
    gline(function (t) { return pt(1, lerp(V0, V1, t)); }, 90);
    [0.12, 0.43, 0.66].forEach(function (vv) { gline(function (t) { return pt(-1 + 2 * t, vv); }, 28); });
    var ghostGeo = new THREE.BufferGeometry();
    ghostGeo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(gp), 3));

    var pair = new THREE.Group(); scene.add(pair);
    var sides = [], shadowTex = shadowTexture();
    [1, -1].forEach(function (side) {
      var g = new THREE.Group(); g.position.x = side * 0.63; g.scale.x = side;
      var m = new THREE.Mesh(core.geometry, coreMat);
      var hm = heatMaterial(), h = new THREE.Mesh(heat.geometry, hm); h.renderOrder = 2;
      var tr = new THREE.LineSegments(traceGeo, traceMat); tr.renderOrder = 3;
      var nd = new THREE.Points(nodeGeo, nodesMat); nd.renderOrder = 5;
      var cl = new THREE.Points(cloudGeo, cloudMat); cl.renderOrder = 4;
      var gh = new THREE.LineSegments(ghostGeo, ghostMat); gh.renderOrder = 6;
      var sh = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 3.5), new THREE.MeshBasicMaterial({ map: shadowTex, transparent: true, depthWrite: false, opacity: 0 }));
      sh.rotation.x = -Math.PI / 2; sh.position.y = -0.012;
      g.add(sh, m, h, tr, nd, cl, gh); pair.add(g);
      sides.push({ side: side, group: g, core: m, heat: h, heatMat: hm, shadow: sh, traces: tr, nodes: nd, ghost: gh, cloud: cl, w: new Float32Array(N) });
    });

    /* scan / print line */
    var lineMat = new THREE.MeshBasicMaterial({ color: 0x2340e8, transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide });
    var line = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.012), lineMat); line.rotation.x = -Math.PI / 2; line.renderOrder = 8; scene.add(line);
    var glowMat = new THREE.MeshBasicMaterial({ color: 0x2340e8, transparent: true, opacity: 0, depthTest: false, side: THREE.DoubleSide });
    var glow = new THREE.Mesh(new THREE.PlaneGeometry(2.9, 0.16), glowMat); glow.rotation.x = -Math.PI / 2; glow.renderOrder = 7; scene.add(glow);

    var st = { T: -1, e3: -1, zstep: -1, heat: 0 }, self = this, fit = 1;
    this.activity = 'walk'; this.par = par; this.canvas = canvas; this.camera = camera; this.right = sides[0].group;

    this.resize = function () {
      var w = canvas.clientWidth, h = canvas.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      fit = camera.aspect < 0.95 ? 0.95 / camera.aspect : 1;
      camera.updateProjectionMatrix();
    };

    function shape(e3) {
      par.arch = lerp(PAIR_A.arch, PAIR_B.arch, e3); par.cup = lerp(PAIR_A.cup, PAIR_B.cup, e3);
      core.update(par); heat.update(par);
      var f = filmGeometry(par, 0.003, topH);
      nodeGeo.attributes.position.array.set(f.nodes); nodeGeo.attributes.position.needsUpdate = true;
      traceGeo.attributes.position.array.set(f.traces); traceGeo.attributes.position.needsUpdate = true;
      var zs = Math.round(e3 * 8);
      if (zs !== st.zstep) {
        st.zstep = zs;
        var t = zs / 8;
        zone.heel = lerp(ZONE_A.heel, ZONE_B.heel, t); zone.arch = lerp(ZONE_A.arch, ZONE_B.arch, t);
        zone.fore = lerp(ZONE_A.fore, ZONE_B.fore, t); zone.foreIn = lerp(ZONE_A.foreIn, ZONE_B.foreIn, t);
        drawDimples(dimples.image, zone); dimples.needsUpdate = true;
      }
    }

    /* T is the chapter position: 0 when chapter one is centred, 3 when chapter four is. */
    this.set = function (T) {
      st.T = T;
      var e0 = sstep(-0.62, -0.05, T), e1 = sstep(0.36, 0.94, T), nd = sstep(0.9, 1.22, T), eh = sstep(1.4, 1.95, T), e3 = sstep(2.4, 2.95, T);
      cloudMat.uniforms.uT.value = e0;
      cloudMat.uniforms.uFade.value = e1 * 1.1 - 0.06;
      cloudMat.uniforms.uOpacity.value = 1 - sstep(0.9, 1, e1);
      var zf = lerp(S / 2 + 0.06, -S / 2 - 0.06, e1);
      clip.constant = -zf;
      var solid = e1 > 0.001;
      nodesMat.uniforms.uIn.value = nd; traceMat.opacity = nd * 0.42;
      ghostMat.opacity = e3 * 0.55;
      st.heat = eh;
      for (var i = 0; i < sides.length; i++) {
        sides[i].core.visible = solid; sides[i].heat.visible = eh > 0.001; sides[i].heatMat.uniforms.uAlpha.value = eh;
        sides[i].traces.visible = sides[i].nodes.visible = nd > 0.001; sides[i].ghost.visible = e3 > 0.001; sides[i].cloud.visible = e1 < 0.999;
        sides[i].shadow.material.opacity = e1 * 0.9;
      }
      /* sweep line: follows the scan front, then the print front */
      var lv = -1, la = 0;
      if (e0 > 0.02 && e0 < 0.99) { lv = (e0 - 0.14) / 0.72; la = Math.sin(e0 * Math.PI); }
      if (e1 > 0.01 && e1 < 0.99) { lv = e1 * 1.04 - 0.02; la = Math.sin(e1 * Math.PI); }
      lineMat.opacity = la * 0.9; glowMat.opacity = la * 0.12;
      if (lv > -0.5) { line.position.set(0, 0.2, (0.5 - lv) * S); glow.position.copy(line.position); }
      if (Math.abs(e3 - st.e3) > 0.003) { st.e3 = e3; shape(e3); }
      var k = KEYS, az = k[0].az, el = k[0].el, d = k[0].d, ty = k[0].ty, bl = [e1, eh, e3];
      for (i = 0; i < 3; i++) { az = lerp(az, k[i + 1].az, bl[i]); el = lerp(el, k[i + 1].el, bl[i]); d = lerp(d, k[i + 1].d, bl[i]); ty = lerp(ty, k[i + 1].ty, bl[i]); }
      orbit(camera, az, el, d * fit, ty);
    };

    this.live = function () { return st.heat > 0.001; };
    var lastTime = 0;
    this.render = function (time) {
      if (st.heat > 0.001) {
        var keep = Math.exp(-clamp(time - lastTime, 0, 0.1) / 0.2);
        lastTime = time;
        for (var i = 0; i < sides.length; i++) {
          P.weights(self.activity, time, sides[i].side, sides[i].w);
          var u = sides[i].heatMat.uniforms.uW.value;
          for (var k = 0; k < N; k++) u[k] = Math.max(sides[i].w[k], u[k] * keep);
        }
      }
      renderer.render(scene, camera);
    };
    this.project = function (x, v, lift, out) { return projectTo(camera, canvas, sides[0].group, x, v, par, lift, out); };
    this.dispose = function () { renderer.dispose(); };
    this.resize(); this.set(-1);
  }

  /* =====================================================================
     TUNER
     ===================================================================== */
  var COVERS = {
    knit:  { label: 'Knit',        color: 0xffffff, rough: 0.92, repeat: [9, 21] },
    suede: { label: 'Suede-touch', color: 0xffffff, rough: 1.0,  repeat: [4, 9] },
    cork:  { label: 'Cork',        color: 0xffffff, rough: 0.88, repeat: [3, 7] }
  };
  var SHELLS = {
    flex:   { label: 'Flex',   tex: 'nylon',  rough: 0.55, metal: 0.05 },
    carbon: { label: 'Carbon', tex: 'carbon', rough: 0.34, metal: 0.45 }
  };
  var VIEWS = { top: { az: 0.0, el: 1.24, ex: 0 }, side: { az: -1.18, el: 0.2, ex: 0 }, layers: { az: -0.66, el: 0.42, ex: 1 }, rest: { az: -0.52, el: 0.7, ex: 0 } };

  function Tuner(canvas, opts) {
    opts = opts || {};
    var px = Math.min(root.devicePixelRatio || 1, opts.maxDpr || 1.75);
    var renderer = makeRenderer(canvas); renderer.setPixelRatio(px);
    var scene = new THREE.Scene(), camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
    lights(scene);
    var CT = 0.0045;
    var par = { arch: 25 / MM, cup: 14.5 / MM }, zone = { heel: 0.5, arch: 0.2, fore: 0.75, foreIn: 0.75 };
    var L = {
      shell: new Layer({ v1: 0.655, top: function (p, s, v) { return botH(p, s, v) + shellTh(v); }, bot: botH }),
      core: new Layer({ top: function (p, s, v) { return topH(p, s, v) - CT; }, bot: function (p, s, v) { return botH(p, s, v) + shellTh(v); } }),
      film: new Layer({ top: function (p, s, v) { return topH(p, s, v) - CT + 0.0007; }, bot: function (p, s, v) { return topH(p, s, v) - CT - 0.0004; } }),
      cover: new Layer({ top: topH, bot: function (p, s, v) { return topH(p, s, v) - CT; } }),
      heat: new Layer({ sheet: true, top: function (p, s, v) { return topH(p, s, v) + 0.0016; } })
    };
    var filmH = function (p, s, v) { return topH(p, s, v) - CT; };
    var dimples = dimpleTexture(zone);
    var tex = { knit: swatch('knit'), suede: swatch('suede'), cork: swatch('cork'), carbon: swatch('carbon'), nylon: swatch('nylon') };
    var mats = {
      shell: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.34, metalness: 0.45 }),
      core: new THREE.MeshStandardMaterial({ color: 0xeceff5, roughness: 0.8, map: dimples, bumpMap: dimples, bumpScale: 0.02 }),
      film: new THREE.MeshStandardMaterial({ color: 0x4a66f0, roughness: 0.4, transparent: true, opacity: 0.2, depthWrite: false, side: THREE.DoubleSide }),
      cover: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 })
    };
    var heatMat = heatMaterial(), nodesMat = nodeMaterial(px);
    var traceMat = new THREE.LineBasicMaterial({ color: 0x1a2340, transparent: true, opacity: 0.5, depthWrite: false });
    var g = new THREE.Group(); scene.add(g);
    var mesh = {}, k;
    ['shell', 'core', 'film', 'cover'].forEach(function (n) { mesh[n] = new THREE.Mesh(L[n].geometry, mats[n]); g.add(mesh[n]); });
    mesh.film.renderOrder = 2;
    mesh.heat = new THREE.Mesh(L.heat.geometry, heatMat); mesh.heat.renderOrder = 3; g.add(mesh.heat);
    var nodeGeo = new THREE.BufferGeometry(), traceGeo = new THREE.BufferGeometry();
    var f0 = filmGeometry(par, 0.0016, filmH);
    nodeGeo.setAttribute('position', new THREE.BufferAttribute(f0.nodes, 3));
    nodeGeo.setAttribute('aIdx', new THREE.BufferAttribute(f0.idx, 1));
    traceGeo.setAttribute('position', new THREE.BufferAttribute(f0.traces, 3));
    var filmGroup = new THREE.Group(); g.add(filmGroup);
    var traces = new THREE.LineSegments(traceGeo, traceMat), nodes = new THREE.Points(nodeGeo, nodesMat);
    nodes.renderOrder = 5; traces.renderOrder = 4; nodesMat.uniforms.uIn.value = 1;
    var pod = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.035, 0.34), new THREE.MeshStandardMaterial({ color: 0x1c2233, roughness: 0.5 }));
    filmGroup.add(traces, nodes, pod);
    var shadow = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 3.7), new THREE.MeshBasicMaterial({ map: shadowTexture(), transparent: true, depthWrite: false, opacity: 0.95 }));
    shadow.rotation.x = -Math.PI / 2; shadow.position.y = -0.02; scene.add(shadow);

    var view = { az: VIEWS.rest.az, el: VIEWS.rest.el, ex: 0 }, target = { az: view.az, el: view.el, ex: 0 }, fit = 1;
    var heatOn = false, heatA = 0, w = new Float32Array(N), dirtyShape = true, dirtyZone = false, self = this, spin = 0, idle = true;
    this.activity = 'walk'; this.canvas = canvas; this.par = par; this.group = g; this.camera = camera;

    function rebuild() {
      for (var n in L) L[n].update(par);
      var f = filmGeometry(par, 0.0016, filmH);
      nodeGeo.attributes.position.array.set(f.nodes); nodeGeo.attributes.position.needsUpdate = true;
      traceGeo.attributes.position.array.set(f.traces); traceGeo.attributes.position.needsUpdate = true;
      var py = filmH(par, sAt(POD.x, POD.v), POD.v);
      pod.position.set(POD.x * S, py * S + 0.012, (0.5 - POD.v) * S);
      dirtyShape = false;
    }
    this.setParam = function (name, value) {
      if (name === 'arch') { par.arch = value / MM; dirtyShape = true; }
      else if (name === 'cup') { par.cup = value / MM; dirtyShape = true; }
      else if (name === 'fore') { zone.fore = zone.foreIn = value; dirtyZone = true; }
      else if (name === 'heel') { zone.heel = value; dirtyZone = true; }
      self.dirty = true;
    };
    this.setCover = function (id) {
      var c = COVERS[id]; if (!c) return;
      tex[id].repeat.set(c.repeat[0], c.repeat[1]);
      mats.cover.map = tex[id]; mats.cover.bumpMap = tex[id]; mats.cover.bumpScale = id === 'knit' ? 0.009 : 0.004;
      mats.cover.roughness = c.rough; mats.cover.needsUpdate = true; self.dirty = true;
    };
    this.setShell = function (id) {
      var s = SHELLS[id]; if (!s) return;
      tex[s.tex].repeat.set(7, 16);
      mats.shell.map = tex[s.tex]; mats.shell.roughness = s.rough; mats.shell.metalness = s.metal; mats.shell.needsUpdate = true; self.dirty = true;
    };
    this.setView = function (name) { var p = VIEWS[name] || VIEWS.rest; target.az = p.az; target.el = p.el; target.ex = p.ex; idle = false; self.dirty = true; };
    this.setHeat = function (on) { heatOn = !!on; self.dirty = true; };
    this.rotate = function (dx, dy) { target.az -= dx * 0.008; target.el = clamp(target.el + dy * 0.006, 0.06, 1.42); idle = false; self.dirty = true; };
    this.exploded = function () { return target.ex > 0.5; };
    this.resize = function () {
      var cw = canvas.clientWidth, ch = canvas.clientHeight;
      if (!cw || !ch) return;
      renderer.setSize(cw, ch, false); camera.aspect = cw / ch; fit = camera.aspect < 1 ? 1 / camera.aspect : 1; camera.updateProjectionMatrix(); self.dirty = true;
    };
    this.live = function () { return heatOn || heatA > 0.01 || self.dirty || Math.abs(view.az - target.az) + Math.abs(view.el - target.el) + Math.abs(view.ex - target.ex) > 0.002 || (idle && !opts.reduced); };
    this.render = function (time, dt) {
      if (dirtyShape) rebuild();
      if (dirtyZone) { drawDimples(dimples.image, zone); dimples.needsUpdate = true; dirtyZone = false; }
      var kq = 1 - Math.pow(0.0015, dt || 0.016);
      if (idle && !opts.reduced) { spin += (dt || 0.016); target.az = VIEWS.rest.az + Math.sin(spin * 0.35) * 0.32; }
      view.az = lerp(view.az, target.az, kq); view.el = lerp(view.el, target.el, kq); view.ex = lerp(view.ex, target.ex, kq);
      var ex = view.ex;
      mesh.shell.position.y = -0.36 * ex; mesh.film.position.y = 0.34 * ex; filmGroup.position.y = 0.34 * ex;
      mesh.cover.position.y = 0.72 * ex; mesh.heat.position.y = 0.72 * ex;
      mats.film.opacity = 0.06 + 0.2 * ex; traceMat.opacity = 0.55 * ex; nodesMat.uniforms.uIn.value = ex; filmGroup.visible = ex > 0.02; mesh.film.visible = ex > 0.02;
      shadow.material.opacity = 0.95 - 0.35 * ex;
      heatA = lerp(heatA, heatOn ? 1 : 0, kq); mesh.heat.visible = heatA > 0.01; heatMat.uniforms.uAlpha.value = heatA;
      if (heatA > 0.01) { P.weights(self.activity, time, 1, w); var u = heatMat.uniforms.uW.value, keep = Math.exp(-(dt || 0.016) / 0.2); for (var i = 0; i < N; i++) u[i] = Math.max(w[i], u[i] * keep); }
      orbit(camera, view.az, view.el, (6.6 + 1.5 * ex) * fit, 0.12 + 0.16 * ex);
      renderer.render(scene, camera);
      self.dirty = false;
    };
    /* anchor on a layer's lateral edge, for the exploded-view labels */
    this.layerAnchor = function (name, out) {
      var v = 0.3, y = (name === 'shell' ? botH(par, 1, v) : topH(par, 1, v)) * S;
      var off = { shell: -0.36, core: 0, film: 0.34, cover: 0.72 }[name] * view.ex;
      P.edge(v, e2); _v.set(e2[1] * S + 0.02, y + off, (0.5 - v) * S);
      g.localToWorld(_v); _v.project(camera);
      out = out || {}; out.x = (_v.x * 0.5 + 0.5) * canvas.clientWidth; out.y = (-_v.y * 0.5 + 0.5) * canvas.clientHeight; out.k = view.ex;
      return out;
    };
    this.project = function (x, v, lift, out) { return projectTo(camera, canvas, g, x, v, par, lift, out); };
    this.setCover('knit'); this.setShell('carbon'); this.resize(); rebuild();
  }

  root.VolarInsole = { Story: Story, Tuner: Tuner, MM: MM, PAIR_A: PAIR_A, PAIR_B: PAIR_B, topH: topH };
})(window);
