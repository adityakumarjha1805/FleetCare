"use client";

import Link from "next/link";
import dynamic from "next/dynamic";
import { Component, useEffect, useLayoutEffect, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger);

const useIsomorphicLayoutEffect = typeof window !== "undefined" ? useLayoutEffect : useEffect;

const HomeHeroScene = dynamic(() => import("../components/HomeHeroScene"), {
  ssr: false,
  loading: () => <FleetMapIllustration />,
});

class SceneErrorBoundary extends Component {
  state = { hasError: false };

  static getDerivedStateFromError() {
    return { hasError: true };
  }

  componentDidCatch(error) {
    console.error("The 3D homepage scene could not be rendered.", error);
  }

  render() {
    return this.state.hasError ? this.props.fallback : this.props.children;
  }
}

function BrandMark({ small = false }) {
  return <span className={`new-brand-mark${small ? " new-brand-mark-small" : ""}`} aria-hidden="true" />;
}

const storyStages = [
  {
    tabLabel: "Detect",
    time: "06:12 AM",
    location: "Depot North",
    title: "The 6 AM Breakdown Detection",
    copy: "Overnight sensor drift triggers a pre-dawn telemetry alert on KA-01-MX-3434 before drivers arrive.",
    detail: "CAN alert: Hydraulic pressure -14%",
  },
  {
    tabLabel: "Triage",
    time: "06:18 AM",
    location: "Telemetry Cloud",
    title: "Instant Diagnostic Triage",
    copy: "Engine control unit streams raw DTC codes. Telfay decodes telemetry without physical OBD cables.",
    detail: "Decoded: DTC P0552 · Fluid sensor low",
  },
  {
    tabLabel: "Dispatch",
    time: "06:35 AM",
    location: "Workshop Auto",
    title: "Zero-Friction Work Orders",
    copy: "Telfay auto-initiates #WO-8821, verifies depot parts, and reserves primary technician bay.",
    detail: "Part reserved: OEM Caliper [Shelf B-12]",
  },
  {
    tabLabel: "Audit",
    time: "09:10 AM",
    location: "Compliance Ledger",
    title: "Complete Asset History",
    copy: "Digital sign-off locks full lifecycle audit log and syncs insurer warranty claim automatically.",
    detail: "100% Road Ready · Warranty Auto-Filed",
  },
];

function FleetMapIllustration() {
  return (
    <svg viewBox="0 0 800 260" role="presentation" aria-hidden="true">
      <defs>
        <pattern id="map-dots" width="22" height="22" patternUnits="userSpaceOnUse">
          <circle cx="2" cy="2" r="1" fill="#c9c6be" />
        </pattern>
      </defs>
      <rect width="800" height="260" fill="url(#map-dots)" />
      <path className="new-map-route" d="M92 218 700 74" stroke="#00376C" strokeWidth="3" strokeDasharray="7 7" fill="none" />
      <path d="M140 230 640 122M180 54 650 194M240 240 530 106" stroke="#C3C6D1" strokeWidth="1.5" fill="none" />
      <circle cx="244" cy="182" r="5" fill="#D99B16" />
      <circle cx="566" cy="108" r="5" fill="#D99B16" />
      <g className="new-map-truck" transform="translate(330 95)">
        <path d="M0 30h126l31 26 12 30H0z" fill="#1d1d1b" />
        <path d="M126 31v25h29z" fill="#f2f1ed" />
        <path d="M0 69h163v9H0z" fill="#00376C" />
        <path d="M0 85h171l-7 12H0z" fill="#1d1d1b" />
        <path d="M117 25h13v6h-13z" fill="#D99B16" />
        <circle cx="38" cy="101" r="14" fill="#1d1d1b" />
        <circle cx="38" cy="101" r="7" fill="#F9F9FE" />
        <circle cx="139" cy="101" r="14" fill="#1d1d1b" />
        <circle cx="139" cy="101" r="7" fill="#F9F9FE" />
      </g>
    </svg>
  );
}

