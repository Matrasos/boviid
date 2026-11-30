import type { SVGProps } from "react";

// One white square with a blue cow; no outer tile or milk drop.
export function BrandMark({
  size = 28,
  ...props
}: SVGProps<SVGSVGElement> & { size?: number }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width={size}
      height={size}
      fill="#355cdb"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      <rect width="64" height="64" rx="12" fill="#fff" />
      <g transform="translate(0 -6)">
        <path d="M23 28C18 26 18 21 21 19C20 24 25 25 28 25H36C39 25 44 24 43 19C46 21 46 26 41 28L44 31C48 27 52 28 54 31C52 36 48 38 43 36L45 45C41 41 37 40 32 40S23 41 19 45L21 36C16 38 12 36 10 31C12 28 16 27 20 31Z" />
        <ellipse cx="32" cy="50" rx="12" ry="7" />
        <g fill="#fff">
          <circle cx="26" cy="34" r="1.6" />
          <circle cx="38" cy="34" r="1.6" />
          <ellipse cx="28" cy="49" rx="1.4" ry="1.1" />
          <ellipse cx="36" cy="49" rx="1.4" ry="1.1" />
        </g>
      </g>
    </svg>
  );
}
