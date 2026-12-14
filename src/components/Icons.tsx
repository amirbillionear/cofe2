import React from 'react';
import { IngredientIconId } from '../data/parfait';

interface IconProps {
  className?: string;
}

export const IngredientIcon: React.FC<{ id: IngredientIconId } & IconProps> = React.memo(({
  id,
  className = '',
}) => {
  const common = {
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.4,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    className,
    'aria-hidden': true as const,
  };

  switch (id) {
    case 'granola':
      // Granola clusters
      return (
        <svg {...common}>
          <path d="M7.5 13.5c-1.8 0-3 1.2-3 2.7s1.3 2.5 3.1 2.5c1.7 0 2.9-1.1 2.9-2.6s-1.2-2.6-3-2.6Z" />
          <path d="M15.8 12.2c-1.9 0-3.3 1.3-3.3 3.1s1.5 3.1 3.5 3.1c2 0 3.5-1.3 3.5-3.1s-1.6-3.1-3.7-3.1Z" />
          <path d="M11.7 5.5c-1.6 0-2.8 1.1-2.8 2.5s1.2 2.4 2.8 2.4 2.8-1 2.8-2.4-1.2-2.5-2.8-2.5Z" />
          <path d="M6.4 9.1l1.1.4M17.2 8.4l-.9.8M11.6 15.2l.4.6" />
        </svg>
      );
    case 'yogurt':
      // Yogurt bowl
      return (
        <svg {...common}>
          <path d="M4.5 11.5h15c0 4.4-3.3 7.5-7.5 7.5s-7.5-3.1-7.5-7.5Z" />
          <path d="M9.2 19h5.6" />
          <path d="M6.2 11.5c1-2.1 2.9-3.2 5.4-3.2 2 0 3.3.8 4.4 1.8.6.5 1.3.9 2.2 1.4" />
          <path d="M15.6 5.2l-2.3 4.1" />
        </svg>
      );
    case 'compote':
      // Compote spiral
      return (
        <svg {...common}>
          <path d="M12.2 12.2c0-.9.8-1.6 1.7-1.6 1.4 0 2.4 1.1 2.4 2.5 0 2-1.7 3.6-3.8 3.6-2.7 0-4.8-2.1-4.8-4.7 0-3.3 2.7-5.9 6-5.9 3.9 0 6.8 3 6.8 6.8 0 4.2-3.5 7.3-7.8 7.3-4.6 0-8.2-3.5-8.2-8" />
        </svg>
      );
    case 'honey':
      // Honey drop
      return (
        <svg {...common}>
          <path d="M12 3.8c2.9 4.2 5.5 7.2 5.5 10.6a5.5 5.5 0 1 1-11 0c0-3.4 2.6-6.4 5.5-10.6Z" />
          <path d="M9.6 15.2c.3 1.2 1.2 2 2.4 2.2" />
        </svg>
      );
    case 'cloud':
      // Cloud
      return (
        <svg {...common}>
          <path d="M7.2 17.5h9.8a3.5 3.5 0 0 0 .4-7 5 5 0 0 0-9.6-1.2 3.8 3.8 0 0 0-.6 8.2Z" />
        </svg>
      );
    case 'berries':
      // Berry
      return (
        <svg {...common}>
          <path d="M12 6.8c3.3 0 5.5 2.4 5.2 6-.3 3.9-2.8 7.2-5.2 7.2S7.1 16.7 6.8 12.8c-.3-3.6 1.9-6 5.2-6Z" />
          <path d="M9.2 6.8c.6-1.5 1.8-2.4 2.8-2.4s2.2.9 2.8 2.4" />
          <path d="M12 4.4V3M9.8 11.2h.01M14.2 11.2h.01M12 13.8h.01M10.2 16.2h.01M13.8 16.2h.01" />
        </svg>
      );
    case 'crunch':
      // Star-over-line
      return (
        <svg {...common}>
          <path d="M12 4.2l1.4 3.4 3.6.4-2.7 2.4.8 3.6-3.1-1.9-3.1 1.9.8-3.6-2.7-2.4 3.6-.4L12 4.2Z" />
          <path d="M5 19h14" />
        </svg>
      );
  }
});

export const PlayIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <path d="M8.5 6.4c0-.7.8-1.1 1.4-.7l8.3 5.6c.5.3.5 1.1 0 1.4l-8.3 5.6c-.6.4-1.4 0-1.4-.7V6.4Z" />
  </svg>
);

export const PauseIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="currentColor"
    className={className}
    aria-hidden="true"
  >
    <rect x="7.5" y="6" width="3" height="12" rx="1" />
    <rect x="13.5" y="6" width="3" height="12" rx="1" />
  </svg>
);

export const ResetIcon: React.FC<IconProps> = ({ className = '' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.6}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <path d="M4.5 11.5a7.5 7.5 0 1 1 2.1 5.3" />
    <path d="M4.5 6.5v5h5" />
  </svg>
);
