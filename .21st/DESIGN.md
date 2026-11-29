# BoviID design context

An operational cattle-records application in Russian. React, TypeScript, Vite, Django and PostgreSQL. The audience is farm staff: zootechnicians, veterinarians, operators and managers.

- Light neutral surfaces and a dark forest palette; semantic tokens for surfaces, controls, statuses and charts. Theme toggle on login and in the app header; saved preference, otherwise system theme.
- Local Golos Text fonts and Lucide icons. No external font requests.
- Persistent desktop navigation, mobile menu, scrollable tables, shadcn labelled forms, Radix dialog focus containment and keyboard-accessible tabs.
- Expose source dates, uncertainty and permissions. Card counts are not verified herd counts.
- Never present test-day milk observations as total lactation production or an elapsed waiting period as veterinary clearance.

The 21st catalog was unavailable without sign-in. The interface now uses official shadcn/ui primitives installed via its CLI: Button, Badge, Input, Label, Dialog, NativeSelect, Table, Checkbox and Tabs. App layout lives in frontend/src/style.css; shared light/dark tokens in frontend/src/theme.css. Verified in Chrome on desktop and phone sizes.
