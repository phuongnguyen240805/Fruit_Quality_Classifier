const paths = {
  flask:
    'M8 4h8l-1 1v5.17a2 2 0 00.59 1.42l5 5A2 2 0 0119.17 20H4.83a2 2 0 01-1.42-3.41l5-5A2 2 0 009 10.17V5L8 4zm-2 11c3-2 5 2 8 0s4-1 5 0',
  scan: 'M4 8V4h4m8 0h4v4m0 8v4h-4M8 20H4v-4m0-4h16',
  history: 'M12 8v4l3 3m6-3a9 9 0 11-18 0 9 9 0 0118 0z',
  chart: 'M4 20V12h4v8m2 0V8h4v12m2 0V4h4v16M2 20h20',
  batch: 'M3 7l9-4 9 4v10l-9 4-9-4V7zm0 0l9 4 9-4m-9 4v10M7 5l10 4',
  upload: 'M12 16V4m-4 4l4-4 4 4M4 16v4h16v-4',
  eye: 'M2 12s3-8 10-8 10 8 10 8-3 8-10 8S2 12 2 12zm13 0a3 3 0 11-6 0 3 3 0 016 0z',
  check: 'M5 12l4 4L19 6',
  logout: 'M9 4H4v16h5m5-12l4 4-4 4m-5-4h12',
} as const;

export default function LabIcon({
  name,
  className = '',
}: {
  name: keyof typeof paths;
  className?: string;
}) {
  return (
    <svg
      aria-hidden="true"
      className={`lab-icon ${className}`}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={paths[name]} />
    </svg>
  );
}
