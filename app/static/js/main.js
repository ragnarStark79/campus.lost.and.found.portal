// Campus Lost & Found Portal — main.js
// Apple-inspired Crystal-Clear Glassmorphism interactions, centered 3-control
// navigation with dropdowns & scroll-hiding brand, Canvas 2D orbital loader,
// and GSAP + ScrollTrigger animations.

console.log("Campus Lost and Found Portal — Refined UI loaded.");

document.addEventListener("DOMContentLoaded", () => {
  const prefersReducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  // ── 1. Cinematic Canvas 2D Orbital Page Transition Loader ───────────────────
  const pageLoader = document.getElementById("pageLoader");
  const orbitalCanvas = document.getElementById("orbitalCanvas");
  let orbitalRafId = null;
  let isNavigating = false;
  let loaderFailSafeTimer = null;

  const stopOrbitalCanvas = () => {
    if (orbitalRafId !== null) {
      cancelAnimationFrame(orbitalRafId);
      orbitalRafId = null;
    }
  };

  const startOrbitalCanvas = () => {
    if (!orbitalCanvas || prefersReducedMotion.matches) return;
    const ctx = orbitalCanvas.getContext("2d");
    if (!ctx) return;

    stopOrbitalCanvas();

    const resizeCanvas = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const w = window.innerWidth;
      const h = window.innerHeight;
      orbitalCanvas.width = Math.round(w * dpr);
      orbitalCanvas.height = Math.round(h * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resizeCanvas();

    const rings = [
      { factor: 0.36, speed: 0.55, alpha: 0.24, sweep: 0.9 },
      { factor: 0.55, speed: -0.38, alpha: 0.19, sweep: 1.2 },
      { factor: 0.76, speed: 0.28, alpha: 0.15, sweep: 0.8 },
      { factor: 0.96, speed: -0.22, alpha: 0.11, sweep: 1.1 },
    ];

    const particles = [
      { ring: 0, offset: 0.4, speed: 1.15, size: 2.8, hue: "169,219,255" },
      { ring: 0, offset: 3.5, speed: 1.15, size: 2.0, hue: "255,255,255" },
      { ring: 1, offset: 1.2, speed: -0.82, size: 3.1, hue: "140,203,242" },
      { ring: 1, offset: 4.1, speed: -0.82, size: 2.1, hue: "255,255,255" },
      { ring: 2, offset: 0.8, speed: 0.64, size: 2.7, hue: "169,219,255" },
      { ring: 2, offset: 2.9, speed: 0.64, size: 2.2, hue: "255,255,255" },
      { ring: 2, offset: 5.1, speed: 0.64, size: 1.8, hue: "96,165,250" },
      { ring: 3, offset: 1.9, speed: -0.48, size: 2.6, hue: "169,219,255" },
      { ring: 3, offset: 4.8, speed: -0.48, size: 2.0, hue: "255,255,255" },
    ];

    const startTime = performance.now();

    const drawFrame = (now) => {
      const elapsed = (now - startTime) / 1000;
      const w = window.innerWidth;
      const h = window.innerHeight;
      const cx = w / 2;
      const cy = h / 2;
      const maxRadius = Math.min(w, h) * 0.24;

      ctx.clearRect(0, 0, w, h);

      // Subtle center atmospheric radial light bloom
      const bloomPulse = 0.94 + Math.sin(elapsed * 2.2) * 0.06;
      const glow = ctx.createRadialGradient(
        cx,
        cy,
        8,
        cx,
        cy,
        maxRadius * 1.45 * bloomPulse
      );
      glow.addColorStop(0, "rgba(125, 211, 252, 0.22)");
      glow.addColorStop(0.42, "rgba(43, 134, 201, 0.09)");
      glow.addColorStop(1, "rgba(5, 12, 24, 0)");
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(cx, cy, maxRadius * 1.5, 0, Math.PI * 2);
      ctx.fill();

      // Concentric thin orbital rings + glowing sweep arcs
      rings.forEach((ring, i) => {
        const r = Math.max(46, maxRadius * ring.factor);
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.strokeStyle = `rgba(186, 224, 255, ${ring.alpha})`;
        ctx.lineWidth = 1;
        ctx.stroke();

        const arcStart = elapsed * ring.speed + i * 1.3;
        ctx.beginPath();
        ctx.arc(cx, cy, r, arcStart, arcStart + ring.sweep);
        ctx.strokeStyle = `rgba(169, 219, 255, ${ring.alpha + 0.32})`;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      });

      // Glowing orbiting particles with soft fading trails
      particles.forEach((p) => {
        const ring = rings[p.ring];
        const r = Math.max(46, maxRadius * ring.factor);
        const angle = p.offset + elapsed * p.speed;
        const dir = p.speed >= 0 ? -1 : 1;

        ctx.beginPath();
        ctx.arc(
          cx,
          cy,
          r,
          angle + dir * 0.32,
          angle,
          dir < 0
        );
        ctx.strokeStyle = `rgba(${p.hue}, 0.42)`;
        ctx.lineWidth = p.size * 0.85;
        ctx.lineCap = "round";
        ctx.stroke();

        const px = cx + Math.cos(angle) * r;
        const py = cy + Math.sin(angle) * r;

        const halo = ctx.createRadialGradient(px, py, 0, px, py, p.size * 4.2);
        halo.addColorStop(0, `rgba(${p.hue}, 0.9)`);
        halo.addColorStop(0.4, `rgba(${p.hue}, 0.35)`);
        halo.addColorStop(1, `rgba(${p.hue}, 0)`);
        ctx.fillStyle = halo;
        ctx.beginPath();
        ctx.arc(px, py, p.size * 4.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#FFFFFF";
        ctx.beginPath();
        ctx.arc(px, py, p.size * 0.72, 0, Math.PI * 2);
        ctx.fill();
      });

      orbitalRafId = requestAnimationFrame(drawFrame);
    };

    orbitalRafId = requestAnimationFrame(drawFrame);
  };

  const hidePageLoader = (immediate = false) => {
    if (!pageLoader) return;
    if (loaderFailSafeTimer) {
      clearTimeout(loaderFailSafeTimer);
      loaderFailSafeTimer = null;
    }
    if (immediate) {
      pageLoader.classList.remove("is-active");
      pageLoader.hidden = true;
      stopOrbitalCanvas();
      isNavigating = false;
      return;
    }
    pageLoader.classList.remove("is-active");
    setTimeout(() => {
      if (!pageLoader.classList.contains("is-active")) {
        pageLoader.hidden = true;
        stopOrbitalCanvas();
      }
      isNavigating = false;
    }, 360);
  };

  if (pageLoader && !prefersReducedMotion.matches) {
    // Initial load / reload: hold orbital graphic cleanly for ~1.1s (~1.4s total with fade)
    const fromInternalNav = sessionStorage.getItem("laf_nav_transition") === "1";
    sessionStorage.removeItem("laf_nav_transition");
    const holdMs = fromInternalNav ? 850 : 1080;

    pageLoader.hidden = false;
    pageLoader.classList.add("is-active");
    startOrbitalCanvas();

    const loadStart = performance.now();
    const finishReveal = () => {
      const elapsed = performance.now() - loadStart;
      const remaining = Math.max(0, holdMs - elapsed);
      setTimeout(() => hidePageLoader(false), remaining);
    };

    if (document.readyState === "complete") {
      finishReveal();
    } else {
      window.addEventListener("load", finishReveal, { once: true });
    }

    // Hard fail-safe: never allow an infinite loading state
    loaderFailSafeTimer = setTimeout(() => hidePageLoader(false), 2100);

    // Intercept internal GET navigation links cleanly (ignore external, hashes, modifiers, POSTs)
    document.addEventListener("click", (event) => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }

      const link = event.target.closest("a[href]");
      if (!link) return;
      if (link.hasAttribute("download")) return;
      if (link.target && link.target !== "_self") return;

      const rawHref = link.getAttribute("href");
      if (!rawHref || rawHref.startsWith("#") || rawHref.startsWith("mailto:") || rawHref.startsWith("tel:")) {
        return;
      }

      let destUrl;
      try {
        destUrl = new URL(link.href, window.location.href);
      } catch {
        return;
      }

      if (destUrl.origin !== window.location.origin) return;
      if (
        destUrl.pathname === window.location.pathname &&
        destUrl.search === window.location.search &&
        destUrl.hash
      ) {
        return;
      }

      if (isNavigating) {
        event.preventDefault();
        return;
      }

      event.preventDefault();
      isNavigating = true;
      sessionStorage.setItem("laf_nav_transition", "1");

      pageLoader.hidden = false;
      requestAnimationFrame(() => {
        pageLoader.classList.add("is-active");
        startOrbitalCanvas();
      });

      setTimeout(() => {
        window.location.href = destUrl.href;
      }, 420);
    });
  } else if (pageLoader) {
    hidePageLoader(true);
  }

  // Handle browser Back/Forward bfcache restoration cleanly
  window.addEventListener("pageshow", (event) => {
    if (event.persisted) {
      hidePageLoader(true);
    }
  });

  // ── 2. Auto-dismiss flash notifications after 6 seconds ─────────────────────
  document.querySelectorAll(".flash").forEach((el) => {
    setTimeout(() => {
      el.style.transition = "opacity 0.5s ease";
      el.style.opacity = "0";
      setTimeout(() => el.remove(), 500);
    }, 6000);
  });

  // ── 3. Centered 3-Control Navigation Dropdowns & Mobile Menu ────────────────
  const dropdownItems = Array.from(
    document.querySelectorAll(".site-nav__item--dropdown")
  );

  const closeAllDropdowns = (restoreFocusTo = null) => {
    dropdownItems.forEach((item) => {
      const trigger = item.querySelector(".site-nav__trigger");
      const menu = item.querySelector(".site-nav__dropdown");
      if (!trigger || !menu) return;
      trigger.setAttribute("aria-expanded", "false");
      menu.hidden = true;
    });
    if (restoreFocusTo) restoreFocusTo.focus();
  };

  dropdownItems.forEach((item) => {
    const trigger = item.querySelector(".site-nav__trigger");
    const menu = item.querySelector(".site-nav__dropdown");
    if (!trigger || !menu) return;

    trigger.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = trigger.getAttribute("aria-expanded") !== "true";
      closeAllDropdowns();
      if (willOpen) {
        trigger.setAttribute("aria-expanded", "true");
        menu.hidden = false;
        if (window.gsap && !prefersReducedMotion.matches) {
          window.gsap.fromTo(
            menu,
            { opacity: 0, y: -8, scale: 0.97 },
            {
              opacity: 1,
              y: 0,
              scale: 1,
              duration: 0.22,
              ease: "power3.out",
              clearProps: "transform,opacity",
            }
          );
        }
      }
    });

    // Close when keyboard focus leaves the entire dropdown item
    item.addEventListener("focusout", (event) => {
      if (event.relatedTarget && !item.contains(event.relatedTarget)) {
        trigger.setAttribute("aria-expanded", "false");
        menu.hidden = true;
      }
    });
  });

  // Mobile Menu Toggle
  const mobileToggle = document.getElementById("siteMobileToggle");
  const mobileMenu = document.getElementById("siteMobileMenu");

  const closeMobileMenu = (restoreFocus = false) => {
    if (!mobileToggle || !mobileMenu) return;
    mobileToggle.setAttribute("aria-expanded", "false");
    mobileToggle.setAttribute("aria-label", "Open navigation menu");
    mobileMenu.hidden = true;
    if (restoreFocus) mobileToggle.focus();
  };

  if (mobileToggle && mobileMenu) {
    mobileToggle.addEventListener("click", (event) => {
      event.stopPropagation();
      const willOpen = mobileToggle.getAttribute("aria-expanded") !== "true";
      closeAllDropdowns();
      mobileToggle.setAttribute("aria-expanded", String(willOpen));
      mobileToggle.setAttribute(
        "aria-label",
        willOpen ? "Close navigation menu" : "Open navigation menu"
      );
      mobileMenu.hidden = !willOpen;
      if (willOpen && window.gsap && !prefersReducedMotion.matches) {
        window.gsap.fromTo(
          mobileMenu,
          { opacity: 0, y: -8, scale: 0.97 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.22,
            ease: "power3.out",
            clearProps: "transform,opacity",
          }
        );
      }
    });
  }

  document.addEventListener("click", (event) => {
    if (!event.target.closest(".site-nav__item--dropdown")) {
      closeAllDropdowns();
    }
    if (
      mobileMenu &&
      !mobileMenu.hidden &&
      !mobileMenu.contains(event.target) &&
      mobileToggle &&
      !mobileToggle.contains(event.target)
    ) {
      closeMobileMenu(false);
    }
  });

  document.addEventListener("keydown", (event) => {
    if (event.key === "Escape") {
      const activeOpenItem = dropdownItems.find((item) => {
        const trigger = item.querySelector(".site-nav__trigger");
        return trigger && trigger.getAttribute("aria-expanded") === "true";
      });
      if (activeOpenItem) {
        const trigger = activeOpenItem.querySelector(".site-nav__trigger");
        closeAllDropdowns(trigger);
      }
      if (mobileMenu && !mobileMenu.hidden) {
        closeMobileMenu(true);
      }
    }
  });

  // ── 4. Logo Smooth Hide-Upward on Scroll (Centered Nav Never Shifts) ────────
  const siteBrand = document.getElementById("siteBrand");
  if (siteBrand) {
    let brandHidden = false;
    const syncBrandVisibility = () => {
      const shouldHide = window.scrollY > 32;
      if (shouldHide === brandHidden) return;
      brandHidden = shouldHide;

      if (window.gsap && !prefersReducedMotion.matches) {
        window.gsap.to(siteBrand, {
          y: shouldHide ? -36 : 0,
          opacity: shouldHide ? 0 : 1,
          duration: 0.34,
          ease: "power3.out",
          overwrite: "auto",
          onStart: () => {
            if (!shouldHide) siteBrand.style.pointerEvents = "auto";
          },
          onComplete: () => {
            if (shouldHide) siteBrand.style.pointerEvents = "none";
          },
        });
      } else {
        siteBrand.classList.toggle("is-hidden-fallback", shouldHide);
      }
    };

    syncBrandVisibility();
    window.addEventListener("scroll", syncBrandVisibility, { passive: true });
  }

  // ── 5. Interactive Floating Deployment Indicator & Glass Popover ────────────
  const deployTrigger = document.getElementById("deploymentTrigger");
  const deployPopover = document.getElementById("deployment-popover");
  const deployClose = document.getElementById("deploymentPopoverClose");

  if (deployTrigger && deployPopover) {
    const supportsPopover = Object.hasOwn(HTMLElement.prototype, "popover");

    const animatePopoverIn = () => {
      if (window.gsap && !prefersReducedMotion.matches) {
        window.gsap.fromTo(
          deployPopover,
          { opacity: 0, y: 12, scale: 0.97 },
          {
            opacity: 1,
            y: 0,
            scale: 1,
            duration: 0.28,
            ease: "power3.out",
            clearProps: "transform",
          }
        );
      }
    };

    if (supportsPopover) {
      deployPopover.addEventListener("toggle", (event) => {
        const isOpen = event.newState === "open";
        deployTrigger.setAttribute("aria-expanded", String(isOpen));
        if (isOpen) animatePopoverIn();
      });

      if (deployClose) {
        deployClose.addEventListener("click", () => {
          requestAnimationFrame(() => deployTrigger.focus());
        });
      }
    } else {
      const closeFallback = () => {
        deployPopover.classList.remove("is-open");
        deployTrigger.setAttribute("aria-expanded", "false");
      };

      deployTrigger.addEventListener("click", (event) => {
        event.stopPropagation();
        const isOpen = deployPopover.classList.toggle("is-open");
        deployTrigger.setAttribute("aria-expanded", String(isOpen));
        if (isOpen) animatePopoverIn();
      });

      if (deployClose) {
        deployClose.addEventListener("click", () => {
          closeFallback();
          deployTrigger.focus();
        });
      }

      document.addEventListener("click", (event) => {
        if (
          deployPopover.classList.contains("is-open") &&
          !deployPopover.contains(event.target) &&
          !deployTrigger.contains(event.target)
        ) {
          closeFallback();
        }
      });

      document.addEventListener("keydown", (event) => {
        if (
          event.key === "Escape" &&
          deployPopover.classList.contains("is-open")
        ) {
          closeFallback();
          deployTrigger.focus();
        }
      });
    }
  }

  // ── 6. Featured Campus Location Switcher ────────────────────────────────────
  const featuredWidget = document.getElementById("featuredLocationWidget");
  if (featuredWidget) {
    const locations = [
      {
        index: "01",
        name: "Library",
        icon: '<path d="M5 22H23M7 22V10.5M11.5 22V10.5M16.5 22V10.5M21 22V10.5M4.5 10.5L14 5L23.5 10.5H4.5Z" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      {
        index: "02",
        name: "Cafeteria",
        icon: '<path d="M6 12H18V16.5C18 19.54 15.54 22 12.5 22H11.5C8.46 22 6 19.54 6 16.5V12ZM18 13.5H20C21.38 13.5 22.5 14.62 22.5 16C22.5 17.38 21.38 18.5 20 18.5H18M9.5 8.5C9.5 7 10.5 6.5 10.5 5M14.5 8.5C14.5 7 15.5 6.5 15.5 5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      {
        index: "03",
        name: "Hostel",
        icon: '<path d="M5 22V11.5L14 5.5L23 11.5V22M10.5 22V16H17.5V22M11 11.5H17" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      },
      {
        index: "04",
        name: "Laboratory",
        icon: '<path d="M10.5 5H17.5M12 5V11L7.2 19.3C6.55 20.43 7.36 21.85 8.67 21.85H19.33C20.64 21.85 21.45 20.43 20.8 19.3L16 11V5M9.5 16.5H18.5" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>',
      },
    ];

    let activeIdx = 0;
    const indexEl = document.getElementById("featuredLocIndex");
    const nameEl = document.getElementById("featuredLocName");
    const linkEl = document.getElementById("featuredLocLink");
    const thumbEl = document.getElementById("featuredLocThumb");
    const nextBtn = document.getElementById("featuredLocNext");
    const browseBase = featuredWidget.dataset.browseUrl || "/items";

    if (nextBtn && indexEl && nameEl && linkEl && thumbEl) {
      nextBtn.addEventListener("click", () => {
        activeIdx = (activeIdx + 1) % locations.length;
        const loc = locations[activeIdx];
        indexEl.textContent = loc.index;
        nameEl.textContent = loc.name;
        linkEl.setAttribute(
          "href",
          `${browseBase}?location=${encodeURIComponent(loc.name)}`
        );
        thumbEl.setAttribute("data-loc", loc.name);
        const svg = thumbEl.querySelector("svg");
        if (svg) svg.innerHTML = loc.icon;
      });
    }
  }

  // ── 7. Smooth Scroll from Hero Scroll Indicator ─────────────────────────────
  const scrollLink = document.getElementById("heroScrollDown");
  if (scrollLink) {
    scrollLink.addEventListener("click", (event) => {
      const target = document.getElementById("campus-content");
      if (!target) return;
      event.preventDefault();
      target.scrollIntoView({
        behavior: prefersReducedMotion.matches ? "auto" : "smooth",
        block: "start",
      });
    });
  }

  // ── 8. Listing Search Bar Clear Button ──────────────────────────────────────
  const searchInput = document.getElementById("searchInput");
  const clearSearchBtn = document.getElementById("clearSearchBtn");
  if (searchInput && clearSearchBtn) {
    const syncClearBtn = () => {
      clearSearchBtn.hidden = searchInput.value.trim().length === 0;
    };
    syncClearBtn();
    searchInput.addEventListener("input", syncClearBtn);
    clearSearchBtn.addEventListener("click", () => {
      searchInput.value = "";
      syncClearBtn();
      searchInput.focus();
    });
  }

  // ── 9. Report Form Step Progress Sync & Validation Focus ────────────────────
  const reportForm = document.querySelector(".report-form");
  if (reportForm) {
    const stepLinks = Array.from(document.querySelectorAll(".report-step"));
    const panels = Array.from(document.querySelectorAll(".form-section-panel"));

    const updateStepStates = () => {
      panels.forEach((panel) => {
        const stepId = panel.dataset.step;
        const stepLink = stepLinks.find((el) => el.dataset.stepTarget === stepId);
        if (!stepLink) return;
        const reqFields = Array.from(panel.querySelectorAll("[required]"));
        const allFilled =
          reqFields.length > 0 &&
          reqFields.every((field) => field.value.trim().length > 0);
        stepLink.classList.toggle("is-complete", allFilled);
      });
    };

    panels.forEach((panel) => {
      panel.addEventListener("focusin", () => {
        const stepId = panel.dataset.step;
        stepLinks.forEach((el) => {
          el.classList.toggle("is-active", el.dataset.stepTarget === stepId);
        });
      });
      panel.addEventListener("input", updateStepStates);
      panel.addEventListener("change", updateStepStates);
    });

    updateStepStates();

    const firstInvalid = reportForm.querySelector('[aria-invalid="true"]');
    if (firstInvalid) {
      firstInvalid.focus({ preventScroll: true });
    }
  }

  // ── 10. GSAP + ScrollTrigger Motion System ──────────────────────────────────
  if (!window.gsap) return;

  const gsap = window.gsap;
  if (window.ScrollTrigger) {
    gsap.registerPlugin(window.ScrollTrigger);
  }

  const mm = gsap.matchMedia();

  mm.add("(prefers-reduced-motion: no-preference)", () => {
    const heroImg = document.querySelector(".home-hero__bg-img");
    if (heroImg) {
      gsap.to(heroImg, {
        y: 8,
        scale: 1.018,
        duration: 4.6,
        repeat: -1,
        yoyo: true,
        ease: "sine.inOut",
      });
    }

    const heroSection = document.querySelector(".home-hero");
    const heroMedia = document.querySelector(".home-hero__media");
    if (heroSection && heroMedia && window.ScrollTrigger) {
      gsap.to(heroMedia, {
        y: 64,
        ease: "none",
        scrollTrigger: {
          trigger: heroSection,
          start: "top top",
          end: "bottom top",
          scrub: true,
        },
      });
    }

    if (window.ScrollTrigger) {
      document.querySelectorAll(".js-scroll-reveal").forEach((section) => {
        gsap.from(section, {
          y: 24,
          opacity: 0,
          duration: 0.62,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: section,
            start: "top 88%",
            once: true,
          },
        });
      });

      const statCards = document.querySelectorAll(".js-stat-card");
      if (statCards.length) {
        gsap.from(statCards, {
          y: 22,
          opacity: 0,
          duration: 0.55,
          stagger: 0.08,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: ".stats-grid",
            start: "top 88%",
            once: true,
            onEnter: () => {
              document
                .querySelectorAll(".stat-number[data-count]")
                .forEach((numEl) => {
                  const targetVal = Number.parseInt(
                    numEl.dataset.count || "0",
                    10
                  );
                  if (!Number.isFinite(targetVal) || targetVal <= 0) return;
                  const counter = { val: 0 };
                  gsap.to(counter, {
                    val: targetVal,
                    duration: 0.9,
                    ease: "power2.out",
                    onUpdate: () => {
                      numEl.textContent = String(Math.round(counter.val));
                    },
                    onComplete: () => {
                      numEl.textContent = String(targetVal);
                    },
                  });
                });
            },
          },
        });
      }

      const homeItemCards = document.querySelectorAll(".page-home .js-item-card");
      if (homeItemCards.length) {
        gsap.from(homeItemCards, {
          y: 20,
          opacity: 0,
          duration: 0.5,
          stagger: 0.07,
          ease: "power3.out",
          clearProps: "transform,opacity",
          scrollTrigger: {
            trigger: ".recent-panel",
            start: "top 84%",
            once: true,
          },
        });
      }
    }

    const errorGroups = document.querySelectorAll(".report-form .has-error");
    if (errorGroups.length) {
      gsap.fromTo(
        errorGroups,
        { x: -6 },
        {
          x: 0,
          duration: 0.35,
          ease: "elastic.out(1, 0.4)",
          clearProps: "transform",
        }
      );
    }

    return () => {
      if (window.ScrollTrigger) {
        window.ScrollTrigger.getAll().forEach((st) => st.kill());
      }
    };
  });

  window.addEventListener("pagehide", () => {
    stopOrbitalCanvas();
    mm.revert();
  });
});
