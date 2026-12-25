export function NexaLogo({ size = 28, className = '' }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="8" className="fill-zinc-900 dark:fill-zinc-100" />
      <path
        d="M9.5 22.5V9.5L19.5 19.5V9.5"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className="stroke-white dark:stroke-zinc-900"
      />
      <circle cx="22.5" cy="22.5" r="2.2" className="fill-indigo-400 dark:fill-indigo-600" />
    </svg>
  );
}
