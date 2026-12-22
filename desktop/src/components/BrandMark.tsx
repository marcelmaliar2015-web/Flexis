import { useId } from "react";

// The Flexis app mark ("Stack Momentum": three stacked cards leaning forward as an F, with an AI sparkle).
// Same drawing as app-icon.svg.
export function BrandMark({ size = 32 }: { size?: number }) {
  const id = useId().replace(/:/g, "");
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-hidden="true" style={{ flexShrink: 0, display: "block" }}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#312e81" />
          <stop offset=".55" stopColor="#4338ca" />
          <stop offset="1" stopColor="#6d28d9" />
        </linearGradient>
        <radialGradient id={`${id}ga`} cx="0.95" cy="0.02" r="0.75">
          <stop offset="0" stopColor="#38bdf8" stopOpacity=".55" />
          <stop offset="1" stopColor="#38bdf8" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={`${id}gb`} cx="0" cy="1" r="0.7">
          <stop offset="0" stopColor="#c084fc" stopOpacity=".5" />
          <stop offset="1" stopColor="#c084fc" stopOpacity="0" />
        </radialGradient>
        <linearGradient id={`${id}sky`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#7dd3fc" />
          <stop offset="1" stopColor="#38bdf8" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="120" fill={`url(#${id}bg)`} />
      <rect width="512" height="512" rx="120" fill={`url(#${id}ga)`} />
      <rect width="512" height="512" rx="120" fill={`url(#${id}gb)`} />
      <rect x="1.5" y="1.5" width="509" height="509" rx="118.5" fill="none" stroke="#fff" strokeOpacity=".14" strokeWidth="3" />
      <g transform="translate(58 0) skewX(-12)">
        <rect x="140" y="128" width="246" height="74" rx="26" fill="#fff" />
        <rect x="140" y="219" width="176" height="74" rx="26" fill="#fff" fillOpacity=".8" />
        <rect x="140" y="310" width="74" height="74" rx="26" fill="#fff" fillOpacity=".55" />
      </g>
      <path
        d="M368 292 C375 330 385 340 424 348 C385 356 375 366 368 404 C361 366 351 356 312 348 C351 340 361 330 368 292 Z"
        fill={`url(#${id}sky)`}
      />
    </svg>
  );
}
