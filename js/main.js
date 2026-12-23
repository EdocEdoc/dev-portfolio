/* Vince Aaron Genodipa: portfolio interactions. No dependencies.
   Everything on the page is readable without this file; it adds the demos. */
(() => {
  "use strict";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const reduceMotion = document.documentElement.classList.contains("js")
    ? !document.documentElement.classList.contains("fx") // the home page decides in its head script
    : window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const sleep = (ms) => new Promise((r) => setTimeout(r, reduceMotion ? Math.min(ms, 60) : ms));

  const onceVisible = (el, fn, options) => {
    const io = new IntersectionObserver((entries) => {
      if (!entries.some((e) => e.isIntersecting)) return;
      io.disconnect();
      fn();
    }, options);
    io.observe(el);
  };

  /* ---------- Years ---------- */
  const START_YEAR = 2020;
  const now = new Date().getFullYear();
  $$(".experience-years").forEach((el) => (el.textContent = Math.max(1, now - START_YEAR)));
  $$("[data-year]").forEach((el) => (el.textContent = now));

  /* ---------- Motion switch ---------- */
  const motion = $("[data-motion]");
  if (motion && window.WebGL2RenderingContext) {
    const on = document.documentElement.classList.contains("fx");
    motion.hidden = false;
    motion.textContent = on ? "Calm mode" : "Full motion";
    motion.addEventListener("click", () => {
      try { localStorage.setItem("motion", on ? "calm" : "full"); } catch {}
      location.reload();
    });
  }

  /* ---------- Picked problem: the contact section starts the message ---------- */
  const brief = $("[data-brief]");
  if (brief) {
    const START = {
      answers: ["Answers nobody can find", "People can't find answers in our content."],
      manual: ["Work done by hand", "My team does work by hand that a machine should do."],
      slow: ["A slow app", "Our app is slow and we think it's costing us users."],
      mobile: ["One product on iOS, Android and the web", "We need one product on iPhone, Android and the web."],
      website: ["A website that brings no leads", "Our website looks fine but brings in no business."],
      trust: ["AI code we can't trust", "My team codes with AI and we don't trust what ships."],
      other: ["A problem to fix", "Here's what I need fixed:"],
    };
    const text = $("textarea", brief);
    const note = $(".brief__note", brief);
    const copy = $("[data-copy]", brief);
    let written = ""; // what we put there, so a visitor's own words are never replaced
    const pick = (key) => {
      if (!START[key]) return;
      try { sessionStorage.setItem("problem", key); } catch {}
      const radio = $(`input[value="${key}"]`, brief);
      radio.checked = true;
      if (text.value.trim() && text.value !== written) return;
      written = `Hi Vince,\n\n${START[key][1]}\n\nWhat we have now: \nWhat "fixed" looks like: \nWhen we need it: \n\n`;
      text.value = written;
    };
    let saved = null;
    try { saved = sessionStorage.getItem("problem"); } catch {}
    if (saved) pick(saved);
    document.addEventListener("click", (e) => {
      const a = e.target.closest("[data-pick]");
      if (a) pick(a.dataset.pick);
    });
    brief.addEventListener("change", (e) => e.target.name === "problem" && pick(e.target.value));
    brief.addEventListener("submit", (e) => {
      e.preventDefault();
      if (!text.value.trim()) {
        note.textContent = "Write a line about the problem first.";
        text.focus();
        return;
      }
      const key = $("input:checked", brief)?.value || "other";
      location.href = `mailto:vagenodipa@gmail.com?subject=${encodeURIComponent(START[key][0])}&body=${encodeURIComponent(text.value.replace(/\n/g, "\r\n"))}`;
      note.textContent = "Your email app should open now. If it doesn't, copy the message and send it to vagenodipa@gmail.com.";
    });
    if (navigator.clipboard) {
      copy.hidden = false;
      copy.addEventListener("click", async () => {
        try {
          await navigator.clipboard.writeText(text.value);
          note.textContent = "Copied. Send it to vagenodipa@gmail.com.";
        } catch {
          text.select();
          note.textContent = "Couldn't copy, so the message is selected for you.";
        }
      });
    }
  }

  /* ---------- Nav ---------- */
  const nav = $("[data-nav]");
  const toggle = $("[data-nav-toggle]");
  if (nav && toggle) {
    const onScroll = () => nav.classList.toggle("is-scrolled", window.scrollY > 12);
    window.addEventListener("scroll", onScroll, { passive: true });
    onScroll();

    const setMenu = (open) => {
      nav.classList.toggle("is-open", open);
      toggle.setAttribute("aria-expanded", String(open));
      toggle.setAttribute("aria-label", open ? "Close menu" : "Open menu");
      document.body.style.overflow = open ? "hidden" : "";
    };
    toggle.addEventListener("click", () => setMenu(!nav.classList.contains("is-open")));
    $$("[data-nav-links] a").forEach((a) => a.addEventListener("click", () => setMenu(false)));
    document.addEventListener("keydown", (e) => {
      if (e.key !== "Escape" || !nav.classList.contains("is-open")) return;
      setMenu(false);
      toggle.focus();
    });
    window.matchMedia("(min-width: 941px)").addEventListener("change", () => setMenu(false));
  }

  /* Marks the link whose target section crosses the middle of the screen */
  const spy = (links, className) => {
    const targets = links.map((a) => document.getElementById(a.hash.slice(1))).filter(Boolean);
    if (!targets.length) return;
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          const link = links.find((a) => a.hash === `#${e.target.id}`);
          if (e.isIntersecting) links.forEach((a) => a.classList.toggle(className, a === link));
          else if (e.target.tagName === "SECTION") link.classList.remove(className);
        }),
      { rootMargin: "-30% 0px -65% 0px" }
    );
    targets.forEach((t) => io.observe(t));
  };
  spy($$(".nav__links a[href^='#']:not(.nav__cta-mobile)"), "is-active");
  spy($$(".toc a"), "is-current");

  /* ------------------------------------------------------------------
     AI SDLC pipeline. It stops at each gate until the visitor decides.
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
      artifacts: ["ui-scaffold/", "design-mapping.md"],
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
      artifacts: ["post-release-report.md", "ticket-audit-trail.md"],
    },
  ];
  /* after: index of the stage before the gate. from: where "Send back" restarts. */
  const GATES = [
    { after: 0, from: 0, name: "Gate 1", ask: "Is this the right thing to build?", copy: "The spec is written. No design work starts until you approve it." },
    { after: 2, from: 1, name: "Gate 2", ask: "Is this the right way to build it?", copy: "Design, ADRs and threat model are ready. No code is written until you approve them." },
    { after: 6, from: 3, name: "Gate 3", ask: "Is the evidence good enough to ship?", copy: "QC Guard found every required artifact. Release stays blocked until you approve." },
  ];
  const LOCK =
    '<svg viewBox="0 0 16 16" aria-hidden="true"><path class="shackle" d="M5.2 7V5.2a2.8 2.8 0 0 1 5.6 0V7" fill="none" stroke="currentColor" stroke-width="1.8"/><rect x="3" y="7" width="10" height="7" rx="1" fill="currentColor"/></svg>';

  /* js/cosmos.js listens to these to open and close the 3D gates */
  const tell = (type, detail) => window.dispatchEvent(new CustomEvent("sdlc", { detail: { type, ...detail } }));

  $$("[data-sdlc]").forEach((root) => {
    root.innerHTML = `
      <div class="sdlc__track" data-track role="group" aria-label="Pipeline stages"></div>
      <div class="decision" data-decision tabindex="-1" aria-live="polite"></div>
      <div class="sdlc__panels">
        <div class="sdlc__detail" data-detail></div>
        <div><h4>Paper trail for PROJ-1284 (<span data-count></span>)</h4><ol class="trail" data-trail tabindex="0" aria-label="Files produced so far"></ol></div>
      </div>`;
    const track = $("[data-track]", root);
    const decision = $("[data-decision]", root);
    const detail = $("[data-detail]", root);
    const trail = $("[data-trail]", root);
    const count = $("[data-count]", root);

    const stageEls = [];
    const gateEls = [];
    STAGES.forEach((s, i) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "stage";
      btn.innerHTML = `<small>${i + 1}</small>${s.name}`;
      btn.addEventListener("click", () => inspect(i));
      track.append(btn);
      stageEls.push(btn);
      const gate = GATES.find((g) => g.after === i);
      if (gate) {
        const el = document.createElement("div");
        el.className = "gate";
        el.innerHTML = `${LOCK}<span>${gate.name}</span>`;
        track.append(el);
        gateEls.push(el);
      }
    });

    let runId = 0;
    let sentBack = 0;

    const inspect = (i) => {
      const s = STAGES[i];
      stageEls.forEach((el, k) => {
        el.classList.toggle("is-selected", k === i);
        el.setAttribute("aria-pressed", String(k === i));
      });
      detail.innerHTML = `<h4>${i + 1}. ${s.name}</h4><p>${s.desc}</p><p>Runs <code>${s.skills.join("</code>, <code>")}</code></p>`;
    };

    const addToTrail = (text, stage, approval = false) => {
      const li = document.createElement("li");
      li.textContent = text;
      li.dataset.stage = stage;
      if (approval) li.className = "is-approval";
      trail.append(li);
      trail.scrollTop = trail.scrollHeight;
      count.textContent = `${trail.children.length} ${trail.children.length === 1 ? "entry" : "entries"}`;
    };

    const reveal = (el) => {
      if (track.scrollWidth <= track.clientWidth) return;
      track.scrollTo({ left: el.offsetLeft - track.offsetLeft - track.clientWidth / 2 + el.clientWidth / 2, behavior: reduceMotion ? "auto" : "smooth" });
    };

    const say = (title, text, waiting = false) => {
      const hadFocus = decision.contains(document.activeElement);
      decision.classList.toggle("is-waiting", waiting);
      decision.innerHTML = `<div><h3>${title}</h3><p>${text}</p></div>`;
      if (hadFocus) decision.focus({ preventScroll: true });
    };

    const actions = (...buttons) => {
      const box = document.createElement("div");
      box.className = "decision__actions";
      buttons.forEach(([label, kind, fn]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = `btn btn--${kind}`;
        b.textContent = label;
        b.addEventListener("click", fn);
        box.append(b);
      });
      decision.append(box);
    };

    const finishStage = (i) => {
      stageEls[i].classList.remove("is-running");
      stageEls[i].classList.add("is-done");
      STAGES[i].artifacts.forEach((a) => addToTrail(a, i));
      tell("files", { files: STAGES[i].artifacts, live: runId > 0 });
    };

    /* Clears every stage, gate and file from stage `from` onwards */
    const rewind = (from) => {
      stageEls.forEach((el, k) => k >= from && el.classList.remove("is-done", "is-running"));
      GATES.forEach((g, k) => g.after >= from && gateEls[k].classList.remove("is-done", "is-waiting"));
      [...trail.children].forEach((li) => Number(li.dataset.stage) >= from && li.remove());
      tell("rewind", { i: GATES.findIndex((g) => g.after >= from) });
    };

    const waitAt = (g) => {
      const gate = GATES[g];
      gateEls[g].classList.add("is-waiting");
      reveal(gateEls[g]);
      tell("wait", { i: g });
      say(`${gate.name}: ${gate.ask}`, gate.copy, true);
      actions(
        ["Approve", "primary", () => approve(g)],
        ["Send back", "ghost", () => {
          sentBack += 1;
          rewind(gate.from);
          run(gate.from, "Sent back. Redoing the work.");
        }]
      );
    };

    const approve = (g) => {
      const el = gateEls[g];
      if (!el.classList.contains("is-waiting")) return;
      el.classList.replace("is-waiting", "is-done");
      tell("approve", { i: g });
      addToTrail(`${GATES[g].name} approved by you`, GATES[g].after, true);
      run(GATES[g].after + 1, "Approved.");
    };

    async function run(from, prefix = "") {
      const id = ++runId;
      for (let i = from; i < STAGES.length; i++) {
        stageEls[i].classList.add("is-running");
        reveal(stageEls[i]);
        tell("run", { i });
        inspect(i);
        say(`${i === from && prefix ? `${prefix} ` : ""}Running ${STAGES[i].name}`, `Writing ${STAGES[i].artifacts.join(", ")}`);
        await sleep(1000);
        if (id !== runId) return;
        finishStage(i);
        const g = GATES.findIndex((x) => x.after === i);
        if (g >= 0) return waitAt(g);
      }
      const back = sentBack ? ` You sent it back ${sentBack === 1 ? "once" : `${sentBack} times`}.` : "";
      tell("release");
      say("Released, with nothing missing.", `Nine stages, three approvals from you, ${trail.children.length} entries in the paper trail.${back}`);
      actions(["Run it again", "ghost", reset]);
    }

    const reset = () => {
      runId++;
      sentBack = 0;
      rewind(0);
      run(0);
    };

    // Opens with stage 1 finished and gate 1 waiting on the visitor.
    finishStage(0);
    inspect(0);
    waitAt(0);
    track.scrollLeft = 0;
  });

  /* ------------------------------------------------------------------
     Clinical assistant: replays the answer, word by word
  ------------------------------------------------------------------ */
  $$("[data-chat]").forEach((chat) => {
    const steps = $$("[data-step]", chat);
    const traces = $$("[data-trace]", chat);
    const answer = $(".msg--ai", chat);
    const typing = $("[data-typing]", chat);

    // Wrap words so the answer appears in place without moving the layout.
    [...typing.childNodes].forEach((node) => {
      if (node.nodeType !== Node.TEXT_NODE) return node.classList.add("w");
      const parts = node.textContent.replace(/\s+/g, " ").split(/(?<= )/);
      node.replaceWith(...parts.map((t) => Object.assign(document.createElement("span"), { className: "w", textContent: t })));
    });
    const words = $$(".w", typing);

    let playId = 0;
    async function play() {
      const id = ++playId;
      const pause = async (ms) => (await sleep(ms), id === playId);
      [...steps, ...traces, ...words].forEach((el) => el.classList.remove("is-on"));
      answer.classList.remove("is-done");
      chat.classList.add("is-playing");
      if (!(await pause(250))) return;
      steps[0].classList.add("is-on");
      if (!(await pause(600))) return;
      steps[1].classList.add("is-on");
      for (const t of traces) {
        if (!(await pause(480))) return;
        t.classList.add("is-on");
      }
      if (!(await pause(400))) return;
      steps[2].classList.add("is-on");
      for (const w of words) {
        if (!(await pause(38))) return;
        w.classList.add("is-on");
      }
      answer.classList.add("is-done");
    }

    if (!reduceMotion) onceVisible(chat, play, { threshold: 0.35 });
    $("[data-chat-replay]", chat).addEventListener("click", play);
  });

  /* ------------------------------------------------------------------
     Semantic search: a hand-placed 2D projection of the embedding space
  ------------------------------------------------------------------ */
  $$("[data-vec]").forEach((vec) => {
    const svg = $("[data-vec-svg]", vec);
    const DOCS = {
      sita: { label: "Sitagliptin, renal dosing", type: "drug", x: 62, y: 72 },
      metf: { label: "Metformin monograph", x: 35, y: 116 },
      empa: { label: "Empagliflozin monograph", x: 80, y: 158 },
      ckd: { label: "Chronic kidney disease", type: "disease", x: 312, y: 62 },
      t2dm: { label: "Type 2 diabetes", x: 345, y: 104 },
      htn: { label: "Hypertension", x: 318, y: 146 },
      news1: { label: "New diabetes drug approval", type: "news", x: 498, y: 214, end: true },
      conf: { label: "Diabetes conference report", type: "report", x: 478, y: 258, end: true },
      news2: { label: "GLP-1 shortage update", type: "news", x: 498, y: 302, end: true },
      edu1: { label: "Prescribing in CKD", type: "course", x: 55, y: 230 },
      edu2: { label: "Renal function basics", type: "course", x: 30, y: 270 },
      edu3: { label: "Diabetes essentials", x: 75, y: 310 },
    };
    const CLUSTERS = [
      ["Drugs", 22, 36],
      ["Diseases", 300, 30],
      ["News and reports", 505, 184, true],
      ["Courses", 22, 198],
    ];
    const QUERIES = [
      { x: 205, y: 118, hits: ["sita", "ckd", "edu1"], kw: "0 results" },
      { x: 270, y: 236, hits: ["news1", "conf", "news2"], kw: "1 result, on a title match" },
      { x: 215, y: 205, hits: ["edu1", "edu2", "sita"], kw: "0 results" },
    ];

    const el = (tag, attrs, parent = svg, text) => {
      const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
      Object.entries(attrs).forEach(([k, v]) => n.setAttribute(k, v));
      if (text) n.textContent = text;
      parent.append(n);
      return n;
    };

    CLUSTERS.forEach(([label, x, y, end]) => el("text", { x, y, class: "cluster-label", "text-anchor": end ? "end" : "start" }, svg, label));
    const lines = el("g", {});
    Object.values(DOCS).forEach((d) => {
      d.g = el("g", { class: "vec-doc" });
      d.dot = el("circle", { cx: d.x, cy: d.y, r: 5 }, d.g);
      d.rank = el("text", { x: d.x, y: d.y + 3.6, class: "rank", "text-anchor": "middle" }, d.g);
      el("text", { x: d.x + (d.end ? -14 : 14), y: d.y + 4, "text-anchor": d.end ? "end" : "start" }, d.g, d.label);
    });
    const query = el("g", { class: "vec-query" });
    const core = el("circle", { class: "core", r: 9, cx: 260, cy: 170 }, query);

    const kwEl = $("[data-vec-kw]", vec);
    const semEl = $("[data-vec-sem]", vec);
    let cur = { x: 260, y: 170 };
    let showId = 0;

    function show(qi) {
      const id = ++showId;
      const q = QUERIES[qi];
      const from = cur;
      const t0 = performance.now();
      const dur = reduceMotion ? 1 : 500;
      lines.replaceChildren();
      Object.values(DOCS).forEach((d) => {
        d.g.classList.remove("is-hit");
        d.dot.setAttribute("r", 5);
      });
      kwEl.textContent = q.kw;
      semEl.replaceChildren(
        ...q.hits.map((h) => Object.assign(document.createElement("li"), { textContent: `${DOCS[h].label} (${DOCS[h].type})` }))
      );

      const frame = (t) => {
        if (id !== showId) return;
        const p = Math.min(1, Math.max(0, (t - t0) / dur));
        const e = 1 - (1 - p) ** 3;
        cur = { x: from.x + (q.x - from.x) * e, y: from.y + (q.y - from.y) * e };
        core.setAttribute("cx", cur.x);
        core.setAttribute("cy", cur.y);
        if (p < 1) return requestAnimationFrame(frame);
        q.hits.forEach((h, k) =>
          setTimeout(() => {
            if (id !== showId) return;
            const d = DOCS[h];
            d.g.classList.add("is-hit");
            d.dot.setAttribute("r", 9);
            d.rank.textContent = k + 1;
            el("line", { x1: q.x, y1: q.y, x2: d.x, y2: d.y, class: "vec-line" }, lines);
          }, reduceMotion ? 0 : k * 140)
        );
      };
      requestAnimationFrame(frame);
    }

    const chips = $$(".qchip", vec);
    const pick = (btn) => {
      chips.forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", String(b === btn));
      });
      show(Number(btn.dataset.q));
    };
    chips.forEach((btn) => btn.addEventListener("click", () => pick(btn)));
    let picked = false;
    vec.addEventListener("click", () => (picked = true));
    onceVisible(vec, () => picked || pick(chips[0]), { threshold: 0.3 });
  });

  /* ---------- Contact form: load the iframe only when it is close ---------- */
  const form = $("iframe[data-src]");
  if (form) onceVisible(form, () => (form.src = form.dataset.src), { rootMargin: "800px 0px" });
})();
