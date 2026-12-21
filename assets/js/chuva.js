// Chuva de estrelas de código, na home. Cada estrela é uma fila de caracteres que cai
// na diagonal; ao bater, se parte nos pixels do cabeçalho e do título. O retrato se forma em
// dois tempos: a chuva empilha caracteres até o rosto aparecer escrito em código, e um feixe
// desce pela imagem trocando cada caractere pelos seus pixels.
// Depois da abertura vira garoa: uma estrela fraca de vez em quando, atrás do texto.
//
// A classe .chuva entra no <html> por um script curto no <head> de cada home, que esconde
// as peças antes da primeira pintura. Sem WebGL, ela sai e abertura.js assume como antes.
// Ao terminar, dispara o evento "chuva:fim" no document.
(function () {
  'use strict';
  var root = document.documentElement;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { root.classList.remove('chuva'); return; }

  // ---- ajustes -----------------------------------------------------------
  var LIGHT = '~^:;=+/\\|<>!?_', HEAVY = '01{}[]*#$%&ABCDEFXYZ', GLYPHS = LIGHT + HEAVY; // finos e cheios: no retrato, sombra e luz
  var SLOPE = -0.42;       // inclinação da queda (0 = vertical)
  var SPEED = 1500;        // px por segundo
  var TRAIL = 26;          // caracteres por cauda
  var GAP = 0.0092;        // segundos entre um caractere e o seguinte
  var BURST = 0.95;        // duração do estilhaço até o lugar final
  var DRIZZLE = [2.2, 5];  // garoa: intervalo entre estrelas, em segundos

  var canvas = document.createElement('canvas');
  var gl = canvas.getContext('webgl', { alpha: true, premultipliedAlpha: true, antialias: false });
  if (!gl) { root.classList.remove('chuva'); return; }
  var opening = root.classList.contains('chuva');

  var len = Math.hypot(SLOPE, 1), DIR = [SLOPE / len, 1 / len];
  var FLOATS = 16;

  var VERT = [
    'attribute vec2 aTarget; attribute vec2 aImpact; attribute vec4 aTime;', // aTime: chegada, posição na cauda, visível na cauda, sorteio
    'attribute vec4 aColor; attribute vec4 aShape;', // aShape: lado do pixel, corpo do caractere, estilhaça em caractere, fica no lugar
    'uniform vec2 uView; uniform float uDpr, uTime, uScroll, uFade; uniform vec2 uDir; uniform float uSpeed; uniform vec3 uHits[8]; uniform float uFace;',
    'varying vec4 vColor; varying float vGlyph, vSquare, vGlow;',
    'float rnd(float n) { return fract(sin(n * 127.1) * 43758.5453); }',
    'vec2 shake(vec2 at, float k) {',                       // cada batida sacode o que já se formou por perto
    '  vec2 s = vec2(0.);',
    '  for (int i = 0; i < 8; i++) {',
    '    float dt = uTime - uHits[i].z; vec2 d = at - uHits[i].xy; float l = length(d) + 1.;',
    '    if (dt > 0. && dt < .5) s += d / l * k * 9. * exp(-dt * 8.) * exp(-l / 90.) * cos(dt * 34.);',
    '  }',
    '  return s;',
    '}',
    'void main() {',
    '  float age = uTime - aTime.x, seed = aTime.w; vec2 pos; float size, a;',
    '  vec3 hot = vec3(.93, .97, 1.);',
    '  vGlyph = floor(rnd(seed + floor(uTime * 14. + seed * 9.) * .37) * ' + GLYPHS.length + '.);',
    '  if (uFace > .5) {',                                   // retrato: aTime = chegada, tipo, passagem do feixe, sorteio
    '    float cut = uTime - aTime.z; vSquare = 0.; vGlow = 0.; pos = aTarget; size = aShape.y; a = 0.; vColor = vec4(aColor.rgb, 1.);',
    '    if (aTime.y < .5) {',                               // caractere: cai, encaixa, espera o feixe
    '      float r = rnd(seed + floor(uTime * (age < .25 ? 16. : 2.5) + seed * 9.) * .37);',
    '      vGlyph = aShape.z < .42 * aColor.a ? floor(r * ' + LIGHT.length + '.) : ' + LIGHT.length + '. + floor(r * ' + HEAVY.length + '.);',
    '      if (age < 0.) { pos += uDir * uSpeed * .62 * age; a = smoothstep(-.5, -.05, age) * .8 * aColor.a; vColor.rgb = mix(aColor.rgb, hot, smoothstep(-.12, 0., age)); }',
    '      else { pos += uDir * 7. * sin(age * 26.) * exp(-age * 11.) + shake(aTarget, 1.); float f = exp(-age * 5.); a = mix(aShape.z, aColor.a, f); vColor.rgb = mix(aColor.rgb, hot, f); }',
    '      float near = smoothstep(-.1, 0., cut); a = mix(a, aColor.a, near); vColor.rgb = mix(vColor.rgb, hot, near); size *= 1. + near * .5;',
    '      a *= 1. - smoothstep(0., .1, cut);',
    '    } else if (aTime.y < 1.5) {',                       // pixel: nasce do caractere quando o feixe passa
    '      if (cut > 0.) {',
    '        float p = clamp(cut / .5, 0., 1.), e = 1. - pow(1. - p, 3.), ang = seed * 6.2831;',
    '        pos = mix(aImpact, aTarget, e) + vec2(cos(ang), sin(ang) - .9) * (5. + 26. * rnd(seed + 3.) * rnd(seed + 7.)) * sin(p * 3.14159) * (1. - p);',
    '        vSquare = 1.; size = aShape.x; a = aColor.a; age = cut * 1.9; vColor.rgb = mix(hot, aColor.rgb, smoothstep(.05, .5, cut));',
    '      }',
    '    } else {',                                          // feixe: uma linha de luz de cima a baixo
    '      float p = (uTime - aTime.x) / aTime.z;',
    '      pos.y = mix(aImpact.x, aImpact.y, p); vGlow = 1.;',
    '      a = aColor.a * smoothstep(0., .06, p) * (1. - smoothstep(.94, 1., p)) * (.6 + .4 * rnd(seed + floor(uTime * 30.)));',
    '      vColor.rgb = hot;',
    '    }',
    '  } else if (age < 0.) {',                              // caindo
    '    pos = aImpact + uDir * uSpeed * age;',
    '    pos.x += (rnd(seed) - .5) * aTime.y * 14.;',
    '    float head = 1. - aTime.y;',
    '    a = aTime.z * aColor.a * (aTime.y < .02 ? 1. : pow(head, 1.4) * .9);',
    '    vColor = vec4(mix(aColor.rgb, hot, smoothstep(.75, 1., head)), 1.);',
    '    size = aShape.y * (.72 + .5 * head); vSquare = 0.; vGlow = smoothstep(.8, 1., head);',
    '  } else {',                                            // estilhaço e encaixe
    '    float p = clamp(age / ' + BURST.toFixed(2) + ', 0., 1.), e = 1. - pow(1. - p, 4.);',
    '    float ang = seed * 6.2831, r = (22. + 75. * rnd(seed + 3.)) * sin(p * 3.14159) * (1. - p);',
    '    pos = mix(aImpact, aTarget, e) + vec2(cos(ang), sin(ang) - .35) * r;',
    '    pos += shake(aTarget, p);',
    '    float g = aShape.z * (1. - smoothstep(.35, .62, p));',
    '    size = max(aShape.x, aShape.y * .9 * g); vSquare = g > .02 ? 0. : 1.;',
    '    vColor = vec4(mix(mix(hot, vec3(.45, .68, 1.), step(.4, rnd(seed + 5.)) * smoothstep(0., .18, age)), aColor.rgb, smoothstep(.45, .95, age)), 1.);',
    '    a = aColor.a * aShape.w * (g > .02 ? .9 : mix(.55, 1., p)); vGlow = 0.;',
    '  }',
    '  a *= uFade; vColor.a = a; pos.y -= uScroll;',
    '  float px = size * uDpr * (vGlow > 0. ? 2.6 : 1.);',
    '  vGlow = vGlow > 0. ? vGlow : 0.;',
    '  float side = max(1., vSquare > .5 ? ceil(px - .01) : px);',
    '  if (vSquare > .5) vColor.a *= mix(1., px * px / (side * side), step(0., age) * smoothstep(.4, 1., age));', // ponto arredondado para cima não pode clarear a peça
    '  gl_PointSize = a < .004 ? 0. : side;',
    '  vec2 c = pos / uView * 2. - 1.;',
    '  gl_Position = a < .004 ? vec4(2., 2., 0., 1.) : vec4(c.x, -c.y, 0., 1.);',
    '}'
  ].join('\n');
  var FRAG = [
    'precision mediump float; uniform sampler2D uAtlas;',
    'varying vec4 vColor; varying float vGlyph, vSquare, vGlow;',
    'void main() {',
    '  if (vSquare > .5) { gl_FragColor = vec4(vColor.rgb, 1.) * vColor.a; return; }',
    '  vec2 q = gl_PointCoord; float halo = 0.;',
    '  if (vGlow > 0.) { float d = length(q - .5) * 2.; halo = pow(max(0., 1. - d), 2.4) * .8 * vGlow; q = (q - .5) * 2.6 + .5; }',
    '  float m = 0.;',
    '  if (q.x > 0. && q.x < 1. && q.y > 0. && q.y < 1.) m = texture2D(uAtlas, vec2((mod(vGlyph, 8.) + q.x) / 8., (floor(vGlyph / 8.) + q.y) / 8.)).a;',
    '  gl_FragColor = vec4(vColor.rgb * m + vec3(.4, .66, 1.) * halo, m) * vColor.a;', // o halo soma luz sem cobrir a página
    '}'
  ].join('\n');

  function shader(type, src) { var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); return s; }
  var prog = gl.createProgram();
  gl.attachShader(prog, shader(gl.VERTEX_SHADER, VERT));
  gl.attachShader(prog, shader(gl.FRAGMENT_SHADER, FRAG));
  gl.linkProgram(prog);
  if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) { root.classList.remove('chuva'); return; }
  gl.useProgram(prog);
  var U = {};
  ['uView', 'uDpr', 'uTime', 'uScroll', 'uFade', 'uDir', 'uSpeed', 'uHits', 'uAtlas', 'uFace'].forEach(function (n) { U[n] = gl.getUniformLocation(prog, n); });
  var ATTRS = [['aTarget', 2], ['aImpact', 2], ['aTime', 4], ['aColor', 4], ['aShape', 4]].map(function (a) {
    var loc = gl.getAttribLocation(prog, a[0]); gl.enableVertexAttribArray(loc); return [loc, a[1]];
  });
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.uniform2f(U.uDir, DIR[0], DIR[1]);
  gl.uniform1f(U.uSpeed, SPEED);

  // Folha de caracteres, 8 × 8.
  var texture = gl.createTexture();
  function atlas() {
    var c = document.createElement('canvas'), S = 64; c.width = c.height = S * 8;
    var x = c.getContext('2d');
    x.font = '500 54px "IBM Plex Mono", ui-monospace, monospace'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillStyle = '#fff';
    for (var i = 0; i < GLYPHS.length; i++) x.fillText(GLYPHS[i], (i % 8 + .5) * S, ((i / 8 | 0) + .53) * S);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, c);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  }
  atlas();

  function rgb(css) { return (css.match(/[\d.]+/g) || [169, 202, 255]).slice(0, 3).map(function (v) { return v / 255; }); }
  var probe = document.createElement('span'); probe.style.color = 'var(--accent)'; document.body.append(probe);
  var ACCENT = rgb(getComputedStyle(probe).color); probe.remove();

  // ---- camadas de partículas ----------------------------------------------
  function layer() { return { buffer: gl.createBuffer(), data: [], count: 0, until: 0 }; }
  function push(l, tx, ty, ix, iy, at, slot, seen, color, alpha, dot, body, shatter, stays, kind) {
    l.data.push(tx, ty, ix, iy, at + slot * GAP, kind === undefined ? slot / TRAIL : kind, seen, Math.random(), color[0], color[1], color[2], alpha, dot, body, shatter, stays);
  }
  function upload(l) {
    gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(l.data), gl.STATIC_DRAW);
    l.count = l.data.length / FLOATS; l.data = [];
  }
  // Estrela de fundo: atravessa a tela e some por baixo.
  function passing(l, at, alpha, body) {
    var h = innerHeight + 420, x = Math.random() * (innerWidth + h * -SLOPE);
    for (var s = 0; s < TRAIL; s++) push(l, 0, 0, x + h * SLOPE, h + scrollY, at, s, 1, ACCENT, alpha, 1, body, 0, 0);
    l.until = Math.max(l.until, at + TRAIL * GAP);
  }

  // ---- alvos: os pixels de cada peça ----------------------------------------
  // Texto: cada palavra é desenhada num canvas, na posição exata em que está na página.
  function words(node) {
    var cs = getComputedStyle(node), out = [], w, range = document.createRange();
    var walk = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
    while ((w = walk.nextNode())) {
      var re = /\S+/g, m;
      while ((m = re.exec(w.data))) {
        var chars = [];
        for (var i = 0; i < m[0].length; i++) {
          range.setStart(w, m.index + i); range.setEnd(w, m.index + i + 1);
          var r = range.getBoundingClientRect();
          chars.push({ c: m[0][i], x: r.left, y: r.top + scrollY, w: r.width, h: r.height });
        }
        out.push(chars);
      }
    }
    return { font: cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily, size: parseFloat(cs.fontSize), color: rgb(cs.color), words: out };
  }
  function pixels(chars, font, step) {
    var x0 = Infinity, y0 = Infinity, x1 = 0, y1 = 0;
    chars.forEach(function (c) { x0 = Math.min(x0, c.x); y0 = Math.min(y0, c.y); x1 = Math.max(x1, c.x + c.w); y1 = Math.max(y1, c.y + c.h); });
    var W = Math.ceil((x1 - x0) / step) + 4, H = Math.ceil((y1 - y0) / step) + 4;
    var c = document.createElement('canvas'); c.width = W; c.height = H;
    var x = c.getContext('2d', { willReadFrequently: true });
    x.scale(1 / step, 1 / step); x.font = font;
    var up = x.measureText('M').fontBoundingBoxAscent;
    chars.forEach(function (ch) { x.fillText(ch.c, ch.x - x0, ch.y - y0 + up); });
    var d = x.getImageData(0, 0, W, H).data, pts = [];
    for (var j = 0; j < H; j++) for (var i = 0; i < W; i++) {
      var a = d[(j * W + i) * 4 + 3];
      if (a > 90) pts.push([x0 + (i + .5) * step, y0 + (j + .5) * step, a / 255]);
    }
    return pts;
  }

  var hits = []; // batidas, em ordem de chegada
  // Uma estrela que cai em cima de um grupo de pixels e se parte neles.
  function star(l, pts, at, dot, body, color, alpha) {
    if (!pts.length) return;
    var cx = 0, cy = 0;
    pts.forEach(function (p) { cx += p[0]; cy += p[1]; });
    cx /= pts.length; cy /= pts.length;
    pts.sort(function () { return Math.random() - .5; });
    var n = Math.max(TRAIL, pts.length), every = Math.max(4, Math.round(pts.length / 70));
    for (var i = 0; i < n; i++) {
      var p = pts[i % pts.length], real = i < pts.length;
      push(l, p[0], p[1], cx, cy, at, i % TRAIL, i < TRAIL ? 1 : 0, p[3] || color, alpha * (real ? p[2] : 1), dot, body, real && i % every === 0 ? 1 : 0, real ? 1 : 0);
    }
    hits.push([cx, cy, at]);
    l.until = Math.max(l.until, at + TRAIL * GAP + BURST);
  }

  function build(l, face, now) {
    var dprStep = 1 / Math.min(devicePixelRatio || 1, 2), t = now + .6;
    // 1. cabeçalho: uma estrela por item
    var items = document.querySelectorAll('.site-header .brand, .site-nav a, .lang');
    items.forEach(function (node, i) {
      var w = words(node), all = [];
      w.words.forEach(function (c) { all = all.concat(pixels(c, w.font, Math.max(dprStep, .75))); });
      star(l, all, t + i * .09, Math.max(dprStep, .75), 13, w.color, 1);
    });
    // 2. título: uma estrela por palavra
    var title = document.querySelector('.intro .phrase'), titleEnd = t;
    if (title) {
      var tw = words(title), step = tw.size > 40 ? 1.5 : 1;
      tw.words.forEach(function (c, i) {
        titleEnd = t + .4 + i * .19;
        star(l, pixels(c, tw.font, step), titleEnd, step, 19, tw.color, 1);
      });
    }
    // 3. retrato: um caractere para cada bloco de 5 × 5 pixels, e depois os próprios pixels
    var img = document.querySelector('.portrait');
    if (img) {
      var S = 600, CELL = 3, N = S / CELL, B = 5, M = N / B, c = document.createElement('canvas'), box = img.getBoundingClientRect();
      var left = box.left, top = box.top + scrollY, k = box.width / N, cell = k * B, i, j;
      c.width = c.height = S;
      var x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, S, S);
      var d = x.getImageData(0, 0, S, S).data, lit = new Float32Array(M * M), soft = new Float32Array(M * M);
      var FALL = 1.05, HOLD = .4, SWEEP = 1, rain = t + .45, beam = rain + FALL + HOLD; // tempos do retrato, em segundos
      for (j = 0; j < N; j++) for (i = 0; i < N; i++) {
        var o = (j * CELL * S + i * CELL) * 4;
        if (d[o + 3] < 8) continue; // as bordas em degradê vêm da transparência do PNG
        var ci = i / B | 0, cj = j / B | 0;
        lit[cj * M + ci]++; soft[cj * M + ci] += d[o + 3] / 255;
        push(face, left + (i + .33) * k, top + (j + .33) * k, left + (ci + .5) * cell, top + (cj + .5) * cell,
          0, 0, beam + j / N * SWEEP + Math.random() * .05, [d[o] / 255, d[o + 1] / 255, d[o + 2] / 255], .9 * d[o + 3] / 255, k * .67, 1, 0, 0, 1);
      }
      for (j = 0; j < M; j++) for (i = 0; i < M; i++) {
        var density = lit[j * M + i] / (B * B);
        if (density < .04) continue;
        var fade = soft[j * M + i] / lit[j * M + i];
        var cx = left + (i + .5) * cell, cy = top + (j + .5) * cell;
        push(face, cx, cy, cx, cy, rain + (1 - j / M) * FALL * .72 + Math.pow(Math.random(), 1.6) * FALL * .28, 0,
          beam + (j + .5) / M * SWEEP, ACCENT, fade, 1, cell * 1.45, (.14 + .86 * Math.min(1, Math.max(0, (density - .1) / .6))) * fade, 0, 0, 0);
      }
      for (i = 0; i <= 90; i++) push(face, left + box.width * (i / 90 * 1.12 - .06), 0, top, top + box.width, beam, 0, SWEEP, ACCENT, .5, 1, Math.max(5, cell * .8), 0, 0, 2);
      // Quatro estrelas grandes batem no retrato enquanto ele se empilha.
      [[.25, .9, .2], [.8, .88, .42], [.38, .55, .68], [.55, .2, .98]].forEach(function (h) {
        var hx = left + h[0] * box.width, hy = top + h[1] * box.width, at = rain + h[2];
        for (var q = 0; q < TRAIL; q++) push(l, hx, hy, hx, hy, at, q, 1, ACCENT, 1, 1, 17, 0, 0);
        hits.push([hx, hy, at]);
      });
      l.until = Math.max(l.until, beam + SWEEP + .6);
    }
    upload(face);
    hits.sort(function (a, b) { return a[2] - b[2]; });
    upload(l);
    return titleEnd;
  }

  // ---- quadro ---------------------------------------------------------------
  var dpr = 1;
  function resize() {
    dpr = Math.min(devicePixelRatio || 1, 2);
    canvas.width = innerWidth * dpr; canvas.height = innerHeight * dpr;
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.uniform2f(U.uView, innerWidth, innerHeight); gl.uniform1f(U.uDpr, dpr);
  }
  var hitData = new Float32Array(24);
  function draw(l, time, fade, face) {
    if (!l.count || time > l.until && fade <= 0) return;
    gl.bindBuffer(gl.ARRAY_BUFFER, l.buffer);
    var off = 0;
    ATTRS.forEach(function (a) { gl.vertexAttribPointer(a[0], a[1], gl.FLOAT, false, FLOATS * 4, off); off += a[1] * 4; });
    gl.uniform1f(U.uFade, fade); gl.uniform1f(U.uFace, face ? 1 : 0);
    gl.drawArrays(gl.POINTS, 0, l.count);
  }
  function clear(time) {
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT);
    gl.uniform1f(U.uTime, time); gl.uniform1f(U.uScroll, scrollY);
    hitData.fill(-99);
    hits.filter(function (h) { return h[2] <= time; }).slice(-8).forEach(function (h, i) { hitData.set(h, i * 3); });
    gl.uniform3fv(U.uHits, hitData);
  }

  canvas.className = 'chuva-tela';
  canvas.setAttribute('aria-hidden', 'true');
  document.body.append(canvas);
  resize();

  var lost = false;
  canvas.addEventListener('webglcontextlost', function () { lost = true; canvas.remove(); });

  // ---- abertura ---------------------------------------------------------------
  function open() {
    var back = layer(), front = layer(), face = layer(), clock = 0, last = null, rate = 1, ready = false, leadAt = 0, end = Infinity, over = false;
    var began = performance.now();
    root.classList.add('chuva-ativa');
    for (var i = 0; i < Math.min(150, 40 + innerWidth / 14); i++) {
      var depth = Math.random();
      passing(back, .35 + Math.pow(Math.random(), .8) * 3.6, .2 + depth * depth * .6, 8 + depth * 9);
    }
    upload(back);

    // As fontes e o retrato carregam enquanto as primeiras estrelas já caem.
    var img = document.querySelector('.portrait');
    var assets = Promise.all([
      document.fonts.load('400 40px Workbench'), document.fonts.load('400 14px "IBM Plex Mono"'), document.fonts.load('500 14px "IBM Plex Mono"'),
      img && img.decode ? img.decode() : null
    ]).catch(function () {});
    Promise.race([assets, new Promise(function (ok) { setTimeout(ok, 1800); })]).then(function () {
      if (over || lost) return;
      try { atlas(); leadAt = build(front, face, clock); end = face.until = front.until + .1; } catch (e) { finish(); return; }
      ready = true;
    });

    function hurry() { rate = 5; } // clique ou tecla: acelera até o fim
    addEventListener('pointerdown', hurry); addEventListener('keydown', hurry); addEventListener('resize', finish);

    function finish() { // as peças reais assumem o lugar das partículas
      if (over) return;
      over = true; end = Math.min(end, clock);
      removeEventListener('pointerdown', hurry); removeEventListener('keydown', hurry); removeEventListener('resize', finish);
      root.classList.remove('chuva', 'chuva-ativa', 'chuva-texto');
      document.dispatchEvent(new CustomEvent('chuva:fim'));
    }
    (function frame(now) {
      if (lost) return finish();
      if (last !== null) clock += Math.min(.1, (now - last) / 1000) * rate;
      last = now;
      if (ready && !over && clock > leadAt) root.classList.add('chuva-texto');
      if (clock >= end || now - began > 11000) finish();
      var fade = over ? Math.max(0, 1 - (clock - end) / .35) : 1;
      clear(clock); draw(back, clock, 1); draw(front, clock, fade); draw(face, clock, fade, true);
      if (over && fade <= 0 && clock > back.until) {
        gl.deleteBuffer(back.buffer); gl.deleteBuffer(front.buffer); gl.deleteBuffer(face.buffer); hits = [];
        return drizzle();
      }
      requestAnimationFrame(frame);
    })(performance.now());
  }

  // ---- garoa --------------------------------------------------------------------
  function drizzle() {
    canvas.classList.add('garoa');
    var l = layer();
    (function wait() {
      setTimeout(function () {
        if (lost) return;
        if (document.hidden || scrollY > innerHeight) return wait();
        var depth = Math.random(), t0 = performance.now();
        l.until = 0; passing(l, 1.2, .12 + depth * .16, 9 + depth * 6); upload(l);
        (function frame(now) {
          if (lost) return;
          var t = Math.max(0, now - t0) / 1000;
          clear(t); draw(l, t, 1);
          if (t < l.until) requestAnimationFrame(frame); else wait();
        })(t0);
      }, (DRIZZLE[0] + Math.random() * (DRIZZLE[1] - DRIZZLE[0])) * 1000);
    })();
  }

  addEventListener('resize', resize, { passive: true });
  if (opening) open(); else drizzle();
})();
