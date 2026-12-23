/* The dock: Ask, Autopilot and Listen. No libraries, nothing leaves the page.

   Ask is a search engine over this page, not a language model. It splits the page into
   passages, ranks them against the question (BM25 with word stems and a small list of
   related words), quotes the best one word for word and can fly to where it is written.
   If nothing matches well enough it says so. */
(() => {
  "use strict";
  const $ = (s, c = document) => c.querySelector(s);
  const $$ = (s, c = document) => Array.from(c.querySelectorAll(s));
  const fx = () => document.documentElement.classList.contains("fx");
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ================================================================ Reading the page */
  const STOP = new Set("a an and are as at be been but by can could did do does for from get got had has have he her him his how i if in into is it its just me my of on or our she should so than that the their them then there they this to too up us was we were what when where which who whom why will with would you your vince aaron genodipa ever any some tell about know much many".split(" "));
  // Words people use for things the page says differently
  const ALSO = {
    hire: "available freelance contract engagements full-time", hiring: "available freelance contract engagements full-time", job: "available full-time engagements experience",
    contact: "email reply", reach: "email reply", talk: "email reply", phone: "email mobile", email: "email",
    lead: "led team lead teams", leader: "led team lead", leadership: "led team lead teams", manage: "led team lead", managed: "led team lead",
    school: "education university cum laude", degree: "education university technology", study: "education university", studied: "education university", college: "education university", education: "education university", graduate: "education university",
    award: "won hacktoberfest honors programmer year", awards: "won hacktoberfest honors programmer year", win: "won hacktoberfest", prize: "won hacktoberfest honors",
    phoneapp: "mobile", app: "app apps mobile", ios: "ios mobile react native", android: "android mobile react native", mobile: "mobile ios android react native xamarin",
    fast: "faster load performance", slow: "faster load slow", speed: "faster load performance", performance: "faster load performance",
    safe: "approval gates threat security", security: "security threat secure", trust: "trusts approval gates cite", hallucinate: "cite cited grounded sources only data point", hallucination: "cite cited grounded sources", accurate: "cite cited sources",
    rag: "retrieval grounded cited semantic", llm: "ai assistant claude gemini", gpt: "ai assistant claude gemini", chatbot: "assistant answer", bot: "assistant agents", agent: "agents agent swarm", agents: "agents agent swarm",
    search: "semantic search embedding", website: "sites website wordpress", websites: "sites website wordpress", web: "web react sites", stack: "typescript react .net node firebase", tech: "technologies typescript react", technology: "technologies typescript react", technologies: "technologies typescript react", language: "typescript react .net", languages: "typescript react .net",
    where: "cebu philippines", location: "cebu philippines remotely", live: "cebu philippines", based: "cebu philippines", country: "philippines", timezone: "utc remotely", remote: "remotely remote",
    years: "years experience", experience: "years experience", health: "healthcare clinical", medical: "clinical healthcare", doctor: "doctors clinicians", insurance: "insurance singlife", event: "event events weddings", wedding: "weddings event", book: "author publisher", books: "author publisher", test: "tests playwright", testing: "tests playwright", ai: "ai agents assistant",
  };
  // Whole phrases that mean one of the words above
  const SAY = [
    [/mak\w* (things|stuff|it|facts|answers) up|made[- ]up|\blying?\b|\blies\b/g, " hallucinate "],
    [/get in touch|reach out/g, " contact "],
    [/how much|how expensive/g, " price "],
    [/what happens( next| after.*| when.*)?|next steps?|how (does|do|would) (it|this|you|we) (all )?(work|start|begin)( together)?|your process/g, " reply approach business day "],
    [/how (fast|quick\w*|soon|long)( will| do| can| until| before)? you (to )?(reply|respond|answer|get back)|response time/g, " reply usually business day "],
    [/iphones?|ipads?/g, " ios "],
    [/-led\b/g, " "],
  ];
  const plain = (t) => SAY.reduce((s, [a, b]) => s.replace(a, b), t.toLowerCase());
  const stem = (w) => w.replace(/(ational|ization|ations?|ments?|ingly|ings?|edly|ies|ers?|ed|es|s|ly)$/, (m) => (w.length - m.length < 3 ? m : m === "ies" ? "y" : "")).replace(/(.{3})e$/, "$1");
  const words = (t) => (plain(t).match(/[a-z0-9.+#]+/g) || []).map((w) => w.replace(/^\.(?!net)|\.$/g, "")).filter((w) => w.length > 1 && !STOP.has(w)).map(stem);
  const clean = (t) => t.replace(/\s+/g, " ").trim();
  const said = (el) => {
    const c = el.cloneNode(true);
    $$('[aria-hidden="true"], script, svg', c).forEach((n) => n.remove());
    $$("strong", c).forEach((n) => n.prepend(" "));
    return clean(c.textContent);
  };

  let passages = null;
  let df = null;
  let avg = 1;
  const read = () => {
    passages = [];
    const PARTS = ".hero__lead, .section__lead, .pipeline__foot p, .proof > div, .problem__body > p:not(.problem__proof), .gets li, .problem__proof, .step p, .case__text p, .case-row p:not(:has(a)), .product__body p, .facts li, .role li, .wins > div, .about__copy > p, .about__list > div, .contact__copy > p, .contact__mail, .faq details, .site";
    $$(PARTS).forEach((el) => {
      const box = el.closest("section");
      const near = el.closest("details, .problem, .step, .case, .case-row, .product, .small-product, .role, .site");
      const title = near && $("h3, summary, b", near);
      const area = box && $("h1, h2", box);
      let text = said(el);
      if (el.matches("details")) text = said($("p", el));
      if (el.matches(".wins > div, .proof > div")) text = `${said($("dd", el))} ${said($("dt", el))}`;
      if (el.matches(".about__list > div")) text = `${said($("dt", el))}: ${said($("dd", el))}`;
      if (el.matches(".site")) text = `${said($("b", el))}: ${said($("small", el))}`;
      const from = title ? said(title) : area ? said(area) : "Introduction";
      const org = near && $(".role__org", near) ? said($(".role__org", near)) : "";
      if (text.length < 12) return;
      const w = words(text);
      // The heading a passage sits under counts, but less than the passage itself
      const all = [...w, ...w, ...words(`${from} ${org} ${el.matches(".contact__mail") ? "contact email contact email reply" : ""}`)];
      const tf = new Map();
      all.forEach((t) => tf.set(t, (tf.get(t) || 0) + 1));
      passages.push({ el, text, from, org, tf, len: all.length, own: new Set(w) });
    });
    df = new Map();
    passages.forEach((p) => p.tf.forEach((_, t) => df.set(t, (df.get(t) || 0) + 1)));
    avg = passages.reduce((n, p) => n + p.len, 0) / passages.length;
  };

  const search = (question) => {
    if (!passages) read();
    const raw = plain(question).match(/[a-z0-9.+#]+/g) || [];
    const asked = new Map();
    words(question).forEach((t) => asked.set(t, 1));
    raw.forEach((w) => ALSO[w]?.split(" ").forEach((x) => words(x).forEach((t) => asked.has(t) || asked.set(t, 0.55))));
    if (!asked.size) return [];
    // One shared word out of several is a coincidence, not an answer
    const direct = [...asked].filter(([, w]) => w === 1).map(([t]) => t);
    const linked = raw.some((w) => ALSO[w]);
    const enough = (p) => linked || direct.filter((t) => p.tf.has(t)).length / direct.length > 0.34;
    return passages
      .map((p) => {
        let score = 0;
        asked.forEach((weight, t) => {
          const f = p.tf.get(t);
          if (!f) return;
          const idf = Math.log(1 + (passages.length - df.get(t) + 0.5) / (df.get(t) + 0.5));
          score += weight * idf * ((f * 2.3) / (f + 1.3 * (0.35 + (0.65 * p.len) / avg)));
        });
        return { ...p, score };
      })
      .filter((p) => p.score > 2.4 && enough(p))
      .sort((a, b) => b.score - a.score)
      .filter((p, i, all) => all.findIndex((q) => q.text === p.text) === i)
      .filter((p, i, all) => p.score > all[0].score * 0.58)
      .slice(0, 3);
  };

  /* ================================================================ Going there */
  let lit = null;
  const goTo = (el) => {
    lit?.classList.remove("is-cited");
    el.closest("details")?.setAttribute("open", "");
    const r = el.getBoundingClientRect();
    // The 3D tilt shifts what the browser reports, so measure the untilted box
    let y = 0;
    for (let e = el; e; e = e.offsetParent) y += e.offsetTop;
    const h = el.offsetHeight || r.height;
    scrollTo({ top: Math.max(0, y + h / 2 - innerHeight * 0.5), behavior: still || !fx() ? "instant" : "smooth" });
    lit = el;
    setTimeout(() => {
      el.classList.add("is-cited");
      window.__cosmos?.boom(0, 0, 0.9);
    }, still ? 0 : 900);
    setTimeout(() => el.classList.remove("is-cited"), 9000);
  };

  /* ================================================================ The dock */
  const dock = document.createElement("div");
  dock.className = "dock";
  dock.setAttribute("role", "region");
  dock.setAttribute("aria-label", "Page tools");
  dock.innerHTML = `
    <a href="#contact" data-fix><span>Tell me your problem</span></a>
    <button type="button" data-ask><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="8.5" cy="8.5" r="5.5"/><path d="m13 13 5 5"/></svg><span>Ask this page</span></button>
    <button type="button" data-auto aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 3.5v13l11-6.5z"/></svg><span>Autopilot</span></button>
    <button type="button" data-listen aria-pressed="false"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 8v4M7 4.5v11M11 7v6M15 3v14"/></svg><span>Listen</span></button>`;
  document.body.append(dock);
  // The main button follows the reader: beside a problem, it offers to fix that one
  const fix = $("[data-fix]", dock);
  const FIXES = { answers: "Fix my search", manual: "Fix our manual work", slow: "Fix my slow app", mobile: "Build my app", website: "Fix my website", trust: "Fix our AI process" };
  const here = new IntersectionObserver((es) => es.forEach((e) => {
    const key = e.target.dataset.problem;
    if (e.isIntersecting) {
      fix.dataset.pick = key;
      fix.firstElementChild.textContent = FIXES[key];
    } else if (fix.dataset.pick === key) {
      delete fix.dataset.pick;
      fix.firstElementChild.textContent = "Tell me your problem";
    }
  }), { rootMargin: "-50% 0px -50% 0px" });
  $$("[data-problem]").forEach((el) => here.observe(el));
  new IntersectionObserver(([e]) => (fix.hidden = e.isIntersecting)).observe($("#contact"));
  const plainDock = () => $$("[data-auto], [data-listen]", dock).forEach((b) => b.remove());
  if (!fx()) plainDock();
  addEventListener("fx-lost", () => {
    stopAuto();
    if (audio) listen();
    plainDock();
  });

  const box = document.createElement("dialog");
  box.className = "ask";
  box.setAttribute("aria-labelledby", "ask-title");
  box.innerHTML = `
    <form class="ask__form">
      <h2 id="ask-title">Ask this page</h2>
      <button type="button" class="ask__close" aria-label="Close"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M4 4l12 12M16 4 4 16"/></svg></button>
      <label for="ask-q">Your question about Vince's work</label>
      <div class="ask__row"><input id="ask-q" type="text" autocomplete="off" enterkeyhint="search" maxlength="160" /><button class="btn btn--primary" type="submit">Ask</button></div>
    </form>
    <div class="ask__try" role="group" aria-label="Example questions"></div>
    <div class="ask__out" aria-live="polite"></div>
    <p class="ask__how">Every answer is quoted from this page, word for word. Nothing is made up and nothing you type leaves your device.</p>`;
  document.body.append(box);
  const input = $("input", box);
  const out = $(".ask__out", box);
  ["Has Vince led a team?", "How do you stop AI making things up?", "Is Vince available?"].forEach((q) => {
    const b = Object.assign(document.createElement("button"), { type: "button", textContent: q });
    b.addEventListener("click", () => {
      input.value = q;
      answer(q);
    });
    $(".ask__try", box).append(b);
  });

  let turn = 0;
  const answer = (q) => {
    const id = ++turn;
    const hits = search(q);
    out.replaceChildren();
    window.__cosmos?.boom(0, 0.1, 0.7);
    if (!hits.length) {
      out.innerHTML = `<p class="ask__none">This page doesn't answer that, so I won't guess. Ask Vince directly: <a href="mailto:vagenodipa@gmail.com">vagenodipa@gmail.com</a></p>`;
      return;
    }
    hits.forEach((h, i) => {
      const art = document.createElement("article");
      art.className = i ? "ask__more" : "ask__best";
      const quote = document.createElement("blockquote");
      quote.textContent = h.text;
      const src = document.createElement("p");
      src.className = "ask__src";
      src.textContent = h.org && h.org !== h.from ? `${h.from}, ${h.org}` : h.from;
      const go = Object.assign(document.createElement("button"), { type: "button", textContent: "Take me there" });
      go.setAttribute("aria-label", `Take me there: ${h.from}`);
      go.addEventListener("click", () => {
        box.close();
        goTo(h.el);
      });
      art.append(quote, src, go);
      out.append(art);
      if (!i && !still && fx()) {
        // The quote lands word by word; the full text is there for screen readers at once
        const parts = h.text.split(/(?<= )/);
        quote.replaceChildren(...parts.map((t, n) => {
          const s = Object.assign(document.createElement("span"), { textContent: t });
          s.style.animationDelay = `${Math.min(n * 22, 900)}ms`;
          return s;
        }));
      }
    });
    if (id === turn) out.scrollTop = 0;
  };
  $("form", box).addEventListener("submit", (e) => {
    e.preventDefault();
    if (input.value.trim()) answer(input.value);
  });
  $(".ask__close", box).addEventListener("click", () => box.close());
  box.addEventListener("click", (e) => e.target === box && box.close());
  const open = () => {
    stopAuto();
    if (!box.open) box.showModal();
    input.focus();
  };
  $("[data-ask]", dock).addEventListener("click", open);
  addEventListener("keydown", (e) => {
    if (e.key !== "/" || e.ctrlKey || e.metaKey || e.altKey || e.target.closest?.("input, textarea, [contenteditable]")) return;
    e.preventDefault();
    open();
  });

  /* ================================================================ Autopilot */
  let auto = 0;
  const autoBtn = $("[data-auto]", dock);
  function stopAuto() {
    if (!auto) return;
    cancelAnimationFrame(auto);
    auto = 0;
    autoBtn.setAttribute("aria-pressed", "false");
    $("span", autoBtn).textContent = "Autopilot";
    document.documentElement.style.scrollBehavior = "";
  }
  const fly = () => {
    if (auto) return stopAuto();
    document.documentElement.style.scrollBehavior = "auto";
    autoBtn.setAttribute("aria-pressed", "true");
    $("span", autoBtn).textContent = "Stop";
    let y = scrollY;
    let last = performance.now();
    let pace = 0;
    const heroEnd = $(".hero").offsetHeight;
    const step = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      const end = document.documentElement.scrollHeight - innerHeight;
      // Quick through open space, slow where there is something to read
      const want = y < heroEnd - innerHeight ? 0.32 : 0.24;
      pace += (want - pace) * dt * 1.5;
      y = Math.min(end, y + pace * innerHeight * dt);
      scrollTo(0, y);
      if (y >= end - 1) return stopAuto();
      auto = requestAnimationFrame(step);
    };
    auto = requestAnimationFrame(step);
  };
  autoBtn?.addEventListener("click", fly);
  ["wheel", "touchstart", "keydown", "mousedown"].forEach((t) => addEventListener(t, (e) => auto && !e.target.closest?.("[data-auto]") && stopAuto(), { passive: true }));

  /* ================================================================ Listen
     Eight notes swell and fade like slow tides. The pointer and the place on the page
     decide which ones are loudest, and scrolling fast opens the sound up. */
  const listenBtn = $("[data-listen]", dock);
  let audio = null;
  const listen = () => {
    if (!window.__cosmos) return;
    if (audio) {
      const a = audio;
      audio = null;
      clearInterval(a.timer);
      a.master.gain.setTargetAtTime(0, a.ctx.currentTime, 0.25);
      setTimeout(() => a.ctx.close(), 1200);
      listenBtn.setAttribute("aria-pressed", "false");
      $("span", listenBtn).textContent = "Listen";
      return;
    }
    const ctx = new AudioContext();
    const master = ctx.createGain();
    const tone = ctx.createBiquadFilter();
    const echo = ctx.createDelay(1);
    const back = ctx.createGain();
    tone.type = "lowpass";
    tone.frequency.value = 900;
    echo.delayTime.value = 0.42;
    back.gain.value = 0.45;
    master.gain.value = 0;
    master.gain.setTargetAtTime(0.16, ctx.currentTime, 0.8);
    tone.connect(master);
    tone.connect(echo);
    echo.connect(back);
    back.connect(echo);
    echo.connect(master);
    master.connect(ctx.destination);
    const notes = [55, 82.41, 110, 146.83, 164.81, 220, 246.94, 329.63].map((f, i) => {
      const g = ctx.createGain();
      g.gain.value = 0;
      [0, 1].forEach((k) => {
        const o = ctx.createOscillator();
        o.type = i < 3 ? "triangle" : "sine";
        o.frequency.value = f;
        o.detune.value = k ? 5 + i : -5;
        o.connect(g);
        o.start();
      });
      g.connect(tone);
      return g;
    });
    let was = scrollY;
    const timer = setInterval(() => {
      const t = performance.now() / 1000;
      const m = window.__cosmos.mouse;
      const depth = scrollY / innerHeight;
      const speed = Math.min(1, Math.abs(scrollY - was) / innerHeight / 0.25);
      was = scrollY;
      tone.frequency.setTargetAtTime(700 + speed * 2600, ctx.currentTime, 0.2);
      notes.forEach((g, i) => {
        const v = Math.sin(t * (0.13 + i * 0.041) + i * 1.9 + m.tx * 1.4 - m.ty * (0.4 + i * 0.15) + depth * (0.35 + i * 0.11));
        g.gain.setTargetAtTime(Math.max(0, v) ** 2 * (i < 2 ? 0.34 : 0.2), ctx.currentTime, 0.28);
      });
    }, 120);
    audio = { ctx, master, timer };
    listenBtn.setAttribute("aria-pressed", "true");
    $("span", listenBtn).textContent = "Mute";
  };
  listenBtn?.addEventListener("click", listen);
  document.addEventListener("visibilitychange", () => audio && (document.hidden ? audio.ctx.suspend() : audio.ctx.resume()));

  /* The dock waits until the hero's own buttons have left */
  const show = () => dock.classList.toggle("is-up", scrollY > innerHeight * 0.35);
  addEventListener("scroll", show, { passive: true });
  show();
  window.__ask = search;
})();
