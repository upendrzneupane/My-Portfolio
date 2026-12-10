/**
 * Hero 3D scene: the Himalaya at dawn with strings of prayer flags.
 * - Low-poly mountains, generated from noise, lit by alpenglow
 * - A wireframe layer that sweeps in on load and shows under the cursor ("x-ray lens")
 * - Prayer flags that flutter, and catch a gust when the cursor moves fast
 * - Drifting snow, a few stars, and a camera that flies forward as you scroll
 * Uses three.js r149 (assets/vendor/three/three.min.js).
 */
(function () {
  "use strict";

  const canvas = document.getElementById("hero-canvas");
  const hero = document.getElementById("hero");
  const UN = (window.UN = window.UN || {});
  const THREE = window.THREE;

  function fail() {
    document.documentElement.classList.add("no-webgl");
    UN.webgl = false;
  }
  if (!canvas || !hero || !THREE) return fail();

  let renderer;
  try {
    renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
  } catch (err) {
    return fail();
  }
  UN.webgl = true;

  const reduce = !!UN.reduceMotion;
  const small = Math.min(innerWidth, innerHeight) < 700;
  const DPR = Math.min(window.devicePixelRatio || 1, small ? 1.5 : 1.75);
  renderer.setPixelRatio(DPR);
  renderer.setClearColor(0x0c1027, 1);

  const scene = new THREE.Scene();
  scene.fog = new THREE.Fog(0x2a2258, 80, 330);

  const camera = new THREE.PerspectiveCamera(50, 1, 0.1, 900);
  const camBase = new THREE.Vector3(0, 7.5, 28);
  const lookBase = new THREE.Vector3(0, 11, -60);
  camera.position.copy(camBase);

  /* ---------------- Noise ---------------- */
  const noise2D = makeNoise(11);
  const smooth = (a, b, x) => {
    const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
    return t * t * (3 - 2 * t);
  };

  /* ---------------- Sky ---------------- */
  const sunDir = new THREE.Vector3(0.42, 0.13, -1).normalize();
  const sky = new THREE.Mesh(
    new THREE.SphereGeometry(600, 48, 24),
    new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { uSun: { value: sunDir } },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        uniform vec3 uSun;
        varying vec3 vDir;
        void main() {
          vec3 dir = normalize(vDir);
          float y = dir.y;
          vec3 night  = vec3(0.039, 0.051, 0.141);
          vec3 indigo = vec3(0.090, 0.102, 0.290);
          vec3 plum   = vec3(0.357, 0.165, 0.431);
          vec3 rhodo  = vec3(0.910, 0.220, 0.353);
          vec3 mari   = vec3(1.000, 0.698, 0.220);
          vec3 col = mix(mari, rhodo, smoothstep(0.02, 0.16, y));
          col = mix(col, plum, smoothstep(0.12, 0.30, y));
          col = mix(col, indigo, smoothstep(0.26, 0.52, y));
          col = mix(col, night, smoothstep(0.50, 0.95, y));
          col = mix(col, vec3(0.165, 0.133, 0.345), smoothstep(0.02, -0.12, y));
          float s = max(dot(dir, uSun), 0.0);
          col += mari * pow(s, 900.0) * 1.4;
          col += mari * pow(s, 40.0) * 0.45;
          col += rhodo * pow(s, 6.0) * 0.18;
          gl_FragColor = vec4(col, 1.0);
        }`,
    })
  );
  sky.renderOrder = -10;
  scene.add(sky);

  // Stars, fading toward the glowing horizon
  {
    const N = small ? 260 : 520;
    const pos = new Float32Array(N * 3);
    const rnd = new Float32Array(N);
    for (let i = 0; i < N; i++) {
      const u = Math.random() * Math.PI * 2;
      const y = 0.22 + Math.pow(Math.random(), 0.8) * 0.78;
      const r = Math.sqrt(1 - y * y);
      pos.set([Math.cos(u) * r * 560, y * 560, Math.sin(u) * r * 560], i * 3);
      rnd[i] = Math.random();
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("aRand", new THREE.BufferAttribute(rnd, 1));
    const m = new THREE.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      fog: false,
      uniforms: { uTime: { value: 0 }, uPx: { value: DPR } },
      vertexShader: `
        attribute float aRand;
        uniform float uTime; uniform float uPx;
        varying float vA;
        void main() {
          vec3 d = normalize(position);
          vA = smoothstep(0.22, 0.6, d.y) * (0.45 + 0.55 * sin(uTime * (0.6 + aRand) + aRand * 40.0) * 0.5 + 0.25);
          gl_PointSize = (1.0 + aRand * 1.6) * uPx;
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }`,
      fragmentShader: `
        varying float vA;
        void main() {
          float d = length(gl_PointCoord - 0.5);
          gl_FragColor = vec4(0.93, 0.95, 0.97, vA * smoothstep(0.5, 0.1, d));
        }`,
    });
    var stars = new THREE.Points(g, m);
    stars.renderOrder = -9;
    scene.add(stars);
  }

  /* ---------------- Mountains ---------------- */
  const T = { w: 340, d: 260, segW: small ? 110 : 190, segD: small ? 85 : 150 };
  const tGeo = new THREE.PlaneGeometry(T.w, T.d, T.segW, T.segD);
  tGeo.rotateX(-Math.PI / 2);
  tGeo.translate(0, 0, -T.d / 2 + 40); // z from +40 (near) to -220 (far)

  function heightAt(x, z) {
    const far = smooth(15, -140, z); // 0 near → 1 far
    // ridged fractal noise gives sharp crests on broad massifs
    let f = 0.0068;
    let amp = 1;
    let sum = 0;
    let norm = 0;
    let prev = 1;
    for (let o = 0; o < 6; o++) {
      let n = 1 - Math.abs(noise2D(x * f + 13.7, z * f - 5.3));
      n *= n;
      sum += n * amp * prev;
      norm += amp;
      prev = Math.min(1, n * 1.3);
      f *= 2.1;
      amp *= 0.46;
    }
    const r = sum / norm;
    let h = Math.pow(r, 1.6) * (5 + 62 * Math.pow(far, 1.5));
    // a soft valley in the foreground keeps the text readable
    const vw = 20 + 80 * far;
    h *= 1 - 0.6 * Math.exp(-(x * x) / (2 * vw * vw)) * (1 - far);
    // rolling foothills
    h += (noise2D(x * 0.03 + 3.1, z * 0.03) * 0.5 + 0.5) * 3 * (1 - far * 0.6);
    // drop away right in front of the camera
    h -= smooth(10, 40, z) * 6;
    return h;
  }

  const tPos = tGeo.attributes.position;
  let maxH = 1;
  for (let i = 0; i < tPos.count; i++) {
    const h = heightAt(tPos.getX(i), tPos.getZ(i));
    tPos.setY(i, h);
    if (h > maxH) maxH = h;
  }
  tGeo.computeVertexNormals();

  // Solid, flat-shaded faces with per-face colour (snow above the snowline)
  const sGeo = tGeo.toNonIndexed();
  sGeo.computeVertexNormals();
  {
    const sp = sGeo.attributes.position;
    const sn = sGeo.attributes.normal;
    const colors = new Float32Array(sp.count * 3);
    const cLow = new THREE.Color("#141a45");
    const cMid = new THREE.Color("#2a3070");
    const cHigh = new THREE.Color("#5b5fa8");
    const cSnow = new THREE.Color("#eef1f8");
    const c = new THREE.Color();
    for (let i = 0; i < sp.count; i += 3) {
      const y = (sp.getY(i) + sp.getY(i + 1) + sp.getY(i + 2)) / 3;
      const xc = (sp.getX(i) + sp.getX(i + 1) + sp.getX(i + 2)) / 3;
      const zc = (sp.getZ(i) + sp.getZ(i + 1) + sp.getZ(i + 2)) / 3;
      const ny = sn.getY(i);
      const t = y / maxH;
      const snowline = 0.27 + noise2D(xc * 0.08, zc * 0.08) * 0.05;
      if (t > snowline && ny > 0.3) c.copy(cSnow);
      else if (t > 0.16) c.copy(cMid).lerp(cHigh, smooth(0.16, snowline, t));
      else c.copy(cLow).lerp(cMid, t / 0.16);
      c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.03);
      for (let k = 0; k < 3; k++) colors.set([c.r, c.g, c.b], (i + k) * 3);
    }
    sGeo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  }

  const terrain = new THREE.Group();
  scene.add(terrain);

  const solid = new THREE.Mesh(
    sGeo,
    new THREE.MeshStandardMaterial({
      vertexColors: true,
      flatShading: true,
      roughness: 0.95,
      metalness: 0,
      polygonOffset: true,
      polygonOffsetFactor: 1,
      polygonOffsetUnits: 1,
    })
  );
  terrain.add(solid);

  // Wireframe: sweeps in on load, then only shows inside the cursor lens
  const wireUniforms = {
    uColor: { value: new THREE.Color("#ffb238") },
    uScan: { value: 80 },
    uMouse: { value: new THREE.Vector2(-9999, -9999) },
    uRadius: { value: 0 },
    uBase: { value: 0.035 },
  };
  const wire = new THREE.Mesh(
    tGeo,
    new THREE.ShaderMaterial({
      wireframe: true,
      transparent: true,
      depthWrite: false,
      uniforms: wireUniforms,
      vertexShader: `
        varying float vZ;
        varying float vDepth;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vZ = wp.z;
          vec4 mv = viewMatrix * wp;
          vDepth = -mv.z;
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform vec3 uColor;
        uniform float uScan;
        uniform vec2 uMouse;
        uniform float uRadius;
        uniform float uBase;
        varying float vZ;
        varying float vDepth;
        void main() {
          float d = vZ - uScan;
          float band = exp(-d * d / 60.0);
          float lens = uRadius > 1.0 ? 1.0 - smoothstep(uRadius * 0.25, uRadius, distance(gl_FragCoord.xy, uMouse)) : 0.0;
          float a = uBase + band * 0.85 + lens * 0.8;
          a *= 1.0 - smoothstep(110.0, 260.0, vDepth);
          gl_FragColor = vec4(uColor, a);
        }`,
    })
  );
  terrain.add(wire);

  /* ---------------- Light ---------------- */
  scene.add(new THREE.HemisphereLight(0x9a9ff0, 0x0c1027, 0.8));
  const sunLight = new THREE.DirectionalLight(0xffb860, 2.0);
  sunLight.position.set(110, 34, -70);
  scene.add(sunLight);
  const rimLight = new THREE.DirectionalLight(0xe8385a, 0.6);
  rimLight.position.set(-90, 26, 10);
  scene.add(rimLight);

  /* ---------------- Prayer flags ---------------- */
  const FLAG_COLORS = ["#2F6FDB", "#F1EFE8", "#D7263D", "#2E9E5B", "#F4C430"].map((h) => new THREE.Color(h));
  const flagUniforms = { uTime: { value: 0 }, uGust: { value: 0 }, uH: { value: 1.5 } };
  const strings = [
    { a: new THREE.Vector3(-34, 19.5, 3), b: new THREE.Vector3(30, 15.2, 6), sag: 3.0, count: 34 },
    { a: new THREE.Vector3(-8, 15.8, -18), b: new THREE.Vector3(48, 21.5, -14), sag: 2.6, count: 28 },
  ];
  const catenary = (a, b, sag, t) => {
    const p = a.clone().lerp(b, t);
    p.y -= sag * 4 * t * (1 - t);
    return p;
  };

  {
    const SW = 5;
    const SH = 6;
    const positions = [];
    const colors = [];
    const hang = [];
    const uAttr = [];
    const phase = [];
    const indices = [];
    let base = 0;
    let flagIndex = 0;

    strings.forEach((s, si) => {
      for (let j = 0; j < s.count; j++) {
        const t0 = (j + 0.12) / s.count;
        const t1 = (j + 0.88) / s.count;
        const topL = catenary(s.a, s.b, s.sag, t0);
        const topR = catenary(s.a, s.b, s.sag, t1);
        const col = FLAG_COLORS[flagIndex % 5];
        const ph = flagIndex * 0.61 + si * 2.3 + Math.random() * 0.4;
        for (let v = 0; v <= SH; v++) {
          for (let u = 0; u <= SW; u++) {
            const fu = u / SW;
            const fv = v / SH;
            const top = topL.clone().lerp(topR, fu);
            positions.push(top.x, top.y - fv * flagUniforms.uH.value, top.z);
            const shade = 1 - fv * 0.18;
            colors.push(col.r * shade, col.g * shade, col.b * shade);
            hang.push(fv);
            uAttr.push(fu);
            phase.push(ph);
          }
        }
        for (let v = 0; v < SH; v++) {
          for (let u = 0; u < SW; u++) {
            const a = base + v * (SW + 1) + u;
            const b = a + 1;
            const c = a + (SW + 1);
            const d = c + 1;
            indices.push(a, c, b, b, c, d);
          }
        }
        base += (SW + 1) * (SH + 1);
        flagIndex++;
      }

      // the rope
      const pts = [];
      for (let i = 0; i <= 80; i++) pts.push(catenary(s.a, s.b, s.sag, i / 80));
      const rope = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0xd9d0c0, transparent: true, opacity: 0.55 })
      );
      scene.add(rope);
    });

    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(positions, 3));
    g.setAttribute("color", new THREE.Float32BufferAttribute(colors, 3));
    g.setAttribute("aHang", new THREE.Float32BufferAttribute(hang, 1));
    g.setAttribute("aU", new THREE.Float32BufferAttribute(uAttr, 1));
    g.setAttribute("aPhase", new THREE.Float32BufferAttribute(phase, 1));
    g.setIndex(indices);
    g.computeBoundingSphere();
    g.boundingSphere.radius += 6;

    const fm = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, flatShading: true, roughness: 0.85 });
    fm.onBeforeCompile = (shader) => {
      shader.uniforms.uTime = flagUniforms.uTime;
      shader.uniforms.uGust = flagUniforms.uGust;
      shader.uniforms.uH = flagUniforms.uH;
      shader.vertexShader = shader.vertexShader
        .replace(
          "#include <common>",
          `#include <common>
          attribute float aHang;
          attribute float aU;
          attribute float aPhase;
          uniform float uTime;
          uniform float uGust;
          uniform float uH;`
        )
        .replace(
          "#include <begin_vertex>",
          `#include <begin_vertex>
          float d = aHang * uH;
          float t = uTime + aPhase;
          float ang = 0.45 + 0.22 * sin(t * 0.8) + 0.12 * sin(t * 1.9 + aPhase * 2.0) + uGust;
          ang += (0.14 + uGust * 0.3) * sin(t * 4.4 - aU * 3.4 + aHang * 3.0) * aHang;
          transformed.y += d * (1.0 - cos(ang));
          transformed.z += d * sin(ang);
          transformed.x += (0.10 + uGust * 0.2) * sin(t * 3.1 + aHang * 4.0 + aU * 2.0) * aHang;`
        );
      shader.fragmentShader = shader.fragmentShader.replace(
        "#include <emissivemap_fragment>",
        `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * 0.28;`
      );
    };
    const flags = new THREE.Mesh(g, fm);
    flags.frustumCulled = false;
    scene.add(flags);
  }

  /* ---------------- Snow ---------------- */
  const SN = small ? 320 : 650;
  const snowPos = new Float32Array(SN * 3);
  const snowVel = new Float32Array(SN);
  const BOX = { x: 60, yMin: -2, yMax: 34, zMin: -60, zMax: 26 };
  for (let i = 0; i < SN; i++) {
    snowPos[i * 3] = (Math.random() * 2 - 1) * BOX.x;
    snowPos[i * 3 + 1] = BOX.yMin + Math.random() * (BOX.yMax - BOX.yMin);
    snowPos[i * 3 + 2] = BOX.zMin + Math.random() * (BOX.zMax - BOX.zMin);
    snowVel[i] = 0.5 + Math.random() * 1.2;
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute("position", new THREE.BufferAttribute(snowPos, 3));
  const dotTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const x = c.getContext("2d");
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, "rgba(255,255,255,1)");
    gr.addColorStop(0.4, "rgba(255,255,255,0.55)");
    gr.addColorStop(1, "rgba(255,255,255,0)");
    x.fillStyle = gr;
    x.fillRect(0, 0, 64, 64);
    return new THREE.CanvasTexture(c);
  })();
  const snow = new THREE.Points(
    snowGeo,
    new THREE.PointsMaterial({
      size: 0.32,
      map: dotTex,
      color: 0xeef1f8,
      transparent: true,
      opacity: 0.8,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  scene.add(snow);

  /* ---------------- Size ---------------- */
  function resize() {
    const w = hero.clientWidth;
    const h = hero.clientHeight;
    renderer.setSize(w, h, false);
    camera.aspect = w / h;
    camera.fov = camera.aspect < 0.8 ? 66 : camera.aspect < 1.2 ? 58 : 50;
    camera.updateProjectionMatrix();
    if (reduce) render(0);
  }
  window.addEventListener("resize", resize);

  /* ---------------- Intro (mountains rise, wireframe sweeps) ---------------- */
  const intro = { rise: reduce ? 1 : 0.02, scan: reduce ? -999 : 80, dolly: reduce ? 0 : 10, started: reduce };
  function playIntro() {
    if (intro.started) return;
    intro.started = true;
    const t0 = performance.now();
    const easeOut = (t) => 1 - Math.pow(2, -10 * t);
    const step = (now) => {
      const t = (now - t0) / 1000;
      intro.rise = 0.02 + 0.98 * easeOut(Math.min(1, t / 2.6));
      intro.scan = 80 - 330 * Math.min(1, Math.max(0, (t - 0.1) / 3.4));
      intro.dolly = 10 * (1 - easeOut(Math.min(1, t / 3)));
      if (t < 3.6) requestAnimationFrame(step);
      else intro.scan = -999;
    };
    requestAnimationFrame(step);
  }
  if (UN.introStarted) playIntro();
  document.addEventListener("un:intro", playIntro);

  /* ---------------- Loop ---------------- */
  let running = true;
  new IntersectionObserver((en) => (running = en[0].isIntersecting)).observe(hero);

  const P = UN.pointer || { x: innerWidth / 2, y: innerHeight / 2, sx: innerWidth / 2, sy: innerHeight / 2, speed: 0 };
  const look = new THREE.Vector3();
  const mouse = { x: 0, y: 0 };
  let gust = 0;
  let lensR = 0;
  let last = performance.now();
  let time = 0;

  function render(dt) {
    // pointer → parallax
    const nx = (P.sx / innerWidth) * 2 - 1;
    const ny = (P.sy / innerHeight) * 2 - 1;
    mouse.x += (nx - mouse.x) * 0.05;
    mouse.y += (ny - mouse.y) * 0.05;

    // scroll → fly forward over the range
    const hh = hero.offsetHeight || 1;
    const sp = reduce ? 0 : Math.min(1, Math.max(0, (UN.scrollY ? UN.scrollY() : window.scrollY) / hh));

    camera.position.set(
      camBase.x + mouse.x * 2.6,
      camBase.y - mouse.y * 1.2 + sp * 10,
      camBase.z + intro.dolly - sp * 34
    );
    look.set(lookBase.x + mouse.x * 5, lookBase.y - mouse.y * 2 - sp * 8, lookBase.z);
    camera.lookAt(look);
    sky.position.copy(camera.position);
    stars.position.copy(camera.position);

    terrain.scale.y = intro.rise;
    wireUniforms.uScan.value = intro.scan;

    // x-ray lens follows the cursor ring
    const rect = canvas.getBoundingClientRect();
    const targetR = P.lens ? 130 * DPR : 0;
    lensR += (targetR - lensR) * 0.12;
    wireUniforms.uRadius.value = lensR;
    wireUniforms.uMouse.value.set((P.sx - rect.left) * DPR, (rect.height - (P.sy - rect.top)) * DPR);

    // wind: a gust when the cursor moves fast
    const targetGust = Math.min(0.55, (P.speed || 0) / 120);
    P.speed = (P.speed || 0) * 0.85;
    gust += (targetGust - gust) * (targetGust > gust ? 0.08 : 0.02);
    flagUniforms.uGust.value = gust;

    if (!reduce) {
      time += dt;
      flagUniforms.uTime.value = time;
      stars.material.uniforms.uTime.value = time;
      const wind = 1.2 + gust * 10;
      for (let i = 0; i < SN; i++) {
        const k = i * 3;
        snowPos[k + 1] -= snowVel[i] * dt * 1.2;
        snowPos[k] += (wind + Math.sin(time * 0.7 + i) * 0.6) * dt;
        snowPos[k + 2] += Math.cos(time * 0.5 + i * 0.3) * 0.3 * dt;
        if (snowPos[k + 1] < BOX.yMin) snowPos[k + 1] = BOX.yMax;
        if (snowPos[k] > BOX.x) snowPos[k] = -BOX.x;
      }
      snowGeo.attributes.position.needsUpdate = true;
    } else {
      flagUniforms.uTime.value = 1.7;
    }

    renderer.render(scene, camera);
  }

  function frame(now) {
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    if (running && !document.hidden) render(dt);
    requestAnimationFrame(frame);
  }

  canvas.addEventListener("webglcontextlost", (e) => {
    e.preventDefault();
    fail();
  });

  resize();
  if (reduce) {
    render(0);
    if (UN.lenis === null || !UN.lenis) {
      // re-render on pointer for the lens only
      window.addEventListener("pointermove", () => running && render(0), { passive: true });
    }
  } else {
    requestAnimationFrame(frame);
  }

  /* ---------------- Simplex noise (2D), seeded ---------------- */
  function makeNoise(seed) {
    const grad = [[1, 1], [-1, 1], [1, -1], [-1, -1], [1, 0], [-1, 0], [0, 1], [0, -1]];
    const p = new Uint8Array(256);
    for (let i = 0; i < 256; i++) p[i] = i;
    let s = seed;
    const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
    for (let i = 255; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      const t = p[i];
      p[i] = p[j];
      p[j] = t;
    }
    const perm = new Uint8Array(512);
    for (let i = 0; i < 512; i++) perm[i] = p[i & 255];
    const F2 = 0.5 * (Math.sqrt(3) - 1);
    const G2 = (3 - Math.sqrt(3)) / 6;
    return function (xin, yin) {
      let n0 = 0, n1 = 0, n2 = 0;
      const sk = (xin + yin) * F2;
      const i = Math.floor(xin + sk);
      const j = Math.floor(yin + sk);
      const t = (i + j) * G2;
      const x0 = xin - (i - t);
      const y0 = yin - (j - t);
      const i1 = x0 > y0 ? 1 : 0;
      const j1 = x0 > y0 ? 0 : 1;
      const x1 = x0 - i1 + G2;
      const y1 = y0 - j1 + G2;
      const x2 = x0 - 1 + 2 * G2;
      const y2 = y0 - 1 + 2 * G2;
      const ii = i & 255;
      const jj = j & 255;
      const g0 = grad[perm[ii + perm[jj]] & 7];
      const g1 = grad[perm[ii + i1 + perm[jj + j1]] & 7];
      const g2 = grad[perm[ii + 1 + perm[jj + 1]] & 7];
      let t0 = 0.5 - x0 * x0 - y0 * y0;
      if (t0 > 0) { t0 *= t0; n0 = t0 * t0 * (g0[0] * x0 + g0[1] * y0); }
      let t1 = 0.5 - x1 * x1 - y1 * y1;
      if (t1 > 0) { t1 *= t1; n1 = t1 * t1 * (g1[0] * x1 + g1[1] * y1); }
      let t2 = 0.5 - x2 * x2 - y2 * y2;
      if (t2 > 0) { t2 *= t2; n2 = t2 * t2 * (g2[0] * x2 + g2[1] * y2); }
      return 70 * (n0 + n1 + n2);
    };
  }
})();
