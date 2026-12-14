import React, { useEffect, useRef } from 'react';
import { formatPersianPrice } from '../data/parfait';

interface PriceDisplayProps {
  targetPrice: number;
}

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined') return false;
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

export const PriceDisplay: React.FC<PriceDisplayProps> = React.memo(
  ({ targetPrice }) => {
    const textRef = useRef<HTMLSpanElement>(null);
    const currentPriceRef = useRef(targetPrice);
    const rafRef = useRef<number | null>(null);

    useEffect(() => {
      const startPrice = currentPriceRef.current;
      if (prefersReducedMotion() || Math.abs(targetPrice - startPrice) < 0.001) {
        currentPriceRef.current = targetPrice;
        if (textRef.current) {
          textRef.current.textContent = formatPersianPrice(targetPrice);
        }
        return;
      }

      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
      }

      const startTime = performance.now();
      const duration = 650;

      const tick = (now: number) => {
        const t = Math.min(1, (now - startTime) / duration);
        const eased = 1 - Math.pow(1 - t, 3);
        const val = startPrice + (targetPrice - startPrice) * eased;
        currentPriceRef.current = val;
        if (textRef.current) {
          textRef.current.textContent = formatPersianPrice(val);
        }
        if (t < 1) {
          rafRef.current = requestAnimationFrame(tick);
        } else {
          currentPriceRef.current = targetPrice;
          if (textRef.current) {
            textRef.current.textContent = formatPersianPrice(targetPrice);
          }
          rafRef.current = null;
        }
      };

      rafRef.current = requestAnimationFrame(tick);

      return () => {
        if (rafRef.current !== null) {
          cancelAnimationFrame(rafRef.current);
          rafRef.current = null;
        }
      };
    }, [targetPrice]);

    return (
      <div
        className="font-serif-display whitespace-nowrap flex items-baseline gap-1"
        style={{
          fontSize: 'max(22px, calc(2.05 * var(--u)))',
          lineHeight: 1,
          color: 'var(--price)',
        }}
      >
        <span ref={textRef}>{formatPersianPrice(targetPrice)}</span>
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
    );
  }
);
