// ==========================================================================
// Motion layer. Everything here is progressive: it only adds classes and
// decorative nodes, so without this file (or with reduced motion) the page
// falls back to the plain stacked layout.
//
//   scroll     inertial scrolling (Lenis) on mouse / trackpad
//   world      fixed backdrop: the topographic map, which is what the
//              frosted panels blur
//   hero       content drifts away while the map zooms in
//   nav        the bar tightens into a glass capsule, tied to the scroll
//   words      the About text lights up word by word as it is read
//   kinetic    two rows of outlined type driven by scroll speed
//   stack      Experience cards pile up under the navbar
//   pinned     Projects scroll sideways while the page is pinned (a swipe
//              carousel on small screens)
//   deck       Certificates: a pile of cards, parted one by one
//   trail      section rail: where you are, a dot to jump to each
//   scrollbar  its thumb eases into the hover colour
//   cursor     custom pointer with a trail; letters lean towards it
//   moments    photos the pointer knocks about, picks up and throws
//   sound      the katana's sounds, with a switch in the navbar
//   videos     live projects play a recording inside their thumbnail
//   cv         the CV button: the sword cuts the CV out of it, and the sheet
//              flies to the browser's downloads as the file is handed over
//   blade.js   the 3D katana and scabbard that travel behind all of it
// ==========================================================================
(() => {
    const root = document.documentElement;
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    // Pinning relies on overflow: clip (see motion.css); without it the page
    // keeps the plain layout instead of a broken sticky one.
    const canPin = !reduced && window.CSS && CSS.supports("overflow", "clip");

    const $ = (sel, ctx = document) => ctx.querySelector(sel);
    const $$ = (sel, ctx = document) => [...ctx.querySelectorAll(sel)];
    const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
    const smooth = (t) => t * t * (3 - 2 * t);
    const lang = () => (root.lang === "es" ? "es" : "en");
    const docTop = (el) => el.getBoundingClientRect().top + window.scrollY;
    const make = (tag, cls, html) => {
        const el = document.createElement(tag);
        if (cls) el.className = cls;
        if (html) el.innerHTML = html;
        return el;
    };
    // write a style only when it changed: most frames it has not
    const put = (el, prop, value) => {
        const cache = el.__fx || (el.__fx = {});
        if (cache[prop] === value) return;
        cache[prop] = value;
        el.style[prop] = value;
    };

    // ---- one scroll-driven frame loop for every effect -------------------
    // A task returns true while it is still easing towards its target, which
    // keeps the loop alive after the scroll event stream has stopped.
    const tasks = [];
    const measurers = [];
    const relangers = [];

    // The height of the screen that a phone's address bar never changes:
    // the screen with the bar showing (100svh, read off a hidden box). Every
    // effect is laid out in it. With window.innerHeight instead, the bar
    // going away as the page scrolled grew every pinned section, and
    // everything under the certificates jumped some 400 px each time.
    let probe = null;
    const screenH = () => {
        if (!probe) {
            probe = make("div", "vh-probe");
            probe.setAttribute("aria-hidden", "true");
            document.body.append(probe);
        }
        return probe.offsetHeight || window.innerHeight;
    };

    let sy = window.scrollY;
    let vw = window.innerWidth;
    let vh = window.innerHeight;
    let queued = false;
    let lenis = null;

    function tick() {
        if (queued) return;
        queued = true;
        requestAnimationFrame(run);
    }

    let lastRun = 0;
    function run(now) {
        queued = false;
        sy = window.scrollY;
        govern(now - lastRun);
        lastRun = now;
        let again = false;
        for (const task of tasks) if (task(now)) again = true;
        if (again) tick();
    }

    function measureAll() {
        vw = window.innerWidth;
        vh = screenH();
        shownH = window.innerHeight;
        sy = window.scrollY;
        for (const m of measurers) m();
        if (lenis) lenis.resize();
        tick();
    }

    let measureTimer = 0;
    const measureSoon = () => {
        clearTimeout(measureTimer);
        measureTimer = setTimeout(measureAll, 140);
    };
    // how much of the screen is showing right now (the address bar moves it)
    let shownH = window.innerHeight;
    // A window that changed size - not a phone's address bar or keyboard
    // coming and going, which only change how much of it is showing.
    const resized = () => {
        shownH = window.innerHeight;
        if (window.innerWidth !== vw || screenH() !== vh) measureSoon();
    };

    // ---- governor: trade blur for frame rate on slow machines ------------
    // Frosted panels over a moving 3D canvas are the expensive part of this
    // page. If scrolling cannot hold ~40fps the panels go solid and the
    // sword renders at a lower resolution. "?fx=full" keeps everything on.
    const forced = /[?&]fx=(full|lite)/.exec(window.location.search);
    let liteOn = false;
    let sampled = 0;
    let slowFrames = 0;
    let strikes = 0;

    function setLite() {
        if (liteOn) return;
        liteOn = true;
        root.classList.add("lite");
        window.dispatchEvent(new Event("fx:lite"));
    }

    function govern(delta) {
        if (liteOn || forced || reduced || performance.now() < 4000) return;
        // only frames that follow each other say anything about speed
        if (delta > 120) return;
        sampled++;
        if (delta > 25) slowFrames++;
        if (sampled < 80) return;
        strikes = slowFrames > 40 ? strikes + 1 : 0;
        sampled = slowFrames = 0;
        if (strikes >= 2) setLite();
    }

    // ---- scroll: inertia + one way to travel to an anchor ----------------
    const pins = [];
    // The pile of certificates lets the scroll through one cut at a time
    // (initDeck): `gate` is asked about every turn of the wheel and every
    // move of a finger that is on the pile, and `owed` is how far down the
    // page they have asked to go beyond what they were given (0: nothing).
    // `mine` says whether a finger that has just come down is the pile's to
    // deal with. `touchAt`: when a finger last did anything. `flick`: how
    // fast it was going up the screen as it lifted (px a ms; down is
    // negative). `jumpUntil`: the page is being taken somewhere (a link),
    // not scrolled, until then. `down`: a finger is on the screen.
    // `native`: the browser is scrolling the page for the finger that is
    // (or last was) on it, not Lenis.
    const wheel = { gate: null, owed: 0, mine: null, touchAt: -1e9, flick: 0, jumpUntil: 0, down: false, native: true };

    function initScroll() {
        if (reduced || typeof window.Lenis !== "function") return;
        // A text box only keeps the wheel while it has somewhere left to
        // scroll that way. (Handing it every wheel event made the page stick
        // whenever the pointer happened to be over the message field.)
        let wheelY = 0;
        window.addEventListener("wheel", (e) => (wheelY = e.deltaY), { capture: true, passive: true });
        const keepsWheel = (node) => {
            if (node.tagName !== "TEXTAREA") return false;
            const room = node.scrollHeight - node.clientHeight;
            if (room <= 1) return false;
            return wheelY < 0 ? node.scrollTop > 0 : node.scrollTop < room - 1;
        };
        try {
            lenis = new window.Lenis({
                autoRaf: true,
                lerp: 0.105,
                wheelMultiplier: 1,
                smoothWheel: true,
                anchors: false,
                prevent: keepsWheel,
                virtualScroll: (data) => (wheel.gate ? wheel.gate(data) : undefined),
                // A finger scrolls the page the browser's own way (the mark
                // on <body> below tells Lenis to keep out of it) - except
                // one that comes down on the pile of certificates: that one
                // Lenis follows, so it can be held at the gate like the wheel.
                syncTouch: true,
            });
        } catch (err) {
            lenis = null;
            return;
        }
        const NATIVE = "data-lenis-prevent-touch";
        document.body.setAttribute(NATIVE, "");
        // decided as the finger comes down, and kept for the whole gesture
        // (the last moments of the finger's way are kept too: its speed as
        // it lifts is the throw it gives the page)
        let trail = [];
        const where = (e) => (e.touches[0] || e.changedTouches[0]).clientY;
        window.addEventListener(
            "touchstart",
            (e) => {
                wheel.touchAt = performance.now();
                wheel.down = true;
                // a finger on the page takes it over: nothing is owed any more
                wheel.owed = wheel.flick = 0;
                trail = [[wheel.touchAt, where(e)]];
                wheel.native = !(wheel.mine && wheel.mine());
                document.body.toggleAttribute(NATIVE, wheel.native);
            },
            { capture: true, passive: true },
        );
        window.addEventListener(
            "touchmove",
            (e) => {
                wheel.touchAt = performance.now();
                trail.push([wheel.touchAt, where(e)]);
                while (trail.length > 2 && wheel.touchAt - trail[0][0] > 90) trail.shift();
            },
            { capture: true, passive: true },
        );
        window.addEventListener(
            "touchcancel",
            () => {
                wheel.touchAt = performance.now();
                wheel.down = false;
            },
            { capture: true, passive: true },
        );
        window.addEventListener(
            "touchend",
            (e) => {
                wheel.touchAt = performance.now();
                wheel.down = e.touches.length > 0;
                const a = trail[0];
                const b = trail[trail.length - 1];
                // (a finger that stopped before it lifted throws nothing)
                const moving = b && a !== b && wheel.touchAt - b[0] < 70;
                wheel.flick = moving ? (a[1] - b[1]) / Math.max(16, b[0] - a[0]) : 0;
            },
            { capture: true, passive: true },
        );
        // the mobile menu locks the page while it is open
        new MutationObserver(() => {
            if (document.body.classList.contains("menu-open")) lenis.stop();
            else lenis.start();
        }).observe(document.body, { attributes: true, attributeFilter: ["class"] });
    }

    function scrollToY(top) {
        const y = Math.max(0, top);
        // a jump to somewhere else: whatever the wheel was owed is dropped
        wheel.owed = 0;
        wheel.jumpUntil = performance.now() + 1500;
        if (lenis) {
            lenis.scrollTo(y, { duration: 1.3, easing: (t) => 1 - Math.pow(1 - t, 4) });
        } else {
            window.scrollTo({ top: y, behavior: reduced ? "auto" : "smooth" });
        }
    }

    // While a section is pinned its cards are not where the layout says, so
    // anchors into it land on the matching point of the sideways scroll.
    function goTo(hash) {
        if (!hash || hash.length < 2) return false;
        if (hash === "#navbar") {
            scrollToY(0);
            return true;
        }
        let target;
        try {
            target = document.querySelector(hash);
        } catch (err) {
            return false;
        }
        if (!target) return false;
        const pin = pins.find((p) => p.on && (p.sec === target || p.sec.contains(target)));
        if (pin) {
            const card = target === pin.sec ? null : target.closest(pin.cardSel);
            scrollToY(pin.top + (card ? clamp(card.offsetLeft - pin.gutter, 0, pin.travel) : 0) + 2);
        } else {
            scrollToY(docTop(target) - 70);
        }
        return true;
    }
    window.portfolioGoTo = goTo;

    // ---- world: fixed backdrop -------------------------------------------
    const pointer = { x: 0, y: 0, cx: 0, cy: 0 };

    function initWorld() {
        const world = make("div", "world");
        world.setAttribute("aria-hidden", "true");
        const map = make("div", "world-map");
        const topo = $(".hero-topo");
        if (topo) map.append(topo);
        world.append(map);
        document.body.prepend(world);
        if (reduced) return;

        measurers.push(() => {
            if (!topo) return;
            // zoom towards the summit of the map, wherever it sits on screen
            map.style.transform = "none";
            const r = topo.getBoundingClientRect();
            map.style.transformOrigin = `${r.left + r.width * 0.643}px ${r.top + r.height * 0.45}px`;
        });

        tasks.push(() => {
            pointer.cx += (pointer.x - pointer.cx) * 0.06;
            pointer.cy += (pointer.y - pointer.cy) * 0.06;
            const dive = smooth(clamp(sy / vh, 0, 1));
            const past = Math.max(0, sy - vh);
            map.style.transform =
                `translate3d(${(pointer.cx * -18).toFixed(1)}px, ${(pointer.cy * -12 - past * 0.03).toFixed(1)}px, 0) ` +
                `rotate(${(-5 * dive - past * 0.0011).toFixed(3)}deg) scale(${(1 + 1.25 * dive).toFixed(4)})`;
            put(map, "opacity", (1 - 0.5 * dive).toFixed(2));
            return Math.abs(pointer.x - pointer.cx) + Math.abs(pointer.y - pointer.cy) > 0.002;
        });

        if (fine) {
            window.addEventListener(
                "pointermove",
                (e) => {
                    pointer.x = (e.clientX / vw) * 2 - 1;
                    pointer.y = (e.clientY / vh) * 2 - 1;
                    tick();
                },
                { passive: true },
            );
        }
    }

    // ---- hero: drift away on the way out ---------------------------------
    // Transform and opacity only: both stay on the compositor. (A blur here
    // repainted the whole title on every frame of the scroll.) Where the
    // browser can tie an animation to the scroll itself, it does all of it
    // (motion.css, same curves), in step with the scroll to the pixel. Moved
    // from here it was a frame behind a finger's scroll, which the browser
    // does on its own - and the title shook as it left. (Whether it can still
    // be clicked is decided here either way.)
    function initHero() {
        const content = $(".hero-content");
        const arrow = $(".scroll-arrow");
        if (!content || reduced) return;
        const byBrowser = window.CSS && CSS.supports("animation-timeline", "scroll()");
        if (byBrowser) root.classList.add("hero-sda");
        let wasOut = false;
        tasks.push(() => {
            const p = clamp(sy / vh, 0, 1.2);
            const out = p >= 1.1;
            if (out && wasOut) return false;
            wasOut = out;
            put(content, "visibility", p > 0.72 ? "hidden" : "");
            if (byBrowser) return false;
            content.style.translate = `0 ${(sy * 0.3).toFixed(1)}px`;
            put(content, "opacity", clamp(1 - p * 1.45, 0, 1).toFixed(3));
            content.style.scale = (1 + p * 0.12).toFixed(4);
            if (arrow) put(arrow, "opacity", clamp(1 - p * 5, 0, 1).toFixed(3));
            return false;
        });
    }

    // ---- nav: the capsule closes in step with the first scroll -----------
    function initNav() {
        const nav = $(".navbar");
        if (!nav || reduced) return;
        let shown = -1;
        tasks.push(() => {
            const p = Math.round(smooth(clamp(sy / 170, 0, 1)) * 1000) / 1000;
            if (p !== shown) {
                shown = p;
                nav.style.setProperty("--nav-p", String(p));
                // the capsule's glass is all there: the round buttons on it
                // stop frosting a second time what it has frosted already
                // (motion.css; each was a blur of its own on every frame)
                nav.classList.toggle("is-glass", p >= 1);
            }
            return false;
        });
    }

    // ---- words: About text lights up as it is read -----------------------
    function initWords() {
        const paras = $$(".about-description");
        if (!paras.length) return;
        let words = [];
        let lit = 0;
        let top = 0;
        let height = 1;
        let auto = 0;
        let autoAt = 0;

        // The language switch replaces each paragraph's text, so this runs
        // again after every change and only rebuilds what was wiped.
        const split = () => {
            words = [];
            paras.forEach((p) => {
                if (!p.querySelector(".w")) {
                    const parts = p.textContent.trim().split(/\s+/);
                    p.textContent = "";
                    parts.forEach((word) => {
                        const span = make("span", "w");
                        span.textContent = word;
                        p.append(span, " ");
                    });
                }
                words.push(...$$(".w", p));
            });
            lit = 0;
            auto = 0;
            words.forEach((w) => w.classList.toggle("on", reduced));
        };
        split();
        relangers.push(split);
        if (reduced) return;

        measurers.push(() => {
            const box = paras[0].parentElement;
            top = docTop(box);
            height = box.offsetHeight;
        });
        tasks.push((now) => {
            // tied to the scroll while the text is coming into view...
            const p = clamp((sy + vh * 0.92 - top) / (height + vh * 0.12), 0, 1);
            let target = clamp(Math.round(p * words.length * 1.08), 0, words.length);
            // ...and once the whole block is on screen it finishes on its own,
            // so the text is never left half-lit while someone is reading it
            const inView = top >= sy && top + height <= sy + vh;
            if (inView) {
                const dt = autoAt ? Math.min(64, now - autoAt) : 16;
                autoAt = now;
                auto = Math.min(words.length, Math.max(auto, lit) + (dt * words.length) / 1100);
                target = Math.max(target, Math.floor(auto));
            } else {
                auto = 0;
                autoAt = 0;
            }
            if (target !== lit) {
                const from = Math.min(lit, target);
                const to = Math.max(lit, target);
                for (let i = from; i < to; i++) words[i].classList.toggle("on", target > lit);
                lit = target;
            }
            return inView && lit < words.length;
        });
    }

    // ---- kinetic: outlined type driven by scroll -------------------------
    function initKinetic() {
        const tech = $("#technologies");
        if (!tech) return;
        const band = make("div", "kinetic");
        band.setAttribute("aria-hidden", "true");
        const ROWS = [
            ["REACT", "TYPESCRIPT", "PYTHON", "VUE", "FASTAPI", "POSTGIS", "DOCKER"],
            ["FULL STACK", "REAL-TIME", "AI AGENTS", "WEBSOCKETS", "GIS", "PANAMÁ"],
        ];
        const rows = ROWS.map((list, r) => {
            const row = make("div", "kinetic-row");
            const unit = make(
                "div",
                "kinetic-unit",
                list
                    .map((w, i) => `<span class="${(i + r) % 2 ? "is-solid" : ""}">${w}</span><i></i>`)
                    .join(""),
            );
            row.append(unit);
            band.append(row);
            return { row, unit, width: 1 };
        });
        tech.before(band);
        if (reduced) return;

        let top = 0;
        let height = 1;
        let vel = 0;
        let lastY = sy;
        measurers.push(() => {
            top = docTop(band);
            height = band.offsetHeight;
            rows.forEach((r) => {
                r.width = r.unit.offsetWidth || 1;
                const need = Math.ceil(vw / r.width) + 2;
                while (r.row.children.length < need) r.row.append(r.unit.cloneNode(true));
                while (r.row.children.length > need) r.row.lastChild.remove();
            });
        });
        tasks.push(() => {
            vel += (sy - lastY - vel) * 0.18;
            lastY = sy;
            if (sy + vh > top - 200 && sy < top + height + 200) {
                const skew = clamp(vel * 0.3, -11, 11);
                rows.forEach((r, i) => {
                    const off = (sy * (0.42 + i * 0.12)) % r.width;
                    const x = i % 2 ? off - r.width : -off;
                    r.row.style.transform = `translate3d(${x.toFixed(1)}px, 0, 0) skewX(${(i % 2 ? skew : -skew).toFixed(2)}deg)`;
                });
            }
            return Math.abs(vel) > 0.08;
        });
    }

    // ---- sections: watermark glyph + cut-in title ------------------------
    function initSections() {
        // One character per section, written the same in simplified Chinese,
        // traditional Chinese and Japanese.
        const GLYPHS = {
            about: "我",
            technologies: "技",
            experience: "道",
            projects: "作",
            certificates: "印",
            honors: "光",
            contact: "信",
        };
        const glyphs = [];
        $$("section.section[id]").forEach((sec) => {
            const g = GLYPHS[sec.id];
            const host = $(".container", sec);
            if (!g || !host) return;
            const el = make("span", "sec-glyph");
            el.setAttribute("aria-hidden", "true");
            el.textContent = g;
            host.append(el);
            glyphs.push({ el, sec, top: 0, height: 1 });
        });

        // Titles start clipped away, and a fully clipped element never counts
        // as intersecting for IntersectionObserver - so this is scroll-driven.
        const titles = $$(".section-title").map((el) => ({ el, top: 0, done: false }));

        if (reduced) return;
        measurers.push(() => {
            glyphs.forEach((g) => {
                g.top = docTop(g.sec);
                g.height = g.sec.offsetHeight;
            });
            titles.forEach((t) => (t.top = docTop(t.el)));
        });
        tasks.push(() => {
            titles.forEach((t) => {
                if (t.done || sy + vh * 0.86 < t.top) return;
                t.done = true;
                t.el.classList.add("is-cut");
            });
            glyphs.forEach((g) => {
                if (sy + vh < g.top || sy > g.top + g.height) return;
                const span = Math.min(g.height, vh * 1.6);
                const p = clamp((sy + vh / 2 - (g.top + span / 2)) / vh, -1.2, 1.2);
                g.el.style.transform = `translate3d(0, ${(p * -90).toFixed(1)}px, 0)`;
            });
            return false;
        });
    }

    // ---- tech: the row at reading height is the one in focus -------------
    function initTech() {
        const grid = $(".tech-grid");
        const rows = $$(".tech-category", grid || document);
        if (!grid || !rows.length || reduced || !("IntersectionObserver" in window)) return;
        const seen = new Set();
        const io = new IntersectionObserver(
            (entries) => {
                entries.forEach((e) => {
                    e.target.classList.toggle("is-focus", e.isIntersecting);
                    if (e.isIntersecting) seen.add(e.target);
                    else seen.delete(e.target);
                });
                grid.classList.toggle("has-focus", seen.size > 0);
            },
            { rootMargin: "-38% 0px -38% 0px" },
        );
        rows.forEach((r) => io.observe(r));
    }

    // ---- photo: parallax inside its frame --------------------------------
    function initPhoto() {
        const img = $(".profile-img");
        const frame = $(".about-image");
        if (!img || !frame || reduced) return;
        let top = 0;
        let height = 1;
        measurers.push(() => {
            top = docTop(frame);
            height = frame.offsetHeight;
        });
        tasks.push(() => {
            if (sy + vh < top || sy > top + height) return false;
            const p = (top + height / 2 - sy - vh / 2) / vh;
            img.style.translate = `0 ${(p * -46).toFixed(1)}px`;
            return false;
        });
    }

    // ---- stack: Experience cards pile up ---------------------------------
    function initStack() {
        const timeline = $(".timeline");
        if (!timeline) return;
        const items = $$(".timeline-item", timeline);
        const cards = items.map((it) => $(".timeline-content", it));
        if (items.length < 2 || cards.some((c) => !c)) return;
        // where the first card sticks: under the navbar, which is lower
        // and slimmer on a small screen
        let BASE = 96;
        const STEP = 16;
        let on = false;
        let cardH = 1;
        let top = 0;
        let height = 1;

        const measure = () => {
            timeline.classList.remove("stack-on");
            timeline.style.removeProperty("--stack-h");
            on = false;
            BASE = vw < 1025 ? 80 : 96;
            if (canPin) {
                cardH = Math.max(...cards.map((c) => c.offsetHeight));
                // only stack when the whole pile fits under the navbar
                on = cardH + BASE + STEP * (items.length - 1) + 28 <= vh;
            }
            if (on) {
                timeline.classList.add("stack-on");
                timeline.style.setProperty("--stack-h", `${cardH}px`);
                timeline.style.setProperty("--stack-top", `${BASE}px`);
                items.forEach((it, i) => it.style.setProperty("--i", String(i)));
            } else {
                cards.forEach((c) => {
                    c.style.scale = "";
                    c.style.removeProperty("--dim");
                });
            }
            top = docTop(timeline);
            height = timeline.offsetHeight;
        };
        measurers.push(measure);
        // "Show more" changes a card's height: re-evaluate the pile
        timeline.addEventListener("click", (e) => {
            if (e.target.closest(".read-more-btn")) setTimeout(measureAll, 0);
        });

        tasks.push(() => {
            if (!on || sy + vh < top || sy > top + height) return false;
            const cover = items.map((it, i) => {
                if (i === 0) return 0;
                const stick = BASE + i * STEP;
                return 1 - clamp((it.getBoundingClientRect().top - stick) / (cardH * 0.85), 0, 1);
            });
            let depth = 0;
            for (let i = items.length - 1; i >= 0; i--) {
                put(cards[i], "scale", (1 - 0.045 * depth).toFixed(4));
                const dim = clamp(depth * 0.42, 0, 0.8).toFixed(3);
                const cache = cards[i].__fx;
                if (cache.dim !== dim) {
                    cache.dim = dim;
                    cards[i].style.setProperty("--dim", dim);
                }
                depth += cover[i];
            }
            return false;
        });
    }

    // ---- pinned: a section that scrolls sideways -------------------------
    // Wide screens: the section is pinned and the vertical scroll drives the
    // track. Small screens: the track is a native swipe carousel (CSS) and
    // this only keeps the counter in step with it.

    // Projects: cards are dealt in from the right and tuck away on the left.
    function dealIn(cards, x) {
        for (const c of cards) {
            const left = c.left - x;
            if (left > vw + 80 || left + c.width < -80) {
                if (c.shown) {
                    c.shown = false;
                    put(c.el, "visibility", "hidden");
                    // (its loops stop too: motion.css)
                    c.el.classList.add("is-away");
                }
                continue;
            }
            if (!c.shown) {
                c.shown = true;
                put(c.el, "visibility", "");
                c.el.classList.remove("is-away");
            }
            const e = smooth(clamp((left - vw * 0.58) / (vw * 0.42), 0, 1));
            const l = clamp(-left / c.width, 0, 1);
            put(c.el, "translate", `0 ${(e * 84).toFixed(1)}px`);
            put(c.el, "rotate", `${(e * 6).toFixed(2)}deg`);
            put(c.el, "scale", (1 - l * 0.1).toFixed(4));
            put(c.el, "opacity", (1 - l * 0.8 - e * 0.3).toFixed(3));
        }
    }

    // `pin: false` keeps a section in the normal flow on wide screens and only
    // gives it the swipe carousel (and its counter) on small ones.
    function initPinned({ id, gridSel, cardSel, effect, onFocus, pin: pinnable = true }) {
        const sec = $(id);
        const cont = sec && $(".container", sec);
        const grid = sec && $(gridSel, sec);
        if (!sec || !cont || !grid) return;
        const fits = window.matchMedia("(min-height: 540px)");
        const ui = make(
            "div",
            "hs-ui",
            '<span class="hs-count"><b>01</b><i>/</i><em>01</em></span>' +
                '<span class="hs-bar"><span></span></span>' +
                '<span class="hs-hint"></span>',
        );
        ui.setAttribute("aria-hidden", "true");
        const countNow = $("b", ui);
        const countAll = $("em", ui);
        const bar = $(".hs-bar span", ui);
        const hint = $(".hs-hint", ui);
        grid.after(ui);

        const pin = { sec, cardSel, on: false, top: 0, travel: 0, gutter: 0 };
        pins.push(pin);
        let x = 0;
        let cards = [];
        let shown = -1;
        let focused = null;

        const setHint = () => {
            const es = lang() === "es";
            hint.textContent = pin.on
                ? es ? "sigue bajando →" : "keep scrolling →"
                : es ? "desliza →" : "swipe →";
        };
        relangers.push(setHint);

        const count = (i) => {
            if (i === shown) return;
            shown = i;
            countNow.textContent = String(i + 1).padStart(2, "0");
        };
        const reset = () => {
            grid.style.transform = "";
            grid.style.perspectiveOrigin = "";
            cards.forEach((c) => {
                for (const p of ["translate", "rotate", "scale", "opacity", "transform", "visibility"]) {
                    c.el.style[p] = "";
                }
                c.el.classList.remove("is-away");
                c.el.__fx = {};
            });
            grid.__fx = {};
        };
        const disable = () => {
            sec.classList.remove("hscroll");
            sec.style.height = "";
            reset();
            pin.on = false;
            x = 0;
        };

        const measure = () => {
            const want = pinnable && canPin && fits.matches;
            if (want && !pin.on) {
                sec.classList.add("hscroll");
                pin.on = true;
            }
            if (!want && pin.on) disable();
            const els = $$(cardSel, grid).filter((c) => c.offsetWidth > 0);
            countAll.textContent = String(els.length).padStart(2, "0");
            setHint();
            if (!pin.on) {
                cards = els.map((el) => ({ el }));
                return;
            }

            reset();
            sec.style.height = "";
            // the pinned frame must fit on screen, otherwise use the grid
            if (cont.scrollHeight > cont.clientHeight + 6) {
                disable();
                cards = els.map((el) => ({ el }));
                setHint();
                return;
            }
            pin.gutter = parseFloat(getComputedStyle(grid).paddingLeft) || 0;
            pin.travel = Math.max(0, grid.offsetWidth - vw);
            sec.style.height = `${vh + pin.travel}px`;
            pin.top = docTop(sec);
            cards = els.map((el) => ({
                el,
                left: el.offsetLeft,
                width: el.offsetWidth,
                shown: true,
            }));
            shown = -1;
        };
        measurers.push(measure);

        tasks.push(() => {
            if (!pin.on) return false;
            if (sy + vh < pin.top - 300 || sy > pin.top + pin.travel + vh + 300) {
                if (onFocus && focused) onFocus((focused = null));
                return false;
            }
            const target = clamp(sy - pin.top, 0, pin.travel);
            // Lenis already eases the scroll; without it the track eases here
            const d = target - x;
            x = lenis || Math.abs(d) < 0.4 ? target : x + d * 0.16;
            grid.style.transform = `translate3d(${(-x).toFixed(1)}px, 0, 0)`;
            put(bar, "transform", `scaleX(${pin.travel ? (x / pin.travel).toFixed(4) : 1})`);
            effect(cards, x, grid);

            count(pin.travel ? Math.round((x / pin.travel) * (cards.length - 1)) : 0);
            if (onFocus) {
                let best = null;
                let bestD = Infinity;
                for (const c of cards) {
                    const d = Math.abs(c.left + c.width / 2 - x - vw / 2);
                    if (d < bestD) {
                        bestD = d;
                        best = c.el;
                    }
                }
                const pinnedNow = sy >= pin.top && sy <= pin.top + pin.travel;
                const el = pinnedNow ? best : null;
                if (el !== focused) onFocus((focused = el));
            }
            ui.classList.toggle("is-moving", x > 12);
            return x !== target;
        });

        // swipe carousel: the counter follows the native scroll
        let swipeQueued = false;
        grid.addEventListener(
            "scroll",
            () => {
                if (pin.on || swipeQueued) return;
                swipeQueued = true;
                requestAnimationFrame(() => {
                    swipeQueued = false;
                    const max = grid.scrollWidth - grid.clientWidth;
                    if (max <= 0) return;
                    const f = clamp(grid.scrollLeft / max, 0, 1);
                    bar.style.transform = `scaleX(${f.toFixed(4)})`;
                    count(Math.round(f * (cards.length - 1)));
                    ui.classList.toggle("is-moving", grid.scrollLeft > 12);
                });
            },
            { passive: true },
        );

        // keyboard: tabbing into an off-screen card brings it into view
        grid.addEventListener("focusin", (e) => {
            if (!pin.on) return;
            const card = e.target.closest(cardSel);
            if (!card) return;
            const left = card.offsetLeft - x;
            if (left >= 0 && left + card.offsetWidth <= vw) return;
            window.scrollTo({
                top: pin.top + clamp(card.offsetLeft - pin.gutter, 0, pin.travel),
                behavior: "auto",
            });
        });
    }

    // ---- trail: section rail ---------------------------------------------
    // Which section you are in, out of how many, with a dot to jump to each.
    function initTrail() {
        const links = $$(".nav-menu .nav-link").filter((l) =>
            document.querySelector(l.getAttribute("href")),
        );
        if (!links.length) return;
        const pad = (n) => String(n).padStart(2, "0");

        const rail = make(
            "nav",
            "trail",
            `<span class="trail-alt"><b>01</b><i></i><em>${pad(links.length)}</em></span>` +
                '<div class="trail-track"><span class="trail-fill"></span><ol></ol></div>',
        );
        const list = $("ol", rail);
        const fill = $(".trail-fill", rail);
        const now = $(".trail-alt b", rail);
        const stops = links.map((link) => {
            const hash = link.getAttribute("href");
            const li = make("li");
            const a = make("a", "", '<span class="trail-dot"></span><span class="trail-label"></span>');
            a.href = hash;
            a.addEventListener("click", (e) => {
                e.preventDefault();
                goTo(hash);
            });
            li.append(a);
            list.append(li);
            return { link, a, label: $(".trail-label", a), el: document.querySelector(hash), top: 0 };
        });
        const bar = make("div", "trail-bar", "<span></span>");
        bar.setAttribute("aria-hidden", "true");
        const barFill = bar.firstChild;
        document.body.append(rail, bar);

        const label = () => {
            rail.setAttribute(
                "aria-label",
                lang() === "es" ? "Progreso por secciones" : "Section progress",
            );
            stops.forEach((s) => {
                const text = s.link.textContent.trim();
                s.label.textContent = text;
                s.a.setAttribute("aria-label", text);
            });
        };
        label();
        relangers.push(label);

        let docH = 1;
        let max = 1;
        let active = -2;
        measurers.push(() => {
            stops.forEach((s) => (s.top = docTop(s.el)));
            docH = root.scrollHeight;
            max = Math.max(1, docH - vh);
        });
        tasks.push(() => {
            // (how far the page can go depends on how much of the screen
            // the address bar leaves: shownH, kept by the resize events, as
            // reading window.innerHeight here restyled the page every frame)
            const overall = clamp(sy / Math.max(1, docH - shownH), 0, 1);
            const pos = sy + vh * 0.4;
            let k = -1;
            for (let i = 0; i < stops.length; i++) if (pos >= stops[i].top) k = i;
            let f = 0;
            if (k >= 0) {
                const end = k + 1 < stops.length ? stops[k + 1].top : max + vh * 0.4;
                const frac = clamp((pos - stops[k].top) / Math.max(1, end - stops[k].top), 0, 1);
                f = clamp((k + frac) / (stops.length - 1), 0, 1);
            }
            put(fill, "transform", `scaleY(${f.toFixed(4)})`);
            put(barFill, "transform", `scaleX(${overall.toFixed(4)})`);
            if (k !== active) {
                active = k;
                now.textContent = pad(Math.max(k, 0) + 1);
                stops.forEach((s, i) => {
                    s.a.classList.toggle("is-active", i === k);
                    s.a.classList.toggle("is-past", i < k);
                });
            }
            rail.classList.toggle("is-on", sy > vh * 0.55);
            return false;
        });
    }

    // ---- footer: oversized wordmark rising into place --------------------
    function initFooter() {
        const footer = $(".footer");
        if (!footer) return;
        const mark = make("div", "footer-mark", "<span>KELVIN HE</span>");
        mark.setAttribute("aria-hidden", "true");
        footer.prepend(mark);
        if (reduced) return;
        const word = mark.firstChild;
        let top = 0;
        let height = 1;
        measurers.push(() => {
            top = docTop(footer);
            height = footer.offsetHeight;
        });
        tasks.push(() => {
            if (sy + vh < top) return false;
            const f = clamp((sy + vh - top) / height, 0, 1);
            word.style.transform = `translate3d(0, ${((1 - f) * 38).toFixed(2)}%, 0)`;
            return false;
        });
    }

    // ---- pointer: light on the glass, tilt, magnets -----------------------
    function initPointer() {
        if (!fine) return;
        const SHEEN =
            ".project-card, .certificate-card, .honor-card, .timeline-content, .contact-form .form";
        const TILT = ".profile-card, .certificate-card";
        let ev = null;
        let pending = false;
        let tilted = null;

        const apply = () => {
            pending = false;
            const t = ev.target instanceof Element ? ev.target : null;
            const lit = t && t.closest(SHEEN);
            if (lit) {
                const r = lit.getBoundingClientRect();
                lit.style.setProperty("--mx", `${(ev.clientX - r.left).toFixed(0)}px`);
                lit.style.setProperty("--my", `${(ev.clientY - r.top).toFixed(0)}px`);
            }
            const tilt = (!reduced && t && t.closest(TILT)) || null;
            if (tilted && tilted !== tilt) {
                tilted.style.rotate = "";
                tilted = null;
            }
            if (tilt) {
                const r = tilt.getBoundingClientRect();
                const dx = (ev.clientX - r.left) / r.width - 0.5;
                const dy = (ev.clientY - r.top) / r.height - 0.5;
                const deg = Math.hypot(dx, dy) * 9;
                tilt.style.rotate = `${(-dy).toFixed(3)} ${dx.toFixed(3)} 0 ${deg.toFixed(2)}deg`;
                tilted = tilt;
            }
        };
        document.addEventListener(
            "pointermove",
            (e) => {
                ev = e;
                if (pending) return;
                pending = true;
                requestAnimationFrame(apply);
            },
            { passive: true },
        );
        document.documentElement.addEventListener("pointerleave", () => {
            if (tilted) tilted.style.rotate = "";
            tilted = null;
        });

        if (reduced) return;
        $$(".hero-buttons .btn, .social-link").forEach((b) => {
            b.addEventListener("pointermove", (e) => {
                const r = b.getBoundingClientRect();
                const dx = (e.clientX - r.left) / r.width - 0.5;
                const dy = (e.clientY - r.top) / r.height - 0.5;
                b.style.translate = `${(dx * 14).toFixed(1)}px ${(dy * 10).toFixed(1)}px`;
            });
            b.addEventListener("pointerleave", () => (b.style.translate = ""));
        });
    }

    // ---- sound: the sword has a voice ------------------------------------
    // The cut and the draw are recordings of a real blade (assets/audio);
    // the blade going home is synthesised - filtered noise for the air it
    // moves, a few inharmonic partials for the ring of the steel - and so
    // are the other two until their files have arrived, or if they never do.
    // Only plays in answer to something the visitor does, and has a switch.
    let playSfx = () => {};

    function initSound() {
        const AC = window.AudioContext || window.webkitAudioContext;
        if (!AC || reduced) return;
        let on = true;
        try {
            on = localStorage.getItem("sound") !== "off";
        } catch (err) {
            // storage blocked: sound stays on for this visit
        }
        let ctx = null;
        let master = null;
        let noise = null;

        // Fetched and decoded once the page has settled, long before the
        // first click that could want them. (An offline context decodes
        // without needing a gesture, and its buffers play in any context.)
        const FILES = {
            slash: "assets/audio/slash.mp3",
            draw: "assets/audio/draw.mp3",
            // the first part of the draw, made into a loop (the steel sliding)
            scrape: "assets/audio/scrape.wav",
        };
        const buffers = {};
        const asked = {};
        const loadSamples = () => {
            const Offline = window.OfflineAudioContext || window.webkitOfflineAudioContext;
            if (!Offline || !on) return;
            const decoder = new Offline(2, 2, 44100);
            Object.entries(FILES).forEach(([name, url]) => {
                if (asked[name]) return;
                asked[name] = true;
                fetch(url)
                    .then((res) => (res.ok ? res.arrayBuffer() : Promise.reject(new Error(String(res.status)))))
                    .then(
                        (data) =>
                            new Promise((resolve, reject) => {
                                const p = decoder.decodeAudioData(data, resolve, reject);
                                if (p && p.then) p.then(resolve, reject);
                            }),
                    )
                    .then((buf) => (buffers[name] = buf))
                    .catch(() => (asked[name] = false));
            });
        };
        if (document.readyState === "complete") setTimeout(loadSamples, 600);
        else window.addEventListener("load", () => setTimeout(loadSamples, 600), { once: true });
        // a recording: `rate` shifts it a little so no two cuts sound the same
        const sample = (name, t, gain, rate = 1) => {
            const src = ctx.createBufferSource();
            src.buffer = buffers[name];
            src.playbackRate.value = rate;
            const g = ctx.createGain();
            g.gain.value = gain;
            src.connect(g).connect(master);
            src.start(t);
        };

        const open = () => {
            if (!on) return null;
            if (!ctx) {
                ctx = new AC();
                master = ctx.createGain();
                master.gain.value = 0.3;
                master.connect(ctx.destination);
                const len = Math.floor(ctx.sampleRate * 1.5);
                noise = ctx.createBuffer(1, len, ctx.sampleRate);
                const data = noise.getChannelData(0);
                for (let i = 0; i < len; i++) data[i] = Math.random() * 2 - 1;
            }
            if (ctx.state === "suspended") ctx.resume().catch(() => {});
            return ctx.state === "running" ? ctx : null;
        };
        // Making the context takes the browser some 50 ms. That is spent on
        // the first press of anything, rather than in the first frames of
        // whatever the press sets moving (the theme cut stuttered as it began).
        ["pointerdown", "keydown"].forEach((type) =>
            window.addEventListener(type, open, { once: true, capture: true, passive: true }),
        );

        // air: noise through a band that sweeps up and back down
        const air = (t, dur, f0, f1, f2, gain, q = 1.4) => {
            const src = ctx.createBufferSource();
            src.buffer = noise;
            src.loop = true;
            const band = ctx.createBiquadFilter();
            band.type = "bandpass";
            band.Q.value = q;
            band.frequency.setValueAtTime(f0, t);
            band.frequency.exponentialRampToValueAtTime(f1, t + dur * 0.45);
            band.frequency.exponentialRampToValueAtTime(f2, t + dur);
            const g = ctx.createGain();
            g.gain.setValueAtTime(0.0001, t);
            g.gain.exponentialRampToValueAtTime(gain, t + dur * 0.3);
            g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
            src.connect(band).connect(g).connect(master);
            src.start(t, Math.random());
            src.stop(t + dur + 0.05);
        };
        // steel: partials that are not multiples of each other, ringing out
        const steel = (t, gain, dur, pitch = 1) => {
            [2093, 3136, 4435, 5919, 7458].forEach((f, i) => {
                const osc = ctx.createOscillator();
                osc.frequency.value = f * pitch * (1 + (Math.random() - 0.5) * 0.012);
                const g = ctx.createGain();
                g.gain.setValueAtTime(0.0001, t);
                g.gain.exponentialRampToValueAtTime(gain / (1 + i * 0.9), t + 0.006);
                g.gain.exponentialRampToValueAtTime(0.0001, t + dur * (1 - i * 0.12));
                osc.connect(g).connect(master);
                osc.start(t);
                osc.stop(t + dur + 0.05);
            });
        };
        // the guard meeting the mouth of the scabbard
        const thud = (t, gain) => {
            const osc = ctx.createOscillator();
            osc.type = "triangle";
            osc.frequency.setValueAtTime(190, t);
            osc.frequency.exponentialRampToValueAtTime(70, t + 0.09);
            const g = ctx.createGain();
            g.gain.setValueAtTime(gain, t);
            g.gain.exponentialRampToValueAtTime(0.0001, t + 0.12);
            osc.connect(g).connect(master);
            osc.start(t);
            osc.stop(t + 0.15);
        };
        // The blade leaving the scabbard, going home, and the cut.
        const SOUNDS = {
            slash: (t, v) => {
                if (buffers.slash) {
                    sample("slash", t, 1.9 * v, 0.96 + Math.random() * 0.08);
                    return;
                }
                air(t, 0.3, 700, 5600, 1500, 0.5, 1.1);
                steel(t + 0.08, 0.09, 1.2, 1.12);
            },
            draw: (t, v) => {
                if (buffers.draw) {
                    sample("draw", t, 1.7 * v);
                    return;
                }
                air(t, 0.42, 1800, 5200, 7000, 0.3, 2.2);
                steel(t + 0.3, 0.07, 1.1, 1.2);
            },
            // only the end of the draw: the point coming out of the mouth
            ring: (t, v) => {
                if (!buffers.draw) {
                    steel(t, 0.07 * v, 1.1, 1.2);
                    return;
                }
                const src = ctx.createBufferSource();
                src.buffer = buffers.draw;
                const g = ctx.createGain();
                g.gain.setValueAtTime(0.0001, t);
                g.gain.exponentialRampToValueAtTime(1.8 * v, t + 0.03);
                src.connect(g).connect(master);
                src.start(t, 0.6);
            },
            sheath: (t) => {
                air(t, 0.26, 5200, 2400, 1500, 0.24, 2);
                thud(t + 0.24, 0.5);
                steel(t + 0.24, 0.03, 0.3, 0.6);
            },
        };
        const lastAt = {};
        // `delay` (seconds) lets a sound land on a moment that is still to come
        playSfx = (name, v = 1, delay = 0) => {
            if (!SOUNDS[name]) return;
            const c = open();
            if (!c) return;
            // never two of the same on top of each other
            const stamp = performance.now();
            if (stamp - (lastAt[name] || 0) < 120) return;
            lastAt[name] = stamp;
            SOUNDS[name](c.currentTime + 0.01 + delay, v);
        };
        window.addEventListener("blade:sfx", (e) => playSfx(e.detail.name, e.detail.v));

        // The steel sliding in the scabbard: a loop that is only as loud (and
        // as quick) as the blade is moving, so it follows the scroll and
        // stops when the scroll does.
        let sliding = null;
        let slidingOff = 0;
        const stopSliding = () => {
            clearTimeout(slidingOff);
            if (!sliding) return;
            sliding.src.stop();
            sliding = null;
        };
        window.addEventListener("blade:scrape", (e) => {
            const v = e.detail.v;
            if (!sliding) {
                if (v <= 0 || !buffers.scrape) return;
                const c = open();
                if (!c) return;
                const src = c.createBufferSource();
                src.buffer = buffers.scrape;
                src.loop = true;
                const g = c.createGain();
                g.gain.value = 0;
                src.connect(g).connect(master);
                src.start(0, Math.random() * 0.3);
                sliding = { src, g };
            }
            clearTimeout(slidingOff);
            sliding.g.gain.setTargetAtTime(v * 1.5, ctx.currentTime, 0.045);
            sliding.src.playbackRate.setTargetAtTime(0.8 + 0.45 * v, ctx.currentTime, 0.08);
            if (v <= 0) slidingOff = setTimeout(stopSliding, 700);
        });
        // browsers only let sound start from a gesture
        window.addEventListener("pointerdown", open, { passive: true });
        window.addEventListener("keydown", open, { passive: true });

        // the switch lives next to the theme one
        const themeBtn = $("#themeToggle");
        const holder = themeBtn && themeBtn.parentElement;
        if (!holder) return;
        const wrap = make("div");
        const btn = make("a", "themeToggle soundToggle", '<i class="fas" aria-hidden="true"></i>');
        btn.href = "#";
        btn.setAttribute("role", "button");
        wrap.append(btn);
        holder.before(wrap);
        const paint = () => {
            const es = lang() === "es";
            btn.firstChild.className = `fas ${on ? "fa-volume-up" : "fa-volume-mute"}`;
            btn.setAttribute("aria-pressed", String(on));
            btn.setAttribute(
                "aria-label",
                on ? (es ? "Silenciar sonido" : "Mute sound") : es ? "Activar sonido" : "Turn sound on",
            );
        };
        paint();
        relangers.push(paint);
        btn.addEventListener("click", (e) => {
            e.preventDefault();
            on = !on;
            try {
                localStorage.setItem("sound", on ? "on" : "off");
            } catch (err) {
                // not persisted, still applies now
            }
            paint();
            // turning it on answers with the blade being drawn
            if (on) {
                loadSamples();
                playSfx("draw", 0.5);
            } else {
                stopSliding();
            }
        });
    }

    // ---- scrollbar: the thumb eases into its hover colour ------------------
    // The colour is eased in motion.css, on <body>: a scrollbar part cannot
    // run a transition. All this does is say when the pointer is on the
    // thumb. While the thumb is dragged the browser keeps the pointer to
    // itself: no event arrives, and the colour stays as it was.
    function initScrollbar() {
        if (!fine || !window.CSS || !CSS.registerProperty) return;
        let px = -1;
        let py = -1;
        let over = false;
        let eased = false;

        const check = () => {
            const edge = root.clientWidth;
            let hit = false;
            if (px >= edge && px < window.innerWidth) {
                // proof that moves over the bar reach the page at all
                if (!eased) {
                    eased = true;
                    root.classList.add("thumb-eased");
                }
                const view = window.innerHeight;
                const total = root.scrollHeight;
                if (total > view) {
                    const len = (view * view) / total;
                    const top = (window.scrollY / (total - view)) * (view - len);
                    hit = py >= top && py <= top + len;
                }
            }
            if (hit === over) return;
            over = hit;
            root.classList.toggle("thumb-over", hit);
        };

        window.addEventListener(
            "mousemove",
            (e) => {
                px = e.clientX;
                py = e.clientY;
                check();
            },
            { passive: true },
        );
        document.addEventListener("mouseleave", () => {
            px = -1;
            check();
        });
        // the thumb can slide out from under a pointer that is standing still
        window.addEventListener("scroll", check, { passive: true });
    }

    // ---- cursor: a point, a ring that follows, and a cut of light --------
    // The point sits exactly on the pointer (so does its label: no lag); the
    // ring eases behind it; fast moves leave a thin slash that fades.
    function initCursor() {
        if (!fine || reduced) return;
        const dot = make("div", "cur-dot", '<span class="cur-label"></span>');
        const ring = make("div", "cur-ring");
        const trail = make("canvas", "cur-trail");
        const label = dot.firstChild;
        [dot, ring, trail].forEach((el) => el.setAttribute("aria-hidden", "true"));
        document.body.append(trail, ring, dot);
        root.classList.add("has-cursor");
        const ctx = trail.getContext("2d");

        let tw = 0;
        let th = 0;
        let scale = 1;
        const size = () => {
            scale = Math.min(window.devicePixelRatio || 1, 1.5);
            tw = window.innerWidth;
            th = window.innerHeight;
            trail.width = Math.round(tw * scale);
            trail.height = Math.round(th * scale);
        };
        size();
        window.addEventListener("resize", size);

        const TEXT = {
            demo: { en: "Open demo ↗", es: "Abrir demo ↗" },
            over: { en: "Drag me", es: "Arrástrame" },
            held: { en: "Throw!", es: "¡Lánzame!" },
        };
        const LIFE = 260;
        const pts = [];
        let x = -100;
        let y = -100;
        let rx = -100;
        let ry = -100;
        let seen = false;
        let raf = 0;
        let mode = "";
        let blade = "";

        const setMode = (m) => {
            if (m === mode) return;
            mode = m;
            root.dataset.cursor = m;
            label.textContent = TEXT[m] ? TEXT[m][lang()] : "";
        };
        relangers.push(() => {
            label.textContent = TEXT[mode] ? TEXT[mode][lang()] : "";
        });
        const classify = (t) => {
            if (blade) return blade;
            if (!(t instanceof Element)) return "";
            if (t.closest("input, textarea, select")) return "text";
            if (t.closest(".moment")) return t.closest(".is-held") ? "held" : "over";
            if (t.closest(".project-card.has-demo .project-image")) return "demo";
            if (t.closest("a, button, label, [role='button'], .project-card.has-demo")) return "link";
            return "";
        };

        const draw = (now) => {
            raf = 0;
            rx += (x - rx) * 0.3;
            ry += (y - ry) * 0.3;
            ring.style.transform = `translate3d(${rx.toFixed(1)}px, ${ry.toFixed(1)}px, 0)`;
            while (pts.length && now - pts[0].t > LIFE) pts.shift();
            ctx.setTransform(scale, 0, 0, scale, 0, 0);
            ctx.clearRect(0, 0, tw, th);
            if (pts.length > 1) {
                const light = document.body.classList.contains("light-mode");
                ctx.lineCap = "round";
                ctx.globalCompositeOperation = light ? "source-over" : "lighter";
                for (let i = 1; i < pts.length; i++) {
                    const a = pts[i - 1];
                    const b = pts[i];
                    const k = 1 - (now - b.t) / LIFE; // 1 at the head, 0 at the tail
                    if (k <= 0) continue;
                    ctx.strokeStyle = light
                        ? `rgba(0, 119, 182, ${(k * 0.5).toFixed(3)})`
                        : `rgba(80, 215, 255, ${(k * 0.65).toFixed(3)})`;
                    ctx.lineWidth = 0.6 + k * k * 4;
                    ctx.beginPath();
                    ctx.moveTo(a.x, a.y);
                    ctx.lineTo(b.x, b.y);
                    ctx.stroke();
                }
            }
            if (pts.length || Math.abs(x - rx) + Math.abs(y - ry) > 0.3) raf = requestAnimationFrame(draw);
        };
        const kick = () => {
            if (!raf) raf = requestAnimationFrame(draw);
        };

        window.addEventListener(
            "pointermove",
            (e) => {
                if (e.pointerType === "touch") return;
                x = e.clientX;
                y = e.clientY;
                if (!seen) {
                    seen = true;
                    rx = x;
                    ry = y;
                }
                root.classList.add("cursor-on");
                dot.style.transform = `translate3d(${x}px, ${y}px, 0)`;
                const last = pts[pts.length - 1];
                if (!last || Math.hypot(x - last.x, y - last.y) > 3) {
                    pts.push({ x, y, t: performance.now() });
                    if (pts.length > 64) pts.shift();
                }
                setMode(classify(e.target));
                kick();
            },
            { passive: true },
        );
        window.addEventListener("blade:hover", (e) => {
            blade = e.detail.state;
            setMode(blade || classify(document.elementFromPoint(x, y)));
        });
        // scrolling moves the page under a still pointer
        let scrollQueued = false;
        window.addEventListener(
            "scroll",
            () => {
                if (scrollQueued || !seen) return;
                scrollQueued = true;
                requestAnimationFrame(() => {
                    scrollQueued = false;
                    setMode(classify(document.elementFromPoint(x, y)));
                });
            },
            { passive: true },
        );
        window.addEventListener("pointerdown", () => root.classList.add("cursor-down"));
        window.addEventListener("pointerup", () => root.classList.remove("cursor-down"));
        document.documentElement.addEventListener("pointerleave", () => root.classList.remove("cursor-on"));
    }

    // ---- letters: type that leans towards the pointer ---------------------
    function initLetters() {
        // Titles are split into letters; a language change replaces the text,
        // so the split runs again and only rebuilds what was wiped.
        const titles = $$(".section-title");
        const split = () =>
            titles.forEach((h) => {
                if (h.querySelector(".ch")) return;
                const text = h.textContent.trim().replace(/\s+/g, " ");
                h.setAttribute("aria-label", text);
                h.textContent = "";
                text.split(" ").forEach((word, i) => {
                    if (i) h.append(" ");
                    const w = make("span", "wd");
                    w.setAttribute("aria-hidden", "true");
                    for (const c of word) {
                        const s = make("span", "ch");
                        s.textContent = c;
                        w.append(s);
                    }
                    h.append(w);
                });
            });
        split();
        relangers.push(split);
        if (!fine || reduced) return;

        const hero = $(".hero-title");
        const groups = titles.map((host) => ({ host, sel: ".ch", R: 120, on: false }));
        if (hero) groups.push({ host: hero, sel: ".highlight .hero-char", R: 210, on: false });
        let ev = null;
        let pending = false;

        const apply = () => {
            pending = false;
            for (const g of groups) {
                const r = g.host.getBoundingClientRect();
                const inside =
                    r.bottom > 0 &&
                    r.top < vh &&
                    ev.clientX > r.left - g.R &&
                    ev.clientX < r.right + g.R &&
                    ev.clientY > r.top - g.R &&
                    ev.clientY < r.bottom + g.R;
                if (!inside) {
                    if (g.on) {
                        g.on = false;
                        $$(g.sel, g.host).forEach((c) => {
                            c.__p = "";
                            c.style.removeProperty("--p");
                        });
                    }
                    continue;
                }
                g.on = true;
                for (const c of $$(g.sel, g.host)) {
                    const b = c.getBoundingClientRect();
                    const d = Math.hypot(
                        ev.clientX - (b.left + b.width / 2),
                        ev.clientY - (b.top + b.height / 2),
                    );
                    const p = smooth(clamp(1 - d / g.R, 0, 1)).toFixed(2);
                    if (c.__p !== p) {
                        c.__p = p;
                        c.style.setProperty("--p", p);
                    }
                }
            }
        };
        window.addEventListener(
            "pointermove",
            (e) => {
                if (e.pointerType === "touch") return;
                ev = e;
                if (pending) return;
                pending = true;
                requestAnimationFrame(apply);
            },
            { passive: true },
        );
    }

    // ---- theme: the switch is a cut ---------------------------------------
    // script.js hands the actual change over; here it happens inside a view
    // transition. The sword leaves first, on the live page: it is out of
    // sight by the time the page stops to take its picture of itself, so
    // nothing is seen to freeze. Then it comes down the diagonal of the
    // screen (blade.js, which is drawn above the page for as long as this
    // lasts) and the new theme opens outwards from the line it leaves - first
    // where the blade went in, then all the way along.
    // ("?cut=8" plays it eight times slower, to look at it frame by frame.)
    const slowCut = Number((/[?&]cut=([\d.]+)/.exec(window.location.search) || [])[1]) || 1;
    // hold: from the page being ready to the stroke; strike and enter: how
    // long the stroke takes, and the part of it spent before the blade is
    // over the screen (the sword says, when there is one); open: the new
    // theme spreading from the line
    const CUT = { hold: 0, strike: 190 * slowCut, enter: 0, open: 520 * slowCut };

    function initThemeCut() {
        let busy = false;
        const signal = (phase, more) => {
            const detail = { phase, slow: slowCut, ...more };
            window.dispatchEvent(new CustomEvent("blade:cut", { detail }));
            return detail;
        };

        window.portfolioThemeCut = (apply) => {
            if (busy) return;
            if (reduced || !document.startViewTransition) {
                apply();
                return;
            }
            busy = true;
            const sword = root.classList.contains("has-blade");
            const plan = sword ? signal("wind") : {};
            const timing = { ...CUT };
            if (plan.strike) {
                timing.strike = plan.strike;
                timing.enter = plan.enter;
            } else {
                // no sword: a moment of the old theme, then the line opens
                timing.hold = 250 * slowCut;
            }
            timing.total = timing.hold + timing.strike + timing.open;
            // the blade is over the screen from here on
            const on = timing.hold + timing.strike * timing.enter;
            const across = timing.strike * (1 - timing.enter);

            const begin = () => {
                root.classList.add("theme-cut");
                root.classList.toggle("theme-cut-blade", sword);
                // told before the page changes, so it keeps its finish until
                // it has left the screen
                signal("arm");
                let vt;
                try {
                    vt = document.startViewTransition(apply);
                } catch (err) {
                    apply();
                }
                const done = () => {
                    root.classList.remove("theme-cut", "theme-cut-blade");
                    busy = false;
                };
                if (!vt) {
                    signal("cancel");
                    done();
                    return;
                }
                vt.ready
                    .then(() => {
                        // A band along the top-right / bottom-left diagonal,
                        // as a four-cornered shape: zero wide at first,
                        // opening at the end the blade enters by, then to
                        // the whole screen.
                        const w = window.innerWidth;
                        const h = window.innerHeight;
                        const len = Math.hypot(w, h);
                        const dx = -w / len;
                        const dy = h / len;
                        const full = ((w * h) / len) * 1.08;
                        const band = (a, b) => {
                            const pt = (along, off) =>
                                `${(w / 2 + dx * along - dy * off).toFixed(1)}px ${(h / 2 + dy * along + dx * off).toFixed(1)}px`;
                            return `polygon(${pt(-len, a)}, ${pt(len, b)}, ${pt(len, -b)}, ${pt(-len, -a)})`;
                        };
                        root.animate(
                            [
                                { clipPath: band(0, 0), offset: 0 },
                                { clipPath: band(0, 0), offset: (on + across * 0.35) / timing.total, easing: "ease-out" },
                                {
                                    clipPath: band(full * 0.16, 0),
                                    offset: (on + across) / timing.total,
                                    easing: "cubic-bezier(0.3, 0.5, 0.15, 1)",
                                },
                                { clipPath: band(full, full), offset: 1 },
                            ],
                            { duration: timing.total, pseudoElement: "::view-transition-new(root)", fill: "both" },
                        );
                        signal(sword ? "go" : "cancel", { timing });
                        // heard as the blade comes down: the recording peaks
                        // 0.14 s in
                        playSfx("slash", 1, Math.max(0, (on + across * 0.45) / 1000 - 0.14));
                    })
                    .catch(() => signal("cancel"));
                vt.finished.then(done, done);
            };
            if (plan.lead > 0) setTimeout(begin, plan.lead);
            else begin();
        };
    }

    // ---- honors: each row's photo swings as it travels up the screen ------
    function initHonors() {
        const rows = $$(".honor-card")
            .map((el) => ({ el, shot: $(".honor-shot", el), top: 0, h: 1 }))
            .filter((r) => r.shot);
        if (!rows.length || reduced) return;
        measurers.push(() =>
            rows.forEach((r) => {
                r.top = docTop(r.el);
                r.h = r.el.offsetHeight;
            }),
        );
        tasks.push(() => {
            rows.forEach((r, i) => {
                if (sy + vh < r.top - 120 || sy > r.top + r.h + 120) return;
                const p = clamp((r.top + r.h / 2 - sy - vh / 2) / vh, -1, 1);
                const dir = i % 2 ? -1 : 1;
                put(r.shot, "rotate", `${(dir * (3 + p * 9)).toFixed(2)}deg`);
                put(r.shot, "translate", `0 ${(p * 34).toFixed(1)}px`);
            });
            return false;
        });
    }

    // ---- moments: photos the pointer knocks about ---------------------------
    // Loose prints on a table. The pointer shoves the ones its path crosses
    // (harder the faster it goes), they knock into each other, and one can
    // be picked up and thrown. They stay where they end up - until the page
    // scrolls, which is when each one goes back to its place.
    function initMoments() {
        const row = $(".moments-row");
        const figs = $$(".moment", row || document);
        if (!row || !figs.length) return;
        const TILT = [-7, 5, -4, 8, -6, 4];
        const DRIFT = [34, -22, 46, -30, 26, -38];
        const items = figs.map((el, i) => {
            const tilt = TILT[i % TILT.length];
            el.style.setProperty("--r", `${tilt}deg`);
            return {
                el, i, tilt,
                x: 0, y: 0, vx: 0, vy: 0, // where the pointer has taken it, in px
                r: 0, vr: 0, // and how far it has turned, in degrees
                held: false, parked: false,
                px: 0, py: 0, pt: 0,
                bx: 0, by: 0, w: 1, h: 1, drift: 0,
            };
        });
        if (reduced) return;

        let top = 0;
        let height = 1;
        let parkedAt = 0;
        let swordInHand = false;
        // where a photo's middle is on screen right now
        const centre = (it) => [it.bx + it.x, it.by - window.scrollY + it.y + it.drift];

        measurers.push(() => {
            top = docTop(row);
            height = row.offsetHeight;
            items.forEach((it) => {
                const r = it.el.getBoundingClientRect();
                it.bx = r.left + r.width / 2 - it.x;
                it.by = r.top + r.height / 2 + window.scrollY - it.y - it.drift;
                it.w = it.el.offsetWidth;
                it.h = it.el.offsetHeight;
            });
        });
        tasks.push(() => {
            if (sy + vh < top - 300 || sy > top + height + 300) return false;
            const p = clamp((top + height / 2 - sy - vh / 2) / vh, -1, 1);
            items.forEach((it) => {
                it.drift = p * DRIFT[it.i % DRIFT.length];
                put(it.el, "translate", `0 ${it.drift.toFixed(1)}px`);
            });
            return false;
        });

        let loop = 0;
        let lastT = 0;
        const step = (now) => {
            loop = 0;
            const dt = Math.min(0.04, (now - lastT) / 1000 || 0.016);
            lastT = now;
            for (const it of items) {
                if (it.held) {
                    // carried: it leans into the direction it is moving
                    it.r += (clamp(it.vx * 0.012, -16, 16) - it.r) * Math.min(1, dt * 10);
                    it.vr = 0;
                    continue;
                }
                if (it.parked) {
                    // left where it landed: it only slides to a stop
                    const drag = Math.exp(-dt * 3.2);
                    it.vx *= drag;
                    it.vy *= drag;
                    it.vr *= Math.exp(-dt * 3.8);
                } else {
                    // a spring pulls it back to where it hangs
                    it.vx += (-70 * it.x - 9 * it.vx) * dt;
                    it.vy += (-70 * it.y - 9 * it.vy) * dt;
                    it.vr += (-60 * it.r - 9 * it.vr) * dt;
                }
                it.x += it.vx * dt;
                it.y += it.vy * dt;
                it.r += it.vr * dt;
                if (it.parked) {
                    // the edges of the screen are the edges of the table
                    const [cx, cy] = centre(it);
                    const mx = it.w * 0.3;
                    if (cx < mx || cx > vw - mx) {
                        it.x += (cx < mx ? mx : vw - mx) - cx;
                        if ((cx < mx) === it.vx < 0) it.vx *= -0.5;
                    }
                    const lo = 70 + it.h * 0.2;
                    const hi = vh - it.h * 0.2;
                    if (cy < lo || cy > hi) {
                        it.y += (cy < lo ? lo : hi) - cy;
                        if ((cy < lo) === it.vy < 0) it.vy *= -0.5;
                    }
                }
            }
            // prints that run into each other pass the push on
            for (let i = 0; i < items.length; i++) {
                for (let j = i + 1; j < items.length; j++) {
                    const a = items[i];
                    const b = items[j];
                    // on their way home they pass through each other: only
                    // one that was pushed or is being carried can knock another
                    if (!(a.parked || a.held || b.parked || b.held)) continue;
                    const [ax, ay] = centre(a);
                    const [bx, by] = centre(b);
                    const dx = bx - ax;
                    const dy = by - ay;
                    const d = Math.hypot(dx, dy) || 1;
                    const reach = (a.w + a.h + b.w + b.h) * 0.19;
                    if (d >= reach) continue;
                    const nx = dx / d;
                    const ny = dy / d;
                    const closing = (b.vx - a.vx) * nx + (b.vy - a.vy) * ny;
                    if (closing > -40) continue;
                    const push = closing * 0.78;
                    if (!a.held) {
                        a.vx += push * nx * (b.held ? 2 : 1);
                        a.vy += push * ny * (b.held ? 2 : 1);
                        a.vr += push * 0.12;
                        a.parked = true;
                    }
                    if (!b.held) {
                        b.vx -= push * nx * (a.held ? 2 : 1);
                        b.vy -= push * ny * (a.held ? 2 : 1);
                        b.vr -= push * 0.12;
                        b.parked = true;
                    }
                    parkedAt = window.scrollY;
                }
            }
            let alive = false;
            for (const it of items) {
                const away = it.parked ? 0 : Math.abs(it.x) + Math.abs(it.y) + Math.abs(it.r) * 3;
                const busy = it.held || away > 0.3 || Math.abs(it.vx) + Math.abs(it.vy) > 4 || Math.abs(it.vr) > 3;
                if (busy) {
                    alive = true;
                } else {
                    it.vx = it.vy = it.vr = 0;
                    if (!it.parked) it.x = it.y = it.r = 0;
                }
                it.el.style.setProperty("--dx", `${it.x.toFixed(1)}px`);
                it.el.style.setProperty("--dy", `${it.y.toFixed(1)}px`);
                it.el.style.setProperty("--dr", `${it.r.toFixed(2)}deg`);
            }
            if (alive) loop = requestAnimationFrame(step);
        };
        const kick = () => {
            if (loop) return;
            lastT = performance.now();
            loop = requestAnimationFrame(step);
        };

        // scrolling is what sends them home
        window.addEventListener(
            "scroll",
            () => {
                // (nothing to send home, nothing to ask: reading the scroll
                // position here made the browser restyle the page first, on
                // every scroll event)
                if (!items.some((it) => it.parked && !it.held)) return;
                if (Math.abs(window.scrollY - parkedAt) <= 4) return;
                let any = false;
                for (const it of items) {
                    if (it.parked && !it.held) {
                        it.parked = false;
                        any = true;
                    }
                }
                if (any) kick();
            },
            { passive: true },
        );

        // The pointer as something solid: a print is pushed where the
        // pointer's path actually crosses it, never from a distance. The
        // path is walked in short steps so a fast sweep does not jump over.
        let was = null;
        window.addEventListener("blade:hover", (e) => {
            swordInHand = e.detail.state === "held";
        });
        window.addEventListener(
            "pointermove",
            (e) => {
                if (e.pointerType === "touch") return;
                const from = was;
                was = { x: e.clientX, y: e.clientY, t: e.timeStamp };
                if (!from || e.timeStamp - from.t > 120 || swordInHand) return;
                if (items.some((it) => it.held)) return;
                const rowTop = top - window.scrollY;
                if (e.clientY < rowTop - 320 || e.clientY > rowTop + height + 320) return;
                const dx = e.clientX - from.x;
                const dy = e.clientY - from.y;
                const ms = Math.max(8, e.timeStamp - from.t);
                const vx = clamp((dx / ms) * 1000, -2800, 2800);
                const vy = clamp((dy / ms) * 1000, -2800, 2800);
                // moving slowly it is a hand reaching for one, not a shove
                if (Math.hypot(vx, vy) < 240) return;
                const steps = clamp(Math.ceil(Math.hypot(dx, dy) / 10), 1, 14);
                let hit = false;
                for (const it of items) {
                    const [cx, cy] = centre(it);
                    const ang = ((it.tilt + it.r) * Math.PI) / 180;
                    const ca = Math.cos(ang);
                    const sa = Math.sin(ang);
                    for (let s = 1; s <= steps; s++) {
                        const px = from.x + (dx * s) / steps - cx;
                        const py = from.y + (dy * s) / steps - cy;
                        if (Math.abs(px * ca + py * sa) > it.w / 2 || Math.abs(py * ca - px * sa) > it.h / 2) continue;
                        // it leaves with most of the pointer's speed, turning
                        // if it was caught off-centre
                        it.vx += (vx * 0.8 - it.vx) * 0.6;
                        it.vy += (vy * 0.8 - it.vy) * 0.6;
                        it.vr = clamp(it.vr + (px * vy - py * vx) * 0.0024, -540, 540);
                        it.parked = true;
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    parkedAt = window.scrollY;
                    kick();
                }
            },
            { passive: true },
        );

        items.forEach((it) => {
            it.el.addEventListener("pointerdown", (e) => {
                if (e.pointerType === "touch" || e.button !== 0) return;
                e.preventDefault();
                it.el.setPointerCapture(e.pointerId);
                it.held = true;
                it.px = e.clientX;
                it.py = e.clientY;
                it.pt = e.timeStamp;
                it.vx = it.vy = 0;
                it.el.classList.add("is-held");
                kick();
            });
            it.el.addEventListener("pointermove", (e) => {
                if (!it.held) return;
                const dt = Math.max(8, e.timeStamp - it.pt) / 1000;
                const dx = e.clientX - it.px;
                const dy = e.clientY - it.py;
                it.x += dx;
                it.y += dy;
                it.vx = it.vx * 0.5 + (dx / dt) * 0.5;
                it.vy = it.vy * 0.5 + (dy / dt) * 0.5;
                it.px = e.clientX;
                it.py = e.clientY;
                it.pt = e.timeStamp;
            });
            const drop = (e) => {
                if (!it.held) return;
                it.held = false;
                it.el.classList.remove("is-held");
                // a pause before letting go is setting it down, not a throw
                const still = e && e.timeStamp - it.pt > 90;
                it.vx = still ? 0 : clamp(it.vx, -3600, 3600);
                it.vy = still ? 0 : clamp(it.vy, -3600, 3600);
                it.parked = true;
                parkedAt = window.scrollY;
                kick();
            };
            it.el.addEventListener("pointerup", drop);
            it.el.addEventListener("pointercancel", drop);
            it.el.addEventListener("lostpointercapture", drop);
        });
    }

    // ---- videos: the screenshot of a live project starts playing ----------
    // A short recording of the real site being scrolled sits exactly over the
    // screen drawn in the thumbnail. It plays on hover, or while its card is
    // the one in the middle of the pinned track; nothing loads before that.
    let focusCard = () => {};

    function initVideos() {
        const saveData = navigator.connection && navigator.connection.saveData;
        const imgs = $$(".project-img[data-video]");
        if (!imgs.length || reduced || saveData) return;
        const items = new Map();

        const update = (it) => {
            const want = it.hover || it.focus;
            if (want && !it.video) {
                const v = document.createElement("video");
                v.className = "project-video";
                v.muted = true;
                v.loop = true;
                v.playsInline = true;
                v.preload = "auto";
                v.setAttribute("aria-hidden", "true");
                v.src = it.img.dataset.video;
                v.addEventListener("playing", () => it.box.classList.toggle("is-playing", it.hover || it.focus));
                it.box.append(v);
                it.video = v;
            }
            if (!it.video) return;
            if (want) {
                const p = it.video.play();
                if (p) p.catch(() => {});
            } else {
                it.video.pause();
                it.box.classList.remove("is-playing");
            }
        };

        imgs.forEach((img) => {
            const card = img.closest(".project-card");
            const it = { card, img, box: img.parentElement, video: null, hover: false, focus: false };
            items.set(card, it);
            it.box.classList.add("has-video");
            // the pulse around the play mark (motion.css): a ring of its own,
            // so it can grow and fade on the compositor
            const ring = make("i", "play-ring");
            ring.setAttribute("aria-hidden", "true");
            it.box.append(ring);
            card.addEventListener("pointerenter", (e) => {
                if (e.pointerType === "touch") return;
                it.hover = true;
                update(it);
            });
            card.addEventListener("pointerleave", () => {
                it.hover = false;
                update(it);
            });
        });

        focusCard = (el) => {
            items.forEach((it, card) => {
                const f = card === el;
                if (f === it.focus) return;
                it.focus = f;
                update(it);
            });
        };

        // swipe carousel: the card that is fully in view plays
        const grid = $(".projects-grid");
        if (grid && "IntersectionObserver" in window) {
            const io = new IntersectionObserver(
                (entries) =>
                    entries.forEach((en) => {
                        const pinned = grid.closest(".hscroll");
                        if (pinned) return;
                        const it = items.get(en.target);
                        if (!it) return;
                        it.focus = en.isIntersecting;
                        update(it);
                    }),
                { root: grid, threshold: 0.8 },
            );
            items.forEach((it, card) => io.observe(card));
        }
    }

    // ---- deck: Certificates, cut through one by one ------------------------
    // Wide screens: the section is pinned and the cards lie in a pile, one
    // showing at a time. Each step of the scroll is a cut: the sword comes
    // down the diagonal of the screen (blade.js), the card on top parts along
    // that line as the edge reaches it, its two halves slide away, and the
    // next one is there underneath. Scrolling back puts it together.
    // One stroke, one card, in order: however fast the wheel is turned, it
    // is not let on to the next card until the sword has been through this
    // one, and what it asked for beyond that is given as the cuts land. So a
    // quick scroll goes through the whole pile, a cut (and its sound) a card.
    // A finger gets the same: one that comes down on the pile is followed by
    // Lenis instead of the browser, and a page thrown into the pile from
    // above is stopped at the gate.
    // A window too low for the pinned frame keeps the swipe carousel
    // (initPinned with pin: false, which also made the counter this uses).
    function initDeck() {
        const sec = $("#certificates");
        const cont = sec && $(".container", sec);
        const grid = sec && $(".certificates-grid", sec);
        const ui = sec && $(".hs-ui", sec);
        const cards = grid ? $$(".certificate-card", grid) : [];
        if (cards.length < 2 || !cont || !ui || reduced) return;
        const fits = window.matchMedia("(min-height: 540px)");
        const countNow = $(".hs-count b", ui);
        const bar = $(".hs-bar span", ui);
        const hint = $(".hs-hint", ui);
        const n = cards.length;
        const items = cards.map((el) => {
            const slash = make("i", "cert-slash");
            slash.setAttribute("aria-hidden", "true");
            el.append(slash);
            // live: in its cut. wait: when the edge will be on it (0: nothing
            // to wait for). hit: when it began to part. struck: this cut is
            // the sword's, and is seen through. due: when the stroke last
            // asked for it lands (it is not asked for again before that)
            return { el, slash, pieces: null, cutting: false, live: false, wait: 0, hit: 0, struck: false, due: 0 };
        });
        const pin = { sec, cardSel: ".certificate-card", on: false, top: 0, travel: 0, gutter: 0 };
        pins.push(pin);
        // the stretch of each step in which the cut happens: the rest of it
        // is a whole card to read
        const CUT0 = 0.28;
        const CUT1 = 0.78;
        // how long a card takes to come apart once the edge is through it
        const PART = 240 * slowCut;
        // the wheel is held this far into the next card (just short of its
        // cut) until the sword has been through the one on top
        const GATE = 1 + CUT0 - 0.03;
        // quicker than this (in cards a second) the page is not being
        // scrolled, it is jumping somewhere: no stroke for what flies past
        const JUMP = 12;
        let step = 1;
        let shown = -1;
        let lastY = sy;
        let lastT = 0;
        let lastP = 0;
        let speed = 0;

        // The halves of the card that is cut next wait on it, laid out and
        // invisible (opacity 0, and will-change: opacity in motion.css, so
        // the GPU paints them all the same). Shown only as the cut began, the
        // two of them had to be painted in that very frame - the parting
        // hitched on a phone. One card at a time: the rest keep theirs out
        // of the layout.
        let warmIt = null;
        const warm = (it) => {
            if (warmIt === it) return;
            if (warmIt && warmIt.pieces && !warmIt.cutting) warmIt.pieces.forEach((p) => (p.style.display = "none"));
            warmIt = it && it.pieces ? it : null;
            if (!warmIt || warmIt.cutting) return;
            warmIt.pieces.forEach((p) => {
                p.style.transform = "none";
                p.style.opacity = "0";
                p.style.display = "";
            });
        };
        const dropPieces = (it) => {
            if (!it.cutting) return;
            it.cutting = false;
            it.pieces.forEach((p) => (p.style.display = "none"));
            it.el.style.visibility = "";
            if (it.el.__fx) it.el.__fx.visibility = "";
            if (warmIt === it) warmIt = null;
        };
        const forget = (it) => {
            dropPieces(it);
            if (it.pieces) it.pieces.forEach((p) => p.remove());
            it.pieces = null;
            if (warmIt === it) warmIt = null;
        };
        // the two halves of a card, on either side of the screen's diagonal
        const build = (it) => {
            const el = it.el;
            const w = el.offsetWidth;
            const h = el.offsetHeight;
            const st = getComputedStyle(el);
            const bl = parseFloat(st.borderLeftWidth) || 0;
            const bt = parseFloat(st.borderTopWidth) || 0;
            const len = Math.hypot(vw, vh);
            const tx = -vw / len;
            const ty = vh / len;
            // the normal points up and to the left
            const nx = -ty;
            const ny = tx;
            const far = Math.hypot(w, h) + 80;
            const pt = (along, off) =>
                `${(w / 2 + tx * along + nx * off).toFixed(1)}px ${(h / 2 + ty * along + ny * off).toFixed(1)}px`;
            const copies = [el.cloneNode(true), el.cloneNode(true)];
            it.pieces = [1, -1].map((side, i) => {
                // The half moves as one layer; the line it is cut along is
                // on a box inside it, so it is drawn into that layer once.
                // (On the moving layer itself, a phone's GPU cut it out
                // again, in fresh textures, on every frame of the parting.)
                const piece = document.createElement("cut-piece");
                piece.setAttribute("aria-hidden", "true");
                piece.style.cssText = `left:${-bl}px;top:${-bt}px;width:${w}px;height:${h}px;display:none`;
                const half = document.createElement("cut-half");
                half.style.clipPath = `polygon(${pt(-far, 0)}, ${pt(far, 0)}, ${pt(far, far * side)}, ${pt(-far, far * side)})`;
                const copy = copies[i];
                copy.querySelectorAll("[id]").forEach((node) => node.removeAttribute("id"));
                copy.querySelectorAll("a, button").forEach((node) => node.setAttribute("tabindex", "-1"));
                copy.classList.add("cut-copy");
                half.append(copy);
                piece.append(half);
                piece.cut = { side, tx, ty, nx, ny, w };
                return piece;
            });
            el.append(...it.pieces);
        };
        // The halves of the next cards are made ahead, when the page has a
        // moment, rather than in the frame the cut begins. The last card is
        // never cut.
        let preparing = 0;
        const whenFree = window.requestIdleCallback || ((fn) => setTimeout(fn, 120));
        const prepare = (k) => {
            if (preparing) return;
            const it = [items[k], items[k + 1]].find((o) => o && !o.pieces && o !== items[n - 1]);
            if (!it) return;
            preparing = whenFree(
                () => {
                    preparing = 0;
                    if (pin.on && !it.pieces) build(it);
                },
                { timeout: 700 },
            );
        };
        const cutTo = (it, c) => {
            if (!it.pieces) build(it);
            if (!it.cutting) {
                it.cutting = true;
                it.pieces.forEach((p) => (p.style.display = ""));
                it.el.style.visibility = "hidden";
            }
            const fade = clamp(1 - (c - 0.5) / 0.5, 0, 1);
            it.pieces.forEach((p) => {
                const k = p.cut;
                // apart across the cut, and slipping along it in opposite ways
                const off = c * k.w * 0.42 * k.side;
                const slip = -c * 70 * k.side;
                const x = k.nx * off + k.tx * slip;
                const y = k.ny * off + k.ty * slip;
                p.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) rotate(${(-9 * c * k.side).toFixed(2)}deg)`;
                p.style.opacity = fade.toFixed(3);
            });
        };

        // The sword does the cutting: asked for a stroke, it says how long
        // until its edge is on the card. (Nothing to wait for without it.)
        const stroke = (it) => {
            if (!root.classList.contains("has-blade")) return 0;
            const a = it.el.getBoundingClientRect();
            const b = ui.getBoundingClientRect();
            // what it has to be raised clear of: the pile, and the counter
            // under it
            const clear = [a.left, a.top, a.right, b.bottom];
            // with more of the pile still asked for, the strokes come quicker
            const hurry = wheel.owed - window.scrollY > step * 1.6 ? 0.75 : 1;
            const detail = { phase: "deck", slow: slowCut * hurry, clear, at: null };
            window.dispatchEvent(new CustomEvent("blade:cut", { detail }));
            return detail.at || 0;
        };
        // the light along the line, as the edge goes through
        const flash = (it) =>
            it.slash.animate(
                [
                    { opacity: 0, scale: "0.05 1" },
                    { opacity: 1, scale: "1 1", offset: 0.3 },
                    { opacity: 0, scale: "1.05 1" },
                ],
                { duration: 460, easing: "ease-out" },
            );
        // how far apart a card that was hit has come (of what the scroll asks)
        const parted = (it, now) => (it.hit ? 1 - Math.pow(1 - clamp((now - it.hit) / PART, 0, 1), 3) : 1);

        // a finger is scrolling the page, or has just thrown it
        const byFinger = (now) => now - wheel.touchAt < 6000;
        // The browser's own scroll - a finger dragging the page, or the
        // throw it carries on with once the finger lifts - does not stop for
        // a scroll the page makes: it goes on from wherever it is put. Held
        // at the gate, the page shook between the two for as long as the
        // throw lasted. A page that cannot be scrolled stops it dead: kept so
        // until the finger is off the screen (what is owed meanwhile is
        // given by Lenis, which still can scroll it).
        let unlock = 0;
        const stopThrow = () => {
            clearTimeout(unlock);
            // (the gutter is kept: a scrollbar that disappears moves the page)
            root.style.scrollbarGutter = "stable";
            root.style.overflowY = "hidden";
            const free = () => {
                // (a finger that has done nothing for a while lets it go too:
                // the page is never left locked if its lifting went unheard)
                if (wheel.down && performance.now() - wheel.touchAt < 1500) {
                    unlock = setTimeout(free, 60);
                    return;
                }
                root.style.overflowY = "";
                root.style.scrollbarGutter = "";
            };
            unlock = setTimeout(free, 90);
        };
        // The page is being taken somewhere, not scrolled: by a link, or (no
        // finger involved) faster than any scroll goes.
        const jumping = (now) => now < wheel.jumpUntil || (!byFinger(now) && speed >= JUMP * step);

        // A card comes into its cut. Going down, that is a stroke of the
        // sword: the card stays whole until the edge is on it. One stroke at
        // a time, and one for each time the card is cut: a card whose stroke
        // is still on its way is not asked for again (nor is its sound).
        // Coming back up, the halves just meet.
        const enter = (it, now) => {
            it.live = true;
            it.wait = it.hit = 0;
            it.struck = speed > 0 && !jumping(now) && !items.some((o) => o.wait);
            if (!it.struck) return;
            if (it.due > now) {
                it.wait = it.due;
                return;
            }
            const wait = stroke(it);
            if (wait > 0) it.wait = it.due = now + wait;
            else flash(it);
            // (the recording peaks 0.14 s in)
            playSfx("slash", 0.4, Math.max(0, wait / 1000 - 0.14));
        };

        // The first card the sword has not been through yet, for a scroll
        // that is on card `P`. (A card in its cut with nothing to wait for
        // has been hit, or is parting with the scroll.)
        const frontOf = (P) => {
            const k = Math.min(n - 2, Math.floor(P));
            if (k > 0 && items[k - 1].wait) return k - 1;
            // The last card to be cut, once the scroll has gone on past its
            // cut, is done too (the frame loop stops calling a card it has
            // left behind live): nothing is left to keep the page for. Taken
            // for one still to cut, the page was held on the last
            // certificate for good.
            if (k === n - 2 && P - k >= CUT1 && !items[k].wait) return k + 1;
            return items[k].live && !items[k].wait ? k + 1 : k;
        };
        // how far down the page the wheel may go for now (null: as far as it likes)
        // (`at`: where the page is; the frame loop passes what it read at the
        // start of the frame - asked again after its writes, the browser had
        // to restyle the page first)
        const gateY = (at = window.scrollY) => {
            const front = frontOf(clamp((at - pin.top) / step, 0, n - 1));
            if (front > n - 2) return null;
            // (the last card to be cut keeps the page until it has been)
            return Math.round(pin.top + Math.min(front + GATE, n - 1) * step);
        };
        // the furthest anything is owed: just past the pile, however long
        // the wheel is kept turning (or the finger pulling) against the gate
        const most = () => pin.top + pin.travel + vh * 0.35;
        // how far a finger throws the page, for each px a ms it was moving at
        const THROW = 320;
        wheel.gate = (data) => {
            const type = data.event.type;
            const lifted = type === "touchend";
            if (!pin.on || !lenis || data.event.ctrlKey) return undefined;
            if (!type.includes("wheel") && type !== "touchmove" && !lifted) return undefined;
            // A finger the browser is scrolling for is not Lenis's to follow
            // (Lenis asks all the same): it is held at the gate by the frame
            // loop below. Thrown from here as well, the page went two ways at
            // once as it lifted - and shook until the browser's throw ran out.
            if (type.startsWith("touch") && wheel.native) return undefined;
            // (a finger that came down and went up again: a tap, not a scroll)
            if (lifted && !data.deltaY && !data.deltaX) return undefined;
            // What is asked for: the turn of the wheel, the move of the
            // finger - or, as the finger lifts, the throw it gives the page.
            const ask = lifted ? clamp(wheel.flick * THROW, -2.5 * vh, 2.5 * vh) : data.deltaY;
            if (ask < 0) wheel.owed = 0;
            const from = lenis.targetScroll;
            const gate = ask > 0 ? gateY() : null;
            // held: it asks for more than the gate lets through (unless the
            // page is past the gate already, taken there some other way)
            const held = gate !== null && from <= gate + 2 && from + ask > gate;
            if (held) {
                // the rest is owed
                wheel.owed = Math.min(most(), Math.max(wheel.owed, gate) + from + ask - gate);
                tick();
            }
            if (lifted) {
                // the throw is made here, as far as the gate
                const to = held ? gate : from + ask;
                if (Math.abs(to - from) >= 1) lenis.scrollTo(to, { programmatic: false, lerp: 0.085 });
                if (data.event.cancelable) data.event.preventDefault();
                return false;
            }
            if (!held) return undefined;
            if (gate - from >= 1) {
                data.deltaY = gate - from;
                return undefined;
            }
            if (data.event.cancelable) data.event.preventDefault();
            return false;
        };
        // A finger that comes down while the pile is pinned, with cards
        // still to cut, is the pile's: Lenis follows it. Anywhere else the
        // browser scrolls.
        wheel.mine = () => {
            if (!pin.on) return false;
            const y = window.scrollY;
            return y >= pin.top - 2 && y <= pin.top + pin.travel + 2 && gateY() !== null;
        };

        const setHint = () => {
            if (pin.on) hint.textContent = lang() === "es" ? "sigue bajando ↓" : "keep scrolling ↓";
        };
        relangers.push(setHint);

        const reset = () => {
            wheel.owed = 0;
            items.forEach((it) => {
                forget(it);
                it.live = it.struck = false;
                it.wait = it.hit = it.due = 0;
                for (const p of ["transform", "opacity", "visibility", "pointerEvents", "zIndex"]) it.el.style[p] = "";
                it.el.__fx = {};
            });
        };
        const disable = () => {
            pin.on = false;
            sec.classList.remove("deck");
            sec.style.height = "";
            reset();
        };

        measurers.push(() => {
            const want = canPin && fits.matches;
            if (!want) {
                if (pin.on) disable();
                return;
            }
            pin.on = true;
            sec.classList.add("deck");
            sec.style.height = "";
            reset();
            // the pinned frame must fit on screen, otherwise use the grid
            if (cont.scrollHeight > cont.clientHeight + 6) {
                disable();
                return;
            }
            // a card's worth of scroll (a swipe's worth on a small screen)
            step = Math.round(vh * (vw < 900 ? 0.5 : 0.62));
            pin.travel = step * (n - 1);
            sec.style.height = `${vh + pin.travel}px`;
            pin.top = docTop(sec);
            items.forEach((it, j) => (it.el.style.zIndex = String(n - j)));
            // the line of the cut runs the way the screen's diagonal does
            grid.style.setProperty("--cut-angle", `${((Math.atan2(vh, -vw) * 180) / Math.PI).toFixed(2)}deg`);
            lastP = clamp((sy - pin.top) / step, 0, n - 1);
            shown = -1;
            setHint();
        });

        tasks.push((now) => {
            if (!pin.on) return false;
            const ms = lastT ? now - lastT : 16;
            if (ms > 0) speed = ((sy - lastY) / ms) * 1000;
            lastY = sy;
            lastT = now;
            // where the page is, as far as the pile is concerned
            let y = sy;
            const fingered = byFinger(now);
            // A page the browser is scrolling for a finger (it came down
            // above the pile, or threw the page into it) is stopped at the
            // gate too, and owed about what was left of its throw.
            // (the gate is always inside the pile: nothing to ask further away)
            const inPile = sy > pin.top && sy < pin.top + pin.travel + vh;
            if (inPile && lenis && fingered && lenis.isScrolling !== "smooth" && speed > 0 && !jumping(now)) {
                const gate = gateY(sy);
                if (gate !== null && sy > gate + 1) {
                    wheel.owed = Math.min(most(), Math.max(wheel.owed, gate + clamp(speed * 0.35, 0, step * 3)));
                    stopThrow();
                    // (Lenis skips the native scroll event after a jump of its
                    // own: a last push of the throw that lands just then goes
                    // unseen, it believes the page is at the gate already and
                    // does nothing when asked to put it there. So the page is
                    // put there by hand, and Lenis told.)
                    window.scrollTo(0, gate);
                    lenis.scrollTo(gate, { immediate: true, force: true });
                    y = gate;
                }
            }
            // What is owed is given as far as the gate allows. (A scroll
            // that is neither Lenis's nor a finger's - the scrollbar, the
            // keyboard - takes the page where it likes: nothing is owed
            // after it.)
            if (wheel.owed) {
                if (!lenis || (lenis.isScrolling === "native" && !fingered) || wheel.owed <= lenis.targetScroll + 1) {
                    wheel.owed = 0;
                } else {
                    const gate = gateY(y);
                    const to = gate === null ? wheel.owed : Math.min(wheel.owed, gate);
                    if (to > lenis.targetScroll + 1) lenis.scrollTo(to, { programmatic: false, lerp: 0.105 });
                }
            }
            lastY = y;
            if (y + vh < pin.top - 200 || y > pin.top + pin.travel + vh + 200) {
                lastP = y < pin.top ? 0 : n - 1;
                warm(null);
                return wheel.owed > 0;
            }
            const P = clamp((y - pin.top) / step, 0, n - 1);
            const before = lastP;
            lastP = P;
            // the card being cut (the last one never is)
            const k = Math.min(n - 2, Math.floor(P));
            prepare(k);
            // the next card to be cut: this one, unless it is parting or has
            // been hit already (one still waiting for the edge is next)
            const under = items[k].cutting || (items[k].live && !items[k].wait);
            const next = under ? items[k + 1] : items[k];
            warm(next && next !== items[n - 1] ? next : null);
            const c = smooth(clamp((P - k - CUT0) / (CUT1 - CUT0), 0, 1));
            // how far apart the card on top is shown (it waits for the sword)
            let open = 0;
            // still waiting for the sword, or a card still coming apart
            let busy = false;
            // the card that is showing, if it is not the one the scroll is on
            let held = -1;
            items.forEach((it, j) => {
                const d = j - k - c; // 0: on top of the pile
                if (j < k || d > 3.4 || (j === k && c >= 1)) {
                    // The scroll has left this card behind - and the scroll
                    // is quicker than the sword. A card it is coming for
                    // stays whole, on top, until the edge is there; then it
                    // is given the time to come apart. (Unless the page has
                    // gone on by more than one card: then it parts now.)
                    // A card the scroll went right over between two frames
                    // is cut all the same.
                    if (!it.live && j <= k && j >= k - 1 && before < j + CUT0 && speed > 0) enter(it, now);
                    if (it.wait && (now >= it.wait || j < k - 1)) {
                        it.wait = 0;
                        it.hit = now;
                        flash(it);
                    }
                    if (it.wait || (it.hit && now - it.hit < PART)) {
                        busy = true;
                        if (it.wait) {
                            if (held < 0) held = j;
                            dropPieces(it);
                            put(it.el, "visibility", "");
                        } else {
                            it.el.__fx.visibility = "hidden";
                            cutTo(it, parted(it, now));
                            if (j === k) open = parted(it, now);
                        }
                        put(it.el, "transform", "none");
                        put(it.el, "opacity", "1");
                        put(it.el, "pointerEvents", "none");
                        return;
                    }
                    if (j === k) open = 1;
                    it.live = it.struck = false;
                    it.hit = 0;
                    dropPieces(it);
                    put(it.el, "visibility", "hidden");
                    return;
                }
                if (j === k) {
                    if (c > 0) {
                        if (!it.live) enter(it, now);
                        // the edge is there
                        if (it.wait && now >= it.wait) {
                            it.wait = 0;
                            it.hit = now;
                            flash(it);
                        }
                        if (!it.wait) open = c * parted(it, now);
                        if (it.wait || (it.hit && now - it.hit < PART)) busy = true;
                    } else {
                        it.live = it.struck = false;
                        it.wait = it.hit = 0;
                    }
                    if (open > 0) {
                        it.el.__fx.visibility = "hidden";
                        cutTo(it, open);
                    } else {
                        dropPieces(it);
                        put(it.el, "visibility", "");
                    }
                    put(it.el, "transform", "none");
                    put(it.el, "opacity", "1");
                    put(it.el, "pointerEvents", "");
                    return;
                }
                dropPieces(it);
                put(it.el, "visibility", "");
                put(it.el, "transform", `translate3d(0, ${(d * 16).toFixed(1)}px, 0) scale(${(1 - d * 0.05).toFixed(4)})`);
                put(it.el, "opacity", clamp(3.4 - d, 0, 1).toFixed(3));
                put(it.el, "pointerEvents", d > 0.5 ? "none" : "");
            });
            // the counter follows what is showing, not where the scroll is
            const at = held >= 0 ? held : k + open;
            const i = Math.round(at);
            if (i !== shown) {
                shown = i;
                countNow.textContent = String(i + 1).padStart(2, "0");
            }
            put(bar, "transform", `scaleX(${(at / (n - 1)).toFixed(4)})`);
            ui.classList.toggle("is-moving", P > 0.06);
            return busy || wheel.owed > 0;
        });

        // Never left on a half-cut card: when the scroll comes to rest in
        // the middle of a cut it finishes it, or takes it back. (A cut the
        // sword has struck is always finished.)
        let idle = 0;
        const settle = () => {
            // (while the wheel is owed more, that is where the page is going)
            if (!pin.on || wheel.owed) return;
            const y = window.scrollY;
            if (y <= pin.top || y >= pin.top + pin.travel) return;
            const P = (y - pin.top) / step;
            const k = Math.floor(P);
            const f = P - k;
            if (f <= CUT0 || f >= CUT1) return;
            const on = items[k].struck || f >= (CUT0 + CUT1) / 2;
            const to = pin.top + (k + (on ? 0.9 : 0.16)) * step;
            if (lenis) lenis.scrollTo(to, { duration: 0.55, easing: (t) => 1 - Math.pow(1 - t, 3) });
            else window.scrollTo({ top: to, behavior: "smooth" });
        };
        window.addEventListener(
            "scroll",
            () => {
                if (!pin.on) return;
                clearTimeout(idle);
                idle = setTimeout(settle, 190);
            },
            { passive: true },
        );

        // keyboard: tabbing into a card further down the pile brings it up
        grid.addEventListener("focusin", (e) => {
            if (!pin.on) return;
            const j = items.findIndex((it) => it.el.contains(e.target) && !e.target.closest("cut-piece"));
            if (j < 0) return;
            const P = (window.scrollY - pin.top) / step;
            if (Math.abs(P - j) < 0.25) return;
            window.scrollTo({ top: pin.top + j * step + 2, behavior: "auto" });
        });
    }

    // ---- rest: the loops nobody can see stop -----------------------------
    // A CSS animation that never ends is restyled on every frame, whether
    // it is on screen or not (the project pulse repaints too): the carets
    // and the arrow of the hero, the pulse on each project that plays. On a
    // phone every frame of the page paid for them - and every read of the
    // scroll position after that paid again. A section out of sight is
    // marked (motion.css pauses them; redesign.js stops typing).
    function initRest() {
        if (!("IntersectionObserver" in window)) return;
        const io = new IntersectionObserver((entries) =>
            entries.forEach((e) => e.target.classList.toggle("is-off", !e.isIntersecting)),
        );
        $$("#hero, #projects").forEach((sec) => io.observe(sec));
    }

    // ---- CV: the sword sends it ---------------------------------------------
    // A press puts the CV out of the button as a sheet of paper. The sword
    // comes up from below the screen and cuts through it, and the sheet goes
    // on along the line of the cut, its trail behind it, to the top right
    // corner: out under the browser's own downloads button, where a flash
    // takes it. The file is handed over in that same moment, so what the
    // browser shows is the last beat of the movement. (A click with a key
    // held keeps the plain link; so does reduced motion, with no flight.)
    //
    // Where it leaves the screen: how far in from the right edge Chrome,
    // Edge and Firefox keep their downloads button, in CSS px.
    const CV_EXIT = 67;
    // the sheet's way to the corner: quick off the blade, still going as it
    // leaves the screen
    const CV_EASE = [0.25, 0.7, 0.55, 0.95];
    // the moment (0..1 of its time) an easing has come `p` of the way
    const timeAt = ([x1, y1, x2, y2], p) => {
        const at = (a, b, s) => 3 * a * s * (1 - s) * (1 - s) + 3 * b * s * s * (1 - s) + s * s * s;
        let lo = 0;
        let hi = 1;
        for (let i = 0; i < 30; i++) {
            const mid = (lo + hi) / 2;
            if (at(y1, y2, mid) < p) lo = mid;
            else hi = mid;
        }
        return at(x1, x2, hi);
    };
    const SHEET =
        '<svg viewBox="0 0 40 52" width="40" height="52">' +
        '<path class="pg" d="M4 .5h23.5L39.5 12.5V48a3.5 3.5 0 0 1-3.5 3.5H4A3.5 3.5 0 0 1 .5 48V4A3.5 3.5 0 0 1 4 .5z"/>' +
        '<path class="fold" d="M27.5 .5V9a3.5 3.5 0 0 0 3.5 3.5h8.5z"/>' +
        '<text class="tx" x="6.5" y="14">CV</text>' +
        '<rect class="ln" x="6.5" y="21" width="27" height="2.4" rx="1.2"/>' +
        '<rect class="ln" x="6.5" y="27" width="21" height="2.4" rx="1.2"/>' +
        '<rect class="ln" x="6.5" y="33" width="25" height="2.4" rx="1.2"/>' +
        '<rect class="ln" x="6.5" y="39" width="15" height="2.4" rx="1.2"/>' +
        "</svg>";

    function initCV() {
        const btn = $(".btn-cv");
        const icon = btn && $("i", btn);
        const label = btn && $("span", btn);
        if (!btn || !icon || !label) return;
        const TEXT = {
            en: ["Downloading…", "CV downloaded"],
            es: ["Descargando…", "CV descargado"],
        };
        const iconWas = icon.className;
        let busy = false;

        // The words that take the place of "Download CV" are longer, and the
        // button grows with them - unless that would put it on a row of its
        // own: on a phone it shares one with Contact, edge to edge, and in a
        // narrow window the three can just fit. There it keeps the width it
        // had and the words take some of its padding. (Layout sizes, not
        // the ones on screen: the hero is scaled as the page scrolls.)
        const say = (state) => {
            const top = btn.offsetTop;
            const width = parseFloat(getComputedStyle(btn).width);
            btn.classList.toggle("is-loading", state === 0);
            btn.classList.toggle("is-done", state === 1);
            icon.className = state === 1 ? "fas fa-check" : iconWas;
            label.textContent =
                state === null ? label.getAttribute(`data-${lang()}`) || label.textContent : TEXT[lang()][state];
            if (state !== null && btn.offsetTop !== top) btn.style.maxWidth = `${Math.floor(width)}px`;
        };
        const reset = () => {
            btn.style.maxWidth = "";
            say(null);
            btn.style.removeProperty("--cv-fill");
            busy = false;
        };
        // the sheet, its trail, the cut and the flash at the corner
        const build = () => {
            const layer = make("div", "cv-flight");
            const streak = make("i", "cv-streak");
            const slash = make("i", "cv-slash");
            const sheet = make("div", "cv-sheet");
            const paper = make("div", "cv-paper", SHEET);
            const glint = make("i", "cv-glint");
            sheet.append(glint, paper);
            layer.append(streak, slash);
            const port = make("div", "cv-port", "<i></i><i></i><i></i>");
            [layer, sheet, port].forEach((el) => el.setAttribute("aria-hidden", "true"));
            return { layer, streak, slash, sheet, paper, glint, port };
        };
        // The first time a browser draws these it stops for some 100 ms
        // (measured on a fresh start: the same whether or not the sword is
        // there, and gone on every page after it) - which fell right on the
        // sword coming out of its scabbard. So they are drawn once, all but
        // invisible, after the page has loaded, at a moment when nothing is
        // being moved: not the pointer (the cursor would stop with it), not
        // the page.
        if (!reduced) {
            const whenFree = window.requestIdleCallback || ((fn) => setTimeout(fn, 200));
            let stirred = 0;
            const stir = () => (stirred = performance.now());
            const STIRS = ["pointermove", "pointerdown", "wheel", "scroll", "touchstart", "keydown"];
            STIRS.forEach((type) => window.addEventListener(type, stir, { passive: true }));
            const warm = () => {
                if (performance.now() - stirred < 700) {
                    setTimeout(() => whenFree(warm, { timeout: 2000 }), 400);
                    return;
                }
                STIRS.forEach((type) => window.removeEventListener(type, stir));
                const parts = build();
                const { layer, streak, slash, sheet, port } = parts;
                [layer, sheet, port].forEach((el) => el.classList.add("cv-warm"));
                streak.style.cssText = slash.style.cssText = "left: 160px; top: 160px; width: 240px";
                port.style.left = "160px";
                document.body.append(layer, sheet, port);
                // each of them on a layer of its own, as they will be (the
                // three that hold them stay at .cv-warm's opacity)
                sheet.animate([{ transform: "translate(160px, 160px)" }, { transform: "translate(161px, 160px)" }], 200);
                [parts.paper, parts.glint, streak, slash, ...port.children].forEach((el) =>
                    el.animate([{ opacity: 1, transform: "scale(1)" }, { opacity: 1, transform: "scale(1.01)" }], 200),
                );
                setTimeout(() => [layer, sheet, port].forEach((el) => el.remove()), 260);
            };
            const later = () => setTimeout(() => whenFree(warm, { timeout: 3000 }), 2500);
            if (document.readyState === "complete") later();
            else window.addEventListener("load", later, { once: true });
        }
        // the file itself, the way the link would have fetched it
        const save = (href) => {
            const a = make("a");
            a.href = href;
            a.setAttribute("download", "");
            a.hidden = true;
            document.body.append(a);
            a.click();
            a.remove();
        };

        btn.addEventListener("click", (e) => {
            if (e.button || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
            if (busy) {
                // the one already on its way is the download
                e.preventDefault();
                return;
            }
            busy = true;
            if (reduced) {
                say(1);
                setTimeout(reset, 2400);
                return;
            }
            e.preventDefault();
            const href = btn.href;
            const r = btn.getBoundingClientRect();
            const w = window.innerWidth;
            // where the sheet waits for the blade, where it leaves the screen,
            // and where it goes on to, out of sight
            const from = [r.left + r.width / 2, r.top - 30];
            const exit = [w - Math.min(CV_EXIT, w * 0.12), 0];
            const plan = { phase: "cv", from, to: exit, slow: slowCut, at: null, angle: 0 };
            if (root.classList.contains("has-blade")) {
                window.dispatchEvent(new CustomEvent("blade:cut", { detail: plan }));
            }
            const out = Math.hypot(exit[0] - from[0], exit[1] - from[1]);
            const dist = out + 46;
            const to = [from[0] + ((exit[0] - from[0]) * dist) / out, from[1] + ((exit[1] - from[1]) * dist) / out];
            const heading = (Math.atan2(exit[1] - from[1], exit[0] - from[0]) * 180) / Math.PI;
            // the edge is on the sheet (without a sword, a moment after it is out)
            const hit = plan.at === null ? 560 * slowCut : plan.at;
            const cutAngle = plan.at === null ? heading - 62 : plan.angle;
            const rise = Math.min(340 * slowCut, Math.max(160, hit - 120));
            const fly = 440 * slowCut;
            // when the sheet is at the top of the screen: the hand-over
            const edge = hit + fly * timeAt(CV_EASE, out / dist);
            const ease = `cubic-bezier(${CV_EASE.join(", ")})`;

            const { layer, streak, slash, sheet, paper, glint, port } = build();
            port.style.left = `${exit[0].toFixed(1)}px`;
            streak.style.left = slash.style.left = `${from[0].toFixed(1)}px`;
            streak.style.top = slash.style.top = `${from[1].toFixed(1)}px`;
            streak.style.width = `${dist.toFixed(1)}px`;
            document.body.append(layer, sheet, port);

            const at = (x, y) => `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px)`;
            const turn = `rotate(${heading.toFixed(2)}deg)`;
            const run = (el, frames, opts) => el.animate(frames, { fill: "forwards", ...opts });
            // out of the button
            run(sheet, [{ transform: at(from[0], r.top + r.height / 2) }, { transform: at(from[0], from[1]) }], {
                duration: rise,
                easing: "cubic-bezier(0.2, 0.9, 0.3, 1)",
            });
            run(
                paper,
                [
                    { opacity: 0, transform: "scale(0.3) rotate(14deg)" },
                    { opacity: 1, offset: 0.35 },
                    { opacity: 1, transform: "scale(1) rotate(-7deg)" },
                ],
                { duration: rise, easing: "cubic-bezier(0.25, 1.45, 0.45, 1)" },
            );
            // waiting for the blade, a little higher with every moment
            if (hit - rise > 60) {
                run(sheet, [{ transform: at(from[0], from[1]) }, { transform: at(from[0], from[1] - 6) }], {
                    delay: rise,
                    duration: hit - rise,
                    easing: "ease-in-out",
                });
            }
            // the cut: a line of light along the edge, and the sheet lights up
            run(
                slash,
                [
                    { opacity: 0, transform: `rotate(${cutAngle.toFixed(2)}deg) scaleX(0.15)` },
                    { opacity: 1, transform: `rotate(${cutAngle.toFixed(2)}deg) scaleX(1)`, offset: 0.25 },
                    { opacity: 0, transform: `rotate(${cutAngle.toFixed(2)}deg) scaleX(1.1)` },
                ],
                { delay: hit - 20, duration: 360, easing: "ease-out" },
            );
            run(glint, [{ opacity: 0 }, { opacity: 1, offset: 0.2 }, { opacity: 0 }], {
                delay: hit - 20,
                duration: 420,
                easing: "ease-out",
            });
            // and off along the line of the cut, its trail behind it
            const lift = hit - rise > 60 ? 6 : 0;
            run(sheet, [{ transform: at(from[0], from[1] - lift) }, { transform: at(to[0], to[1]) }], {
                delay: hit,
                duration: fly,
                easing: ease,
            });
            run(paper, [{ transform: "scale(1) rotate(-7deg)" }, { transform: "scale(0.42) rotate(18deg)" }], {
                delay: hit,
                duration: fly,
                easing: ease,
            });
            // It is cut under the sword, and leaves over the navbar: it
            // changes layer as it gets there, long after the sword has gone.
            const bar = $("#themeToggle");
            const over = (bar ? bar.getBoundingClientRect().bottom : 60) + 14;
            if (from[1] > over) {
                run(sheet, [{ zIndex: 790 }, { zIndex: 1300 }], {
                    delay: hit + fly * timeAt(CV_EASE, (from[1] - over) / (from[1] - to[1])),
                    duration: 1,
                });
            }
            run(streak, [{ transform: `${turn} scaleX(0)` }, { transform: `${turn} scaleX(1)` }], {
                delay: hit,
                duration: fly,
                easing: ease,
            });
            run(
                streak,
                [
                    { opacity: 1, transform: `${turn} translateX(0px) scaleX(1)` },
                    { opacity: 0, transform: `${turn} translateX(${dist.toFixed(1)}px) scaleX(0)` },
                ],
                { delay: edge - 60, duration: 340, easing: "cubic-bezier(0.45, 0, 0.7, 0.4)" },
            );
            // Taken in at the top of the screen: a flash, light running off
            // along the edge both ways, and a ring.
            const [glow, flare, ring] = port.children;
            const flash = { delay: edge - 15, easing: "cubic-bezier(0.2, 0.7, 0.3, 1)" };
            run(
                glow,
                [
                    { opacity: 0, transform: "scale(0.3)" },
                    { opacity: 1, transform: "scale(1)", offset: 0.16 },
                    { opacity: 0, transform: "scale(1.2)" },
                ],
                { ...flash, duration: 680 },
            );
            run(
                flare,
                [
                    { opacity: 1, transform: "scaleX(0.05)" },
                    { opacity: 1, transform: "scaleX(0.7)", offset: 0.3 },
                    { opacity: 0, transform: "scaleX(1)" },
                ],
                { ...flash, duration: 620 },
            );
            run(ring, [{ opacity: 1, transform: "scale(0.2)" }, { opacity: 0, transform: "scale(2.2)" }], {
                ...flash,
                duration: 700,
            });

            say(0);
            btn.style.setProperty("--cv-fill", `${Math.round(edge)}ms`);
            // the steel through the sheet (the recording peaks 0.14 s in)
            playSfx("slash", 0.7, Math.max(0, hit / 1000 - 0.14));
            setTimeout(() => {
                save(href);
                say(1);
            }, edge);
            setTimeout(() => {
                layer.remove();
                sheet.remove();
            }, edge + 500);
            setTimeout(() => port.remove(), edge + 900);
            setTimeout(reset, edge + 2600);
        });
    }

    // ---- boot ------------------------------------------------------------
    function boot() {
        root.classList.add("fx");
        if (forced && forced[1] === "lite") setLite();
        initScroll();
        // these change the page height, so they are measured first
        initStack();
        initPinned({
            id: "#projects",
            gridSel: ".projects-grid",
            cardSel: ".project-card",
            effect: dealIn,
            onFocus: (el) => focusCard(el),
        });
        initPinned({
            id: "#certificates",
            gridSel: ".certificates-grid",
            cardSel: ".certificate-card",
            effect: () => {},
            pin: false,
        });
        initDeck();
        initWorld();
        initHero();
        initNav();
        initWords();
        initKinetic();
        initSections();
        initLetters();
        initTech();
        initHonors();
        initMoments();
        initVideos();
        initPhoto();
        initTrail();
        initFooter();
        initPointer();
        initSound();
        initScrollbar();
        initCursor();
        initThemeCut();
        initCV();
        initRest();

        measureAll();
        window.addEventListener("scroll", tick, { passive: true });
        window.addEventListener("resize", resized);
        window.addEventListener("load", measureAll);
        if (document.fonts) document.fonts.ready.then(measureAll);
        if ("ResizeObserver" in window) new ResizeObserver(measureSoon).observe(document.body);
        new MutationObserver(() => {
            relangers.forEach((fn) => fn());
            measureSoon();
        }).observe(root, { attributes: true, attributeFilter: ["lang"] });

        // the 3D katana: needs WebGL, and never runs under reduced motion
        const saveData = navigator.connection && navigator.connection.saveData;
        if (!reduced && !saveData && window.WebGLRenderingContext) {
            const start = () =>
                import("./blade.js")
                    .then((m) => m.initBlade())
                    .then((ok) => {
                        if (ok) root.classList.add("has-blade");
                    })
                    .catch(() => {});
            if (document.readyState === "complete") start();
            else window.addEventListener("load", start, { once: true });
        }
    }

    if (document.readyState === "loading") {
        document.addEventListener("DOMContentLoaded", boot);
    } else {
        boot();
    }
})();
