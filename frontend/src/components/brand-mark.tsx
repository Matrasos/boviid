import type { SVGProps } from "react";

// A front-facing cow in a milk drop, kept monochrome for both themes.
export function BrandMark({
  size = 28,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="currentColor"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <path
        fillRule="evenodd"
        d="M32 2C29 2 12 26 8 36C2 52 15 62 32 62S62 52 56 36C52 26 35 2 32 2ZM23 28C18 26 18 21 21 19C20 24 25 25 28 25H36C39 25 44 24 43 19C46 21 46 26 41 28L44 31C48 27 52 28 54 31C52 36 48 38 43 36L45 45C41 41 37 40 32 40S23 41 19 45L21 36C16 38 12 36 10 31C12 28 16 27 20 31ZM20 50A12 7 0 1 0 44 50A12 7 0 1 0 20 50Z"
      />
      <circle cx="26" cy="34" r="1.6" />
      <circle cx="38" cy="34" r="1.6" />
      <ellipse cx="28" cy="49" rx="1.4" ry="1.1" />
      <ellipse cx="36" cy="49" rx="1.4" ry="1.1" />
    </svg>
  );
}
