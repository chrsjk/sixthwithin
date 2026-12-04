/* The heart: once "Sixth [film] Within" has opened, the camera pulls back and the words turn out to be
   printed on the white module of a clear robotic heart. Plain DOM: the live wordmark itself (film and
   all) is pinned to the panel with a perspective transform and multiplied into it, so the panel's own
   shading runs through the ink. A click (or Enter) zooms back into the film on the panel, which lands
   in the film's frame on the white page.

   HeartScene({ host, box, gap, word, img: { src, w, h, panel: [TL, TR, BR, BL], bg, label }, onReady, onExit })
   returns { start(), exit(frameRect) } */
window.HeartScene = function (o) {
  const host = o.host, box = o.box, gap = o.gap, I = o.img;
  const W = () => innerWidth, H = () => innerHeight;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const sstep = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const inOut3 = p => p < .5 ? 4 * p ** 3 : 1 - (-2 * p + 2) ** 3 / 2;
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerp2 = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

  /* homography taking the unit square (0,0) (1,0) (1,1) (0,1) to the quad q */
  function sq2q(q) {
    const [[x0, y0], [x1, y1], [x2, y2], [x3, y3]] = q;
    const dx1 = x1 - x2, dx2 = x3 - x2, dx3 = x0 - x1 + x2 - x3, dy1 = y1 - y2, dy2 = y3 - y2, dy3 = y0 - y1 + y2 - y3;
    const den = dx1 * dy2 - dx2 * dy1;
    const g = (dx3 * dy2 - dx2 * dy3) / den, h = (dx1 * dy3 - dx3 * dy1) / den;
    return [x1 - x0 + g * x1, x3 - x0 + h * x3, x0, y1 - y0 + g * y1, y3 - y0 + h * y3, y0, g, h, 1];
  }
  const apply = (m, u, v) => { const w = m[6] * u + m[7] * v + m[8]; return [(m[0] * u + m[1] * v + m[2]) / w, (m[3] * u + m[4] * v + m[5]) / w]; };

  /* the words' own box, measured before anything moves */
  const b = box.getBoundingClientRect(), g = gap.getBoundingClientRect();
  const bw = box.offsetWidth, bh = box.offsetHeight, ar = bw / bh;
  const G = { x: (g.left - b.left) / bw, y: (g.top - b.top) / bh, w: g.width / bw, h: g.height / bh };

  /* where the words sit on the panel, in image pixels */
  const P = sq2q(I.panel), L = I.label || {};
  const pw = (Math.hypot(I.panel[1][0] - I.panel[0][0], I.panel[1][1] - I.panel[0][1]) + Math.hypot(I.panel[2][0] - I.panel[3][0], I.panel[2][1] - I.panel[3][1])) / 2;
  const ph = (Math.hypot(I.panel[3][0] - I.panel[0][0], I.panel[3][1] - I.panel[0][1]) + Math.hypot(I.panel[2][0] - I.panel[1][0], I.panel[2][1] - I.panel[1][1])) / 2;
  const lw = L.w || .8, lh = lw * pw / (ar * ph), uc = L.u || .5, vc = L.v || .45;
  const Q = [[uc - lw / 2, vc - lh / 2], [uc + lw / 2, vc - lh / 2], [uc + lw / 2, vc + lh / 2], [uc - lw / 2, vc + lh / 2]].map(p => apply(P, p[0], p[1]));
  const C = Q.reduce((s, p) => [s[0] + p[0] / 4, s[1] + p[1] / 4], [0, 0]);
  const qw = (Math.hypot(Q[1][0] - Q[0][0], Q[1][1] - Q[0][1]) + Math.hypot(Q[2][0] - Q[3][0], Q[2][1] - Q[3][1])) / 2;
  /* On the panel the words re-set as a label: "Sixth" above, the film grown into a wide screen across
     the panel, "Within" below it, the words a little larger. Worked out in the box's own pixels (the
     panel is bw / lw of them wide), then eased in by morph() as the camera pulls back. */
  const ps = o.parts;
  let M = null, mk = 0;
  if (ps) {
    const pr = e => { const r = e.getBoundingClientRect(); return { l: r.left - b.left, r: r.right - b.left, t: r.top - b.top, b: r.bottom - b.top }; };
    const s1 = pr(ps.S), r1 = pr(ps.R1), w2 = pr(ps.W), r2 = pr(ps.R2), gp = pr(gap);
    const cap = gp.b - gp.t, gw = gp.r - gp.l, ws = L.words || 1.5;
    const fw = (L.film || .8) * bw / lw, fh = fw * cap / gw, m1 = .5 * cap * ws;
    const Ht = 2 * cap * ws + 2 * m1 + fh, top = bh / 2 - Ht / 2;
    const F = { l: bw / 2 - fw / 2, t: top + cap * ws + m1 };
    M = { ws, k: fw / gw, gc: [(gp.l + gp.r) / 2, (gp.t + gp.b) / 2], fc: [bw / 2, F.t + fh / 2], gw,
      /* each group turns about its own corner on the baseline: Sixth's left, Within's right */
      a1: [s1.l, gp.b], d1: [F.l - s1.l, top + cap * ws - gp.b],
      a2: [r2.r, gp.b], d2: [F.l + fw - r2.r, F.t + fh + m1 + cap * ws - gp.b] };
    const org = (e, a, r) => { e.style.transformOrigin = `${a[0] - r.l}px ${a[1] - r.t}px`; };
    org(ps.S, M.a1, s1); org(ps.R1, M.a1, r1); org(ps.W, M.a2, w2); org(ps.R2, M.a2, r2);
    gap.style.transformOrigin = "50% 50%";
  }
  function morph(m) {
    if (!M || m === mk) return; mk = m;
    const z = 1 + (M.ws - 1) * m, t1 = `translate(${M.d1[0] * m}px,${M.d1[1] * m}px) scale(${z})`, t2 = `translate(${M.d2[0] * m}px,${M.d2[1] * m}px) scale(${z})`;
    ps.S.style.transform = ps.R1.style.transform = t1; ps.W.style.transform = ps.R2.style.transform = t2;
    gap.style.transform = `translate(${(M.fc[0] - M.gc[0]) * m}px,${(M.fc[1] - M.gc[1]) * m}px) scale(${1 + (M.k - 1) * m})`;
  }
  /* the film's box as it stands now, in the box's own pixels: centre and width */
  const film = () => M ? { c: [M.gc[0] + (M.fc[0] - M.gc[0]) * mk, M.gc[1] + (M.fc[1] - M.gc[1]) * mk], w: M.gw * (1 + (M.k - 1) * mk) }
                       : { c: [(G.x + G.w / 2) * bw, (G.y + G.h / 2) * bh], w: G.w * bw };

  const R = [[C[0] - qw / 2, C[1] - qw / ar / 2], [C[0] + qw / 2, C[1] - qw / ar / 2], [C[0] + qw / 2, C[1] + qw / ar / 2], [C[0] - qw / 2, C[1] + qw / ar / 2]];

  /* the scene: a flat ground in the photograph's own colour, the photograph, and a white wash over both */
  const stage = document.createElement("div"), pic = new Image(), wash = document.createElement("div");
  stage.className = "heart-stage"; wash.className = "heart-wash";
  stage.style.cssText = `position:absolute;left:0;top:0;width:${I.w}px;height:${I.h}px;transform-origin:0 0;will-change:transform;pointer-events:none;`;
  pic.alt = ""; pic.decoding = "async"; pic.src = I.src;
  const fe = "linear-gradient(90deg,transparent,#000 9%,#000 91%,transparent)", fv = "linear-gradient(180deg,transparent,#000 7%,#000 93%,transparent)";
  /* a soft cut-out of the heart when there is one (the photograph's own background never shows, so it
     can't read as a box against the page); otherwise the photograph's edges feather away */
  const cut = I.mask ? `-webkit-mask-image:url(${I.mask});mask-image:url(${I.mask});-webkit-mask-size:100% 100%;mask-size:100% 100%;`
                     : `-webkit-mask-image:${fe},${fv};-webkit-mask-composite:source-in;mask-image:${fe},${fv};mask-composite:intersect;`;
  pic.style.cssText = `display:block;width:100%;height:100%;${cut}`;
  stage.append(pic);
  /* Depth: when a depth map comes with the photograph, the heart is drawn in WebGL and every pixel
     shifts by its own depth as the heart turns, the near parts more than the far ones, so it turns in
     the round rather than tilting as a flat card. Its surface, worked out from the same depth, catches a
     soft light that follows the pointer, and on each beat it swells from the inside out. */
  let G3 = null, dS = null, dW = 0, dH = 0, d0 = .5, turn = [0, 0], bt = 0;
  const HC = I.box ? [(I.box[0] + I.box[2]) / 2, (I.box[1] + I.box[3]) / 2] : [I.w / 2, I.h / 2];
  const dimg = I.depth ? new Image() : null, mimg = I.depth && I.mask ? new Image() : null;
  if (dimg) { dimg.src = I.depth; if (mimg) mimg.src = I.mask; }
  const dAt = (x, y) => {   /* depth 0..1 at image px, from a quarter-size copy */
    if (!dS) return d0;
    const i = clamp(Math.round(x / I.w * (dW - 1)), 0, dW - 1), j = clamp(Math.round(y / I.h * (dH - 1)), 0, dH - 1);
    return dS[(j * dW + i) * 4] / 255;
  };
  /* where a point of the photograph appears once turned and swollen (image px) */
  const lift = (x, y) => {
    if (!G3) return [x, y];
    const d = dAt(x, y), k = 1 + bt * d;
    return [HC[0] + (x - HC[0]) * k + turn[0] * I.w * (d - d0), HC[1] + (y - HC[1]) * k + turn[1] * I.w * (d - d0)];
  };
  function initGL() {
    try {
      const cv = document.createElement("canvas"); cv.width = I.w; cv.height = I.h;
      cv.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block;";
      const gl = cv.getContext("webgl", { premultipliedAlpha: true, alpha: true, antialias: false });
      if (!gl) return null;
      const sh = (t, src) => { const x = gl.createShader(t); gl.shaderSource(x, src); gl.compileShader(x); if (!gl.getShaderParameter(x, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(x)); return x; };
      const pr = gl.createProgram();
      gl.attachShader(pr, sh(gl.VERTEX_SHADER, "attribute vec2 p;varying vec2 v;void main(){v=vec2(p.x*.5+.5,.5-p.y*.5);gl_Position=vec4(p,0.,1.);}"));
      gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, `precision highp float;
        varying vec2 v; uniform sampler2D C, D, M; uniform vec2 off, hc, px; uniform vec3 L; uniform float bt, d0, asp;
        float dep(vec2 s) { return texture2D(D, s).r; }
        void main() {
          /* find the point of the photograph that lands here: a few rounds of p + off*(d - d0), swollen by the beat */
          vec2 s = v;
          for (int i = 0; i < 7; i++) { float d = dep(s); s = hc + (v - vec2(off.x, off.y * asp) * (d - d0) - hc) / (1. + bt * d); }
          vec4 c = texture2D(C, s); float a = texture2D(M, s).a;
          /* the surface's slope, read wide so the depth's fine steps don't ripple in the light */
          float dx = 0., dy = 0.;
          for (int k = 1; k <= 3; k++) { float f = float(k);
            dx += dep(s + vec2(px.x * f, 0.)) - dep(s - vec2(px.x * f, 0.)); dy += dep(s + vec2(0., px.y * f)) - dep(s - vec2(0., px.y * f)); }
          vec3 n = normalize(vec3(-dx * 2.2, -dy * 2.2, 1.));
          float lam = dot(n, L), spec = pow(max(dot(n, normalize(L + vec3(0., 0., 1.))), 0.), 18.);
          float on = smoothstep(.36, .5, dep(s));   /* light the heart only, never the photograph's edge round it */
          vec3 col = mix(c.rgb, c.rgb * mix(.93, 1.04, lam * .5 + .5) + spec * .07, on);
          gl_FragColor = vec4(col * a, a);
        }`));
      gl.linkProgram(pr); if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(pr));
      gl.useProgram(pr);
      const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
      const loc = gl.getAttribLocation(pr, "p"); gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
      [[pic, "C"], [dimg, "D"], [mimg, "M"]].forEach(([im, n], i) => {
        const t = gl.createTexture(); gl.activeTexture(gl.TEXTURE0 + i); gl.bindTexture(gl.TEXTURE_2D, t);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
        gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
        gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, im);
        gl.uniform1i(gl.getUniformLocation(pr, n), i);
      });
      const U = n => gl.getUniformLocation(pr, n);
      gl.uniform2f(U("hc"), HC[0] / I.w, HC[1] / I.h); gl.uniform2f(U("px"), 5 / I.w, 5 / I.h); gl.uniform1f(U("asp"), I.w / I.h);
      /* a quarter-size copy of the depth for the label's corners, and the pivot: the panel's own depth */
      const c2 = document.createElement("canvas"); dW = c2.width = Math.round(I.w / 4); dH = c2.height = Math.round(I.h / 4);
      const g2 = c2.getContext("2d", { willReadFrequently: true }); g2.drawImage(dimg, 0, 0, dW, dH); dS = g2.getImageData(0, 0, dW, dH).data;
      /* the pivot: the depth of the heart's middle, so near parts swing one way and far parts the other */
      d0 = dAt(HC[0], HC[1]); gl.uniform1f(U("d0"), d0);
      stage.append(cv); pic.style.visibility = "hidden";
      return { render() {
        gl.viewport(0, 0, I.w, I.h);
        gl.uniform2f(U("off"), turn[0], turn[1]); gl.uniform1f(U("bt"), bt);
        const lx = turn[0] * 2.2, ly = turn[1] * 2.2, ln = Math.hypot(lx, ly, 1);
        gl.uniform3f(U("L"), lx / ln, ly / ln, 1 / ln);
        gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
      } };
    } catch (err) { console.warn("heart depth:", err); return null; }
  }
  /* The heart in the round: a real 3D model of it (I.model, a GLB), drawn by three.js into a canvas the
     size of the photograph and laid exactly over it, so the camera's zoom moves both alike. The model is
     fitted to the photograph's heart (its outline measured once and matched), the photograph carries
     the pull-back, then fades into the model, which turns to face the pointer and shows its sides. */
  let M3 = null, modelK = 0, yaw = 0, pitch = 0;
  function initModel() {
    const need = src => window.T3 ? Promise.resolve() : new Promise((res, rej) => {
      const s = document.createElement("script"); s.src = src; s.onload = res; s.onerror = rej; document.head.append(s); });
    return need(I.lib || "t3.js").then(() => new Promise((res, rej) => new T3.GLTFLoader().load(I.model, res, undefined, rej))).then(gltf => {
      const T = T3.THREE, cv = document.createElement("canvas");
      cv.style.cssText = "position:absolute;left:0;top:0;width:100%;height:100%;display:block;opacity:0;";
      const r = new T.WebGLRenderer({ canvas: cv, antialias: true, alpha: true, premultipliedAlpha: true });
      r.outputColorSpace = T.SRGBColorSpace; r.toneMapping = T.NeutralToneMapping; r.toneMappingExposure = 1;
      const sc = new T.Scene(), pm = new T.PMREMGenerator(r);
      sc.environment = pm.fromScene(new T3.RoomEnvironment(), .04).texture; sc.environmentIntensity = .55;
      const key = new T.DirectionalLight(0xfffaf4, 2.6), rim = new T.DirectionalLight(0xdcd8ff, 1.1);
      key.position.set(-3, 4, 6); rim.position.set(4, 1, -5); sc.add(key, rim);
      const fov = 16, cam3 = new T.PerspectiveCamera(fov, I.w / I.h, .1, 100); cam3.position.set(0, 0, 12);
      const m = gltf.scene, bb = new T.Box3().setFromObject(m), sz = bb.getSize(new T.Vector3());
      m.position.sub(bb.getCenter(new T.Vector3()));
      const piv = new T.Group(); piv.add(m); sc.add(piv);
      const B = I.box, px = 2 * 12 * Math.tan(fov / 2 * Math.PI / 180) / I.h;   /* world units per image px at the model's middle */
      let s = (B[3] - B[1]) * px / sz.y, ox = ((B[0] + B[2]) / 2 - I.w / 2) * px, oy = -((B[1] + B[3]) / 2 - I.h / 2) * px;
      const place = () => { piv.scale.setScalar(s); piv.position.set(ox, oy, 0); piv.updateMatrixWorld(true); };
      /* measure the model's outline as drawn and match it to the photograph's heart (I.box): twice, as
         perspective makes the first guess a little off */
      const fw = 418, fh = Math.round(fw * I.h / I.w), buf = new Uint8Array(fw * fh * 4), gl = r.getContext();
      r.setSize(fw, fh, false);
      for (let k = 0; k < 2; k++) {
        place(); r.render(sc, cam3); gl.readPixels(0, 0, fw, fh, gl.RGBA, gl.UNSIGNED_BYTE, buf);
        let x0 = fw, x1 = 0, y0 = fh, y1 = 0;
        for (let y = 0; y < fh; y++) for (let x = 0; x < fw; x++) if (buf[(y * fw + x) * 4 + 3] > 40) { if (x < x0) x0 = x; if (x > x1) x1 = x; const yy = fh - 1 - y; if (yy < y0) y0 = yy; if (yy > y1) y1 = yy; }
        if (x1 <= x0) break;
        const q = I.w / fw, bx = [x0 * q, y0 * q, (x1 + 1) * q, (y1 + 1) * q];
        const f = ((B[3] - B[1]) / (bx[3] - bx[1]) + (B[2] - B[0]) / (bx[2] - bx[0])) / 2;
        const cx = (bx[0] + bx[2]) / 2, cy = (bx[1] + bx[3]) / 2;
        s *= f;
        ox = f * ox + (((B[0] + B[2]) / 2 - I.w / 2) - f * (cx - I.w / 2)) * px;
        oy = f * oy + ((I.h / 2 - (B[1] + B[3]) / 2) - f * (I.h / 2 - cy)) * px;
      }
      place();
      /* the label's corners on the model: rays through the panel onto its surface give a plane, and the
         corners are pinned to that plane in the model's own space, so they turn with it */
      const ray = new T.Raycaster(), ndc = (x, y) => new T.Vector2(x / I.w * 2 - 1, 1 - y / I.h * 2);
      const hit = p => { ray.setFromCamera(ndc(p[0], p[1]), cam3); const h = ray.intersectObject(piv, true)[0]; return h && h.point; };
      const inner = Q.map(p => [C[0] + (p[0] - C[0]) * .6, C[1] + (p[1] - C[1]) * .6]).map(hit);
      if (inner.some(h => !h)) throw new Error("panel not found on the model");
      const n = new T.Vector3().subVectors(inner[2], inner[0]).cross(new T.Vector3().subVectors(inner[3], inner[1])).normalize();
      const ctr = inner.reduce((a, v) => a.add(v), new T.Vector3()).multiplyScalar(.25), plane = new T.Plane().setFromNormalAndCoplanarPoint(n, ctr);
      const Q3 = Q.map(p => { ray.setFromCamera(ndc(p[0], p[1]), cam3); const v = new T.Vector3(); return piv.worldToLocal(ray.ray.intersectPlane(plane, v) ? v.clone() : ctr.clone()); });
      cv.addEventListener("webglcontextlost", e => { e.preventDefault(); M3 = null; modelK = 0; pic.style.opacity = "1"; });
      stage.append(cv);
      let res = 0;
      const v = new T.Vector3(), base = s;
      return {
        cv,
        /* the canvas is drawn at the size it shows on screen, never the photograph's full size */
        size(z) { const want = Math.min(2400, Math.round(I.w * z * Math.min(2, devicePixelRatio || 1))); if (Math.abs(want - res) > 24) { res = want; r.setSize(want, Math.round(want * I.h / I.w), false); } },
        render(yw, pt, bt) {
          piv.rotation.set(pt, yw, 0, "YXZ"); piv.scale.setScalar(base * (1 + bt)); piv.updateMatrixWorld(true);
          key.position.set(-3 + yw * 4, 4 - pt * 4, 6); r.render(sc, cam3);
        },
        /* where label corner i is on the photograph's page (image px) as the model now stands */
        corner(i) { v.copy(Q3[i]).applyMatrix4(piv.matrixWorld).project(cam3); return [(v.x + 1) / 2 * I.w, (1 - v.y) / 2 * I.h]; },
        stop() { r.dispose(); r.forceContextLoss && r.forceContextLoss(); }
      };
    });
  }
  /* the heart beating: a looping film over the still, which shows until the film is running */
  let mov = null;
  if (I.video) {
    mov = document.createElement("video");
    mov.muted = true; mov.loop = true; mov.playsInline = true; mov.preload = "auto"; mov.setAttribute("muted", ""); mov.setAttribute("playsinline", "");
    mov.src = I.video;
    /* only the heart itself shows from the film: browsers decode a video's colours a shade differently
       from a photograph's, so its background would read as a box; a soft cut-out keeps the still's */
    mov.style.cssText = cut + "display:block;width:100%;height:100%;position:absolute;inset:0;object-fit:fill;opacity:0;transition:opacity .6s;";
    mov.addEventListener("playing", () => { mov.style.opacity = "1"; }, { once: true });
    stage.append(mov);
  }
  wash.style.cssText = "position:absolute;inset:0;background:var(--bg,#fff);pointer-events:none;";
  /* a soft shadow on the floor beneath the heart: it slides the other way as the heart turns, which
     sets the heart in space rather than on the page */
  const shadow = document.createElement("div");
  shadow.style.cssText = "position:absolute;left:0;top:0;width:100px;height:20px;border-radius:50%;pointer-events:none;opacity:0;" +
    "background:radial-gradient(closest-side,rgba(62,58,96,.34),rgba(62,58,96,.16) 55%,rgba(62,58,96,0));will-change:transform;";
  const word = o.word || box.parentNode;
  host.insertBefore(shadow, word); host.insertBefore(stage, word); host.insertBefore(wash, word);
  host.style.background = I.bg;
  word.style.mixBlendMode = "multiply";   /* the ink prints into the panel's own shading */

  /* the camera: image px -> screen px is s = z * p + t */
  function fit() {
    /* framed on the heart itself (I.box, image px), not the photograph round it: on a wide screen it
       stands half the screen tall, on a phone a little over half its width */
    const B = I.box || [0, 0, I.w, I.h], hw = B[2] - B[0], hh = B[3] - B[1], tall = H() > W();
    const z = tall ? Math.min(W() * .48 / hw, H() * .4 / hh) : Math.min(W() * .4 / hw, H() * .4 / hh);
    return { z, t: [W() / 2 - z * (B[0] + B[2]) / 2, H() / 2 - z * (B[1] + B[3]) / 2 - (tall ? H() * .02 : 0)] };
  }
  const B0 = [b.left + bw / 2, b.top + bh / 2], z0 = bw / qw;
  let cam = { z: z0, t: [B0[0] - z0 * C[0], B0[1] - z0 * C[1]] }, quadK = 0, rx = 0, ry = 0;
  /* image px -> screen px: the camera, then the heart turned a few degrees about its own centre and
     seen in perspective (it leans toward the pointer) */
  function proj(px, py) {
    const x = cam.z * px + cam.t[0], y = cam.z * py + cam.t[1];
    if (!rx && !ry) return [x, y];
    const cx = cam.z * I.w / 2 + cam.t[0], cy = cam.z * I.h / 2 + cam.t[1], f = I.box ? 2.6 * Math.max(I.box[2] - I.box[0], I.box[3] - I.box[1]) * cam.z : 1.6 * Math.max(W(), H());   /* a close lens on the heart, so a turn foreshortens it */
    let X = x - cx, Y = y - cy, Z = X * Math.sin(ry); X *= Math.cos(ry);
    const Z2 = Z * Math.cos(rx) + Y * Math.sin(rx); Y = Y * Math.cos(rx) - Z * Math.sin(rx);
    const k = f / (f + Z2);
    return [cx + X * k, cy + Y * k];
  }
  function draw(extra) {
    const S = sq2q([proj(0, 0), proj(I.w, 0), proj(I.w, I.h), proj(0, I.h)]);
    stage.style.transform = `matrix3d(${S[0] / I.w},${S[3] / I.w},0,${S[6] / I.w},${S[1] / I.h},${S[4] / I.h},0,${S[7] / I.h},0,0,1,0,${S[2]},${S[5]},0,1)`;
    if (G3) G3.render();
    if (M3 && modelK > 0) { M3.size(cam.z); M3.render(yaw, pitch, 0); }
    if (I.box) {
      const B = I.box, hwS = (B[2] - B[0]) * cam.z, hhS = (B[3] - B[1]) * cam.z, f = proj(HC[0], B[3]);
      const w = hwS * (.62 + bt * 2), h = w * .13;
      shadow.style.width = w + "px"; shadow.style.height = h + "px";
      shadow.style.transform = `translate(${f[0] - w / 2 - turn[0] * hwS * 1.1}px,${f[1] + hhS * .07 - h / 2}px)`;
      shadow.style.opacity = String(1 - (+wash.style.opacity || 0));
    }
    const q = R.map((r, i) => {
      let a = lift(...lerp2(r, Q[i], quadK));
      if (M3 && modelK > 0) { const c = M3.corner(i); a = [a[0] + (c[0] - Q[i][0]) * modelK, a[1] + (c[1] - Q[i][1]) * modelK]; }
      const p = proj(...a); return [p[0] - b.left, p[1] - b.top]; });
    const m = sq2q(q);   /* unit square -> quad; the box is bw x bh, so scale its coordinates first */
    box.style.transformOrigin = "0 0";
    box.style.transform = `matrix3d(${m[0] / bw},${m[3] / bw},0,${m[6] / bw},${m[1] / bh},${m[4] / bh},0,${m[7] / bh},0,0,1,0,${m[2]},${m[5]},0,1)`;
  }

  let raf = 0, live = true, ready = false, mx = 0, my = 0, pmx = 0, pmy = 0, mFail = false;
  let moved = 0;
  const move = e => { if (e.pointerType === "touch") return; mx = e.clientX / W() - .5; my = e.clientY / H() - .5; moved = performance.now(); };
  /* lub-dub: two quick swells a beat apart, once a second or so */
  const beat = t => { const ph = (t % 1150) / 1150; return Math.exp(-(((ph - .08) / .035) ** 2)) + .55 * Math.exp(-(((ph - .27) / .045) ** 2)); };

  function start() {
    const go = () => {
      const D = o.duration || 2600, t0 = performance.now(), end = fit();
      const from = { z: cam.z, t: cam.t.slice() };
      addEventListener("pointermove", move);
      (function frame(now) {
        if (!live) return;
        const p = Math.min(1, (now - t0) / D), e = inOut3(p);
        const tgt = ready ? fit() : end;
        const z = from.z * Math.pow(tgt.z / from.z, e);
        /* the words' centre travels from where they were to where the panel puts them */
        const sc = lerp2(B0, [tgt.z * C[0] + tgt.t[0], tgt.z * C[1] + tgt.t[1]], e);
        if (ready) {
          /* waiting: the heart beats (the film, or a code pulse without one) and turns a few degrees to
             face the pointer, the side nearer it swinging away as a head turns to look */
          /* no pointer (a phone), or it has rested a while: the heart sways slowly on its own */
          const idle = !moved || now - moved > 3500, tx = idle ? .34 * Math.sin(now / 2300) : mx, ty = idle ? .2 * Math.sin(now / 3300 + 1) : my;
          pmx += (tx - pmx) * (idle ? .03 : .06); pmy += (ty - pmy) * (idle ? .03 : .06);
          if (M3) {
            /* the model fades in over the photograph (still facing straight on), the photograph goes, then it turns */
            if (modelK < 1) { modelK = Math.min(1, modelK + 1 / 42); M3.cv.style.opacity = String(sstep(0, .55, modelK)); pic.style.opacity = String(1 - sstep(.55, .8, modelK)); }
            const k3 = sstep(.75, 1, modelK);
            yaw = pmx * 1.3 * k3; pitch = pmy * .62 * k3; turn = [yaw * .05, 0]; rx = ry = 0;
          }
          else if (G3) { turn = [pmx * .085, pmy * .065]; ry = pmx * .2; rx = pmy * .14; bt = .02 * beat(now); }
          else if (!I.model || mFail) { ry = pmx * .3; rx = pmy * .22; }   /* no model: a flat tilt, at most about 8 and 6 degrees */
          const k = 1 + (G3 || (mov && !mov.paused) ? 0 : .014 * beat(now)), cx = W() / 2, cy = H() / 2;
          cam.z = tgt.z * k;   /* it stays where it is: it only turns */
          cam.t = [cx + (tgt.t[0] - cx) * k, cy + (tgt.t[1] - cy) * k];
        } else {
          cam.z = z; cam.t = [sc[0] - z * C[0], sc[1] - z * C[1]];
        }
        quadK = sstep(.04, .5, e);
        morph(sstep(.18, .8, e));
        wash.style.opacity = String(1 - sstep(.06, .5, p));
        draw();
        if (mov && mov.paused && p > .2 && !mov.dataset.tried) { mov.dataset.tried = 1; const pr = mov.play(); pr && pr.catch(() => {}); }
        if (p >= 1 && !ready) { ready = true; host.style.cursor = "pointer"; o.onReady && o.onReady(); }
        raf = requestAnimationFrame(frame);
      })(t0);
    };
    const loaded = im => !im || (im.complete && im.naturalWidth) ? Promise.resolve() : new Promise((res, rej) => { im.addEventListener("load", res, { once: true }); im.addEventListener("error", rej, { once: true }); });
    if (I.model) initModel().then(m => { if (live) M3 = m; else m.stop(); }, err => { mFail = true; console.warn("heart model:", err); });
    loaded(pic).then(() => Promise.all([loaded(dimg), loaded(mimg)]).then(() => { if (dimg) G3 = initGL(); }, () => {}))
      .then(go, () => { o.onFail && o.onFail(); });
  }

  /* back into the film: the box between the words grows until it fills the film's frame */
  function exit(f, done) {
    cancelAnimationFrame(raf); removeEventListener("pointermove", move); host.style.cursor = "";
    const fm = film(), g0 = apply(sq2q(R), fm.c[0] / bw, fm.c[1] / bh), gwi = fm.w / bw * qw;
    const zE = f.width / gwi, fc = [f.left + f.width / 2, f.top + f.height / 2];
    const r0 = [rx, ry], t0r = turn.slice(), y0 = yaw, p0 = pitch, mk0 = modelK, from = { z: cam.z, t: cam.t.slice() }, k0 = quadK, s0 = [from.z * g0[0] + from.t[0], from.z * g0[1] + from.t[1]];
    const D = 1400, t0 = performance.now();
    (function frame(now) {
      const p = Math.min(1, (now - t0) / D), e = inOut3(p);
      const z = from.z * Math.pow(zE / from.z, e), sc = lerp2(s0, fc, e);
      cam.z = z; cam.t = [sc[0] - z * g0[0], sc[1] - z * g0[1]];
      quadK = k0 * (1 - sstep(0, .55, e)); rx = r0[0] * (1 - sstep(0, .4, e)); ry = r0[1] * (1 - sstep(0, .4, e));
      turn = [t0r[0] * (1 - sstep(0, .4, e)), t0r[1] * (1 - sstep(0, .4, e))]; bt = 0;
      if (M3) {   /* the model turns back to face us, the photograph returns beneath it, and the model goes */
        yaw = y0 * (1 - sstep(0, .25, e)); pitch = p0 * (1 - sstep(0, .25, e));
        pic.style.opacity = String(Math.max(1 - mk0, sstep(.2, .28, e)));
        modelK = mk0 * (1 - sstep(.3, .42, e)); M3.cv.style.opacity = String(Math.min(+M3.cv.style.opacity, modelK));
      }
      wash.style.opacity = String(sstep(.25, .8, p));
      draw();
      if (p < 1) { raf = requestAnimationFrame(frame); return; }
      live = false; done && done();
    })(t0);
  }

  return { start, exit, stop() { live = false; if (M3) { M3.stop(); M3 = null; } cancelAnimationFrame(raf); removeEventListener("pointermove", move); } };
};
