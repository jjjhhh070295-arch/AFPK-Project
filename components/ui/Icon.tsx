export type IconKind = 0 | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;

function paths(kind: number) {
  switch (kind) {
    case 0:
      return (
        <>
          <rect x="3" y="3" width="7" height="7" rx="1.5" />
          <rect x="14" y="3" width="7" height="7" rx="1.5" />
          <rect x="3" y="14" width="7" height="7" rx="1.5" />
          <rect x="14" y="14" width="7" height="7" rx="1.5" />
        </>
      );
    case 1:
      return (
        <>
          <rect x="3" y="6" width="18" height="15" rx="3" />
          <path d="M4 6V3h14v3m-2 6h5v5h-5z" />
        </>
      );
    case 2:
      return <path d="M21 14a5 5 0 0 1-5 5H7l-4 3V7a4 4 0 0 1 4-4h10a4 4 0 0 1 4 4zM7 8h10M7 12h6" />;
    case 3:
      return <path d="m2 11 10-8 10 8M5 9v12h14V9m-9 12v-7h4v7" />;
    case 4:
      return (
        <>
          <rect x="4" y="3" width="16" height="19" rx="3" />
          <path d="m8 12 3 3 5-6" />
        </>
      );
    case 5:
      return <path d="M14 2H5v20h14V7zM14 2v6h5M8 12h8M8 16h8" />;
    case 6:
      return <path d="m12 3 2.5 6.5L21 12l-6.5 2.5L12 21l-2.5-6.5L3 12l6.5-2.5z" />;
    case 7:
      return (
        <>
          <circle cx="9" cy="8" r="3" />
          <path d="M3 21v-4a6 6 0 0 1 12 0v4M17 5a3 3 0 0 1 0 6M18 14a4 4 0 0 1 3 4v3" />
        </>
      );
    default:
      return <path d="M5 12h14m-5-5 5 5-5 5" />;
  }
}

export default function Icon({ kind = 0, size = 20 }: { kind?: number; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths(kind)}
    </svg>
  );
}
