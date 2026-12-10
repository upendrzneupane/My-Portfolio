/**
 * Upendra Neupane — portfolio interactions
 * Preloader, smooth scroll, custom cursor, 3D tilt, 3D type, skill globe,
 * scroll animations, filters and the contact form.
 * The 3D mountain scene lives in scene.js.
 */
(function () {
  "use strict";

  const root = document.documentElement;
  const reduceMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const finePointer = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
  const gsap = window.gsap;
  const ScrollTrigger = window.ScrollTrigger;
  const canAnimate = !!(gsap && ScrollTrigger) && !reduceMotion;
  if (gsap && ScrollTrigger) gsap.registerPlugin(ScrollTrigger);

  // Formspree form that emails you (quiz answers, coffee notes and the contact form)
  const FORM_ENDPOINT = "https://formspree.io/f/xgvonbgv";

  const $ = (sel, ctx = document) => ctx.querySelector(sel);
  const $$ = (sel, ctx = document) => Array.from(ctx.querySelectorAll(sel));
  const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
  const lerp = (a, b, t) => a + (b - a) * t;

  // Shared state, read by scene.js
  const UN = (window.UN = window.UN || {});
  UN.reduceMotion = reduceMotion;
  UN.finePointer = finePointer;
  UN.pointer = { x: innerWidth / 2, y: innerHeight / 2, sx: innerWidth / 2, sy: innerHeight / 2, speed: 0, lens: false, moved: false };

  /* ------------------------------------------------------------------
   * Small content helpers
   * ------------------------------------------------------------------ */
  $$("[data-year]").forEach((el) => (el.textContent = new Date().getFullYear()));
  $$("[data-age]").forEach((el) => {
    const born = new Date(el.dataset.age);
    const now = new Date();
    let age = now.getFullYear() - born.getFullYear();
    const m = now.getMonth() - born.getMonth();
    if (m < 0 || (m === 0 && now.getDate() < born.getDate())) age--;
    el.textContent = age;
  });

  /* ------------------------------------------------------------------
   * Split headings into characters (for 3D letter animations)
   * ------------------------------------------------------------------ */
  function splitChars(el) {
    if (el.dataset.splitDone) return;
    el.setAttribute("aria-label", el.textContent.replace(/\s+/g, " ").trim());
    const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    const nodes = [];
    while (walker.nextNode()) nodes.push(walker.currentNode);
    nodes.forEach((node) => {
      const frag = document.createDocumentFragment();
      node.textContent.split(/(\s+)/).forEach((part) => {
        if (!part) return;
        if (/^\s+$/.test(part)) {
          frag.appendChild(document.createTextNode(" "));
          return;
        }
        const word = document.createElement("span");
        word.className = "split-word";
        word.setAttribute("aria-hidden", "true");
        for (const ch of part) {
          const c = document.createElement("span");
          c.className = "split-char";
          c.textContent = ch;
          word.appendChild(c);
        }
        frag.appendChild(word);
      });
      node.parentNode.replaceChild(frag, node);
    });
    el.dataset.splitDone = "1";
  }
  $$("[data-split]").forEach(splitChars);

  /* ------------------------------------------------------------------
   * Smooth scrolling (Lenis)
   * ------------------------------------------------------------------ */
  let lenis = null;
  if (!reduceMotion && window.Lenis) {
    lenis = new window.Lenis({ lerp: 0.1, smoothWheel: true });
    if (gsap && ScrollTrigger) {
      lenis.on("scroll", ScrollTrigger.update);
      gsap.ticker.add((time) => lenis.raf(time * 1000));
      gsap.ticker.lagSmoothing(0);
    } else {
      const raf = (t) => {
        lenis.raf(t);
        requestAnimationFrame(raf);
      };
      requestAnimationFrame(raf);
    }
  }
  UN.lenis = lenis;
  UN.scrollY = () => (lenis ? lenis.scroll : window.scrollY);

  function scrollToTarget(target) {
    if (lenis) lenis.scrollTo(target, { duration: 1.5 });
    else target.scrollIntoView({ behavior: reduceMotion ? "auto" : "smooth" });
  }

  document.addEventListener("click", (e) => {
    const link = e.target.closest('a[href^="#"]');
    if (!link) return;
    const id = link.getAttribute("href");
    if (id.length < 2) return;
    const target = document.querySelector(id);
    if (!target) return;
    e.preventDefault();
    closeMenu();
    scrollToTarget(id === "#hero" ? 0 : target);
    if (history.replaceState) history.replaceState(null, "", id);
  });

  /* ------------------------------------------------------------------
   * Header: always visible, turns solid after scrolling
   * Scroll progress bar
   * ------------------------------------------------------------------ */
  const header = $("#header");
  const progress = $(".scroll-progress span");

  function onScroll(y) {
    header.classList.toggle("is-scrolled", y > 40);
    const max = root.scrollHeight - innerHeight;
    const prog = lenis ? lenis.progress || 0 : max > 0 ? y / max : 0;
    if (progress) progress.style.setProperty("--p", clamp(prog, 0, 1).toFixed(4));
  }
  if (lenis) lenis.on("scroll", (l) => onScroll(l.scroll));
  else window.addEventListener("scroll", () => onScroll(window.scrollY), { passive: true });
  onScroll(window.scrollY);

  // Active nav link
  const navLinks = $$(".site-nav a, .mobile-menu-links a");
  const sectionObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (!entry.isIntersecting) return;
        const id = "#" + entry.target.id;
        navLinks.forEach((a) => a.classList.toggle("is-active", a.getAttribute("href") === id));
      });
    },
    { rootMargin: "-45% 0px -50% 0px" }
  );
  $$("main > section[id]").forEach((s) => sectionObserver.observe(s));

  /* ------------------------------------------------------------------
   * Mobile menu
   * ------------------------------------------------------------------ */
  const menuBtn = $(".menu-toggle");
  const menu = $("#mobile-menu");

  function openMenu() {
    menu.hidden = false;
    requestAnimationFrame(() => menu.classList.add("is-open"));
    document.body.classList.add("menu-open");
    menuBtn.setAttribute("aria-expanded", "true");
    menuBtn.querySelector(".visually-hidden").textContent = "Close menu";
    if (lenis) lenis.stop();
    if (canAnimate) gsap.from($$(".mobile-menu-links li, .mobile-menu-actions, .mobile-menu-contact, .mobile-menu-social", menu), { y: 20, opacity: 0, stagger: 0.05, duration: 0.7, delay: 0.15, ease: "power3.out", clearProps: "all" });
  }
  function closeMenu() {
    if (!document.body.classList.contains("menu-open")) return;
    menu.classList.remove("is-open");
    document.body.classList.remove("menu-open");
    menuBtn.setAttribute("aria-expanded", "false");
    menuBtn.querySelector(".visually-hidden").textContent = "Open menu";
    if (lenis) lenis.start();
    setTimeout(() => {
      if (!menu.classList.contains("is-open")) menu.hidden = true;
    }, reduceMotion ? 0 : 700);
  }
  menuBtn.addEventListener("click", () => (document.body.classList.contains("menu-open") ? closeMenu() : openMenu()));
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") closeMenu();
  });
  window.addEventListener("resize", () => {
    if (innerWidth > 1024) closeMenu();
  });

  /* ------------------------------------------------------------------
   * Pointer tracking (always) + custom cursor (mouse only)
   * ------------------------------------------------------------------ */
  const P = UN.pointer;
  window.addEventListener(
    "pointermove",
    (e) => {
      const dx = e.clientX - P.x;
      const dy = e.clientY - P.y;
      P.speed = Math.max(P.speed, Math.hypot(dx, dy));
      P.x = e.clientX;
      P.y = e.clientY;
      P.moved = true;
    },
    { passive: true }
  );

  const cursor = $(".cursor");
  if (finePointer && cursor) {
    document.body.classList.add("has-cursor");
    cursor.classList.add("is-hidden");
    const ring = $(".cursor-ring", cursor);
    const dot = $(".cursor-dot", cursor);
    const label = $(".cursor-label", cursor);
    let shown = false;
    let state = "";

    window.addEventListener(
      "pointermove",
      (e) => {
        if (e.pointerType && e.pointerType !== "mouse") return;
        if (!shown) {
          shown = true;
          P.sx = e.clientX;
          P.sy = e.clientY;
          cursor.classList.remove("is-hidden");
        }
      },
      { passive: true }
    );
    document.addEventListener("mouseout", (e) => {
      if (!e.relatedTarget) {
        shown = false;
        cursor.classList.add("is-hidden");
        P.lens = false;
      }
    });
    window.addEventListener("pointerdown", (e) => {
      if (e.pointerType !== "mouse") return;
      cursor.classList.add("is-down");
      if (!reduceMotion) {
        const r = document.createElement("span");
        r.className = "cursor-ripple";
        r.style.left = e.clientX + "px";
        r.style.top = e.clientY + "px";
        document.body.appendChild(r);
        r.addEventListener("animationend", () => r.remove());
      }
    });
    window.addEventListener("pointerup", () => cursor.classList.remove("is-down"));

    function setState(next, text) {
      if (next === state && (!text || label.textContent === text)) return;
      cursor.classList.remove("is-link", "is-label", "is-text", "is-lens");
      if (next) cursor.classList.add(next);
      if (text) label.textContent = text;
      state = next;
      P.lens = next === "is-lens";
    }

    document.addEventListener("pointerover", (e) => {
      const t = e.target;
      if (!(t instanceof Element)) return;
      const labelled = t.closest("[data-cursor]");
      const field = t.closest("input, textarea, select, [contenteditable='true']");
      const link = t.closest("a, button, label, [role='button'], summary");
      if (field) setState("is-text");
      else if (labelled && (!link || !labelled.contains(link) || link === labelled)) setState("is-label", labelled.dataset.cursor);
      else if (link) setState("is-link");
      else if (t.closest(".hero") && UN.webgl) setState("is-lens");
      else setState("");
    });

    const loop = () => {
      P.sx = lerp(P.sx, P.x, 0.2);
      P.sy = lerp(P.sy, P.y, 0.2);
      ring.style.transform = `translate3d(${P.sx}px, ${P.sy}px, 0) translate(-50%, -50%)`;
      dot.style.transform = `translate3d(${P.x}px, ${P.y}px, 0) translate(-50%, -50%)`;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  } else {
    // Touch: keep a smoothed pointer for the 3D scene anyway
    const loop = () => {
      P.sx = lerp(P.sx, P.x, 0.15);
      P.sy = lerp(P.sy, P.y, 0.15);
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  }

  /* ------------------------------------------------------------------
   * Magnetic buttons
   * ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$("[data-magnetic]").forEach((el) => {
      const strength = el.classList.contains("btn") ? 0.25 : 0.4;
      el.addEventListener("pointermove", (e) => {
        const r = el.getBoundingClientRect();
        const x = e.clientX - (r.left + r.width / 2);
        const y = e.clientY - (r.top + r.height / 2);
        el.style.transform = `translate(${x * strength}px, ${y * strength}px)`;
      });
      el.addEventListener("pointerleave", () => (el.style.transform = ""));
    });
  }

  /* ------------------------------------------------------------------
   * 3D tilt (portrait and project cards)
   * ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    $$("[data-tilt]").forEach((card) => {
      const inner = card.firstElementChild;
      const max = parseFloat(card.dataset.tiltMax) || 8;
      card.addEventListener("pointermove", (e) => {
        const r = card.getBoundingClientRect();
        const px = clamp((e.clientX - r.left) / r.width, 0, 1);
        const py = clamp((e.clientY - r.top) / r.height, 0, 1);
        inner.style.transform = `rotateX(${((0.5 - py) * max * 2).toFixed(2)}deg) rotateY(${((px - 0.5) * max * 2).toFixed(2)}deg)`;
        card.style.setProperty("--gx", (px * 100).toFixed(1) + "%");
        card.style.setProperty("--gy", (py * 100).toFixed(1) + "%");
        card.classList.add("is-tilting");
      });
      card.addEventListener("pointerleave", () => {
        inner.style.transform = "";
        card.classList.remove("is-tilting");
      });
    });
  }

  /* ------------------------------------------------------------------
   * 3D type: Tilt Warp letters turn toward the cursor
   * ------------------------------------------------------------------ */
  if (finePointer && !reduceMotion) {
    // only the big name in the hero and footer follow the cursor; headings stay still
    const tiltEls = $$(".hero-title, .footer-name");
    const visible = new Set();
    const io = new IntersectionObserver((entries) => {
      entries.forEach((en) => (en.isIntersecting ? visible.add(en.target) : visible.delete(en.target)));
    });
    tiltEls.forEach((el) => {
      el._rx = 0;
      el._ry = 0;
      io.observe(el);
    });
    const tick = () => {
      if (P.moved) {
        visible.forEach((el) => {
          const r = el.getBoundingClientRect();
          const big = el.classList.contains("hero-title");
          const lim = big ? 22 : 30;
          const dx = (P.sx - (r.left + r.width / 2)) / innerWidth;
          const dy = (P.sy - (r.top + r.height / 2)) / innerHeight;
          const ty = clamp(dx * 80, -lim, lim);
          const tx = clamp(-dy * 70, -lim, lim);
          el._ry = lerp(el._ry, ty, 0.08);
          el._rx = lerp(el._rx, tx, 0.08);
          el.style.setProperty("--yrot", el._ry.toFixed(1));
          el.style.setProperty("--xrot", el._rx.toFixed(1));
        });
      }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }

  /* ------------------------------------------------------------------
   * Photo deck in About: click to send the front photo to the back
   * ------------------------------------------------------------------ */
  (function initDeck() {
    const deck = $(".photo-deck");
    if (!deck) return;
    const dots = $$(".deck-dots span");
    let busy = false;
    let current = 0;
    const cardsInOrder = () => $$(".deck-card", deck).sort((a, b) => a.dataset.pos - b.dataset.pos);
    const restack = (cards) =>
      cards.forEach((c, i) => {
        c.dataset.pos = i;
        c.style.setProperty("--i", i);
      });

    deck.addEventListener("click", () => {
      const cards = cardsInOrder();
      if (busy || cards.length < 2) return;
      busy = true;
      const front = cards[0];
      const finish = () => {
        front.classList.remove("is-leaving");
        restack(cards.slice(1).concat(front));
        current = (current + 1) % cards.length;
        dots.forEach((d, i) => d.classList.toggle("is-active", i === current));
        setTimeout(() => (busy = false), reduceMotion ? 0 : 500);
      };
      if (reduceMotion) return finish();
      front.classList.add("is-leaving");
      setTimeout(finish, 450);
    });
    if (dots.length) {
      const count = $$(".deck-card", deck).length;
      dots.forEach((d, i) => (d.hidden = i >= count));
      if (count < 2) dots.forEach((d) => (d.hidden = true));
    }
  })();

  /* ------------------------------------------------------------------
   * Skill globe: tags on a sphere you can drag
   * ------------------------------------------------------------------ */
  (function initGlobe() {
    const globe = $("#skill-globe");
    if (!globe) return;
    const items = $$("li", globe);
    const n = items.length;
    const golden = Math.PI * (3 - Math.sqrt(5));
    const pts = items.map((el, i) => {
      const y = 1 - (i / (n - 1)) * 2;
      const rad = Math.sqrt(1 - y * y);
      const th = golden * i;
      return { el, x: Math.cos(th) * rad, y, z: Math.sin(th) * rad };
    });

    const rings = document.createElement("div");
    rings.className = "globe-rings";
    rings.setAttribute("aria-hidden", "true");
    rings.innerHTML = "<i></i><i></i><i></i><i></i><i></i>";
    globe.prepend(rings);
    root.classList.add("globe-ready");

    let R = 0;
    const PERSP = 640;
    const measure = () => (R = globe.clientWidth * 0.38);
    measure();
    window.addEventListener("resize", measure);

    let ax = -0.35;
    let ay = 0;
    let vx = 0;
    let vy = reduceMotion ? 0 : 0.0035;
    const idle = reduceMotion ? 0 : 0.0035;
    let dragging = false;
    let lx = 0;
    let ly = 0;
    let running = true;

    globe.addEventListener("pointerdown", (e) => {
      dragging = true;
      lx = e.clientX;
      ly = e.clientY;
      globe.setPointerCapture(e.pointerId);
    });
    globe.addEventListener("pointermove", (e) => {
      if (!dragging) return;
      vy = (e.clientX - lx) * 0.006;
      vx = -(e.clientY - ly) * 0.006;
      lx = e.clientX;
      ly = e.clientY;
      if (reduceMotion) render();
    });
    const end = () => (dragging = false);
    globe.addEventListener("pointerup", end);
    globe.addEventListener("pointercancel", end);

    new IntersectionObserver((en) => (running = en[0].isIntersecting)).observe(globe);

    function render() {
      ax += vx;
      ay += vy;
      ax = clamp(ax, -1.2, 1.2);
      const cy = Math.cos(ay), sy = Math.sin(ay), cx = Math.cos(ax), sx = Math.sin(ax);
      for (const p of pts) {
        const x1 = p.x * cy + p.z * sy;
        const z1 = -p.x * sy + p.z * cy;
        const y2 = p.y * cx - z1 * sx;
        const z2 = p.y * sx + z1 * cx;
        const s = PERSP / (PERSP - z2 * R);
        const depth = (z2 + 1) / 2;
        p.el.style.transform = `translate(-50%, -50%) translate3d(${(x1 * R * s).toFixed(1)}px, ${(y2 * R * s).toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
        p.el.style.opacity = (0.22 + depth * 0.78).toFixed(2);
        p.el.style.zIndex = Math.round(depth * 100);
        p.el.style.color = depth > 0.82 ? "var(--marigold)" : "";
      }
      rings.style.transform = `rotateX(${ax}rad) rotateY(${ay}rad)`;
    }

    const tick = () => {
      if (running) {
        if (!dragging) {
          vx = lerp(vx, 0, 0.05);
          vy = lerp(vy, idle, 0.03);
        }
        render();
      }
      requestAnimationFrame(tick);
    };
    render();
    requestAnimationFrame(tick);
  })();

  /* ------------------------------------------------------------------
   * Skill bars and counters (fill when visible)
   * ------------------------------------------------------------------ */
  const once = (el, fn, margin = "0px 0px -15% 0px") => {
    const io = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting) {
          fn();
          io.disconnect();
        }
      },
      { rootMargin: margin }
    );
    io.observe(el);
  };


  $$("[data-count]").forEach((el) => {
    const end = parseInt(el.dataset.count, 10) || 0;
    if (!gsap || reduceMotion) return;
    el.textContent = "0";
    once(el, () => {
      const obj = { v: 0 };
      gsap.to(obj, { v: end, duration: 1.8, ease: "power2.out", onUpdate: () => (el.textContent = Math.round(obj.v)) });
    });
  });

  /* ------------------------------------------------------------------
   * Project filters
   * ------------------------------------------------------------------ */
  const filterBtns = $$(".work-filters button");
  const cards = $$(".work-card");
  const empty = $("[data-empty]");
  filterBtns.forEach((btn) => {
    btn.addEventListener("click", () => {
      const f = btn.dataset.filter;
      filterBtns.forEach((b) => {
        b.classList.toggle("is-active", b === btn);
        b.setAttribute("aria-pressed", b === btn ? "true" : "false");
      });
      let shown = 0;
      cards.forEach((c) => {
        const match = f === "*" || c.dataset.category === f;
        c.hidden = !match;
        if (match) shown++;
      });
      if (empty) empty.hidden = shown > 0;
      if (canAnimate) {
        const targets = shown ? cards.filter((c) => !c.hidden) : [empty];
        gsap.fromTo(targets, { y: 30, opacity: 0 }, { y: 0, opacity: 1, duration: 0.7, stagger: 0.07, ease: "power3.out", clearProps: "transform,opacity" });
      }
      if (ScrollTrigger) ScrollTrigger.refresh();
    });
  });

  /* ------------------------------------------------------------------
   * Lightbox for project previews
   * ------------------------------------------------------------------ */
  if (window.GLightbox) window.GLightbox({ selector: ".glightbox" });
  // If a project screenshot is missing, open the live site instead of an empty preview
  window.addEventListener(
    "click",
    (e) => {
      const media = e.target.closest(".work-media.is-missing");
      if (!media) return;
      e.preventDefault();
      e.stopImmediatePropagation();
      const site = media.closest(".work-card").querySelector(".work-link");
      if (site) window.open(site.href, "_blank", "noopener");
    },
    true
  );

  /* ------------------------------------------------------------------
   * Send fields to your email through Formspree
   * ------------------------------------------------------------------ */
  function sendToEmail(fields) {
    if (!window.fetch) return Promise.resolve(false);
    const data = new FormData();
    Object.keys(fields).forEach((k) => data.append(k, fields[k]));
    return fetch(FORM_ENDPOINT, { method: "POST", body: data, headers: { Accept: "application/json" } })
      .then((r) => r.ok)
      .catch(() => false);
  }
  const nepalTime = () => {
    try {
      return new Date().toLocaleString("en-GB", { timeZone: "Asia/Kathmandu" }) + " (Nepal time)";
    } catch (e) {
      return new Date().toString();
    }
  };
  const store = {
    get(k) {
      try { return window.localStorage.getItem(k); } catch (e) { return null; }
    },
    set(k, v) {
      try { window.localStorage.setItem(k, v); } catch (e) { /* storage blocked */ }
    },
  };

  /* ------------------------------------------------------------------
   * Buy me a coffee: eSewa QR in a dialog, thank-you with confetti
   * ------------------------------------------------------------------ */
  (function initCoffee() {
    const dlg = $("#coffee");
    if (!dlg) return;
    const supported = typeof dlg.showModal === "function";
    const pay = $('[data-step="pay"]', dlg);
    const thanks = $('[data-step="thanks"]', dlg);
    const form = $("#coffee-form", dlg);
    const nameOut = $("[data-thanks-name]", dlg);
    const canvas = $(".confetti", dlg);
    const cursorEl = $(".cursor");
    let confettiFrame = 0;

    function open() {
      if (!supported) {
        window.open("assets/img/esewa-qr.png", "_blank", "noopener");
        return;
      }
      closeMenu();
      pay.hidden = false;
      thanks.hidden = true;
      if (cursorEl) dlg.appendChild(cursorEl); // keep the custom cursor above the dialog
      dlg.showModal();
      if (lenis) lenis.stop();
      root.classList.add("modal-open");
    }
    function close() {
      if (dlg.open) dlg.close();
    }
    dlg.addEventListener("close", () => {
      if (cursorEl) document.body.appendChild(cursorEl);
      if (lenis) lenis.start();
      root.classList.remove("modal-open");
      cancelAnimationFrame(confettiFrame);
      const ctx = canvas.getContext("2d");
      ctx.clearRect(0, 0, canvas.width, canvas.height);
    });

    document.addEventListener("click", (e) => {
      if (e.target.closest("[data-coffee]")) {
        e.preventDefault();
        open();
      } else if (e.target.closest("[data-coffee-close]")) close();
    });
    dlg.addEventListener("click", (e) => {
      if (e.target === dlg) close(); // click on the dimmed background
    });

    // Copy eSewa ID
    $$("[data-copy]", dlg).forEach((btn) => {
      const label = $("span", btn);
      btn.addEventListener("click", async () => {
        const text = btn.dataset.copy;
        let ok = false;
        try {
          await navigator.clipboard.writeText(text);
          ok = true;
        } catch (e) {
          const t = document.createElement("textarea");
          t.value = text;
          dlg.appendChild(t);
          t.select();
          try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
          t.remove();
        }
        label.textContent = ok ? "Copied" : "Copy failed";
        btn.classList.toggle("is-done", ok);
        setTimeout(() => {
          label.textContent = "Copy ID";
          btn.classList.remove("is-done");
        }, 2000);
      });
    });

    // "I've sent a coffee": thank the visitor and let you know by email
    form.addEventListener("submit", (e) => {
      e.preventDefault();
      const name = form.name.value.trim().slice(0, 60);
      nameOut.textContent = name ? ", " + name : "";
      sendToEmail({
        _subject: name ? "☕ " + name + " says they sent you a coffee on eSewa" : "☕ Someone says they sent you a coffee on eSewa",
        Name: name || "Not given",
        Note: "Sent from the Buy me a coffee button. Check your eSewa app to confirm the payment.",
        "Sent at": nepalTime(),
      });
      pay.hidden = true;
      thanks.hidden = false;
      form.reset();
      $(".coffee-title", thanks).focus();
      confetti();
    });

    function confetti() {
      if (reduceMotion) return;
      const ctx = canvas.getContext("2d");
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const W = innerWidth;
      const H = innerHeight;
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const colors = ["#2F6FDB", "#F1EFE8", "#D7263D", "#2E9E5B", "#F4C430"]; // prayer flags
      const parts = Array.from({ length: 170 }, (_, i) => ({
        x: W / 2 + (Math.random() - 0.5) * 160,
        y: H * 0.42,
        vx: (Math.random() - 0.5) * 17,
        vy: -Math.random() * 15 - 5,
        w: 8 + Math.random() * 8,
        h: 11 + Math.random() * 9,
        r: Math.random() * Math.PI * 2,
        vr: (Math.random() - 0.5) * 0.3,
        f: Math.random() * Math.PI * 2,
        vf: 0.08 + Math.random() * 0.18,
        c: colors[i % colors.length],
      }));
      const start = performance.now();
      const life = 3400;
      cancelAnimationFrame(confettiFrame);
      const step = (now) => {
        const t = now - start;
        ctx.clearRect(0, 0, W, H);
        ctx.globalAlpha = Math.max(0, 1 - Math.max(0, t - life * 0.6) / (life * 0.4));
        for (const p of parts) {
          p.vy += 0.32;
          p.vx *= 0.985;
          p.vy *= 0.985;
          p.x += p.vx;
          p.y += p.vy;
          p.r += p.vr;
          p.f += p.vf;
          ctx.save();
          ctx.translate(p.x, p.y);
          ctx.rotate(p.r);
          ctx.scale(1, Math.cos(p.f)); // flips like a little flag in 3D
          ctx.fillStyle = p.c;
          ctx.fillRect(-p.w / 2, -p.h / 2, p.w, p.h);
          ctx.restore();
        }
        if (t < life) confettiFrame = requestAnimationFrame(step);
        else ctx.clearRect(0, 0, W, H);
      };
      confettiFrame = requestAnimationFrame(step);
    }
  })();

  /* ------------------------------------------------------------------
   * Contact form (Formspree, sent without leaving the page)
   * ------------------------------------------------------------------ */
  const form = $("#contact-form");
  if (form && window.fetch) {
    const status = $(".form-status", form);
    const submit = $("button[type='submit']", form);
    form.addEventListener("submit", async (e) => {
      e.preventDefault();
      status.className = "form-status";
      status.textContent = "Sending your message…";
      submit.disabled = true;
      try {
        const res = await fetch(form.action, { method: "POST", body: new FormData(form), headers: { Accept: "application/json" } });
        if (!res.ok) throw new Error("Request failed");
        form.reset();
        status.classList.add("is-success");
        status.textContent = "Message sent. I'll reply to your email soon.";
      } catch (err) {
        status.classList.add("is-error");
        status.textContent = "Your message didn't send. Check your connection and try again, or email upendraneupane344@gmail.com.";
      } finally {
        submit.disabled = false;
      }
    });
  }

  /* ------------------------------------------------------------------
   * Scroll animations
   * ------------------------------------------------------------------ */
  function initScrollAnimations() {
    if (!canAnimate) return;

    $$(".section-heading[data-split]").forEach((h) => {
      gsap.from($$(".split-char", h), {
        opacity: 0,
        yPercent: 55,
        fontVariationSettings: '"XROT" -40, "YROT" 45',
        duration: 1.1,
        ease: "expo.out",
        stagger: 0.028,
        clearProps: "opacity,transform,fontVariationSettings",
        scrollTrigger: { trigger: h, start: "top 86%", once: true },
      });
    });

    $$("[data-reveal]").forEach((el) => {
      gsap.from(el, {
        y: 32,
        opacity: 0,
        duration: 1,
        ease: "power3.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: el, start: "top 90%", once: true },
      });
    });

    $$("[data-reveal-group]").forEach((group) => {
      gsap.from(group.children, {
        y: 24,
        opacity: 0,
        duration: 0.8,
        ease: "power3.out",
        stagger: 0.07,
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: group, start: "top 90%", once: true },
      });
    });

    // Hand-drawn arrows draw themselves in
    $$(".hand-arrow").forEach((svg) => {
      const paths = $$("path", svg);
      paths.forEach((p) => {
        const l = p.getTotalLength();
        p.style.strokeDasharray = l;
        p.style.strokeDashoffset = l;
      });
      if (svg.closest(".hero")) return; // drawn by the intro instead
      gsap.to(paths, {
        strokeDashoffset: 0,
        duration: 0.7,
        stagger: 0.35,
        ease: "power2.inOut",
        delay: 0.3,
        scrollTrigger: { trigger: svg, start: "top 85%", once: true },
      });
    });

    // The portrait rises out of the page in 3D
    gsap.from(".portrait-inner", {
      rotateY: -28,
      rotateX: 12,
      y: 60,
      opacity: 0,
      duration: 1.4,
      ease: "expo.out",
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: ".portrait", start: "top 82%", once: true },
    });

    // Project cards flip up into place
    $$(".work-card").forEach((card) => {
      gsap.from(card.firstElementChild, {
        rotateX: 18,
        y: 80,
        opacity: 0,
        duration: 1.2,
        ease: "expo.out",
        clearProps: "transform,opacity",
        scrollTrigger: { trigger: card, start: "top 90%", once: true },
      });
    });

    // Skill globe grows in
    gsap.from("#skill-globe", {
      scale: 0.6,
      opacity: 0,
      duration: 1.4,
      ease: "expo.out",
      clearProps: "transform,opacity",
      scrollTrigger: { trigger: "#skill-globe", start: "top 85%", once: true },
    });

    // Timeline lines draw as you scroll
    $$(".timeline").forEach((tl) => {
      gsap.fromTo(
        $(".timeline-line span", tl),
        { scaleY: 0 },
        { scaleY: 1, ease: "none", scrollTrigger: { trigger: tl, start: "top 75%", end: "bottom 55%", scrub: true } }
      );
    });

    // Hero copy drifts away as the camera flies over the mountains
    gsap.to(".hero-content", {
      yPercent: -30,
      opacity: 0,
      ease: "none",
      scrollTrigger: { trigger: "#hero", start: "top top", end: "bottom top", scrub: true },
    });

    // Footer name turns in when reached
    gsap.from($$(".footer-name"), {
      fontVariationSettings: '"XROT" 0, "YROT" -45',
      opacity: 0,
      duration: 1.4,
      ease: "expo.out",
      clearProps: "fontVariationSettings,opacity",
      scrollTrigger: { trigger: ".site-footer", start: "top 92%", once: true },
    });

    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => ScrollTrigger.refresh());
    window.addEventListener("load", () => ScrollTrigger.refresh());
  }

  /* ------------------------------------------------------------------
   * Preloader → intro
   * ------------------------------------------------------------------ */
  function startIntro() {
    UN.introStarted = true;
    document.dispatchEvent(new CustomEvent("un:intro"));
    if (lenis) lenis.start();
    if (!canAnimate) return;

    const chars = $$(".hero-title .split-char");
    gsap
      .timeline({ delay: 0.25 })
      .from(chars, {
        opacity: 0,
        yPercent: 80,
        fontVariationSettings: '"XROT" 45, "YROT" -45',
        duration: 1.5,
        ease: "expo.out",
        stagger: 0.05,
        clearProps: "opacity,transform,fontVariationSettings",
      })
      .from(".hero-hello", { opacity: 0, rotate: -18, y: 10, duration: 0.8, ease: "back.out(2)", clearProps: "transform,opacity" }, "-=1.2")
      .to(".hero .hand-arrow path", { strokeDashoffset: 0, duration: 0.6, stagger: 0.3, ease: "power2.inOut" }, "-=0.5")
      .from([".hero-role", ".hero-place", ".hero-lead"], { y: 24, opacity: 0, duration: 1, stagger: 0.08, ease: "power3.out", clearProps: "transform,opacity" }, "-=1.1")
      .from(".hero-actions", { y: 24, opacity: 0, duration: 1, ease: "power3.out", clearProps: "transform,opacity" }, "-=0.85")
      .from(".hero-social li", { y: 14, opacity: 0, stagger: 0.05, duration: 0.7, ease: "power3.out", clearProps: "transform,opacity" }, "-=0.8")
      .from(".hero-photo-inner", { rotateY: -32, rotateX: 10, y: 70, opacity: 0, duration: 1.8, ease: "expo.out", clearProps: "transform,opacity" }, 0.15)
      .from(".hero-badge", { opacity: 0, x: -20, duration: 0.8, ease: "back.out(2)", clearProps: "transform,opacity" }, 1.1)
      .from(".site-header", { y: -24, opacity: 0, duration: 0.9, ease: "power3.out", clearProps: "transform,opacity" }, "-=1");
  }

  /* ------------------------------------------------------------------
   * Loading screen quiz. Trivia questions have an answer; the others
   * tell you what visitors are looking for. Answers are emailed to you.
   * ------------------------------------------------------------------ */
  const QUIZ = [
    {
      q: "How tall is Mount Everest?",
      options: ["8,849 m", "8,091 m", "7,926 m", "9,120 m"],
      answer: 0,
      fact: "Nepal and China measured it at 8,848.86 m in 2020.",
    },
    {
      q: "What is Nepal's national flower?",
      options: ["Lotus", "Rhododendron", "Marigold", "Orchid"],
      answer: 1,
      fact: "The red rhododendron, lali gurans, colours this whole site.",
    },
    {
      q: "What brings you here today?",
      options: ["Hiring for a role", "A freelance project", "Design inspiration", "Just exploring"],
    },
    {
      q: "If we worked together, what would we make?",
      options: ["A website", "Graphic design", "A video", "A UI/UX design"],
    },
  ];
  const QUIZ_DONE_KEY = "un-quiz-finished";

  function runQuiz(onFinish) {
    const body = $("#quiz-body");
    const stepEl = $("#quiz-step");
    const scoreEl = $("#quiz-score");
    const bars = $$(".quiz-progress span");
    const answers = [];
    let i = 0;
    let points = 0;
    let correct = 0;
    let usedKeys = false;
    let current = null;

    const bump = () => {
      scoreEl.textContent = points + " pts";
      scoreEl.classList.remove("is-bump");
      void scoreEl.offsetWidth;
      scoreEl.classList.add("is-bump");
    };

    function render() {
      const item = QUIZ[i];
      stepEl.textContent = i + 1 + " of " + QUIZ.length;
      body.textContent = "";
      const question = document.createElement("p");
      question.className = "quiz-question";
      question.id = "quiz-q";
      question.textContent = item.q;
      const list = document.createElement("div");
      list.className = "quiz-options";
      list.setAttribute("role", "group");
      list.setAttribute("aria-labelledby", "quiz-q");
      item.options.forEach((opt, k) => {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "quiz-option";
        const key = document.createElement("span");
        key.className = "quiz-key";
        key.textContent = k + 1;
        const text = document.createElement("span");
        text.textContent = opt;
        b.append(key, text);
        b.addEventListener("click", () => choose(k));
        list.appendChild(b);
      });
      const fact = document.createElement("p");
      fact.className = "quiz-fact";
      body.append(question, list, fact);
      current = { list, fact };
      if (canAnimate) gsap.from([question].concat(Array.from(list.children)), { y: 14, opacity: 0, stagger: 0.05, duration: 0.45, ease: "power2.out", clearProps: "transform,opacity" });
      if (usedKeys) list.firstChild.focus({ preventScroll: true });
    }

    function choose(k) {
      const { list, fact } = current;
      if (list.classList.contains("is-locked")) return;
      list.classList.add("is-locked");
      const item = QUIZ[i];
      const btn = list.children[k];
      let wait = 700;
      if (typeof item.answer === "number") {
        const right = k === item.answer;
        btn.classList.add(right ? "is-correct" : "is-wrong");
        if (!right) list.children[item.answer].classList.add("is-correct");
        if (right) {
          correct++;
          points += 100;
        }
        fact.textContent = (right ? "Correct! " : "Not quite. ") + item.fact;
        answers.push({ q: item.q, a: item.options[k] + (right ? " (correct)" : " (wrong)") });
        wait = 1900;
      } else {
        btn.classList.add("is-picked");
        points += 50;
        answers.push({ q: item.q, a: item.options[k] });
      }
      bump();
      bars[i].classList.add("is-done");
      setTimeout(() => {
        i++;
        if (i < QUIZ.length) render();
        else finish();
      }, reduceMotion ? 400 : wait);
    }

    function finish() {
      current = null;
      store.set(QUIZ_DONE_KEY, "1");
      const trivia = QUIZ.filter((q) => typeof q.answer === "number").length;
      stepEl.textContent = "Finished";
      const title = correct === trivia ? "Perfect score!" : correct > 0 ? "Nicely played!" : "Now you know two facts about Nepal.";
      body.innerHTML =
        '<div class="quiz-result">' +
        '<p class="quiz-result-points">' + points + " pts</p>" +
        '<p class="quiz-result-title">' + title + "</p>" +
        '<p class="quiz-result-text">You got ' + correct + " of " + trivia + " trivia questions right.</p>" +
        '<p class="quiz-result-status">Sending your answers…</p>' +
        "</div>";
      if (canAnimate) gsap.from(".quiz-result > *", { y: 16, opacity: 0, stagger: 0.08, duration: 0.6, ease: "power3.out", clearProps: "transform,opacity" });
      const status = $(".quiz-result-status", body);

      const fields = {
        _subject: "🎮 New quiz answers from your portfolio",
        Score: points + " points, " + correct + " of " + trivia + " trivia right",
      };
      answers.forEach((a, n) => (fields[n + 1 + ". " + a.q] = a.a));
      fields["Sent at"] = nepalTime();
      fields.Page = location.href;
      sendToEmail(fields).then((ok) => {
        status.textContent = ok ? "Thanks for playing. Your answers were sent to Upendra." : "Thanks for playing! Your answers couldn't be sent this time.";
        status.classList.toggle("is-sent", ok);
      });
      onFinish();
    }

    // Number keys 1–4 answer the current question
    document.addEventListener("keydown", (e) => {
      if (!current || !document.getElementById("preloader")) return;
      const n = parseInt(e.key, 10);
      if (n >= 1 && n <= current.list.children.length) {
        usedKeys = true;
        choose(n - 1);
      }
    });

    render();
  }

  /* ------------------------------------------------------------------
   * Preloader → intro
   * ------------------------------------------------------------------ */
  function runPreloader() {
    const pre = $("#preloader");
    if (!pre) return startIntro();
    const pageParts = [header, $("#main"), $(".site-footer"), $(".skip-link")].filter(Boolean);
    pageParts.forEach((el) => (el.inert = true));
    if (lenis) lenis.stop();
    window.scrollTo(0, 0);

    const enterBtn = $("#preloader-enter");
    const label = $("#preloader-label");
    const skipBtn = $("#quiz-skip");
    const quizEl = $("#quiz");
    const path = $(".preloader-peaks path", pre);
    const len = path.getTotalLength();
    path.style.strokeDasharray = len;
    path.style.strokeDashoffset = len;

    // First-time visitors get the quiz; people who finished it skip straight in
    let quizActive = !!quizEl && store.get(QUIZ_DONE_KEY) !== "1" && !/[?&]noquiz\b/.test(location.search);
    let engaged = false;
    let ready = false;
    let done = false;
    let timer = null;

    function stopCountdown() {
      if (timer) clearInterval(timer);
      timer = null;
      if (ready) label.textContent = "Enter site";
    }
    function startCountdown(sec) {
      let left = sec;
      label.textContent = "Enter site (" + left + ")";
      timer = setInterval(() => {
        left--;
        if (left <= 0) {
          stopCountdown();
          finish();
        } else label.textContent = "Enter site (" + left + ")";
      }, 1000);
    }
    function engage() {
      if (engaged) return;
      engaged = true;
      stopCountdown();
    }
    function becomeReady() {
      if (ready) return;
      ready = true;
      enterBtn.disabled = false;
      enterBtn.classList.add("is-ready");
      label.textContent = "Enter site";
      if (!quizActive) return finish();
      if (!engaged) startCountdown(8);
    }

    if (quizActive) {
      quizEl.hidden = false;
      skipBtn.hidden = false;
      quizEl.addEventListener("pointerdown", engage);
      quizEl.addEventListener("keydown", engage);
      document.addEventListener("keydown", (e) => {
        if (/^[1-4]$/.test(e.key)) engage();
      });
      runQuiz(() => {
        engage();
        skipBtn.hidden = true;
        if (ready) enterBtn.focus({ preventScroll: true });
      });
    }

    enterBtn.addEventListener("click", () => ready && finish());
    skipBtn.addEventListener("click", () => {
      stopCountdown();
      quizActive = false;
      if (ready) finish();
      else {
        quizEl.hidden = true;
        skipBtn.hidden = true;
      }
    });

    const minTime = reduceMotion ? 0 : 1400;
    const start = performance.now();
    let loaded = document.readyState === "complete";
    window.addEventListener("load", () => (loaded = true));
    let shown = 0;

    const tick = (now) => {
      if (ready) return;
      const t = Math.min(1, (now - start) / Math.max(minTime, 1));
      const target = loaded ? 100 * t : Math.min(92, 92 * t);
      shown = lerp(shown, target, 0.18);
      if (loaded && t >= 1 && shown > 99.4) shown = 100;
      label.textContent = "Loading " + Math.round(shown) + "%";
      enterBtn.style.setProperty("--p", (shown / 100).toFixed(3));
      path.style.strokeDashoffset = (len * (1 - shown / 100)).toFixed(1);
      if (shown >= 100) becomeReady();
      else requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    setTimeout(() => {
      shown = 100;
      path.style.strokeDashoffset = 0;
      becomeReady(); // never keep people waiting on a slow asset
    }, 8000);

    function finish() {
      if (done) return;
      done = true;
      stopCountdown();
      path.style.strokeDashoffset = 0;
      pageParts.forEach((el) => (el.inert = false));
      if (!gsap || reduceMotion) {
        pre.remove();
        startIntro();
        return;
      }
      gsap
        .timeline()
        .to(".preloader-inner > *", { y: -24, opacity: 0, duration: 0.5, stagger: 0.06, ease: "power2.in" }, 0)
        .to(pre, { clipPath: "inset(0% 0% 100% 0%)", duration: 1, ease: "expo.inOut" }, 0.35)
        .add(startIntro, 0.6)
        .add(() => pre.remove());
    }
  }

  initScrollAnimations();
  runPreloader();
})();
