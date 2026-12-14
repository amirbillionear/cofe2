import React, {
  Suspense,
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import { IngredientIcon, PauseIcon, PlayIcon, ResetIcon } from './components/Icons';
import { PriceDisplay } from './components/PriceDisplay';
import {
  BASE_PRICE,
  FILL_TOPS,
  PARFAIT_STEPS,
  toPersianDigits,
} from './data/parfait';
import {
  getMemoryCachedUrl,
  hydratePersistedVideos,
  prioritizeVideoUrls,
  startVideoPreloadQueue,
  subscribeMediaCache,
} from './utils/mediaCache';

const LazyReceiptCard = React.lazy(() =>
  import('./components/ReceiptCard').then((m) => ({ default: m.ReceiptCard }))
);

interface LayoutMetrics {
  W: number;
  H: number;
  isPortrait: boolean;
  u: number;
  SW: number;
  SH: number;
  SX: number;
  SY: number;
  edgeFadeX: boolean;
  cx: number;
  cy: number;
  R: number;
}

function getViewportSize() {
  if (typeof window === 'undefined') return { W: 1440, H: 900 };
  const W = Math.max(
    1,
    window.visualViewport?.width ?? window.innerWidth ?? document.documentElement.clientWidth
  );
  const H = Math.max(
    1,
    window.visualViewport?.height ?? window.innerHeight ?? document.documentElement.clientHeight
  );
  return { W, H };
}

function computeLayout(W: number, H: number): LayoutMetrics {
  const isPortrait = W / H < 1;
  const u = Math.min(W * 0.01, H * 0.016);
  let SW: number;
  let SH: number;
  let SX: number;
  let SY: number;
  let edgeFadeX = false;

  if (!isPortrait) {
    SW = Math.max(W, H * (16 / 9));
    SW = Math.max(SW, W / (2 * 0.4945));
    SH = SW * (9 / 16);
    if (SH > 1.12 * H) {
      SH = 1.12 * H;
      SW = SH * (16 / 9);
      edgeFadeX = true;
    }
    SX = W / 2 - SW * 0.4945;
    SY = Math.max((H - SH) / 2, Math.max(60, 0.075 * H) - 0.085 * SH);
  } else {
    SH = Math.min(0.66 * H, 1.2 * W);
    SW = SH * (16 / 9);
    SX = W / 2 - SW * 0.4945;
    SY = 0.47 * H - 0.57 * SH;
  }

  const cx = SX + 0.4945 * SW;
  const cy = SY + 0.57 * SH;
  const R = Math.min(SW * (0.4945 - 0.396) * 3.3, cx - Math.max(130, 9 * u));

  return { W, H, isPortrait, u, SW, SH, SX, SY, edgeFadeX, cx, cy, R };
}

let cachedJarMaskObjectUrl: string | null = null;
let jarMaskGenerating = false;

function ensureJarMaskUrl(callback: (url: string) => void) {
  if (cachedJarMaskObjectUrl) {
    callback(cachedJarMaskObjectUrl);
    return;
  }
  if (jarMaskGenerating) return;
  jarMaskGenerating = true;

  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    jarMaskGenerating = false;
    return;
  }

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1280, 720);

  const shapeCanvas = document.createElement('canvas');
  shapeCanvas.width = 1280;
  shapeCanvas.height = 720;
  const sctx = shapeCanvas.getContext('2d');
  if (!sctx) {
    jarMaskGenerating = false;
    return;
  }

  sctx.fillStyle = '#000000';
  sctx.filter = 'blur(3px)';

  sctx.beginPath();
  sctx.moveTo(526, 188);
  sctx.lineTo(741, 188);
  sctx.lineTo(741, 214);
  sctx.bezierCurveTo(750, 224, 760, 240, 760, 265);
  sctx.lineTo(760, 574);
  sctx.quadraticCurveTo(760, 600, 734, 600);
  sctx.lineTo(533, 600);
  sctx.quadraticCurveTo(507, 600, 507, 574);
  sctx.lineTo(507, 265);
  sctx.bezierCurveTo(507, 240, 517, 224, 526, 214);
  sctx.closePath();
  sctx.fill();

  sctx.beginPath();
  sctx.ellipse(633, 170, 118, 62, 0, 0, Math.PI * 2);
  sctx.fill();

  ctx.globalCompositeOperation = 'destination-out';
  ctx.drawImage(shapeCanvas, 0, 0);

  if (typeof canvas.toBlob === 'function') {
    canvas.toBlob((blob) => {
      jarMaskGenerating = false;
      if (!blob) return;
      cachedJarMaskObjectUrl = URL.createObjectURL(blob);
      callback(cachedJarMaskObjectUrl);
    }, 'image/png');
  } else {
    jarMaskGenerating = false;
    cachedJarMaskObjectUrl = canvas.toDataURL('image/png');
    callback(cachedJarMaskObjectUrl);
  }
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

const ALL_VIDEO_URLS = PARFAIT_STEPS.map((s) => s.videoUrl);
const BACKGROUND_PRELOAD_ORDER = [...ALL_VIDEO_URLS.slice(1), ALL_VIDEO_URLS[0]];

