/* Hero WebGL scene — an "agent swarm": an orchestrator core, role-based agents on
   orbits, and task packets flowing between them. Pointer steers, click dispatches. */

const root = document.documentElement;
const canvas = document.getElementById("swarm");
const tagsLayer = document.querySelector("[data-agent-tags]");

function announceReady() {
  if (window.__sceneReady) return;
  window.__sceneReady = true;
  window.dispatchEvent(new Event("scene:ready"));
}

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return !!(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

function fallback(err) {
  if (err) console.warn("[scene] falling back to static hero:", err);
  root.classList.add("no-webgl");
  announceReady();
}

if (!canvas || !webglAvailable()) {
  fallback();
} else {
  import("three")
    .then((THREE) => init(THREE))
    .catch(fallback);
}

function init(THREE) {
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isSmall = window.matchMedia("(max-width: 760px)").matches;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.75));
  renderer.setClearColor(0x000000, 0);

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2(0x08080a, 0.03);
  const camera = new THREE.PerspectiveCamera(42, 1, 0.1, 120);
  camera.position.set(0, 0, 16);

  const ACCENT = new THREE.Color("#ff6b3d");
  const WARM = new THREE.Color("#ffb08c");
  const WHITE = new THREE.Color("#ededf0");

  const world = new THREE.Group();
  const swarm = new THREE.Group();
  world.add(swarm);
  scene.add(world);

  /* Soft glow sprite texture */
  const glowTex = (() => {
    const c = document.createElement("canvas");
    c.width = c.height = 128;
    const g = c.getContext("2d");
    const grd = g.createRadialGradient(64, 64, 0, 64, 64, 64);
    grd.addColorStop(0, "rgba(255,255,255,1)");
    grd.addColorStop(0.22, "rgba(255,255,255,0.5)");
    grd.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = grd;
    g.fillRect(0, 0, 128, 128);
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    return t;
  })();

  const glow = (color, opacity, scale) => {
    const s = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color,
        transparent: true,
        opacity,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    s.scale.setScalar(scale);
    return s;
  };

  /* Orchestrator core */
  const core = new THREE.Group();
  const coreWire = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.3, 1)),
    new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.95 })
  );
  const coreShell = new THREE.LineSegments(
    new THREE.EdgesGeometry(new THREE.IcosahedronGeometry(1.9, 0)),
    new THREE.LineBasicMaterial({ color: WARM, transparent: true, opacity: 0.22 })
  );
  const coreSolid = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.62, 0),
    new THREE.MeshBasicMaterial({ color: ACCENT })
  );
  const coreGlow = glow(ACCENT, 0.6, 7.5);
  core.add(coreGlow, coreWire, coreShell, coreSolid);
  swarm.add(core);

  /* Agents on tilted orbits */
  const AGENTS = [
    { name: "Chief of Staff", r: 3.4, tx: 0.35, tz: 0.15, speed: 0.22, phase: 0.2 },
    { name: "Product Owner", r: 4.3, tx: -0.5, tz: 0.35, speed: 0.17, phase: 1.9 },
    { name: "Engineer", r: 5.0, tx: 0.95, tz: -0.25, speed: 0.13, phase: 3.4 },
    { name: "Reviewer · QA", r: 3.9, tx: -1.1, tz: -0.4, speed: 0.2, phase: 4.6 },
    { name: "Analyst", r: 5.7, tx: 0.2, tz: 0.8, speed: 0.1, phase: 5.5 },
    { name: "Architect", r: 4.7, tx: 1.35, tz: 0.55, speed: 0.15, phase: 0.9 },
    { name: "Coach", r: 6.2, tx: -0.25, tz: -0.9, speed: 0.08, phase: 2.7 },
  ];

  const agentGeo = new THREE.OctahedronGeometry(0.2, 0);
  const tmp = new THREE.Vector3();
  const agents = AGENTS.map((def, i) => {
    const euler = new THREE.Euler(def.tx, 0, def.tz);
    // Orbit ring
    const pts = [];
    for (let k = 0; k <= 160; k++) {
      const a = (k / 160) * Math.PI * 2;
      pts.push(new THREE.Vector3(Math.cos(a) * def.r, 0, Math.sin(a) * def.r).applyEuler(euler));
    }
    const ring = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: WHITE, transparent: true, opacity: 0.07 })
    );
    swarm.add(ring);

    const color = i % 2 ? WARM : WHITE;
    const group = new THREE.Group();
    const mesh = new THREE.Mesh(agentGeo, new THREE.MeshBasicMaterial({ color }));
    const halo = glow(color, 0.45, 1.5);
    group.add(halo, mesh);
    swarm.add(group);

    let tag = null;
    if (tagsLayer) {
      tag = document.createElement("div");
      tag.className = "agent-tag";
      tag.innerHTML = `<i></i>${def.name}`;
      tagsLayer.appendChild(tag);
    }
    return { def, euler, group, mesh, halo, tag, pulse: 0, busyUntil: 0, pos: new THREE.Vector3() };
  });

  let coreTag = null;
  if (tagsLayer) {
    coreTag = document.createElement("div");
    coreTag.className = "agent-tag is-busy";
    coreTag.innerHTML = "<i></i>Orchestrator";
    tagsLayer.appendChild(coreTag);
  }

  /* Links core → agents */
  const linkGeo = new THREE.BufferGeometry();
  const linkPos = new Float32Array(agents.length * 6);
  linkGeo.setAttribute("position", new THREE.BufferAttribute(linkPos, 3));
  const links = new THREE.LineSegments(
    linkGeo,
    new THREE.LineBasicMaterial({ color: ACCENT, transparent: true, opacity: 0.22 })
  );
  swarm.add(links);

  /* Task packets */
  const MAX_PACKETS = 70;
  const packetPos = new Float32Array(MAX_PACKETS * 3);
  const packetGeo = new THREE.BufferGeometry();
  packetGeo.setAttribute("position", new THREE.BufferAttribute(packetPos, 3));
  const packetMat = new THREE.PointsMaterial({
    size: 0.32,
    map: glowTex,
    color: ACCENT,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    sizeAttenuation: true,
  });
  const packetPoints = new THREE.Points(packetGeo, packetMat);
  swarm.add(packetPoints);
  const packets = [];

  const spawnPacket = (from, to, speed = 0.5 + Math.random() * 0.5) => {
    if (packets.length >= MAX_PACKETS) return;
    packets.push({ from, to, t: 0, speed });
  };

  /* Ambient particle field */
  const STAR_COUNT = isSmall ? 700 : 1600;
  const starPos = new Float32Array(STAR_COUNT * 3);
  for (let i = 0; i < STAR_COUNT; i++) {
    const r = 8 + Math.random() * 18;
    const th = Math.random() * Math.PI * 2;
    const ph = Math.acos(2 * Math.random() - 1);
    starPos[i * 3] = r * Math.sin(ph) * Math.cos(th);
    starPos[i * 3 + 1] = r * Math.sin(ph) * Math.sin(th) * 0.7;
    starPos[i * 3 + 2] = r * Math.cos(ph);
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(starPos, 3));
  const stars = new THREE.Points(
    starGeo,
    new THREE.PointsMaterial({ size: 0.05, color: 0x9a9aa6, transparent: true, opacity: 0.55, depthWrite: false })
  );
  scene.add(stars);

  /* Layout */
  let width = 1;
  let height = 1;
  let baseX = 0;
  let baseY = 0;
  function resize() {
    width = canvas.clientWidth || window.innerWidth;
    height = canvas.clientHeight || window.innerHeight;
    renderer.setSize(width, height, false);
    camera.aspect = width / height;
    camera.updateProjectionMatrix();
    const aspect = width / height;
    if (aspect > 1.15) {
      baseX = Math.min(6.2, 1.6 + aspect * 2.1);
      baseY = 0.3;
      world.scale.setScalar(1);
    } else {
      // Narrow screens: park the swarm in the band above the copy (see .hero padding-top)
      // and scale it so the outer orbit fits the visible width.
      const halfH = Math.tan(THREE.MathUtils.degToRad(camera.fov / 2)) * camera.position.z;
      const halfW = halfH * aspect;
      const targetPx = Math.min(height * 0.45, 175);
      baseX = 0;
      baseY = (1 - (2 * targetPx) / height) * halfH;
      world.scale.setScalar(THREE.MathUtils.clamp((halfW * 0.95) / 6.2, 0.3, 0.75));
    }
  }
  resize();
  new ResizeObserver(resize).observe(canvas);

  /* Interaction */
  const pointer = { x: 0, y: 0, tx: 0, ty: 0 };
  window.addEventListener(
    "pointermove",
    (e) => {
      pointer.tx = (e.clientX / window.innerWidth) * 2 - 1;
      pointer.ty = (e.clientY / window.innerHeight) * 2 - 1;
    },
    { passive: true }
  );

  let corePulse = 0;
  function dispatchBurst() {
    corePulse = 1;
    agents.forEach((_, i) => {
      spawnPacket(-1, i, 0.9 + Math.random() * 0.4);
      setTimeout(() => spawnPacket(-1, i, 0.8), 160);
    });
  }
  canvas.addEventListener("click", dispatchBurst);

  let scrollRatio = 0;
  window.addEventListener(
    "scroll",
    () => {
      scrollRatio = Math.min(1, window.scrollY / (height || 1));
    },
    { passive: true }
  );

  let visible = true;
  new IntersectionObserver((entries) => {
    visible = entries[0].isIntersecting;
    if (visible && !reduceMotion) loop();
  }).observe(canvas);

  /* Per-frame update */
  const clock = new THREE.Clock();
  let elapsed = 0;
  let nextAmbient = 0;
  const projected = new THREE.Vector3();

  function agentPosition(a, t) {
    const ang = a.def.phase + t * a.def.speed;
    return a.pos.set(Math.cos(ang) * a.def.r, 0, Math.sin(ang) * a.def.r).applyEuler(a.euler);
  }

  function placeTag(el, worldPos, extraOpacity = 1) {
    if (!el) return;
    projected.copy(worldPos).project(camera);
    if (projected.z > 1) {
      el.style.opacity = 0;
      return;
    }
    const x = (projected.x * 0.5 + 0.5) * width;
    const y = (-projected.y * 0.5 + 0.5) * height;
    el.style.transform = `translate3d(${x + 14}px, ${y - 12}px, 0)`;
    el.style.opacity = extraOpacity.toFixed(2);
  }

  function update(dt) {
    elapsed += dt;

    pointer.x += (pointer.tx - pointer.x) * 0.05;
    pointer.y += (pointer.ty - pointer.y) * 0.05;
    swarm.rotation.y = elapsed * 0.04 + pointer.x * 0.55;
    swarm.rotation.x = 0.18 + pointer.y * 0.3;
    world.position.set(baseX, baseY + scrollRatio * 3.5, 0);

    // Core
    corePulse *= 0.94;
    const s = 1 + corePulse * 0.35 + Math.sin(elapsed * 2) * 0.025;
    core.scale.setScalar(s);
    coreWire.rotation.y += dt * 0.25;
    coreWire.rotation.x += dt * 0.12;
    coreShell.rotation.y -= dt * 0.1;
    coreSolid.rotation.z += dt * 0.4;
    coreGlow.material.opacity = 0.5 + corePulse * 0.4 + Math.sin(elapsed * 1.6) * 0.06;

    // Agents + links
    agents.forEach((a, i) => {
      const p = agentPosition(a, elapsed);
      a.group.position.copy(p);
      a.mesh.rotation.y += dt * 1.2;
      a.pulse *= 0.92;
      a.group.scale.setScalar(1 + a.pulse * 0.9);
      a.halo.material.opacity = 0.35 + a.pulse * 0.6;
      linkPos.set([0, 0, 0, p.x, p.y, p.z], i * 6);
    });
    linkGeo.attributes.position.needsUpdate = true;

    // Ambient work: orchestrator assigns tasks, agents hand off to peers
    if (elapsed > nextAmbient) {
      const a = Math.floor(Math.random() * agents.length);
      if (Math.random() < 0.6) spawnPacket(-1, a);
      else {
        let b = Math.floor(Math.random() * agents.length);
        if (b === a) b = (b + 1) % agents.length;
        spawnPacket(a, b, 0.35 + Math.random() * 0.3);
      }
      nextAmbient = elapsed + 0.18 + Math.random() * 0.35;
    }

    // Packets
    const from = new THREE.Vector3();
    const to = new THREE.Vector3();
    let n = 0;
    for (let i = packets.length - 1; i >= 0; i--) {
      const pk = packets[i];
      pk.t += dt * pk.speed;
      if (pk.t >= 1) {
        if (pk.to >= 0) {
          const ag = agents[pk.to];
          ag.pulse = 1;
          ag.busyUntil = elapsed + 1.4;
          // Agents report results back to the orchestrator
          if (pk.from === -1 && Math.random() < 0.55) spawnPacket(pk.to, -1, 0.5 + Math.random() * 0.3);
        } else {
          corePulse = Math.max(corePulse, 0.35);
        }
        packets.splice(i, 1);
        continue;
      }
      pk.from === -1 ? from.set(0, 0, 0) : from.copy(agents[pk.from].pos);
      pk.to === -1 ? to.set(0, 0, 0) : to.copy(agents[pk.to].pos);
      const e = pk.t;
      const lift = Math.sin(e * Math.PI) * 0.6;
      packetPos[n * 3] = from.x + (to.x - from.x) * e;
      packetPos[n * 3 + 1] = from.y + (to.y - from.y) * e + lift;
      packetPos[n * 3 + 2] = from.z + (to.z - from.z) * e;
      n++;
    }
    packetGeo.setDrawRange(0, n);
    packetGeo.attributes.position.needsUpdate = true;

    stars.rotation.y = elapsed * 0.012 + pointer.x * 0.08;
    stars.rotation.x = pointer.y * 0.05;

    // Project HTML labels
    if (tagsLayer && width > 760) {
      scene.updateMatrixWorld();
      agents.forEach((a) => {
        a.group.getWorldPosition(tmp);
        const depth = THREE.MathUtils.clamp(1 - (tmp.z + 6) / 14, 0.25, 1);
        const fade = 1 - scrollRatio * 1.6;
        placeTag(a.tag, tmp, Math.max(0, (1.15 - depth) * fade));
        a.tag.classList.toggle("is-busy", elapsed < a.busyUntil);
      });
      core.getWorldPosition(tmp);
      tmp.y += 1.6;
      placeTag(coreTag, tmp, Math.max(0, 1 - scrollRatio * 1.6));
    }
  }

  let rafId = 0;
  function loop() {
    cancelAnimationFrame(rafId);
    const frame = () => {
      if (!visible || document.hidden) {
        clock.getDelta();
        return;
      }
      update(Math.min(clock.getDelta(), 0.05));
      renderer.render(scene, camera);
      rafId = requestAnimationFrame(frame);
    };
    rafId = requestAnimationFrame(frame);
  }

  document.addEventListener("visibilitychange", () => {
    if (!document.hidden && visible && !reduceMotion) loop();
  });

  // First frame, then announce readiness to the preloader.
  for (let i = 0; i < 40; i++) update(1 / 60); // pre-warm so packets are already flowing
  renderer.render(scene, camera);
  announceReady();

  if (!reduceMotion) loop();
}
