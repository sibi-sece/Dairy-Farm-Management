const iconPaths = {
  cow: (
    <>
      <path d="M7 9c1-3 4-5 7-5h6c3 0 6 2 7 5l3-2v7l-3 2v7H9v-7l-3-2V7l1 2Z" />
      <path d="M12 13h.01M22 13h.01M13 19h8" />
    </>
  ),
  goat: (
    <>
      <path d="M9 8 6 5m9 3 3-3M7 10c1-3 3-5 6-5h2c3 0 5 2 6 5l3 2-3 4v7H7v-7l-3-4 3-2Z" />
      <path d="M12 12h.01M20 12h.01M13 18h6" />
    </>
  ),
  finance: (
    <>
      <rect x="3" y="6" width="28" height="20" rx="3" />
      <path d="M3 12h28M8 20h6m10-4h3" />
    </>
  ),
  about: (
    <>
      <circle cx="17" cy="17" r="13" />
      <path d="M17 16v8M17 10h.01" />
    </>
  ),
};

export default function Icon({ name, size = 32 }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 34 34"
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="2"
      aria-hidden="true"
    >
      {iconPaths[name]}
    </svg>
  );
}
