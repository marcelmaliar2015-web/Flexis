// The Flexis app mark (same drawing as the app icon, app-icon.svg).
export function BrandMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="48 48 928 928" aria-hidden="true" style={{ flexShrink: 0, display: "block" }}>
      <defs>
        <linearGradient id="fx-bg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#16395a" />
          <stop offset="1" stopColor="#0f2a43" />
        </linearGradient>
      </defs>
      <rect x="48" y="48" width="928" height="928" rx="208" fill="url(#fx-bg)" />
      <rect x="318" y="262" width="120" height="500" rx="34" fill="#fff" />
      <rect x="318" y="262" width="388" height="116" rx="34" fill="#fff" />
      <rect x="318" y="462" width="300" height="108" rx="34" fill="#fff" />
      <circle cx="690" cy="690" r="72" fill="#3fb6ff" />
    </svg>
  );
}