export default function App() {
  const [layout, setLayout] = useState<LayoutMetrics>(() => {
    const { W, H } = getViewportSize();
    return computeLayout(W, H);
  });
  const [jarMaskUrl, setJarMaskUrl] = useState<string>(() => cachedJarMaskObjectUrl ?? '');
  const [loaded, setLoaded] = useState(false);
  const [arcReady, setArcReady] = useState(false);
  const [video0PreloadReady, setVideo0PreloadReady] = useState(false);
  const [clip0Playing, setClip0Playing] = useState(false);
  const [mountedUpTo, setMountedUpTo] = useState(0);

  const [stepIndex, setStepIndex] = useState(0);
  const [crunchAdded, setCrunchAdded] = useState(false);
  const [isPouring, setIsPouring] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [showReceipt, setShowReceipt] = useState(false);
  const [isServing, setIsServing] = useState(false);
  const [isPushedIn, setIsPushedIn] = useState(false);
  const [orderFadeOut, setOrderFadeOut] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);

  const [activeClip, setActiveClip] = useState(0);
  const [prevClip, setPrevClip] = useState<number | null>(null);
  const [crossfadingClip, setCrossfadingClip] = useState<number | null>(null);

  const [videoSrcs, setVideoSrcs] = useState<string[]>(() =>
    ALL_VIDEO_URLS.map((url) => getMemoryCachedUrl(url) ?? url)
  );

  const [bigWord, setBigWord] = useState<{
    text: string;
    color: string;
    visible: boolean;
    enjoy: boolean;
  }>({
    text: '',
    color: '#b07a4a',
    visible: false,
    enjoy: false,
  });

  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [cursorVisible, setCursorVisible] = useState(false);
  const [hoveringJar, setHoveringJar] = useState(false);
  const cursorElRef = useRef<HTMLDivElement>(null);
  const mousePosRef = useRef({ x: -100, y: -100 });
  const ringPosRef = useRef({ x: -100, y: -100 });

  const videoRefs = useRef<(HTMLVideoElement | null)[]>([]);
  const busyRef = useRef(false);
  const autoplayRef = useRef(false);
  const stepIndexRef = useRef(0);
  const activeClipRef = useRef(0);
  const preloadStartedRef = useRef(false);
  const timeoutsRef = useRef<number[]>([]);
  const videoMonitorRafRef = useRef<number | null>(null);
  const sessionTokenRef = useRef(0);

  stepIndexRef.current = stepIndex;
  activeClipRef.current = activeClip;

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = window.setTimeout(fn, ms);
    timeoutsRef.current.push(id);
    return id;
  }, []);

  const clearAllTimersAndMonitors = useCallback(() => {
    timeoutsRef.current.forEach((id) => window.clearTimeout(id));
    timeoutsRef.current = [];
    if (videoMonitorRafRef.current !== null) {
      cancelAnimationFrame(videoMonitorRafRef.current);
      videoMonitorRafRef.current = null;
    }
  }, []);

  const startBackgroundWarmup = useCallback(() => {
    if (preloadStartedRef.current) return;
    preloadStartedRef.current = true;
    setMountedUpTo((prev) => Math.max(prev, 1));
    hydratePersistedVideos(ALL_VIDEO_URLS).finally(() => {
      startVideoPreloadQueue(BACKGROUND_PRELOAD_ORDER);
    });
  }, []);

  // Re-measure viewport right after mount for mobile WebViews that initialize at 0x0
  useLayoutEffect(() => {
    const { W, H } = getViewportSize();
    setLayout(computeLayout(W, H));
  }, []);

  // Instant first paint reveal + deferred clip 0 preload + deferred jar mask
  useEffect(() => {
    const raf1 = requestAnimationFrame(() => {
      setLoaded(true);
      requestAnimationFrame(() => {
        setArcReady(true);
      });
    });

    // Give critical 27KB WebP poster + fonts + JS first-paint priority for 180ms
    const clip0PreloadTimer = window.setTimeout(() => {
      setVideo0PreloadReady(true);
      hydratePersistedVideos([ALL_VIDEO_URLS[0]]);
    }, 180);

    // Generate jar mask lazily when browser is idle (0ms blocking on first load)
    let idleHandle: number | null = null;
    let maskFallbackTimer: ReturnType<typeof setTimeout> | null = null;

    const generateMask = () => {
      ensureJarMaskUrl((url) => setJarMaskUrl(url));
    };

    if (typeof window.requestIdleCallback === 'function') {
      idleHandle = window.requestIdleCallback(generateMask, { timeout: 1200 });
    } else {
      maskFallbackTimer = setTimeout(generateMask, 600);
    }

    const warmupFallback = window.setTimeout(() => {
      startBackgroundWarmup();
    }, 1400);

    const unsubscribe = subscribeMediaCache((remoteUrl, blobUrl) => {
      const idx = ALL_VIDEO_URLS.indexOf(remoteUrl);
      if (idx === -1) return;

      setVideoSrcs((prev) => {
        if (prev[idx] === blobUrl) return prev;
        const isSafeToSwap =
          idx > stepIndexRef.current &&
          idx !== activeClipRef.current &&
          !busyRef.current;

        const clip0El = videoRefs.current[0];
        const isClip0Idle =
          idx === 0 &&
          stepIndexRef.current === 0 &&
          !busyRef.current &&
          (!clip0El || (clip0El.paused && clip0El.readyState < 2));

        if (!isSafeToSwap && !isClip0Idle) {
          return prev;
        }
        const next = [...prev];
        next[idx] = blobUrl;
        return next;
      });
    });

    return () => {
      cancelAnimationFrame(raf1);
      window.clearTimeout(clip0PreloadTimer);
      window.clearTimeout(warmupFallback);
      if (maskFallbackTimer !== null) clearTimeout(maskFallbackTimer);
      if (idleHandle !== null && typeof window.cancelIdleCallback === 'function') {
        window.cancelIdleCallback(idleHandle);
      }
      unsubscribe();
    };
  }, [startBackgroundWarmup]);

  // Expand mounted video window as user advances
  useEffect(() => {
    const needed = Math.min(PARFAIT_STEPS.length - 1, stepIndex + 1);
    setMountedUpTo((prev) => Math.max(prev, needed));
  }, [stepIndex]);

  // rAF-throttled viewport resize listener (including mobile visualViewport)
  useEffect(() => {
    let resizeRaf: number | null = null;
    const onResize = () => {
      if (resizeRaf !== null) return;
      resizeRaf = requestAnimationFrame(() => {
        resizeRaf = null;
        const { W, H } = getViewportSize();
        setLayout(computeLayout(W, H));
      });
    };
    window.addEventListener('resize', onResize, { passive: true });
    window.visualViewport?.addEventListener('resize', onResize, { passive: true });
    return () => {
      window.removeEventListener('resize', onResize);
      window.visualViewport?.removeEventListener('resize', onResize);
      if (resizeRaf !== null) cancelAnimationFrame(resizeRaf);
    };
  }, []);

  // On-demand idle-pausing cursor ring lerp
  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(pointer: coarse)').matches) {
      setIsTouchDevice(true);
      return;
    }

    let rafId: number | null = null;
    let active = true;

    const tick = () => {
      if (!active) return;
      const target = mousePosRef.current;
      const cur = ringPosRef.current;
      const dx = target.x - cur.x;
      const dy = target.y - cur.y;

      if (Math.abs(dx) < 0.08 && Math.abs(dy) < 0.08) {
        cur.x = target.x;
        cur.y = target.y;
        if (cursorElRef.current) {
          cursorElRef.current.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0) translate(-50%, -50%)`;
        }
        rafId = null;
        return;
      }

      cur.x += dx * 0.2;
      cur.y += dy * 0.2;

      if (cursorElRef.current) {
        cursorElRef.current.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0) translate(-50%, -50%)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    const scheduleTick = () => {
      if (rafId === null && active) {
        rafId = requestAnimationFrame(tick);
      }
    };

    const onMouseMove = (e: MouseEvent) => {
      mousePosRef.current.x = e.clientX;
      mousePosRef.current.y = e.clientY;
      setCursorVisible((prev) => {
        if (!prev) {
          ringPosRef.current.x = e.clientX;
          ringPosRef.current.y = e.clientY;
        }
        return true;
      });
      scheduleTick();
    };

    const onMouseLeave = () => setCursorVisible(false);
    const onTouchStart = () => setIsTouchDevice(true);

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('touchstart', onTouchStart, { passive: true, once: true });

    return () => {
      active = false;
      if (rafId !== null) cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('touchstart', onTouchStart);
    };
  }, []);

  const computeTotalForState = useCallback((stepsCount: number, withCrunch: boolean) => {
    let total = BASE_PRICE;
    const limit = Math.min(stepsCount, 6);
    for (let i = 0; i < limit; i++) {
      total += PARFAIT_STEPS[i].price;
    }
    if (stepsCount >= 7 && withCrunch) {
      total += PARFAIT_STEPS[6].price;
    }
    return Number(total.toFixed(2));
  }, []);

  const triggerStep = useCallback(
    (skipCrunch = false) => {
      const idx = stepIndexRef.current;
      if (busyRef.current || idx >= 7) return;

      setVideo0PreloadReady(true);
      if (!jarMaskUrl) {
        ensureJarMaskUrl((url) => setJarMaskUrl(url));
      }
      startBackgroundWarmup();

      const token = sessionTokenRef.current;

      if (idx + 1 < ALL_VIDEO_URLS.length) {
        prioritizeVideoUrls(ALL_VIDEO_URLS.slice(idx + 1));
      }

      if (skipCrunch && idx === 6) {
        busyRef.current = true;
        setIsBusy(true);
        autoplayRef.current = false;
        setIsPlaying(false);
        setCrunchAdded(false);
        setStepIndex(7);
        stepIndexRef.current = 7;

        scheduleTimeout(() => {
          if (sessionTokenRef.current !== token) return;
          setShowReceipt(true);
          busyRef.current = false;
          setIsBusy(false);
        }, 250);
        return;
      }

      const step = PARFAIT_STEPS[idx];
      const nextStep = idx + 1;
      setMountedUpTo((prev) => Math.max(prev, Math.min(6, idx + 1)));

      if (prefersReducedMotion()) {
        busyRef.current = true;
        setIsBusy(true);
        if (idx === 0) setClip0Playing(true);
        const vid = videoRefs.current[idx];
        if (vid) {
          vid.pause();
          try {
            vid.currentTime = 4.0;
          } catch {
            // ignore seek error before metadata
          }
        }
        setPrevClip(null);
        setCrossfadingClip(null);
        setActiveClip(idx);
        setStepIndex(nextStep);
        stepIndexRef.current = nextStep;
        if (idx === 6) setCrunchAdded(true);

        if (nextStep === 7) {
          autoplayRef.current = false;
          setIsPlaying(false);
          setShowReceipt(true);
        }
        busyRef.current = false;
        setIsBusy(false);

        if (autoplayRef.current && nextStep < 7) {
          scheduleTimeout(() => {
            if (sessionTokenRef.current !== token || !autoplayRef.current) return;
            triggerStep(false);
          }, 700);
        }
        return;
      }

      busyRef.current = true;
      setIsBusy(true);
      setBigWord({
        text: step.word,
        color: step.wordColor,
        visible: true,
        enjoy: false,
      });
      setIsPouring(true);

      scheduleTimeout(() => {
        if (sessionTokenRef.current !== token) return;

        const vid = videoRefs.current[idx];
        if (!vid) {
          busyRef.current = false;
          setIsBusy(false);
          setIsPouring(false);
          return;
        }

        try {
          vid.currentTime = 0;
        } catch {
          // ignore if not yet seekable
        }
        vid.playbackRate = 1.6;

        if (idx > 0) {
          setPrevClip(idx - 1);
          setActiveClip(idx);
          setCrossfadingClip(idx);
          scheduleTimeout(() => {
            if (sessionTokenRef.current !== token) return;
            setPrevClip(null);
            setCrossfadingClip(null);
          }, 360);
        } else {
          setPrevClip(null);
          setCrossfadingClip(null);
          setActiveClip(0);
        }

        let stepCompleted = false;

        const completeClip = () => {
          if (stepCompleted || sessionTokenRef.current !== token) return;
          stepCompleted = true;
          if (videoMonitorRafRef.current !== null) {
            cancelAnimationFrame(videoMonitorRafRef.current);
            videoMonitorRafRef.current = null;
          }

          if (idx === 0) setClip0Playing(true);
          vid.pause();
          setStepIndex(nextStep);
          stepIndexRef.current = nextStep;
          if (idx === 6) {
            setCrunchAdded(true);
          }
          setBigWord((w) => ({ ...w, visible: false }));

          scheduleTimeout(() => {
            if (sessionTokenRef.current !== token) return;
            setIsPouring(false);

            if (nextStep === 7) {
              autoplayRef.current = false;
              setIsPlaying(false);
              scheduleTimeout(() => {
                if (sessionTokenRef.current !== token) return;
                setShowReceipt(true);
              }, 250);
            }

            scheduleTimeout(() => {
              if (sessionTokenRef.current !== token) return;
              busyRef.current = false;
              setIsBusy(false);

              if (autoplayRef.current && nextStep < 7) {
                scheduleTimeout(() => {
                  if (sessionTokenRef.current !== token || !autoplayRef.current) return;
                  triggerStep(false);
                }, 700);
              }
            }, 650);
          }, 180);
        };

        const playPromise = vid.play();
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch(() => {
            // Fallback if a mobile browser rejects blob URL or autoplay
            if (vid.src.startsWith('blob:')) {
              vid.src = ALL_VIDEO_URLS[idx];
              vid.load();
              vid.play().catch(() => scheduleTimeout(completeClip, 1800));
            } else {
              scheduleTimeout(completeClip, 1800);
            }
          });
        }

        const monitorFrame = () => {
          if (stepCompleted || sessionTokenRef.current !== token) return;
          if (idx === 0 && vid.currentTime > 0.03) {
            setClip0Playing(true);
          }
          if (vid.currentTime >= 4.0 || vid.ended) {
            completeClip();
            return;
          }
          videoMonitorRafRef.current = requestAnimationFrame(monitorFrame);
        };
        videoMonitorRafRef.current = requestAnimationFrame(monitorFrame);

        scheduleTimeout(() => {
          if (!stepCompleted && sessionTokenRef.current === token) {
            completeClip();
          }
        }, 6500);
      }, 260);
    },
    [jarMaskUrl, scheduleTimeout, startBackgroundWarmup]
  );

  const handleReset = useCallback(() => {
    sessionTokenRef.current += 1;
    clearAllTimersAndMonitors();
    autoplayRef.current = false;
    busyRef.current = false;
    setIsBusy(false);
    setIsPlaying(false);
    setIsPouring(false);
    setIsPushedIn(false);
    setShowReceipt(false);
    setIsServing(false);
    setOrderFadeOut(false);
    setClip0Playing(false);
    setBigWord((w) => ({ ...w, visible: false }));

    setStepIndex(0);
    stepIndexRef.current = 0;
    setCrunchAdded(false);

    setPrevClip(null);
    setCrossfadingClip(null);
    setActiveClip(0);

    setVideoSrcs(ALL_VIDEO_URLS.map((url) => getMemoryCachedUrl(url) ?? url));

    videoRefs.current.forEach((vid) => {
      if (!vid) return;
      vid.pause();
      try {
        vid.currentTime = 0;
      } catch {
        // ignore
      }
    });
  }, [clearAllTimersAndMonitors]);

  const handleTogglePlay = useCallback(() => {
    if (isPlaying) {
      autoplayRef.current = false;
      setIsPlaying(false);
      return;
    }

    if (stepIndexRef.current >= 7 || showReceipt) {
      handleReset();
      const token = sessionTokenRef.current;
      autoplayRef.current = true;
      setIsPlaying(true);
      scheduleTimeout(() => {
        if (sessionTokenRef.current !== token || !autoplayRef.current) return;
        triggerStep(false);
      }, 1200);
      return;
    }

    autoplayRef.current = true;
    setIsPlaying(true);
    if (!busyRef.current) {
      triggerStep(false);
    }
  }, [handleReset, isPlaying, scheduleTimeout, showReceipt, triggerStep]);

  const handlePlaceOrder = useCallback(() => {
    const token = sessionTokenRef.current;
    setIsServing(true);
    setOrderFadeOut(true);
    setBigWord({
      text: 'نوش جان',
      color: '#c47a90',
      visible: true,
      enjoy: true,
    });

    scheduleTimeout(() => {
      if (sessionTokenRef.current !== token) return;
      setIsPushedIn(true);
    }, 350);
  }, [scheduleTimeout]);

  useEffect(() => {
    return () => {
      clearAllTimersAndMonitors();
    };
  }, [clearAllTimersAndMonitors]);

  const addedSteps = useMemo(() => {
    if (stepIndex === 0) return [];
    const count = stepIndex >= 7 ? (crunchAdded ? 7 : 6) : stepIndex;
    return PARFAIT_STEPS.slice(0, count);
  }, [crunchAdded, stepIndex]);

  const totalPrice = useMemo(() => {
    return computeTotalForState(stepIndex, crunchAdded);
  }, [computeTotalForState, crunchAdded, stepIndex]);

  const pillText = useMemo(() => {
    if (stepIndex === 0) return 'پیش‌نمایش · شیشه خالی';
    if (stepIndex >= 7 && !crunchAdded) {
      return `پیش‌نمایش · پس از ${PARFAIT_STEPS[5].pillName}`;
    }
    const lastIdx = Math.min(stepIndex - 1, 6);
    return `پیش‌نمایش · پس از ${PARFAIT_STEPS[lastIdx].pillName}`;
  }, [crunchAdded, stepIndex]);

  const fillTopPercent = useMemo(() => {
    if (stepIndex >= 7 && !crunchAdded) return FILL_TOPS[6];
    return FILL_TOPS[Math.min(stepIndex, 7)];
  }, [crunchAdded, stepIndex]);

  const mlFillHeightPercent = useMemo(() => {
    return ((83.3 - fillTopPercent) / 67.3) * 100;
  }, [fillTopPercent]);

  const activeStepIndex = Math.min(stepIndex, 6);
  const currentStep = PARFAIT_STEPS[activeStepIndex];
  const counterLabel = `${toPersianDigits(String(Math.min(stepIndex + 1, 7)).padStart(2, '0'))} از ${toPersianDigits('07')}`;

  const pushScale = isPushedIn ? (layout.isPortrait ? 1.35 : 1.55) : 1;
  const originX = 0.4945 * layout.SW;
  const originY = 0.2 * layout.SH;
  const stageTransform = `translate(${layout.SX}px, ${layout.SY}px) translate(${originX}px, ${originY}px) scale(${pushScale}) translate(${-originX}px, ${-originY}px)`;
  const stageTransition = isPushedIn
    ? 'transform 1.6s var(--ease-push)'
    : 'transform 1.1s var(--ease)';

  const activeRad = (155 * Math.PI) / 180;
  const activeIconX = layout.cx + layout.R * Math.cos(activeRad);
  const activeIconY = layout.cy - layout.R * Math.sin(activeRad);
  const activeIconRadius = Math.max(24, 2.2 * layout.u);
  const cardLeft = activeIconX + activeIconRadius + 1.6 * layout.u;
  const jarLeftPx = layout.SX + 0.396 * layout.SW;
  const cardMaxWidth = Math.max(160, jarLeftPx - cardLeft - 14);

  const portraitRowY = layout.SY + 0.93 * layout.SH;
  const portraitIconSpacing = Math.max(46, 9 * layout.u);

  const arcLeft = layout.cx - layout.R;
  const receiptLeft = Math.max(24, arcLeft - 7 * layout.u);
  const receiptTop = Math.max(90, layout.cy - 210);

  const jarInteractive = !isPouring && !isBusy && stepIndex < 7 && !showReceipt;

  const wordMaskStyle: React.CSSProperties = jarMaskUrl
    ? {
        maskImage: `url(${jarMaskUrl})`,
        WebkitMaskImage: `url(${jarMaskUrl})`,
        maskSize: '100% 100%',
        WebkitMaskSize: '100% 100%',
        maskRepeat: 'no-repeat',
        WebkitMaskRepeat: 'no-repeat',
      }
    : {};

  const showEmptyPoster = activeClip === 0 && !clip0Playing && stepIndex === 0;

  return (
    <div
      className={`scene relative w-full h-full overflow-hidden ${loaded ? 'loaded' : ''} ${
        isPouring ? 'pour' : ''
      }`}
      style={
        {
          '--u': `${layout.u}px`,
          '--sw': `${layout.SW}px`,
          backgroundColor: 'var(--page)',
        } as React.CSSProperties
      }
    >
      {/* 16:9 Stage (physical coordinates preserved regardless of RTL) */}
      <div
        dir="ltr"
        className="absolute top-0 left-0"
        style={{
          width: `${layout.SW}px`,
          height: `${layout.SH}px`,
          transformOrigin: '0 0',
          transform: stageTransform,
          transition: stageTransition,
          willChange: isPushedIn ? 'transform' : 'auto',
        }}
      >
        {/* Instant first-paint WebP poster + windowed video stack (no mask-image over videos!) */}
        <div className="absolute inset-0">
          {showEmptyPoster && (
            <img
              src="./poster-empty-jar.webp"
              alt="شیشه خالی پارفه"
              decoding="sync"
              fetchPriority="high"
              onLoad={() => {
                setLoaded(true);
                setVideo0PreloadReady(true);
              }}
              className="absolute inset-0 w-full h-full object-cover pointer-events-none"
              style={{ zIndex: 2 }}
            />
          )}

          {PARFAIT_STEPS.map((step, i) => {
            if (i > mountedUpTo) return null;

            const isActive = activeClip === i;
            const isPrev = prevClip === i;
            const isNext = i === activeClip + 1;
            const isVisible = isActive || isPrev;
            const isCrossfade = crossfadingClip === i;

            // Keep Clip 0 beneath poster until it actually starts playing
            const zIndex =
              i === 0 && showEmptyPoster ? 1 : isActive ? 2 : isPrev ? 1 : 0;

            return (
              <video
                key={step.id}
                ref={(el) => {
                  videoRefs.current[i] = el;
                }}
                src={videoSrcs[i]}
                poster={i === 0 ? './poster-empty-jar.webp' : undefined}
                muted
                playsInline
                preload={
                  i === 0
                    ? video0PreloadReady
                      ? 'auto'
                      : 'none'
                    : isActive || isNext
                      ? 'auto'
                      : 'metadata'
                }
                onLoadedData={
                  i === 0
                    ? (e) => {
                        const vid = e.currentTarget;
                        if (stepIndexRef.current === 0 && !busyRef.current) {
                          vid.pause();
                          try {
                            vid.currentTime = 0;
                          } catch {
                            // ignore
                          }
                        }
                        startBackgroundWarmup();
                      }
                    : undefined
                }
                onPlaying={
                  i === 0
                    ? () => {
                        setClip0Playing(true);
                      }
                    : undefined
                }
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{
                  opacity: isVisible ? 1 : 0,
                  visibility: isVisible || isNext ? 'visible' : 'hidden',
                  zIndex,
                  transition: isCrossfade ? 'opacity 0.32s linear' : 'none',
                }}
              />
            );
          })}

          {/* Safe edge fade overlays matching --page (#e4c3c8) without WebKit video mask bugs */}
          {layout.isPortrait && (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-x-0 top-0 pointer-events-none"
                style={{
                  height: '11%',
                  zIndex: 3,
                  background:
                    'linear-gradient(to bottom, #e4c3c8 0%, rgba(228,195,200,0) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-x-0 bottom-0 pointer-events-none"
                style={{
                  height: '13%',
                  zIndex: 3,
                  background:
                    'linear-gradient(to top, #e4c3c8 0%, rgba(228,195,200,0) 100%)',
                }}
              />
            </>
          )}

          {!layout.isPortrait && layout.edgeFadeX && (
            <>
              <div
                aria-hidden="true"
                className="absolute inset-y-0 left-0 pointer-events-none"
                style={{
                  width: '7%',
                  zIndex: 3,
                  background:
                    'linear-gradient(to right, #e4c3c8 0%, rgba(228,195,200,0) 100%)',
                }}
              />
              <div
                aria-hidden="true"
                className="absolute inset-y-0 right-0 pointer-events-none"
                style={{
                  width: '7%',
                  zIndex: 3,
                  background:
                    'linear-gradient(to left, #e4c3c8 0%, rgba(228,195,200,0) 100%)',
                }}
              />
            </>
          )}
        </div>

        {/* Big word behind the jar (masked by jar-shaped canvas hole) */}
        <div
          dir="rtl"
          className="absolute inset-0 pointer-events-none flex items-center justify-center"
          style={{
            zIndex: 4,
            ...wordMaskStyle,
          }}
          aria-hidden="true"
        >
          <div
            className="w-full h-full flex items-center justify-center"
            style={{
              transformOrigin: '49.45% 20%',
              transform: `scale(${1 / pushScale})`,
              transition: stageTransition,
            }}
          >
            <span
              className="font-serif-display whitespace-nowrap select-none text-center"
              style={{
                color: bigWord.color,
                fontWeight: 300,
                fontSize: bigWord.enjoy
                  ? 'calc(0.18 * var(--sw))'
                  : 'calc(0.145 * var(--sw))',
                wordSpacing: bigWord.enjoy ? '0.28em' : 'normal',
                letterSpacing: 0,
                lineHeight: 1.05,
                transform: 'translateY(-14%)',
                opacity: bigWord.visible ? 0.34 : 0,
                transition: 'opacity 0.45s var(--ease), color 0.3s var(--ease)',
              }}
            >
              {bigWord.text}
            </span>
          </div>
        </div>

        {/* Preview pill above jar */}
        <div
          className="reveal absolute pointer-events-none"
          style={
            {
              left: '49.45%',
              top: '10.2%',
              transform: 'translate(-50%, -50%)',
              zIndex: 6,
              '--delay': '0.32s',
            } as React.CSSProperties
          }
        >
          <div
            className="fx"
            style={{
              opacity: orderFadeOut ? 0 : 1,
              visibility: orderFadeOut ? 'hidden' : 'visible',
              transition: 'opacity 0.45s var(--ease), visibility 0.45s var(--ease)',
            }}
          >
            <div
              dir="rtl"
              className="font-mono-spec whitespace-nowrap rounded-full"
              style={{
                fontSize: 'max(10.5px, calc(0.0076 * var(--sw)))',
                color: 'var(--ink)',
                backgroundColor: 'rgba(255, 255, 255, 0.55)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                padding: '0.52em 1.4em',
              }}
            >
              {pillText}
            </div>
          </div>
        </div>

        {/* ml scale (right of jar) */}
        <div
          className="reveal absolute pointer-events-none"
          style={
            {
              left: '61.2%',
              top: '16%',
              height: '67.3%',
              zIndex: 6,
              '--delay': '0.38s',
            } as React.CSSProperties
          }
          aria-hidden="true"
        >
          <div
            className="fx relative h-full"
            style={{
              opacity: orderFadeOut ? 0 : 1,
              visibility: orderFadeOut ? 'hidden' : 'visible',
              transition: 'opacity 0.45s var(--ease), visibility 0.45s var(--ease)',
            }}
          >
            <div
              className="relative h-full"
              style={{
                width: '1px',
                backgroundColor: 'rgba(59, 37, 48, 0.18)',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  left: '-0.25px',
                  bottom: 0,
                  width: '1.5px',
                  height: `${mlFillHeightPercent}%`,
                  backgroundColor: 'var(--ml-fill)',
                  transition: 'height 0.9s var(--ease)',
                }}
              />
            </div>

            {[
              { label: `${toPersianDigits(350)} میلی‌لیتر`, topPct: 0, isTop: true },
              {
                label: toPersianDigits(300),
                topPct: ((350 - 300) / 350) * 100,
                isTop: false,
              },
              {
                label: toPersianDigits(200),
                topPct: ((350 - 200) / 350) * 100,
                isTop: false,
              },
              {
                label: toPersianDigits(100),
                topPct: ((350 - 100) / 350) * 100,
                isTop: false,
              },
            ].map((tick) => (
              <div
                key={tick.label}
                className="absolute flex items-center"
                style={{
                  left: 0,
                  top: `${tick.topPct}%`,
                  transform: 'translateY(-50%)',
                }}
              >
                <span
                  style={{
                    width: tick.isTop ? '6px' : '4px',
                    height: '1px',
                    backgroundColor: tick.isTop
                      ? 'rgba(59, 37, 48, 0.35)'
                      : 'rgba(59, 37, 48, 0.22)',
                    display: 'inline-block',
                    marginRight: '6px',
                  }}
                />
                <span
                  dir="rtl"
                  className="font-mono-spec whitespace-nowrap"
                  style={{
                    fontSize: 'max(9.5px, calc(0.0065 * var(--sw)))',
                    fontWeight: tick.isTop ? 500 : 400,
                    color: tick.isTop ? 'var(--ink)' : 'var(--muted)',
                  }}
                >
                  {tick.label}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Layer anatomy list (right of jar, hidden in portrait) */}
        <div
          className="portrait-hide fx absolute inset-0 pointer-events-none"
          style={{
            zIndex: 7,
            opacity: orderFadeOut ? 0 : 1,
            visibility: orderFadeOut ? 'hidden' : 'visible',
            transition: 'opacity 0.45s var(--ease), visibility 0.45s var(--ease)',
          }}
        >
          {addedSteps.map((layer, index) => {
            const isNewest = index === addedSteps.length - 1;
            const isWhiteDot = layer.dotColor.toLowerCase() === '#ffffff';

            return (
              <div
                key={layer.id}
                className="absolute flex items-center"
                style={{
                  left: '52%',
                  top: `${layer.layerY}%`,
                  transform: 'translateY(-50%)',
                }}
              >
                <div
                  className="layer-leader"
                  style={{
                    width: 'calc(0.146 * var(--sw))',
                    height: '1px',
                    backgroundColor: 'rgba(59, 37, 48, 0.35)',
                  }}
                />

                <div
                  className="layer-text absolute"
                  style={{
                    left: 'calc(0.158 * var(--sw))',
                    top: '50%',
                    marginTop: '-0.7em',
                  }}
                >
                  <div className="flex items-center gap-2 whitespace-nowrap">
                    <span
                      style={{
                        width: '6px',
                        height: '6px',
                        borderRadius: '9999px',
                        backgroundColor: layer.dotColor,
                        boxShadow: isWhiteDot
                          ? '0 0 0 1px rgba(59, 37, 48, 0.16)'
                          : 'none',
                        flexShrink: 0,
                      }}
                    />
                    <span
                      dir="rtl"
                      className="font-serif-display"
                      style={{
                        fontSize: isNewest
                          ? 'max(17px, calc(0.0175 * var(--sw)))'
                          : 'max(15px, calc(0.0155 * var(--sw)))',
                        lineHeight: 1.15,
                        color: 'var(--ink)',
                        transition: 'font-size 0.5s var(--ease)',
                      }}
                    >
                      {layer.name}
                    </span>
                  </div>
                  <div
                    dir="rtl"
                    className="font-mono-spec whitespace-nowrap"
                    style={{
                      fontSize: 'max(10px, calc(0.007 * var(--sw)))',
                      color: 'var(--muted)',
                      marginTop: '2px',
                      paddingLeft: '14px',
                      textAlign: 'left',
                    }}
                  >
                    {layer.spec}
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        {/* Invisible jar hit-area */}
        <button
          type="button"
          aria-label={
            jarInteractive
              ? `${currentStep.buttonText} (${currentStep.name})`
              : 'شیشه پارفه'
          }
          disabled={!jarInteractive}
          onClick={() => triggerStep(false)}
          onMouseEnter={() => setHoveringJar(true)}
          onMouseLeave={() => setHoveringJar(false)}
          className="absolute bg-transparent border-0 p-0"
          style={{
            left: '39.6%',
            top: '18%',
            width: '19.8%',
            height: '66%',
            zIndex: 10,
            cursor: jarInteractive ? 'pointer' : 'default',
            pointerEvents: jarInteractive ? 'auto' : 'none',
          }}
        />
      </div>

      {/* Fixed Header (RTL) */}
      <header
        dir="rtl"
        className="fixed top-0 left-0 right-0 flex items-center justify-between z-30 pointer-events-none"
        style={{
          padding: 'calc(1.8 * var(--u)) calc(2.2 * var(--u))',
          gap: 'calc(2.2 * var(--u))',
        }}
      >
        {/* Right (start in RTL): Logo + Tagline */}
        <div className="flex items-baseline gap-5 shrink-0 pointer-events-auto">
          <div className="reveal" style={{ '--delay': '0.03s' } as React.CSSProperties}>
            <h1
              className="font-serif-display m-0 whitespace-nowrap"
              style={{
                fontSize: 'max(19px, calc(1.68 * var(--u)))',
                lineHeight: 1.15,
                color: 'var(--ink)',
              }}
            >
              بستنی‌سرای بری‌بل
            </h1>
          </div>

          <div
            className="portrait-hide reveal"
            style={{ '--delay': '0.1s' } as React.CSSProperties}
          >
            <span
              className="fx font-mono-spec whitespace-nowrap"
              style={{
                fontSize: 'max(10px, calc(0.68 * var(--u)))',
                color: 'var(--muted)',
              }}
            >
              • میوه تازه / ماست یونانی / طعم اصیل
            </span>
          </div>
        </div>

        {/* Center: 7 step bars */}
        <div
          className="step-bars-wrap reveal flex items-start pointer-events-auto"
          style={
            {
              gap: 'calc(1.1 * var(--u))',
              '--delay': '0.16s',
            } as React.CSSProperties
          }
        >
          <div className="fx flex items-start w-full" style={{ gap: 'inherit' }}>
            {PARFAIT_STEPS.map((step, i) => {
              const isDone = i < stepIndex;
              const isCurrent = i === stepIndex && stepIndex < 7;

              return (
                <div
                  key={step.id}
                  className="step-bar-item flex flex-col"
                  style={{
                    width: 'calc(4.9 * var(--u))',
                  }}
                >
                  <div className="step-bar-track w-full">
                    <div
                      className={`step-bar-fill ${
                        isDone ? 'is-done' : isCurrent ? 'is-current' : ''
                      }`}
                    />
                  </div>
                  <span
                    className="step-bar-label font-mono-spec whitespace-nowrap mt-1.5"
                    style={{
                      fontSize: 'max(9px, calc(0.62 * var(--u)))',
                      color: isCurrent ? 'var(--ink)' : 'var(--muted)',
                      transition: 'color 0.35s var(--ease)',
                    }}
                  >
                    {step.barLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Left (end in RTL): counter + isolated PriceDisplay + play/reset */}
        <div
          className="reveal flex items-center shrink-0 pointer-events-auto"
          style={
            {
              gap: 'calc(1.6 * var(--u))',
              '--delay': '0.22s',
            } as React.CSSProperties
          }
        >
          <span
            className="portrait-hide fx font-mono-spec whitespace-nowrap"
            style={{
              fontSize: 'max(11px, calc(0.8 * var(--u)))',
              color: 'var(--muted)',
            }}
          >
            {counterLabel}
          </span>

          <PriceDisplay targetPrice={totalPrice} />

          <div className="flex items-center" style={{ gap: 'calc(0.75 * var(--u))' }}>
            <button
              type="button"
              onClick={handleTogglePlay}
              className="round-btn"
              aria-label={isPlaying ? 'توقف پخش خودکار' : 'پخش خودکار'}
              title={isPlaying ? 'توقف' : 'پخش خودکار'}
            >
              {isPlaying ? (
                <PauseIcon className="w-[14px] h-[14px]" />
              ) : (
                <PlayIcon className="w-[14px] h-[14px]" />
              )}
            </button>
            <button
              type="button"
              onClick={handleReset}
              className="round-btn"
              aria-label="شروع دوباره"
              title="شروع دوباره"
            >
              <ResetIcon className="w-[14px] h-[14px]" />
            </button>
          </div>
        </div>
      </header>

      {/* Arc Stepper */}
      <div
        dir="ltr"
        className="fx fixed inset-0 pointer-events-none z-20"
        style={{
          opacity: stepIndex >= 7 || showReceipt ? 0 : 1,
          transition: 'opacity 0.45s var(--ease)',
        }}
      >
        {!layout.isPortrait && (
          <div
            className="reveal"
            style={{ '--delay': '0.35s' } as React.CSSProperties}
          >
            <div
              style={{
                position: 'fixed',
                left: `${layout.cx - layout.R}px`,
                top: `${layout.cy - layout.R}px`,
                width: `${layout.R * 2}px`,
                height: `${layout.R * 2}px`,
                borderRadius: '50%',
                border: '1px solid rgba(59, 37, 48, 0.22)',
                clipPath: 'inset(0 50% 0 0)',
                pointerEvents: 'none',
              }}
            />
          </div>
        )}

        {PARFAIT_STEPS.map((step, i) => {
          const diff = i - activeStepIndex;
          const isActive = diff === 0;
          const isPast = diff < 0;

          let ix: number;
          let iy: number;
          let hidden = diff < -2 || diff > 3;

          if (!layout.isPortrait) {
            const angleDeg = 155 + diff * 18;
            const rad = (angleDeg * Math.PI) / 180;
            ix = layout.cx + layout.R * Math.cos(rad);
            iy = layout.cy - layout.R * Math.sin(rad);
            if (iy < Math.max(84, 7 * layout.u)) {
              hidden = true;
            }
          } else {
            ix = layout.W / 2 + diff * portraitIconSpacing;
            iy = portraitRowY;
          }

          const opacity = hidden || stepIndex >= 7 ? 0 : isPast ? 0.5 : 1;
          const sizeExpr = isActive
            ? 'max(48px, calc(4.4 * var(--u)))'
            : 'max(36px, calc(3.1 * var(--u)))';

          return (
            <div
              key={step.id}
              className={`arc-item-motion fixed top-0 left-0 flex items-center ${
                !arcReady ? 'no-transition' : ''
              }`}
              style={{
                transform: `translate3d(${ix}px, ${iy}px, 0) translate(-50%, -50%)`,
                opacity,
                pointerEvents:
                  isActive && !isPouring && !isBusy && stepIndex < 7 ? 'auto' : 'none',
                zIndex: isActive ? 4 : 2,
              }}
            >
              <div className="relative flex items-center">
                <button
                  type="button"
                  disabled={!isActive || isPouring || isBusy || stepIndex >= 7}
                  onClick={() => triggerStep(false)}
                  aria-label={
                    isActive
                      ? `${step.buttonText} (${step.name})`
                      : step.arcLabel
                  }
                  className={`arc-icon-btn rounded-full border-0 flex items-center justify-center p-0 ${
                    !arcReady ? 'no-transition' : ''
                  }`}
                  style={{
                    width: sizeExpr,
                    height: sizeExpr,
                    cursor: isActive ? 'pointer' : 'default',
                    backgroundColor: isActive
                      ? 'var(--accent)'
                      : isPast
                        ? '#ffffff'
                        : '#f6dfe6',
                    color: isActive ? '#ffffff' : 'var(--ink)',
                    boxShadow: isActive
                      ? '0 0 0 calc(0.7 * var(--u)) rgba(216, 115, 140, 0.18), 0 0 calc(3 * var(--u)) rgba(216, 115, 140, 0.45)'
                      : '0 0 0 calc(0.45 * var(--u)) #ffffff',
                  }}
                >
                  <IngredientIcon
                    id={step.id}
                    className={isActive ? 'w-[52%] h-[52%]' : 'w-[54%] h-[54%]'}
                  />
                </button>

                {!layout.isPortrait && (
                  <span
                    dir="rtl"
                    className="font-serif-display whitespace-nowrap pointer-events-none"
                    style={{
                      position: 'absolute',
                      left: 'calc(100% + 1.15 * var(--u))',
                      fontSize: 'max(14.5px, calc(1.3 * var(--u)))',
                      color: 'rgba(59, 37, 48, 0.62)',
                      opacity: isActive ? 0 : 1,
                      transition: 'opacity 0.35s var(--ease)',
                    }}
                  >
                    {step.arcLabel}
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {/* Active Card */}
        <div
          dir="rtl"
          className="reveal fixed z-20"
          style={
            layout.isPortrait
              ? ({
                  left: '5vw',
                  right: '5vw',
                  top: `${portraitRowY + activeIconRadius + 18}px`,
                  textAlign: 'center',
                  '--delay': '0.35s',
                } as React.CSSProperties)
              : ({
                  left: `${cardLeft}px`,
                  top: `${activeIconY}px`,
                  maxWidth: `${cardMaxWidth}px`,
                  textAlign: 'right',
                  '--delay': '0.35s',
                } as React.CSSProperties)
          }
        >
          <div
            style={{
              transform: layout.isPortrait ? 'none' : 'translateY(-50%)',
              opacity: stepIndex >= 7 ? 0 : 1,
              pointerEvents: stepIndex >= 7 || isPouring || isBusy ? 'none' : 'auto',
              transition: 'opacity 0.35s var(--ease)',
            }}
          >
            {/* Title row */}
            <div
              className={`flex items-center gap-2 ${
                layout.isPortrait ? 'justify-center' : 'justify-start'
              }`}
              style={{ marginBottom: '4px' }}
            >
              <span
                style={{
                  width: '7px',
                  height: '7px',
                  borderRadius: '9999px',
                  backgroundColor: 'var(--title-dot)',
                  flexShrink: 0,
                }}
              />
              <h2
                className="font-serif-display m-0 whitespace-nowrap"
                style={{
                  fontSize: 'max(22px, calc(1.95 * var(--u)))',
                  lineHeight: 1.15,
                  color: 'var(--ink)',
                }}
              >
                {currentStep.name}
              </h2>
              {currentStep.optional && (
                <span
                  className="font-mono-spec whitespace-nowrap"
                  style={{
                    fontSize: 'max(9px, calc(0.62 * var(--u)))',
                    color: 'var(--muted)',
                    border: '1px solid rgba(59, 37, 48, 0.25)',
                    borderRadius: '4px',
                    padding: '2px 6px',
                    marginRight: '4px',
                  }}
                >
                  اختیاری
                </span>
              )}
            </div>

            {/* Spec */}
            <div
              className="font-mono-spec"
              style={{
                fontSize: 'max(10.5px, calc(0.76 * var(--u)))',
                color: 'var(--muted)',
                marginBottom: '12px',
              }}
            >
              {currentStep.spec}
            </div>

            {/* Dark pill button */}
            <div
              className={`flex flex-col ${
                layout.isPortrait ? 'items-center' : 'items-start'
              }`}
              style={{ gap: '10px' }}
            >
              <button
                type="button"
                disabled={isPouring || isBusy || stepIndex >= 7}
                onClick={() => triggerStep(false)}
                className="pill-btn inline-flex items-center gap-2.5 whitespace-nowrap"
                style={{
                  fontSize: 'max(12px, calc(0.92 * var(--u)))',
                  fontWeight: 500,
                  padding: '0.68em 1.25em',
                }}
              >
                <span>{currentStep.buttonText}</span>
                <span
                  className="font-mono-spec"
                  style={{
                    fontSize: '0.8em',
                    color: 'var(--addon-tag)',
                  }}
                >
                  + {toPersianDigits(currentStep.price.toFixed(2))} دلار
                </span>
              </button>

              {currentStep.optional && (
                <button
                  type="button"
                  disabled={isPouring || isBusy || stepIndex >= 7}
                  onClick={() => triggerStep(true)}
                  className="font-mono-spec bg-transparent border-0 p-0 cursor-pointer underline underline-offset-4 whitespace-nowrap"
                  style={{
                    fontSize: 'max(11px, calc(0.8 * var(--u)))',
                    color: 'var(--muted)',
                  }}
                >
                  پایان بدون کرانچ ←
                </button>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Lazy-loaded Receipt & Serving Card (only mounted once approaching step 6+) */}
      {(stepIndex >= 5 || showReceipt) && (
        <Suspense fallback={null}>
          <LazyReceiptCard
            visible={showReceipt}
            isPortrait={layout.isPortrait}
            left={receiptLeft}
            top={receiptTop}
            addedSteps={addedSteps}
            totalPrice={totalPrice}
            isServing={isServing}
            onPlaceOrder={handlePlaceOrder}
            onReset={handleReset}
          />
        </Suspense>
      )}

      {/* Custom Cursor Ring (Mouse only) */}
      {!isTouchDevice && (
        <div
          ref={cursorElRef}
          aria-hidden="true"
          className="fixed top-0 left-0 rounded-full pointer-events-none z-50"
          style={{
            width: hoveringJar && jarInteractive ? '58px' : '34px',
            height: hoveringJar && jarInteractive ? '58px' : '34px',
            border:
              hoveringJar && jarInteractive
                ? '1.5px solid transparent'
                : '1.5px solid rgba(59, 37, 48, 0.55)',
            backgroundColor:
              hoveringJar && jarInteractive
                ? currentStep.cursorFill
                : 'transparent',
            opacity: !cursorVisible ? 0 : hoveringJar && jarInteractive ? 0.9 : 1,
            transition:
              'width 0.3s var(--ease), height 0.3s var(--ease), background-color 0.25s var(--ease), border-color 0.25s var(--ease), opacity 0.25s var(--ease)',
          }}
        />
      )}
    </div>
  );
}
