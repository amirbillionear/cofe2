import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { IngredientIcon, PauseIcon, PlayIcon, ResetIcon } from './components/Icons';
import { ReceiptCard } from './components/ReceiptCard';
import {
  BASE_PRICE,
  FILL_TOPS,
  formatPersianPrice,
  PARFAIT_STEPS,
  toPersianDigits,
} from './data/parfait';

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

function createJarMaskDataUrl(): string {
  const canvas = document.createElement('canvas');
  canvas.width = 1280;
  canvas.height = 720;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, 1280, 720);

  const shapeCanvas = document.createElement('canvas');
  shapeCanvas.width = 1280;
  shapeCanvas.height = 720;
  const sctx = shapeCanvas.getContext('2d');
  if (!sctx) return '';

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

  return canvas.toDataURL('image/png');
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export default function App() {
  const [layout, setLayout] = useState<LayoutMetrics>(() =>
    computeLayout(
      typeof window !== 'undefined' ? window.innerWidth : 1440,
      typeof window !== 'undefined' ? window.innerHeight : 900
    )
  );
  const [jarMaskUrl, setJarMaskUrl] = useState<string>('');
  const [loaded, setLoaded] = useState(false);
  const [arcReady, setArcReady] = useState(false);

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

  const [displayedPrice, setDisplayedPrice] = useState(BASE_PRICE);
  const displayedPriceRef = useRef(BASE_PRICE);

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
  const timeoutsRef = useRef<number[]>([]);
  const videoMonitorRafRef = useRef<number | null>(null);
  const priceRafRef = useRef<number | null>(null);
  const sessionTokenRef = useRef(0);

  stepIndexRef.current = stepIndex;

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
    if (priceRafRef.current !== null) {
      cancelAnimationFrame(priceRafRef.current);
      priceRafRef.current = null;
    }
  }, []);

  useEffect(() => {
    setJarMaskUrl(createJarMaskDataUrl());

    const firstVid = videoRefs.current[0];
    if (firstVid && firstVid.readyState >= 2) {
      firstVid.pause();
      setLoaded(true);
    }

    const fallbackTimer = window.setTimeout(() => {
      setLoaded(true);
    }, 1500);

    const raf1 = requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        setArcReady(true);
      });
    });

    return () => {
      window.clearTimeout(fallbackTimer);
      cancelAnimationFrame(raf1);
    };
  }, []);

  useEffect(() => {
    const onResize = () => {
      setLayout(computeLayout(window.innerWidth, window.innerHeight));
    };
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (window.matchMedia('(pointer: coarse)').matches) {
      setIsTouchDevice(true);
      return;
    }

    let rafId: number;
    let active = true;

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
    };

    const onMouseLeave = () => setCursorVisible(false);
    const onTouchStart = () => setIsTouchDevice(true);

    window.addEventListener('mousemove', onMouseMove, { passive: true });
    document.addEventListener('mouseleave', onMouseLeave);
    window.addEventListener('touchstart', onTouchStart, { passive: true, once: true });

    const tick = () => {
      if (!active) return;
      const target = mousePosRef.current;
      const cur = ringPosRef.current;
      cur.x += (target.x - cur.x) * 0.2;
      cur.y += (target.y - cur.y) * 0.2;

      if (cursorElRef.current) {
        cursorElRef.current.style.transform = `translate3d(${cur.x}px, ${cur.y}px, 0) translate(-50%, -50%)`;
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);

    return () => {
      active = false;
      cancelAnimationFrame(rafId);
      window.removeEventListener('mousemove', onMouseMove);
      document.removeEventListener('mouseleave', onMouseLeave);
      window.removeEventListener('touchstart', onTouchStart);
    };
  }, []);

  const animatePriceTo = useCallback((targetPrice: number) => {
    if (priceRafRef.current !== null) {
      cancelAnimationFrame(priceRafRef.current);
      priceRafRef.current = null;
    }
    const startPrice = displayedPriceRef.current;
    if (prefersReducedMotion() || Math.abs(targetPrice - startPrice) < 0.001) {
      displayedPriceRef.current = targetPrice;
      setDisplayedPrice(targetPrice);
      return;
    }
    const startTime = performance.now();
    const duration = 650;

    const step = (now: number) => {
      const t = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      const val = startPrice + (targetPrice - startPrice) * eased;
      displayedPriceRef.current = val;
      setDisplayedPrice(val);
      if (t < 1) {
        priceRafRef.current = requestAnimationFrame(step);
      } else {
        displayedPriceRef.current = targetPrice;
        setDisplayedPrice(targetPrice);
        priceRafRef.current = null;
      }
    };

    priceRafRef.current = requestAnimationFrame(step);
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

      const token = sessionTokenRef.current;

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
      const newTotal = computeTotalForState(nextStep, idx === 6);

      if (prefersReducedMotion()) {
        busyRef.current = true;
        setIsBusy(true);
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
        animatePriceTo(newTotal);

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

          vid.pause();
          setStepIndex(nextStep);
          stepIndexRef.current = nextStep;
          if (idx === 6) {
            setCrunchAdded(true);
          }
          setBigWord((w) => ({ ...w, visible: false }));
          animatePriceTo(newTotal);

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
            scheduleTimeout(completeClip, 1800);
          });
        }

        const monitorFrame = () => {
          if (stepCompleted || sessionTokenRef.current !== token) return;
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
    [animatePriceTo, computeTotalForState, scheduleTimeout]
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
    setBigWord((w) => ({ ...w, visible: false }));

    setStepIndex(0);
    stepIndexRef.current = 0;
    setCrunchAdded(false);
    animatePriceTo(BASE_PRICE);

    setPrevClip(null);
    setCrossfadingClip(null);
    setActiveClip(0);

    videoRefs.current.forEach((vid) => {
      if (!vid) return;
      vid.pause();
      try {
        vid.currentTime = 0;
      } catch {
        // ignore
      }
    });
  }, [animatePriceTo, clearAllTimersAndMonitors]);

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

  const formattedPrice = formatPersianPrice(displayedPrice);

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
        }}
      >
        {/* 7 stacked pour videos */}
        <div
          className={`absolute inset-0 ${
            layout.isPortrait
              ? 'video-fade-y'
              : layout.edgeFadeX
                ? 'video-fade-x'
                : ''
          }`}
        >
          {PARFAIT_STEPS.map((step, i) => {
            const isActive = activeClip === i;
            const isPrev = prevClip === i;
            const isVisible = isActive || isPrev;
            const isCrossfade = crossfadingClip === i;

            return (
              <video
                key={step.id}
                ref={(el) => {
                  videoRefs.current[i] = el;
                }}
                src={step.videoUrl}
                muted
                playsInline
                preload="auto"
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
                        setLoaded(true);
                      }
                    : undefined
                }
                className="absolute inset-0 w-full h-full object-cover pointer-events-none"
                style={{
                  opacity: isVisible ? 1 : 0,
                  zIndex: isActive ? 2 : isPrev ? 1 : 0,
                  transition: isCrossfade ? 'opacity 0.32s linear' : 'none',
                }}
              />
            );
          })}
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
              '--delay': '0.45s',
            } as React.CSSProperties
          }
        >
          <div
            className="fx"
            style={{
              opacity: orderFadeOut ? 0 : 1,
              transition: 'opacity 0.45s var(--ease)',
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
              '--delay': '0.55s',
            } as React.CSSProperties
          }
          aria-hidden="true"
        >
          <div
            className="fx relative h-full"
            style={{
              opacity: orderFadeOut ? 0 : 1,
              transition: 'opacity 0.45s var(--ease)',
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
            transition: 'opacity 0.45s var(--ease)',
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
          <div className="reveal" style={{ '--delay': '0.05s' } as React.CSSProperties}>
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
            style={{ '--delay': '0.15s' } as React.CSSProperties}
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

        {/* Center: 7 step bars (moves to bottom in portrait) */}
        <div
          className="step-bars-wrap reveal flex items-start pointer-events-auto"
          style={
            {
              gap: 'calc(1.1 * var(--u))',
              '--delay': '0.25s',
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

        {/* Left (end in RTL): counter + price + play/reset */}
        <div
          className="reveal flex items-center shrink-0 pointer-events-auto"
          style={
            {
              gap: 'calc(1.6 * var(--u))',
              '--delay': '0.3s',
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

          <div
            className="font-serif-display whitespace-nowrap flex items-baseline gap-1"
            style={{
              fontSize: 'max(22px, calc(2.05 * var(--u)))',
              lineHeight: 1,
              color: 'var(--price)',
            }}
          >
            <span>{formattedPrice}</span>
            <span
              className="font-mono-spec"
              style={{
                fontSize: '0.42em',
                color: 'var(--price)',
                opacity: 0.85,
              }}
            >
              دلار
            </span>
          </div>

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

      {/* Arc Stepper (physical left side of jar; Portrait horizontal row) */}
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
            style={{ '--delay': '0.5s' } as React.CSSProperties}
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
                  '--delay': '0.5s',
                } as React.CSSProperties)
              : ({
                  left: `${cardLeft}px`,
                  top: `${activeIconY}px`,
                  maxWidth: `${cardMaxWidth}px`,
                  textAlign: 'right',
                  '--delay': '0.5s',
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
                  + {formatPersianPrice(currentStep.price)} دلار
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

      {/* Receipt & Serving Card */}
      <ReceiptCard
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
