/* Vince Aaron Genodipa — portfolio interactions (no dependencies). */
(() => {
  "use strict";

  const root = document.documentElement;
  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

  /* ------------------------------------------------------------------
     Preloader — tracks real assets: fonts, every [data-preload] image,
     and the WebGL scene. The site is revealed only when all are ready
     (or after a safety timeout so nobody is ever stuck).
  ------------------------------------------------------------------ */
  const preloader = $(".preloader");
  const countEl = $("[data-preload-count]");
  const statusEl = $("[data-preload-status]");

  let sceneResolve;
  const sceneReady = new Promise((res) => (sceneResolve = res));
  if (window.__sceneReady) sceneResolve();
  window.addEventListener("scene:ready", () => sceneResolve(), { once: true });

  function loadImage(src) {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.onload = img.onerror = () => resolve();
      img.src = src;
    });
  }

  function runPreloader() {
    if (!preloader) return Promise.resolve();

    const imageSrcs = [...new Set($$("img[data-preload]").map((img) => img.currentSrc || img.src))];
    const tasks = [
      { label: "Loading typefaces", p: document.fonts ? document.fonts.ready : Promise.resolve() },
      ...imageSrcs.map((src) => ({ label: "Loading case studies", p: loadImage(src) })),
      { label: "Spinning up the agent swarm", p: sceneReady },
    ];

    let done = 0;
    let shown = 0;
    let target = 0;
    const total = tasks.length;
    const ring = $(".preloader__ring");

    // Status shows what is still in flight, with a real asset counter.
    const updateStatus = () => {
      const pending = tasks.find((t) => !t.done);
      if (statusEl && pending) statusEl.textContent = `${pending.label} · ${done}/${total}`;
    };
    updateStatus();

    tasks.forEach((t) =>
      Promise.resolve(t.p)
        .catch(() => {})
        .then(() => {
          t.done = true;
          done += 1;
          target = Math.round((done / total) * 100);
          updateStatus();
        })
    );

    return new Promise((resolve) => {
      const started = performance.now();
      const MIN = reduceMotion ? 0 : 900;
      const MAX = 9000;
      const tick = (now) => {
        const elapsed = now - started;
        if (elapsed > MAX) target = 100;
        shown += (target - shown) * 0.12 + (target > shown ? 0.25 : 0);
        if (shown > target) shown = target;
        const v = Math.min(100, Math.round(shown));
        countEl.textContent = v;
        preloader.style.setProperty("--p", v);
        if (ring) ring.style.strokeDashoffset = 100 - v;
        if (v >= 100 && elapsed >= MIN) {
          if (statusEl) statusEl.textContent = "Ready";
          resolve();
          return;
        }
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  runPreloader().then(async () => {
    await sleep(reduceMotion ? 0 : 180);
    root.classList.remove("is-loading");
    root.classList.add("is-ready");
    window.dispatchEvent(new Event("site:ready"));
    setTimeout(() => preloader && preloader.remove(), 1400);
  });

  /* ------------------------------------------------------------------
     Dynamic years / footer year
  ------------------------------------------------------------------ */
  const START_YEAR = 2020;
  const years = Math.max(1, new Date().getFullYear() - START_YEAR);
  $$(".experience-years").forEach((el) => {
    el.textContent = years;
    if (el.dataset.count) el.dataset.count = String(years);
  });
  const yearEl = $("[data-year]");
  if (yearEl) yearEl.textContent = new Date().getFullYear();

  /* ------------------------------------------------------------------
     Nav: scrolled state, mobile menu, active link, scroll progress
  ------------------------------------------------------------------ */
  const nav = $("[data-nav]");
  const toggle = $("[data-nav-toggle]");
  const progress = $(".scroll-progress");

  const onScroll = () => {
    const y = window.scrollY;
    nav.classList.toggle("is-scrolled", y > 20);
    const max = document.documentElement.scrollHeight - window.innerHeight;
    progress.style.setProperty("--scroll", max > 0 ? (y / max).toFixed(4) : 0);
  };
  window.addEventListener("scroll", onScroll, { passive: true });
  onScroll();

  const closeMenu = () => {
    nav.classList.remove("is-open");
    toggle.setAttribute("aria-expanded", "false");
    toggle.setAttribute("aria-label", "Open menu");
  };
  toggle.addEventListener("click", () => {
    const open = !nav.classList.contains("is-open");
    nav.classList.toggle("is-open", open);
    toggle.setAttribute("aria-expanded", String(open));
    toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
  });
  $$("[data-nav-links] a").forEach((a) => a.addEventListener("click", closeMenu));
  document.addEventListener("keydown", (e) => e.key === "Escape" && closeMenu());

  const navLinks = $$(".nav__links a[href^='#']");
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = entry.target.id;
        navLinks.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === `#${id}`));
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  ["solutions", "case-studies", "products", "experience", "client-work", "about", "faq", "contact"].forEach((id) => {
    const el = document.getElementById(id);
    if (el) sectionObserver.observe(el);
  });

  /* ------------------------------------------------------------------
     Reveal on scroll (with sibling stagger) + count-up
  ------------------------------------------------------------------ */
  const revealEls = $$("[data-reveal]");
  revealEls.forEach((el) => {
    const parent = el.parentElement;
    const siblings = parent ? Array.from(parent.children).filter((c) => c.hasAttribute("data-reveal")) : [el];
    const idx = siblings.indexOf(el);
    el.style.setProperty("--d", `${Math.min(idx, 6) * 80}ms`);
  });

  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add("is-in");
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { rootMargin: "0px 0px -8% 0px", threshold: 0.08 }
  );
  revealEls.forEach((el) => revealObserver.observe(el));

  function countUp(el) {
    const end = parseFloat(el.dataset.count);
    if (reduceMotion || !end) return;
    const dur = 1400;
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / dur);
      const eased = 1 - Math.pow(1 - t, 4);
      el.textContent = Math.round(end * eased);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  window.addEventListener("site:ready", () => setTimeout(() => $$(".hero [data-count]").forEach(countUp), 700), {
    once: true,
  });

  /* ------------------------------------------------------------------
     3D tilt + pointer glare, magnetic buttons
  ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$("[data-tilt]").forEach((el) => {
      const max = parseFloat(el.dataset.tiltMax || 7);
      let raf = 0;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const px = (e.clientX - r.left) / r.width;
        const py = (e.clientY - r.top) / r.height;
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => {
          el.classList.add("tilt-active");
          el.style.setProperty("--ry", `${(px - 0.5) * max * 2}deg`);
          el.style.setProperty("--rx", `${(0.5 - py) * max * 2}deg`);
          el.style.setProperty("--mx", `${px * 100}%`);
          el.style.setProperty("--my", `${py * 100}%`);
        });
      });
      el.addEventListener("pointerleave", () => {
        cancelAnimationFrame(raf);
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
        setTimeout(() => el.classList.remove("tilt-active"), 160);
      });
    });

    $$("[data-magnetic]").forEach((el) => {
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - (r.left + r.width / 2);
        const y = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${x * 0.18}px, ${y * 0.28}px)`;
      });
      el.addEventListener("pointerleave", () => (el.style.transform = ""));
    });
  }

  /* ------------------------------------------------------------------
     Case study: Clinical AI assistant chat replay
  ------------------------------------------------------------------ */
  const chat = $("[data-chat]");
  if (chat) {
    const steps = $$("[data-step]", chat);
    const traces = $$("[data-trace]", chat);
    const aiMsg = $(".msg--ai", chat);
    const typingEl = $("[data-typing]", chat);
    const fullHTML = typingEl.innerHTML.trim().replace(/\s+/g, " ");
    let runId = 0;

    const reset = () => {
      steps.forEach((s) => s.classList.remove("is-on"));
      traces.forEach((t) => t.classList.remove("is-on"));
      aiMsg.classList.remove("is-done");
      typingEl.innerHTML = "";
    };

    // Type text while keeping <sup> tags intact.
    const tokens = fullHTML.match(/<sup>.*?<\/sup>|[^<]/g) || [];

    async function play() {
      const id = ++runId;
      const alive = () => id === runId;
      reset();
      await sleep(300);
      if (!alive()) return;
      steps[0].classList.add("is-on");
      await sleep(700);
      if (!alive()) return;
      steps[1].classList.add("is-on");
      for (const t of traces) {
        await sleep(650);
        if (!alive()) return;
        t.classList.add("is-on");
      }
      await sleep(500);
      if (!alive()) return;
      steps[2].classList.add("is-on");
      typingEl.classList.add("typing-caret");
      let out = "";
      for (let i = 0; i < tokens.length; i++) {
        out += tokens[i];
        if (i % 2 === 0 || i === tokens.length - 1) {
          typingEl.innerHTML = out;
          await sleep(14);
          if (!alive()) return;
        }
      }
      typingEl.classList.remove("typing-caret");
      aiMsg.classList.add("is-done");
    }

    if (reduceMotion) {
      chat.classList.add("is-static");
    } else {
      reset();
      const chatObserver = new IntersectionObserver(
        (entries) => {
          if (entries[0].isIntersecting) {
            play();
            chatObserver.disconnect();
          }
        },
        { threshold: 0.35 }
      );
      chatObserver.observe(chat);
    }
    $("[data-chat-replay]", chat).addEventListener("click", () => {
      chat.classList.remove("is-static");
      play();
    });
  }

  /* ------------------------------------------------------------------
     Case study: AI SDLC pipeline (recreated, brand-neutral)
  ------------------------------------------------------------------ */
  const STAGES = [
    {
      name: "Requirements",
      skills: ["jira-connector", "requirement-intelligence", "effort-estimator"],
      desc: "Pulls the Jira ticket and runs an adaptive clarification engine that asks only what's missing, then turns it into a full requirements spec with an effort estimate.",
      artifacts: ["requirements-spec.md", "clarification-log.md", "effort-estimate.md"],
    },
    {
      name: "Design",
      skills: ["design-to-code"],
      desc: "Reads the Figma frames and scaffolds UI that matches the real component library in the codebase.",
      artifacts: ["ui-scaffold/ (Figma → code)", "design-mapping.md"],
    },
    {
      name: "Architecture",
      skills: ["architecture-planner", "security-abuse-modeling"],
      desc: "Writes architecture decision records grounded in the existing codebase, plus a STRIDE-lite threat and abuse model.",
      artifacts: ["ADR-0001.md", "threat-model.stride.md"],
    },
    {
      name: "Build",
      skills: ["code-execution", "e2e-playwright"],
      desc: "Implements secure code against the approved spec and ADRs, with unit tests and Playwright end-to-end coverage.",
      artifacts: ["feature branch + tests", "e2e/*.spec.ts", "test-report.html"],
    },
    {
      name: "Observability",
      skills: ["observability-enforcement"],
      desc: "Enforces logging, metrics and tracing on the new paths, and wires GrowthBook kill switches so the feature can be turned off instantly.",
      artifacts: ["observability-checklist.md", "growthbook-flag.json"],
    },
    {
      name: "QC Lite",
      skills: ["qc-lite"],
      desc: "Fast, evidence-backed quality check. Every claim links to a test run, screenshot or diff.",
      artifacts: ["qc-lite-report.md"],
    },
    {
      name: "QC Guard",
      skills: ["qc-guard"],
      desc: "Release gatekeeper: verifies every required artifact exists and is consistent. Release is blocked until nothing is missing.",
      artifacts: ["qc-guard-verdict.json", "artifact-manifest.md"],
    },
    {
      name: "Rollout",
      skills: ["orchestrator"],
      desc: "Ships behind the feature flag with a staged rollout and a documented rollback path.",
      artifacts: ["release-notes.md", "rollout-plan.md"],
    },
    {
      name: "Monitoring",
      skills: ["orchestrator"],
      desc: "Watches the new signals after release and closes the loop on the ticket with a complete paper trail.",
      artifacts: ["post-release-report.md", "ticket audit trail"],
    },
  ];
  const GATES_AFTER = { 0: "Gate 1", 2: "Gate 2", 6: "Gate 3" };
  const GATE_COPY = {
    "Gate 1": "Engineer approves the requirements spec before any design work starts.",
    "Gate 2": "Engineer approves the design, ADRs and threat model before code is written.",
    "Gate 3": "Engineer approves the release once QC Guard confirms every artifact exists.",
  };

  const sdlc = $("[data-sdlc]");
  if (sdlc) {
    const track = $("[data-sdlc-track]", sdlc);
    const detail = $("[data-sdlc-detail]", sdlc);
    const runBtn = $("[data-sdlc-run]", sdlc);
    const lockSVG =
      '<svg width="14" height="14" viewBox="0 0 16 16" aria-hidden="true"><rect x="3" y="7" width="10" height="7" rx="1.5" fill="currentColor"/><path d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';

    const stageEls = [];
    const linkEls = [];
    STAGES.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stage";
      btn.setAttribute("role", "listitem");
      btn.setAttribute("aria-label", `Stage ${i + 1}: ${s.name}`);
      btn.innerHTML = `<span class="stage__head"><small>${String(i + 1).padStart(2, "0")}</small>${s.name}</span><span class="stage__skills">${s.skills
        .map((k) => `<span>${k}</span>`)
        .join("")}</span>`;
      btn.addEventListener("click", () => {
        stopRun();
        select(i);
      });
      track.appendChild(btn);
      stageEls.push(btn);

      if (i < STAGES.length - 1) {
        const gateName = GATES_AFTER[i];
        const link = document.createElement("div");
        if (gateName) {
          link.className = "gate";
          link.innerHTML = `<span class="gate__lock">${lockSVG}</span><span>${gateName}</span>`;
          link.title = GATE_COPY[gateName];
        } else {
          link.className = "connector";
        }
        link.setAttribute("aria-hidden", "true");
        track.appendChild(link);
        linkEls.push(link);
      }
    });

    function renderDetail(i) {
      const s = STAGES[i];
      const gate = GATES_AFTER[i];
      detail.innerHTML = `
        <div>
          <h4><small>Stage ${String(i + 1).padStart(2, "0")}</small>${s.name}</h4>
          <p>${s.desc}</p>
          ${gate ? `<p style="margin-top:.8rem;color:var(--gate)">🔒 ${gate}: ${GATE_COPY[gate]}</p>` : ""}
        </div>
        <div>
          <span class="label">Auditable artifacts</span>
          ${s.artifacts.map((a, k) => `<div class="artifact" style="animation-delay:${k * 70}ms">${a}</div>`).join("")}
        </div>`;
    }

    function select(i) {
      stageEls.forEach((el, k) => el.classList.toggle("is-selected", k === i));
      renderDetail(i);
    }

    let running = 0;
    function stopRun() {
      running++;
      runBtn.disabled = false;
      stageEls.forEach((el) => el.classList.remove("is-running", "is-done"));
      linkEls.forEach((el) => el.classList.remove("is-done", "is-waiting"));
    }

    function scrollStageIntoView(el) {
      const tr = track.getBoundingClientRect();
      const er = el.getBoundingClientRect();
      if (er.left < tr.left || er.right > tr.right) {
        track.scrollTo({ left: el.offsetLeft - track.clientWidth / 2 + el.clientWidth / 2, behavior: "smooth" });
      }
    }

    async function run() {
      stopRun();
      const id = running;
      const alive = () => id === running;
      runBtn.disabled = true;
      stageEls.forEach((el) => el.classList.remove("is-selected"));
      const log = [];
      const writeLog = () =>
        (detail.innerHTML = `<div class="sdlc__log" style="grid-column:1/-1">${log.slice(-6).join("<br>")}</div>`);
      log.push(`<span style="color:var(--accent)">$</span> /sdlc-orchestrator PROJ-1284`);
      writeLog();

      for (let i = 0; i < STAGES.length; i++) {
        const el = stageEls[i];
        el.classList.add("is-running");
        scrollStageIntoView(el);
        log.push(`→ ${STAGES[i].name}: ${STAGES[i].skills.join(", ")}`);
        writeLog();
        await sleep(reduceMotion ? 150 : 850);
        if (!alive()) return;
        el.classList.remove("is-running");
        el.classList.add("is-done");
        log.push(`<span class="ok">✓</span> ${STAGES[i].artifacts.join(" · ")}`);
        writeLog();
        const link = linkEls[i];
        if (link) {
          if (link.classList.contains("gate")) {
            link.classList.add("is-waiting");
            log.push(`<span class="gate-txt">⏸ ${GATES_AFTER[i]}: awaiting engineer approval…</span>`);
            writeLog();
            await sleep(reduceMotion ? 150 : 1100);
            if (!alive()) return;
            link.classList.remove("is-waiting");
            log.push(`<span class="gate-txt">✓ ${GATES_AFTER[i]} approved</span>`);
            writeLog();
          }
          link.classList.add("is-done");
        }
      }
      log.push(`<span class="ok">✓ Release unblocked: all required artifacts present.</span>`);
      writeLog();
      runBtn.disabled = false;
    }

    runBtn.addEventListener("click", run);
    select(0);
  }

  /* ------------------------------------------------------------------
     Case study: semantic search vector space (SVG)
  ------------------------------------------------------------------ */
  const vec = $("[data-vec]");
  if (vec) {
    const svg = $("[data-vec-svg]", vec);
    const NS = "http://www.w3.org/2000/svg";
    // Hand-placed 2D projection of the embedding space (labels laid out to never collide).
    const DOCS = [
      // Drugs (top-left)
      { id: "sita", label: "Sitagliptin · renal dosing", x: 62, y: 72 },
      { id: "metf", label: "Metformin monograph", x: 35, y: 118 },
      { id: "empa", label: "Empagliflozin monograph", x: 80, y: 160 },
      // Diseases (top-right)
      { id: "ckd", label: "Chronic kidney disease", x: 290, y: 62 },
      { id: "t2dm", label: "Type 2 diabetes", x: 335, y: 104 },
      { id: "htn", label: "Hypertension", x: 305, y: 146 },
      // News & conference (bottom-right, labels to the left of the dot)
      { id: "news1", label: "New diabetes drug approval", x: 505, y: 212, end: true },
      { id: "conf", label: "Diabetes conference report", x: 480, y: 256, end: true },
      { id: "news2", label: "GLP-1 shortage update", x: 500, y: 300, end: true },
      // Education (bottom-left)
      { id: "edu1", label: "Course: Prescribing in CKD", x: 55, y: 228 },
      { id: "edu2", label: "Course: Renal function basics", x: 30, y: 268 },
      { id: "edu3", label: "Course: Diabetes essentials", x: 75, y: 308 },
    ];
    const CLUSTERS = [
      { label: "Drugs", x: 20, y: 40 },
      { label: "Diseases", x: 282, y: 34 },
      { label: "News & reports", x: 505, y: 186, end: true },
      { label: "Education", x: 20, y: 200 },
    ];
    const QUERIES = [
      { x: 195, y: 110, hits: ["sita", "ckd", "edu1"], kw: 0 },
      { x: 295, y: 236, hits: ["news1", "conf", "news2"], kw: 1 },
      { x: 175, y: 205, hits: ["edu1", "edu2", "sita"], kw: 0 },
    ];

    const el = (tag, attrs = {}, parent = svg) => {
      const n = document.createElementNS(NS, tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      parent.appendChild(n);
      return n;
    };

    CLUSTERS.forEach((c) => {
      const t = el("text", { x: c.x, y: c.y, class: "cluster-label", "text-anchor": c.end ? "end" : "start" });
      t.textContent = c.label;
    });
    const linesG = el("g");
    const docEls = {};
    DOCS.forEach((d) => {
      const g = el("g", { class: "vec-doc" });
      el("circle", { cx: d.x, cy: d.y, r: 4.5 }, g);
      const t = el("text", { x: d.x + (d.end ? -9 : 9), y: d.y + 3.5, "text-anchor": d.end ? "end" : "start" }, g);
      t.textContent = d.label;
      docEls[d.id] = { g, d };
    });
    const qG = el("g", { class: "vec-query" });
    const halo = el("circle", { class: "halo", r: 14 }, qG);
    const core = el("circle", { class: "core", r: 6 }, qG);

    const kwEl = $("[data-vec-kw]", vec);
    const semEl = $("[data-vec-sem]", vec);
    let cur = { x: 260, y: 170 };

    function show(qi) {
      const q = QUERIES[qi];
      const from = { ...cur };
      const t0 = performance.now();
      const dur = reduceMotion ? 1 : 650;
      linesG.innerHTML = "";
      Object.values(docEls).forEach(({ g }) => g.classList.remove("is-hit"));
      const animate = (now) => {
        const t = Math.min(1, (now - t0) / dur);
        const e = 1 - Math.pow(1 - t, 3);
        cur = { x: from.x + (q.x - from.x) * e, y: from.y + (q.y - from.y) * e };
        [halo, core].forEach((c) => {
          c.setAttribute("cx", cur.x);
          c.setAttribute("cy", cur.y);
        });
        if (t < 1) return requestAnimationFrame(animate);
        q.hits.forEach((id, k) => {
          const { g, d } = docEls[id];
          setTimeout(() => {
            g.classList.add("is-hit");
            const line = el("line", { x1: q.x, y1: q.y, x2: d.x, y2: d.y, class: "vec-line" }, linesG);
            if (!reduceMotion && line.animate) {
              const len = Math.hypot(d.x - q.x, d.y - q.y);
              line.animate([{ strokeDashoffset: len, opacity: 0 }, { strokeDashoffset: 0, opacity: 0.85 }], {
                duration: 450,
                easing: "ease-out",
              });
            }
          }, k * 140);
        });
      };
      requestAnimationFrame(animate);
      kwEl.textContent = q.kw === 0 ? "0 results" : `${q.kw} result (title match)`;
      semEl.textContent = `${q.hits.length} relevant · ranked`;
    }

    $$(".qchip", vec).forEach((btn) =>
      btn.addEventListener("click", () => {
        $$(".qchip", vec).forEach((b) => b.classList.toggle("is-active", b === btn));
        show(Number(btn.dataset.q));
      })
    );

    const vecObserver = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          show(0);
          vecObserver.disconnect();
        }
      },
      { threshold: 0.3 }
    );
    vecObserver.observe(vec);
  }

  /* ------------------------------------------------------------------
     Logo marquee: clone the list until one "half" is wider than any
     screen, then duplicate that half so translateX(-50%) loops seamlessly.
  ------------------------------------------------------------------ */
  const marqueeTrack = $(".marquee__track");
  if (marqueeTrack) {
    const base = $(".marquee__list", marqueeTrack);
    const cloneList = () => {
      const c = base.cloneNode(true);
      c.setAttribute("aria-hidden", "true");
      $$("img", c).forEach((img) => {
        img.alt = "";
        img.loading = "eager";
        img.removeAttribute("data-preload");
      });
      marqueeTrack.appendChild(c);
    };
    let lastCopies = 0;
    const fillMarquee = () => {
      const w = base.getBoundingClientRect().width;
      if (!w) return;
      const need = Math.max(window.innerWidth, (window.screen && window.screen.width) || 0);
      const copies = Math.max(1, Math.ceil(need / w));
      if (copies === lastCopies) return;
      lastCopies = copies;
      $$(".marquee__list", marqueeTrack).slice(1).forEach((n) => n.remove());
      for (let i = 1; i < copies * 2; i++) cloneList();
      // Constant speed (~45px/s) regardless of how many copies were needed.
      marqueeTrack.style.setProperty("--marquee-dur", `${Math.round((w * copies) / 45)}s`);
    };
    fillMarquee();
    let resizeT = 0;
    window.addEventListener("resize", () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(fillMarquee, 200);
    });
  }

  /* ------------------------------------------------------------------
     Portrait parallax (subtle drift against scroll)
  ------------------------------------------------------------------ */
  const parallaxEls = $$("[data-parallax]");
  if (parallaxEls.length && !reduceMotion) {
    let ticking = false;
    const applyParallax = () => {
      ticking = false;
      const vh = window.innerHeight;
      parallaxEls.forEach((el) => {
        const r = el.getBoundingClientRect();
        if (r.bottom < -200 || r.top > vh + 200) return;
        const offset = (r.top + r.height / 2 - vh / 2) * parseFloat(el.dataset.parallax);
        el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`;
      });
    };
    window.addEventListener(
      "scroll",
      () => {
        if (!ticking) {
          ticking = true;
          requestAnimationFrame(applyParallax);
        }
      },
      { passive: true }
    );
    applyParallax();
  }

  /* ------------------------------------------------------------------
     Lazy contact form iframe (only when near the viewport)
  ------------------------------------------------------------------ */
  const formFrame = $(".contact__form iframe[data-src]");
  if (formFrame) {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          formFrame.src = formFrame.dataset.src;
          io.disconnect();
        }
      },
      { rootMargin: "600px 0px" }
    );
    io.observe(formFrame);
  }
})();