function StoryDashboard({ stageIndex, progress, railProgress }) {
  const stage = storyStages[stageIndex];
  const normalizedProgress = Math.min(Math.max(progress, 0), 1);
  const pressure = Math.round(940 - normalizedProgress * 120);
  const confidence = (normalizedProgress * 99.4).toFixed(1);
  const routeOffset = 320 * (1 - normalizedProgress);
  const auditIsSealed = normalizedProgress >= 0.65 || railProgress >= 0.92;

  return (
    <>
      <div className="new-story-alert">
        <span>{stageIndex === 0 ? "EARLY WARNING SIGNAL" : stageIndex === 3 ? "COMPLIANCE SIGN-OFF" : stage.location.toUpperCase()}</span>
        <b>{stageIndex === 0 ? "Critical Alert" : stageIndex === 3 ? "Road Ready" : "In Progress"}</b>
      </div>
      <h3>Vehicle <code>KA-01-MX-3434</code></h3>
      {stageIndex === 0 && (
        <div className="new-story-detail new-story-signal">
          <div><strong>Hydraulic Line Pressure Trace</strong><b>{pressure} kPa</b></div>
          <svg viewBox="0 0 360 70" role="img" aria-label={`Live pressure trace at ${pressure} kilopascals`}>
            <path
              d="M0 47 24 45 45 50 67 43 90 45 112 22 132 48 154 44 177 46 198 30 220 49 243 44 267 45 288 19 310 47 336 42 360 45"
              style={{ strokeDashoffset: 520 * (1 - normalizedProgress) }}
            />
          </svg>
          <p>Triggered at 06:12:04 AM <span>Limit: 820 kPa</span></p>
        </div>
      )}
      {stageIndex === 1 && (
        <div className="new-story-detail new-story-diagnostics">
          <span>CAN BUS · DIAGNOSTIC CONFIDENCE</span>
          <strong>DTC P0552 <i>Fluid sensor low</i></strong>
          <div className="new-diagnostic-steps">
            {["Decode signal", "Check service history", "Confirm fault"].map((label, index) => (
              <span className={normalizedProgress >= (index + 1) / 3 ? "complete" : ""} key={label}>
                <i>{normalizedProgress >= (index + 1) / 3 ? "✓" : String(index + 1).padStart(2, "0")}</i>{label}
              </span>
            ))}
          </div>
          <div className="new-confidence"><i style={{ width: `${confidence}%` }} /></div>
          <p>{confidence}% confidence match <span>Auto-triaged</span></p>
        </div>
      )}
      {stageIndex === 2 && (
        <div className="new-story-detail new-story-dispatch">
          <div><span>WORK ORDER</span><strong>#WO-8821</strong><b>TECHNICIAN ASSIGNED</b></div>
          <svg viewBox="0 0 320 48" role="img" aria-label="Dispatch route animation">
            <path className="new-dispatch-route" d="M8 24h304" style={{ strokeDashoffset: routeOffset }} />
            {[8, 112, 208, 312].map((x, index) => (
              <circle className={normalizedProgress >= index / 3 ? "complete" : ""} cx={x} cy="24" r="7" key={x} />
            ))}
          </svg>
          <p>OEM caliper reserved <span>Depot shelf B-12</span></p>
        </div>
      )}
      {stageIndex === 3 && (
        <div className={`new-story-detail new-story-audit${auditIsSealed ? " sealed" : ""}`}>
          <span className="new-audit-seal" aria-hidden="true">{auditIsSealed ? "✓" : "…"}</span>
          <strong>{auditIsSealed ? "Audit trail sealed" : "Verifying audit trail"}</strong>
          <p>Warranty claim and workshop sign-off {auditIsSealed ? "verified" : "syncing"}</p>
          <div className="new-confidence"><i style={{ width: `${Math.min(100, railProgress * 100)}%` }} /></div>
          <small>100% ROAD READY · WARRANTY AUTO-FILED</small>
        </div>
      )}
      <div className="new-story-facts">
        <span><small>Depot Location</small>Bay B-04 (North)</span>
        <span><small>Odometer Reading</small>42,890 KM</span>
      </div>
    </>
  );
}

