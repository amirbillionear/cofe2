import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import {
  BASE_PRICE,
  formatPersianPrice,
  ParfaitStep,
  toPersianDigits,
} from '../data/parfait';

interface ReceiptCardProps {
  visible: boolean;
  isPortrait: boolean;
  left: number;
  top: number;
  addedSteps: ParfaitStep[];
  totalPrice: number;
  isServing: boolean;
  onPlaceOrder: () => void;
  onReset: () => void;
}

export const ReceiptCard: React.FC<ReceiptCardProps> = React.memo(({
  visible,
  isPortrait,
  left,
  top,
  addedSteps,
  totalPrice,
  isServing,
  onPlaceOrder,
  onReset,
}) => {
  const summaryRef = useRef<HTMLDivElement>(null);
  const servingRef = useRef<HTMLDivElement>(null);
  const [cardHeight, setCardHeight] = useState<number | undefined>(undefined);
  const [progressActive, setProgressActive] = useState(false);

  useLayoutEffect(() => {
    const activeEl = isServing ? servingRef.current : summaryRef.current;
    if (activeEl) {
      setCardHeight(activeEl.scrollHeight);
    }
  }, [isServing, addedSteps.length, visible, isPortrait]);

  useEffect(() => {
    if (!visible) {
      setProgressActive(false);
      return;
    }
    if (isServing) {
      const raf = requestAnimationFrame(() => {
        setProgressActive(true);
      });
      return () => cancelAnimationFrame(raf);
    } else {
      setProgressActive(false);
    }
  }, [isServing, visible]);

  const positionStyle: React.CSSProperties = isPortrait
    ? {
        position: 'fixed',
        left: '50%',
        bottom: '34px',
        width: 'min(320px, calc(100vw - 32px))',
        transform: visible ? 'translate(-50%, 0)' : 'translate(-50%, 40px)',
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
      }
    : {
        position: 'fixed',
        left: `${left}px`,
        top: `${top}px`,
        width: '310px',
        transform: visible ? 'translateX(0)' : 'translateX(-40px)',
        opacity: visible ? 1 : 0,
        pointerEvents: visible ? 'auto' : 'none',
      };

  return (
    <div
      dir="rtl"
      className="receipt-shell z-30"
      style={{
        ...positionStyle,
        backgroundColor: 'rgba(255, 250, 251, 0.92)',
        backdropFilter: 'blur(10px)',
        WebkitBackdropFilter: 'blur(10px)',
        borderRadius: '14px',
        boxShadow: '0 24px 60px rgba(59, 37, 48, 0.14)',
        overflow: 'hidden',
      }}
      aria-hidden={!visible}
    >
      <div
        style={{
          position: 'relative',
          height: cardHeight !== undefined ? `${cardHeight}px` : 'auto',
          transition: 'height 0.6s var(--ease)',
        }}
      >
        {/* Summary Pane */}
        <div
          ref={summaryRef}
          style={{
            position: isServing ? 'absolute' : 'relative',
            inset: isServing ? '0 0 auto 0' : undefined,
            padding: '22px 22px 18px',
            opacity: isServing ? 0 : 1,
            pointerEvents: isServing ? 'none' : 'auto',
            transition: 'opacity 0.45s var(--ease)',
          }}
        >
          <div
            className="font-mono-spec"
            style={{
              fontSize: '10px',
              color: 'var(--muted)',
              marginBottom: '6px',
            }}
          >
            خلاصه سفارش
          </div>

          <h2
            className="font-serif-display m-0"
            style={{
              fontSize: '26px',
              lineHeight: 1.2,
              color: 'var(--ink)',
              marginBottom: '14px',
            }}
          >
            پارفه اختصاصی شما.
          </h2>

          <div
            className="font-mono-spec"
            style={{
              fontSize: '11.5px',
              lineHeight: 1.45,
              color: 'var(--ink)',
              borderTop: '1px solid rgba(59, 37, 48, 0.1)',
              marginBottom: '14px',
            }}
          >
            <div
              className="flex items-center justify-between py-1.5"
              style={{ borderBottom: '1px solid rgba(59, 37, 48, 0.08)' }}
            >
              <span style={{ color: 'var(--muted)' }}>شیشه میسون</span>
              <span style={{ color: 'var(--muted)' }}>
                {toPersianDigits(350)} میلی‌لیتر
              </span>
            </div>

            <div
              className="flex items-center justify-between py-1.5"
              style={{ borderBottom: '1px solid rgba(59, 37, 48, 0.08)' }}
            >
              <span>پایه</span>
              <span>{formatPersianPrice(BASE_PRICE)} دلار</span>
            </div>

            {addedSteps.map((step) => (
              <div
                key={step.id}
                className="flex items-center justify-between py-1.5"
                style={{ borderBottom: '1px solid rgba(59, 37, 48, 0.08)' }}
              >
                <span>{step.name}</span>
                <span>+ {formatPersianPrice(step.price)} دلار</span>
              </div>
            ))}
          </div>

          <div
            className="flex items-baseline justify-between"
            style={{ marginBottom: '16px' }}
          >
            <span
              className="font-mono-spec"
              style={{
                fontSize: '11px',
                color: 'var(--muted)',
              }}
            >
              جمع کل
            </span>
            <span
              className="font-serif-display"
              style={{
                fontSize: '28px',
                lineHeight: 1,
                color: 'var(--price)',
              }}
            >
              {formatPersianPrice(totalPrice)}{' '}
              <span className="font-mono-spec" style={{ fontSize: '12px' }}>
                دلار
              </span>
            </span>
          </div>

          <button
            type="button"
            onClick={onPlaceOrder}
            className="pill-btn w-full flex items-center justify-center gap-2 whitespace-nowrap"
            style={{
              fontSize: '13px',
              fontWeight: 500,
              padding: '12px 18px',
            }}
          >
            <span>ثبت سفارش</span>
            <span aria-hidden="true">←</span>
          </button>
        </div>

        {/* Serving Pane */}
        <div
          ref={servingRef}
          style={{
            position: isServing ? 'relative' : 'absolute',
            inset: isServing ? undefined : '0 0 auto 0',
            padding: '22px 22px 18px',
            opacity: isServing ? 1 : 0,
            pointerEvents: isServing ? 'auto' : 'none',
            transition: 'opacity 0.45s var(--ease)',
          }}
        >
          <div
            className="font-mono-spec"
            style={{
              fontSize: '10px',
              color: 'var(--muted)',
              marginBottom: '6px',
            }}
          >
            سفارش #{toPersianDigits('0427')}
          </div>

          <h2
            className="font-serif-display m-0"
            style={{
              fontSize: '26px',
              lineHeight: 1.2,
              color: 'var(--ink)',
              marginBottom: '10px',
            }}
          >
            در حال آماده‌سازی…
          </h2>

          <p
            className="font-mono-spec m-0"
            style={{
              fontSize: '12.5px',
              lineHeight: 1.7,
              color: 'var(--muted)',
              marginBottom: '18px',
            }}
          >
            پارفه شما دقیقاً به همان ترتیبی که ساختید روی پیشخوان در حال چیدمان
            است. حدود سه دقیقه دیگر آماده می‌شود.
          </p>

          <div
            style={{
              width: '100%',
              height: '2px',
              backgroundColor: 'rgba(59, 37, 48, 0.12)',
              overflow: 'hidden',
              marginBottom: '18px',
            }}
          >
            <div
              style={{
                width: '100%',
                height: '100%',
                backgroundColor: 'var(--accent)',
                transformOrigin: 'right center',
                transform: progressActive ? 'scaleX(1)' : 'scaleX(0)',
                transition: progressActive
                  ? 'transform 3.2s linear 0.4s'
                  : 'none',
              }}
            />
          </div>

          <button
            type="button"
            onClick={onReset}
            className="pill-btn w-full flex items-center justify-center gap-2 whitespace-nowrap"
            style={{
              fontSize: '13px',
              fontWeight: 500,
              padding: '12px 18px',
            }}
          >
            <span>ساخت یک پارفه دیگر</span>
            <span aria-hidden="true">↺</span>
          </button>
        </div>
      </div>
    </div>
  );
});