export default function HomePageClient() {
  const [managerTab, setManagerTab] = useState("vehicles");
  const [role, setRole] = useState("manager");
  const [storyStage, setStoryStage] = useState(0);
  const [chapterProgress, setChapterProgress] = useState([0.2, 0, 0, 0]);
  const [railProgress, setRailProgress] = useState(0);
  const [heroProgress, setHeroProgress] = useState(0);
  const [isDesktop, setIsDesktop] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [prefersReducedMotion, setPrefersReducedMotion] = useState(
    () => typeof window !== "undefined"
      && window.matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const [heroSceneActive, setHeroSceneActive] = useState(true);
  const pageRef = useRef(null);
  const heroSectionRef = useRef(null);
  const heroProgressRef = useRef(0);
  const storySectionRef = useRef(null);
  const storyChaptersContainerRef = useRef(null);
  const storyChapterRefs = useRef([]);
  const manualStorySelectionRef = useRef(false);
  const scrollProgressRef = useRef(null);
  const incidentCountRef = useRef(null);
  const lenisRef = useRef(null);
  const mobileMenuRef = useRef(null);
  const mobileMenuCloseRef = useRef(null);

  useEffect(() => {
    const desktopQuery = window.matchMedia("(min-width: 1024px)");
    const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
    const updatePreferences = () => {
      setIsDesktop(desktopQuery.matches);
      setPrefersReducedMotion(reducedMotionQuery.matches);
    };

    updatePreferences();
    desktopQuery.addEventListener("change", updatePreferences);
    reducedMotionQuery.addEventListener("change", updatePreferences);

    return () => {
      desktopQuery.removeEventListener("change", updatePreferences);
      reducedMotionQuery.removeEventListener("change", updatePreferences);
    };
  }, []);

  // Close mobile menu when resizing to desktop breakpoint.
  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const previousOverflow = document.body.style.overflow;
    const previouslyFocused = document.activeElement;
    document.body.style.overflow = "hidden";

    const handleMenuKeyDown = (event) => {
      if (event.key === "Escape") {
        setMobileMenuOpen(false);
        return;
      }
      if (event.key !== "Tab" || !mobileMenuRef.current) return;

      const focusable = mobileMenuRef.current.querySelectorAll(
        'a[href], button:not([disabled])',
      );
      const items = Array.from(focusable);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first.focus();
      }
    };

    const focusMenu = window.requestAnimationFrame(() => {
      mobileMenuCloseRef.current?.focus();
    });
    document.addEventListener("keydown", handleMenuKeyDown);

    return () => {
      window.cancelAnimationFrame(focusMenu);
      document.body.style.overflow = previousOverflow;
      document.removeEventListener("keydown", handleMenuKeyDown);
      previouslyFocused?.focus?.();
    };
  }, [mobileMenuOpen]);

  useEffect(() => {
    if (!mobileMenuOpen) return undefined;
    const handleResize = () => {
      if (window.innerWidth >= 768) {
        setMobileMenuOpen(false);
      }
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [mobileMenuOpen]);

  useEffect(() => {
    const hero = heroSectionRef.current;
    if (!hero || typeof IntersectionObserver === "undefined") return undefined;

    const observer = new IntersectionObserver(
      ([entry]) => setHeroSceneActive(entry.isIntersecting),
      { rootMargin: "160px" },
    );
    observer.observe(hero);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    if (prefersReducedMotion) {
      lenisRef.current = null;
      ScrollTrigger.refresh();
      return undefined;
    }

    const lenis = new Lenis({ lerp: 0.085, smoothWheel: true, syncTouch: false });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);

    const updateLenis = (time) => lenis.raf(time * 1000);
    gsap.ticker.add(updateLenis);
    gsap.ticker.lagSmoothing(0);
    ScrollTrigger.refresh();

    return () => {
      gsap.ticker.remove(updateLenis);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      if (lenisRef.current === lenis) lenisRef.current = null;
    };
  }, [prefersReducedMotion]);

  useIsomorphicLayoutEffect(() => {
    if (!pageRef.current) return undefined;
    const incidentCountElement = incidentCountRef.current;
    const context = gsap.context(() => {
      if (!prefersReducedMotion && heroSectionRef.current) {
        ScrollTrigger.create({
          trigger: heroSectionRef.current,
          start: "top top",
          end: "bottom top",
          scrub: 0.55,
          onUpdate: ({ progress }) => {
            heroProgressRef.current = progress;
            const roundedProgress = Math.round(progress * 40) / 40;
            setHeroProgress((current) => current === roundedProgress ? current : roundedProgress);
          },
        });

        gsap.fromTo(
          ".new-hero-copy > *",
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.72,
            stagger: 0.085,
            ease: "power2.out",
          },
        );
        gsap.fromTo(
          ".new-hero-visual",
          { y: 18, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.8,
            delay: 0.18,
            ease: "power2.out",
          },
        );
        gsap.to(".new-hero-copy", {
          y: -24,
          ease: "none",
          scrollTrigger: {
            trigger: heroSectionRef.current,
            start: "top top",
            end: "bottom top",
            scrub: true,
          },
        });

        if (incidentCountElement) {
          const count = { value: 0 };
          gsap.to(count, {
            value: 30,
            duration: 1.15,
            ease: "power2.out",
            onUpdate: () => {
              incidentCountElement.textContent = Math.round(count.value);
            },
            scrollTrigger: { trigger: ".new-benchmarks", start: "top 82%", once: true },
          });
        }
        gsap.fromTo(
          ".new-metric",
          { y: 22, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.12,
            ease: "power2.out",
            scrollTrigger: { trigger: ".new-benchmarks", start: "top 82%", once: true },
          },
        );

        if (storySectionRef.current && storyChaptersContainerRef.current) {
          gsap.fromTo(
            ".new-story-heading",
            { y: 22, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.7,
              ease: "power2.out",
              scrollTrigger: { trigger: storySectionRef.current, start: "top 78%", once: true },
            },
          );
          gsap.fromTo(
            ".new-story-frame",
            { y: 16, opacity: 0 },
            {
              y: 0,
              opacity: 1,
              duration: 0.65,
              ease: "power2.out",
              scrollTrigger: { trigger: ".new-story-frame", start: "top 82%", once: true },
            },
          );
          gsap.fromTo(
            ".new-story-chapters button",
            { opacity: 0 },
            {
              opacity: 1,
              duration: 0.5,
              stagger: 0.1,
              ease: "power2.out",
              scrollTrigger: {
                trigger: storyChaptersContainerRef.current,
                start: "top 82%",
                once: true,
              },
            },
          );
          gsap.fromTo(
            ".new-mobile-chapters",
            { opacity: 0 },
            {
              opacity: 1,
              duration: 0.45,
              ease: "power2.out",
              scrollTrigger: {
                trigger: ".new-mobile-chapters",
                start: "top 88%",
                once: true,
              },
            },
          );

          storyChapterRefs.current.forEach((chapter, index) => {
            if (!chapter) return;
            ScrollTrigger.create({
              trigger: chapter,
              start: () => window.matchMedia("(min-width: 1024px)").matches
                ? "top center+=100"
                : "top 67%",
              end: () => window.matchMedia("(min-width: 1024px)").matches
                ? "bottom center-=30"
                : "bottom 40%",
              onUpdate: (trigger) => {
                const nextProgress = Math.round(trigger.progress * 40) / 40;
                setChapterProgress((current) => {
                  if (current[index] === nextProgress) return current;
                  const updated = [...current];
                  updated[index] = nextProgress;
                  return updated;
                });
              },
            });
          });

          ScrollTrigger.create({
            trigger: storyChaptersContainerRef.current,
            start: "top center",
            end: "bottom center",
            scrub: 0.45,
            onUpdate: ({ progress }) => {
              const nextProgress = Math.round(progress * 40) / 40;
              setRailProgress((current) => current === nextProgress ? current : nextProgress);
            },
          });
        }

        gsap.fromTo(
          ".new-onboard-copy",
          { y: 28, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.7,
            ease: "power2.out",
            scrollTrigger: { trigger: ".new-onboarding", start: "top 78%", once: true },
          },
        );
        gsap.fromTo(
          ".new-onboard-step",
          { x: 24, opacity: 0 },
          {
            x: 0,
            opacity: 1,
            duration: 0.65,
            stagger: 0.12,
            ease: "power2.out",
            scrollTrigger: { trigger: ".new-onboard-list", start: "top 78%", once: true },
          },
        );
        gsap.to(".new-cta > div:first-child", {
          y: -12,
          ease: "none",
          scrollTrigger: {
            trigger: ".new-cta",
            start: "top bottom",
            end: "bottom top",
            scrub: true,
          },
        });
        gsap.fromTo(
          ".new-cta > div",
          { opacity: 0 },
          {
            opacity: 1,
            duration: 0.65,
            stagger: 0.12,
            ease: "power2.out",
            scrollTrigger: { trigger: ".new-cta", start: "top 82%", once: true },
          },
        );
        gsap.fromTo(
          ".new-footer > div",
          { y: 14, opacity: 0 },
          {
            y: 0,
            opacity: 1,
            duration: 0.6,
            ease: "power2.out",
            scrollTrigger: { trigger: ".new-footer", start: "top bottom", once: true },
          },
        );
      } else {
        setChapterProgress([1, 1, 1, 1]);
        setRailProgress(1);
        setHeroProgress(0);
        heroProgressRef.current = 0;
      }

      ScrollTrigger.refresh();
    }, pageRef);

    return () => {
      context.revert();
      if (incidentCountElement) incidentCountElement.textContent = "30";
    };
  }, [prefersReducedMotion]);

  useEffect(() => {
    let animationFrame = 0;

    const updateScrollEffects = () => {
      animationFrame = 0;

      const scrollableHeight = document.documentElement.scrollHeight - window.innerHeight;
      const progress = scrollableHeight > 0
        ? Math.min(Math.max(window.scrollY / scrollableHeight, 0), 1)
        : 0;

      if (scrollProgressRef.current) {
        scrollProgressRef.current.style.transform = `scaleX(${progress})`;
      }

      const storySection = storySectionRef.current;
      if (!manualStorySelectionRef.current && storySection) {
        const storyBounds = storySection.getBoundingClientRect();
        if (storyBounds.top <= window.innerHeight * 0.8 && storyBounds.bottom >= window.innerHeight * 0.2) {
          const focusPosition = window.innerHeight * 0.52;
          let closestStage = -1;
          let closestDistance = Number.POSITIVE_INFINITY;

          storyChapterRefs.current.forEach((chapter, index) => {
            if (!chapter) return;
            const bounds = chapter.getBoundingClientRect();
            const distance = Math.abs(bounds.top + bounds.height / 2 - focusPosition);
            if (distance < closestDistance) {
              closestDistance = distance;
              closestStage = index;
            }
          });

          if (closestStage !== -1) {
            setStoryStage((currentStage) => currentStage === closestStage ? currentStage : closestStage);
          }
        }
      }
    };

    const scheduleScrollEffects = () => {
      if (!animationFrame) {
        animationFrame = window.requestAnimationFrame(updateScrollEffects);
      }
    };
    const resumeStoryScrollSelection = () => {
      manualStorySelectionRef.current = false;
    };
    const onKeyDown = (event) => {
      if (["ArrowDown", "ArrowUp", "PageDown", "PageUp", "Home", "End", " "].includes(event.key)) {
        resumeStoryScrollSelection();
      }
    };
    const onPointerDown = (event) => {
      const scrollbarWidth = window.innerWidth - document.documentElement.clientWidth;
      if (scrollbarWidth > 0 && event.clientX >= document.documentElement.clientWidth) {
        resumeStoryScrollSelection();
      }
    };
    const onScroll = () => {
      scheduleScrollEffects();
    };

    scheduleScrollEffects();
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", scheduleScrollEffects);
    window.addEventListener("wheel", resumeStoryScrollSelection, { passive: true });
    window.addEventListener("touchmove", resumeStoryScrollSelection, { passive: true });
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pointerdown", onPointerDown, { passive: true });

    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", scheduleScrollEffects);
      window.removeEventListener("wheel", resumeStoryScrollSelection);
      window.removeEventListener("touchmove", resumeStoryScrollSelection);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pointerdown", onPointerDown);
      if (animationFrame) window.cancelAnimationFrame(animationFrame);
    };
  }, []);

  const selectStoryStage = (index) => {
    manualStorySelectionRef.current = true;
    setStoryStage(index);
    setChapterProgress((current) => {
      const updated = [...current];
      updated[index] = 1;
      return updated;
    });
  };

  return (
    <main className="telfay-new-home" ref={pageRef}>
      <header className="new-topbar">
        <nav className="new-nav" aria-label="Primary navigation">
          <Link href="/" className="new-brand" aria-label="Telfay homepage">
            <BrandMark />
            <span className="new-brand-wordmark">Telfay</span>
          </Link>
          <div className="new-nav-links">
            <a href="#features">Features</a>
            <a href="#workflow-story">How it works</a>
          </div>
          <div className="new-nav-actions">
            <button
              type="button"
              className="new-mobile-menu-toggle"
              aria-label={mobileMenuOpen ? "Close menu" : "Open menu"}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((open) => !open)}
            >
              <span className="new-mobile-menu-bar" />
              <span className="new-mobile-menu-bar" />
              <span className="new-mobile-menu-bar" />
            </button>
            <Link href="/login" className="new-signin">Sign In</Link>
            <Link href="/signup" className="new-primary new-primary-small">Get Started <span>→</span></Link>
          </div>
        </nav>

        {mobileMenuOpen && (
          <button
            type="button"
            className="new-mobile-menu-overlay"
            aria-label="Close navigation menu"
            onClick={() => setMobileMenuOpen(false)}
          />
        )}
        {mobileMenuOpen && (
          <div
            className="new-mobile-menu-drawer open"
            data-mobile-menu
            ref={mobileMenuRef}
            role="dialog"
            aria-label="Mobile navigation"
            aria-modal="true"
          >
            <button
              type="button"
              className="new-mobile-menu-close"
              aria-label="Close menu"
              onClick={() => setMobileMenuOpen(false)}
              ref={mobileMenuCloseRef}
            >
              <span className="new-mobile-menu-close-bar" />
              <span className="new-mobile-menu-close-bar" />
            </button>
            <div className="new-mobile-menu-links">
              <Link href="/" className="new-mobile-menu-link" onClick={() => setMobileMenuOpen(false)}>
                Home
              </Link>
              <Link href="#features" className="new-mobile-menu-link" onClick={() => setMobileMenuOpen(false)}>
                Features
              </Link>
              <Link href="#story" className="new-mobile-menu-link" onClick={() => setMobileMenuOpen(false)}>
                How it works
              </Link>
              <Link href="/login" className="new-mobile-menu-link new-mobile-menu-signin" onClick={() => setMobileMenuOpen(false)}>
                Sign In
              </Link>
              <Link href="/signup" className="new-mobile-menu-link new-mobile-menu-primary" onClick={() => setMobileMenuOpen(false)}>
                Get Started →
              </Link>
            </div>
          </div>
        )}
      </header>
      <div className="new-scroll-progress" aria-hidden="true">
        <span ref={scrollProgressRef} />
      </div>

      <section className="new-hero" id="top" ref={heroSectionRef}>
        <div className="new-hero-inner">
          <div className="new-hero-copy">
            <div className="new-eyebrow">A CLEARER WAY TO RUN YOUR FLEET</div>
            <h1>Keep your fleet<br />moving, with<br />everything in view.</h1>
            <p>Telfay brings vehicle management, diagnostics, maintenance, and service requests together in one straightforward workspace.</p>
            <div className="new-hero-actions">
              <Link href="/signup" className="new-primary">Get Started <span>→</span></Link>
              <a
                href="#story"
                className="new-secondary"
                onClick={(event) => {
                  manualStorySelectionRef.current = false;
                  if (lenisRef.current) {
                    event.preventDefault();
                    lenisRef.current.scrollTo("#story", { offset: -48 });
                  }
                }}
              >
                Explore Live Story
              </a>
            </div>
            <p className="new-hero-note">A practical workspace for the people who keep vehicles on the road.</p>
          </div>

          <div className="new-hero-visual">
            <div className={`new-map-art${isDesktop ? " new-map-art-three" : ""}`} aria-label="Fleet vehicle on a live route illustration" role="img">
              <div className="new-map-label new-map-location"><i />LAT {(12.9716 + heroProgress * 0.0142).toFixed(4)}° N · LON {(77.5946 + heroProgress * 0.012).toFixed(4)}° E · 18 UNITS ONLINE</div>
              <span className="new-map-camera">{heroProgress < 0.34 ? "CAM 01 · FRONT QUARTER" : heroProgress < 0.68 ? "CAM 02 · ROUTE TRACK" : "CAM 03 · DEPOT APPROACH"}</span>
              <div className="new-map-art-illustration">
                <FleetMapIllustration />
              </div>
              {isDesktop && (
                <div className="new-three-layer">
                  <SceneErrorBoundary fallback={<FleetMapIllustration />}>
                    <HomeHeroScene
                      scrollProgressRef={heroProgressRef}
                      active={heroSceneActive}
                      reducedMotion={prefersReducedMotion}
                    />
                  </SceneErrorBoundary>
                </div>
              )}
              <span className="new-map-label new-map-unit">UNIT KA-01-MX-3434 · ROUTE 14A</span>
              <span className="new-map-label new-map-stream"><i />CAN STREAM {Math.round(60 + heroProgress * 8)}Hz</span>
            </div>

            <div className="new-operational-desk">
              <div className="new-desk-bar">
                <span className="new-workspace-label"><i /><i /><i />Interactive Workspace</span>
                <div className="new-role-switch" role="tablist" aria-label="Workspace role switcher">
                  <button type="button" role="tab" aria-selected={role === "manager"} className={role === "manager" ? "active" : ""} onClick={() => setRole("manager")}>Fleet Manager View</button>
                  <button type="button" role="tab" aria-selected={role === "driver"} className={role === "driver" ? "active" : ""} onClick={() => setRole("driver")}>Driver Report (10s)</button>
                </div>
              </div>
              {role === "manager" ? (
                <div className="new-desk-content" key={role}>
                  <div className="new-desk-heading">
                    <div><span>LIVE TELEMATICS</span><h2>Fleet Operations Hub</h2></div>
                    <div className="new-subtabs" role="tablist" aria-label="Fleet hub tabs">
                      {[
                        ["vehicles", "Vehicles"],
                        ["diagnostics", "Diagnostics"],
                        ["requests", "Service Requests", "3"],
                      ].map(([key, label, count]) => (
                        <button type="button" role="tab" aria-selected={managerTab === key} key={key} className={managerTab === key ? "active" : ""} onClick={() => setManagerTab(key)}>
                          {label}{count && <span className="new-tab-count"> {count}</span>}
                        </button>
                      ))}
                    </div>
                  </div>
                  <div className="new-desk-panel" key={managerTab}>
                    {managerTab === "vehicles" && (
                      <>
                        <div className="new-kpis">
                          <div className="new-kpi">
                            <div className="new-kpi-head"><span>Active Status</span></div>
                            <strong>18 Active Vehicles</strong>
                            <div className="new-kpi-breakdown"><b className="healthy">15 Healthy</b><b className="due">2 Due</b><b className="critical">1 Alert</b></div>
                          </div>
                          <div className="new-kpi">
                            <div className="new-kpi-head"><span>Route Availability</span></div>
                            <strong>83.3% Dispatched</strong>
                            <div className="new-progress"><span><i /></span><small>3 idle at depot · 15/18 on road</small></div>
                          </div>
                        </div>
                        <div className="new-feed">
                          <div className="new-feed-head"><span>Live Dispatch &amp; Alerts</span><b><i />Continuous Sync</b></div>
                          <div className="new-feed-row critical"><div><code>KA-01-MX-3434</code><span>· Brake Pad Wear Alert</span></div><b className="attention">In Progress</b></div>
                          <div className="new-feed-row"><div><code>MH-02-EA-9081</code><span>· Freightline Express · Speed 64 km/h</span></div><b>Depot 4</b></div>
                        </div>
                      </>
                    )}
                    {managerTab === "diagnostics" && (
                      <div className="new-workspace-detail">
                        <span>ACTIVE DIAGNOSTIC ALERT</span>
                        <h3>Vehicle KA-01-MX-3434</h3>
                        <div className="new-pressure-card"><b>Hydraulic Line Pressure Trace</b><strong>916 kPa</strong><div className="new-pressure-graph"><i /></div><small>Triggered at 06:12:04 AM <span>Limit: 820 kPa</span></small></div>
                      </div>
                    )}
                    {managerTab === "requests" && (
                      <div className="new-workspace-detail">
                        <span>ACTIVE SERVICE REQUESTS · 3</span>
                        <h3>Workshop queue</h3>
                        <div className="new-service-request"><code>KA-01-MX-3434</code><b>Brake Pad Wear Alert</b><span>In Progress</span></div>
                        <div className="new-service-request"><code>MH-02-EA-9081</code><b>Freightline Express</b><span>Depot 4</span></div>
                      </div>
                    )}
                  </div>
                </div>
              ) : (
                <div className="new-driver">
                  <div className="new-driver-notice"><span>Select a vehicle and issue tag to dispatch a work order.</span><code>GPS LOCKED</code></div>
                  <div className="new-driver-grid">
                    <label>Vehicle Plate
                      <select defaultValue="KA-01-MX-3434">
                        <option value="KA-01-MX-3434">KA-01-MX-3434</option>
                        <option value="MH-02-EA-9081">MH-02-EA-9081</option>
                      </select>
                    </label>
                    <div><span>Issue</span><p className="new-driver-issue">Brake Pad Wear</p></div>
                  </div>
                  <p className="new-driver-hint">Report an issue from your Telfay workspace.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      <section className="new-benchmarks" aria-label="Operational benchmarks">
        <article className="new-metric"><div><span>Incident Intake</span><b>98% Faster</b></div><strong>&lt; <span ref={incidentCountRef}>30</span> sec</strong><p>Issue reporting with 1-tap telemetry autofill vs 45 min paper inspection logs.</p></article>
        <article className="new-metric"><div><span>Compliance Record</span><b className="verified">Verifiable</b></div><strong>100% Audit Trail</strong><p>Automated telemetry sync from CAN bus alert directly to warranty claims &amp; shop sign-off.</p></article>
        <article className="new-metric"><div><span>Operations Workflow</span><b className="verified">Synchronized</b></div><strong>Zero Silos</strong><p>Unified dispatchers, certified mechanics, and fleet managers in a shared live workspace.</p></article>
      </section>

      <section className="new-story" id="story" ref={storySectionRef}>
        <div className="new-story-inner">
          <div className="new-story-heading">
            <div className="new-eyebrow">LIVE INCIDENT TO AUDIT TRAIL</div>
            <h2>Your fleet, connected — The Day-in-the-Life Story.</h2>
            <p>Follow a vehicle event from initial dawn telemetry trigger to complete workshop sign-off.</p>
          </div>
          <div className="new-story-grid">
            <div className="new-story-chapters" ref={storyChaptersContainerRef}>
              <div className="new-story-rail" aria-hidden="true"><span style={{ transform: `scaleY(${railProgress})` }} /></div>
              {storyStages.map((stage, index) => (
                <button
                  type="button"
                  key={stage.title}
                  ref={(element) => { storyChapterRefs.current[index] = element; }}
                  data-story-stage={index}
                  aria-pressed={storyStage === index}
                  className={storyStage === index ? "active" : ""}
                  onClick={() => selectStoryStage(index)}
                >
                  <span className="new-chapter-meta">{String(index + 1).padStart(2, "0")} · {stage.time} <i /> {stage.location}</span>
                  <h3>{stage.title}</h3>
                  <p>{stage.copy}</p>
                  <span className="new-chapter-detail">{stage.detail}</span>
                </button>
              ))}
            </div>
            <div className="new-story-frame" id="new-story-frame">
              <div className="new-story-frame-head"><span>{String(storyStage + 1).padStart(2, "0")} <i /> {storyStages[storyStage].title}</span><code>VIN 9F200XLA89</code></div>
              <div className="new-story-view" key={storyStage}>
                <StoryDashboard
                  stageIndex={storyStage}
                  progress={chapterProgress[storyStage]}
                  railProgress={railProgress}
                />
              </div>
              <div className="new-story-controls"><span>Chapter step:</span><div>{storyStages.map((stage, index) => <button type="button" key={stage.title} aria-label={`Jump to chapter ${index + 1}: ${stage.title}`} aria-pressed={storyStage === index} className={storyStage === index ? "active" : ""} onClick={() => selectStoryStage(index)}>{index + 1}</button>)}</div></div>
            </div>
            <div className="new-mobile-chapters" role="group" aria-label="Story chapters">
              {storyStages.map((stage, index) => (
                <button
                  type="button"
                  key={stage.title}
                  aria-controls="new-story-frame"
                  aria-pressed={storyStage === index}
                  className={storyStage === index ? "active" : ""}
                  onClick={() => selectStoryStage(index)}
                >
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  {stage.tabLabel}
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="new-onboarding" id="how-it-works">
        <div className="new-onboard-copy">
          <span>GET STARTED AT YOUR PACE</span>
          <h2>Simple to start. Ready for the day-to-day.</h2>
          <p>Bring your fleet into one place and build a routine that works for your team.</p>
          <Link href="/signup">Create your Telfay workspace →</Link>
        </div>
        <div className="new-onboard-list">
          <article className="new-onboard-step"><code>01</code><span><h3>Set up your workspace</h3><p>Create an account and import or register your fleet inventory in minutes.</p></span></article>
          <article className="new-onboard-step"><code>02</code><span><h3>See the full picture</h3><p>Review live CAN telemetry, active DTC diagnostic alerts, and maintenance cadence.</p></span></article>
          <article className="new-onboard-step"><code>03</code><span><h3>Keep work moving</h3><p>Auto-generate work orders, dispatch shop technicians, and seal compliance audit logs.</p></span></article>
        </div>
      </section>

      <section className="new-workflow" aria-label="Maintenance workflow">
        <div className="new-workflow-heading">
          <div className="new-eyebrow">MAINTENANCE WORKFLOW</div>
          <h2>From registration to resolution.</h2>
          <p>A clear path from vehicle onboarding to completed service.</p>
        </div>
        <div className="new-workflow-steps">
          <div className="new-workflow-step"><span className="new-workflow-number">01</span><h3>Vehicle Registration</h3><p>Add vehicles with VIN, plate, and fleet details.</p></div>
          <div className="new-workflow-arrow" aria-hidden="true">→</div>
          <div className="new-workflow-step"><span className="new-workflow-number">02</span><h3>Diagnostics</h3><p>Run AI-assisted diagnostics and capture DTC codes.</p></div>
          <div className="new-workflow-arrow" aria-hidden="true">→</div>
          <div className="new-workflow-step"><span className="new-workflow-number">03</span><h3>Maintenance Planning</h3><p>Schedule service and prepare parts.</p></div>
          <div className="new-workflow-arrow" aria-hidden="true">→</div>
          <div className="new-workflow-step"><span className="new-workflow-number">04</span><h3>Service Completion</h3><p>Complete work orders and seal audit logs.</p></div>
        </div>
      </section>

      <section className="new-why" aria-label="Why choose Telfay">
        <div className="new-why-heading">
          <div className="new-eyebrow">WHY TELFAY</div>
          <h2>Built for modern fleet operations.</h2>
          <p>Everything your team needs to keep vehicles road-ready.</p>
        </div>
        <div className="new-why-grid">
          <article className="new-why-card"><h3>Centralized Management</h3><p>One workspace for vehicles, diagnostics, maintenance, and parts.</p></article>
          <article className="new-why-card"><h3>AI-Assisted Diagnostics</h3><p>Decode fault codes and prioritize repairs with AI insights.</p></article>
          <article className="new-why-card"><h3>Maintenance Visibility</h3><p>Track every service event with full audit trails.</p></article>
          <article className="new-why-card"><h3>Spare Parts Management</h3><p>Manage inventory and link parts to work orders.</p></article>
          <article className="new-why-card"><h3>Data-Driven Decisions</h3><p>Use fleet metrics to reduce downtime and costs.</p></article>
        </div>
      </section>

      <section className="new-faq" aria-label="Frequently asked questions">
        <div className="new-faq-heading">
          <div className="new-eyebrow">FAQ</div>
          <h2>Frequently asked questions</h2>
        </div>
        <div className="new-faq-list">
          <details className="new-faq-item"><summary>What is Telfay?</summary><p>Telfay is a fleet management platform for vehicle diagnostics, maintenance tracking, and parts inventory.</p></details>
          <details className="new-faq-item"><summary>How do I get started?</summary><p>Create an account, register your vehicles, and start monitoring diagnostics.</p></details>
          <details className="new-faq-item"><summary>Does Telfay support multiple users?</summary><p>Yes, with admin and user roles for team collaboration.</p></details>
          <details className="new-faq-item"><summary>Is my data secure?</summary><p>Authentication uses HttpOnly JWT cookies with bcrypt password hashing.</p></details>
          <details className="new-faq-item"><summary>Can I track spare parts?</summary><p>Yes, parts inventory and service request management are built in.</p></details>
        </div>
      </section>

      <section className="new-cta">
        <div><span>YOUR TELFAY WORKSPACE</span><h2>Bring your fleet into clearer view.</h2><p>Get started with Telfay and organize your operations in one place.</p></div>
        <div><Link href="/signup" className="new-primary">Get Started <span>→</span></Link><Link href="/login" className="new-cta-signin">Sign In</Link></div>
      </section>

      <footer className="new-footer">
        <div><Link href="/" className="new-brand" aria-label="Telfay home"><BrandMark small /><span className="new-brand-wordmark">Telfay</span></Link><p>Clearer fleet operations, all in one place.</p><span>© <code>2026</code> Telfay. All rights reserved.</span></div>
      </footer>
    </main>
  );
}
