# Стадо design context

Product name: **Стадо**. Brand mark: a simple blue front-facing cow in one white square with softly rounded corners; no milk drop, outer tile or shadow, used in the sidebar, login, passport and favicon. Internal deployment and saved-preference identifiers remain stable.

An operational cattle-records application in Russian. React, TypeScript, Vite, Django and PostgreSQL. The audience is farm staff: zootechnicians, veterinarians, operators and managers.

- User-approved milk light surfaces (#f5f3ee background, #fcfbf7 card) and graphite dark surfaces (#191a1d background, #25262a card), with blue accents (#355cdb light, #91acff dark). Semantic tokens for surfaces, controls, statuses and charts. Theme toggle on login; a segmented light/dark selector beside the profile at the bottom of the sidebar (icon-only when collapsed); saved preference, otherwise system theme.
- Local Golos Text fonts and Lucide icons. No external font requests.
- Persistent desktop navigation, mobile menu, scrollable tables, shadcn labelled forms, Radix dialog focus containment and keyboard-accessible tabs.
- User preference: hide native horizontal and vertical scrollbar tracks throughout the application and standalone passport report. Preserve overflow and wheel, touch, trackpad and keyboard scrolling.
- Expose source dates, uncertainty and permissions. Card counts are not verified herd counts.
- Never present test-day milk observations as total lactation production or an elapsed waiting period as veterinary clearance.

The 21st catalog was unavailable without sign-in. The interface now uses official shadcn/ui primitives installed via its CLI: Button, Badge, Input, Label, Dialog, NativeSelect, Table, Checkbox and Tabs. App layout lives in frontend/src/style.css; shared light/dark tokens in frontend/src/theme.css. Verified in Chrome on desktop and phone sizes.

## Selected redesign, 30 November 2026

The user approved the blue palette and requested a substantial layout/component redesign. The application now uses grouped collapsible navigation, a Cmd/Ctrl+K command search, a task-oriented bento overview, table/card registry views, a layered ID card, focused passport actions and a dated event timeline. Added official shadcn Card, Command, DropdownMenu, Sheet, Tooltip and Chart components. New composition rules are in `frontend/src/redesign.css`; shared React compositions are in `frontend/src/components/`. Original functionality, permission checks, source data and uncertainty remain intact.

Reference patterns inspected:
- [Shadcn Admin tasks](https://shadcn-admin.netlify.app/tasks), [users](https://shadcn-admin.netlify.app/users), [display settings](https://shadcn-admin.netlify.app/settings/display): navigation, compact toolbars, secondary actions and settings.
- [Untitled UI dashboards](https://www.untitledui.com/components/dashboards), [tables](https://www.untitledui.com/components/tables), [activity feeds](https://www.untitledui.com/components/activity-feeds): hierarchy, light/dark pairs and readable operational data.
- [Finor](https://dribbble.com/shots/26739846-Finor-Dashboard-UI-Modern-Finance-Management-Web-App-Design): rounded bento composition and layered cards; adapted as an animal ID card, with no finance-specific data.

No paid kit assets or invented farm metrics are included. 21st search still requires authentication; local `21st review` is available. Charts use actual stored observations; preserve the distinction between linked records and verified identity, and between test-day milk and lactation totals. Depth is restrained and does not move readable content. Respect reduced motion and maintain keyboard focus.

Sidebar layout: no «Моё хозяйство» card or explanatory identity-review tip. Keep theme selection and employee profile at the bottom while the navigation scrolls independently on short screens. Theme selection reuses Radix ToggleGroup and shadcn Button with keyboard navigation and persistent preference.

Sidebar refinement: keep the theme selector and employee profile together below one full-width separator. The brand shows only «Стадо», without the «Управление стадом» subtitle.

Desktop navigation: the collapse/expand button sits inside the sidebar, directly above the first section heading. Animate sidebar width, workspace offset and label visibility over 280 ms; respect prefers-reduced-motion. Keep the button available in the collapsed rail; mobile continues to use its drawer.

Active navigation uses background and text color only; no trailing indicator dot.

The collapse control matches navigation rows: visible «Свернуть» label when expanded, the same 19px icon, padding, font and hover surface. The collapsed rail shows the icon and «Развернуть меню» tooltip.

No application top header or breadcrumb bar. Group «Навигация» contains collapse and global search actions styled like menu rows; search follows collapse and supports Ctrl/Cmd+K. On mobile, a small sticky «Меню» button in the content opens the drawer. Closing the drawer for search must preserve input focus; Escape returns focus to the visible trigger.

Sidebar spacing: no visible Ctrl+K badge. All group captions sit 4px above their first row. In the collapsed rail, all action and navigation rows are 44px high with a uniform 4px gap, including across group boundaries; preserve collapse animation and the keyboard shortcut.

Keep a 32px gap below the sidebar brand before navigation, in expanded, collapsed and mobile layouts.

No application footer: omit the bottom brand and tagline row on every page. Also omit the dashboard's bottom note about the original history date.

The page container fills all available width beside the sidebar, with no maximum width. Use equal padding on all four sides, including the bottom: 32px on desktop, 24px at viewport widths up to 1200px, and 16px up to 720px.

All application pages use PageHeader: a plain title on the left, contextual actions and status/count information on the right, no eyebrow or descriptive subtitle. The animal registry count is plain muted 14px text aligned to the title's baseline, without a badge, background or border. On narrow screens actions wrap below. Keep explanatory content inside sections and dialogs.

Dashboard cards share DashboardCard (shadcn Card/Header/Content/Footer): one short title, optional numeric metadata, the content and a full-width outline footer action. Omit decorative kickers and explanatory disclaimers. Keep quick animal search and event entry in a compact toolbar. Show farm-wide tasks for users who can manage tasks, personal tasks otherwise; allow creation from the dashboard and direct navigation to overdue or searched tasks. Put tasks and data review first, herd groups and event linkage next, recent events last. Expand groups with a full-width outline button. Chart tooltips need 12px horizontal/10px vertical padding, a 16px label/value gap, and must appear above donut labels.

All forms and filters now use shadcn Select (AppSelect), including month/year choices inside the Calendar + Popover date picker. Do not reintroduce native select/date/datetime popups. Date fields support DD.MM.YYYY / DD.MM.YYYY HH:mm manual entry, strict calendar validation, clear/today actions, Russian localization and Monday-first weeks. Preserve original ISO payloads, required fields and nullable filter choices. Popups must work inside dialogs, return focus on Escape and fit 320px screens; focus the current day on opening for arrow-key navigation.

Animal table rows open passports from any non-interactive cell. Keep a native «Открыть паспорт» link with an arrow and animal-specific accessible name for keyboard/navigation actions. Label the review column «Проверка данных» and show «Нужна проверка» beside its warning icon; an unmarked record shows a dash, not a claim of verified accuracy. Preserve text selection and modifier-click behavior; highlight the row on hover and focus within.

Shared Pager uses shadcn Pagination: record count left, numbered pages and previous/next right, outlined current page and ellipses for skipped ranges. Render native buttons for state-based navigation, disable boundary/loading controls and restore focus after a requested page loads. Use fewer numbers below 480px and icon-only steps below 1020px. Apply consistently to animals, events, review, audit and operational lists.

Passport header contains only actions, with matching shadcn Button sizes. Place herd status and the conditional identity-review badge inside the blue identity card, below its identifiers, with a wrapping gap. Registry review filtering uses AppSelect («Все записи» / «Нужна проверка»), matching the status and group filters; preserve review deep links and reset pagination when filtering.

Sidebar navigation is now a flat list without «Навигация», «Хозяйство» or «Управление» captions. Collapse, search and all allowed section links use 44px rows with a uniform 4px gap in expanded, collapsed and mobile navigation. Preserve the 32px gap below the brand, role filtering, collapse animation and the theme/profile footer.

Animal forms label parents simply «Мать» and «Отец». Use shadcn Dialog + Command selection with searchable registry mothers and reference bulls; show saved parents, support replacement/clearing, preserve parent IDs and existing links on unrelated edits. FieldLabel shows an asterisk only for required fields and an info icon for explanations, with hover/focus/tap-accessible shadcn Tooltip. Do not add «необязательно» to optional labels.

All modal action footers fill the available width and split it equally between buttons: two actions stay 50/50, including on mobile, with matching heights and wrapping labels. A single action fills the row; three or more share equal columns on desktop and stack at 480px or below. Apply this to shared modal-actions, shadcn DialogFooter and parent-picker actions. Keep picker counts on a separate line and do not change action rows outside dialogs.

Task creation is one persistent «Новая задача» form. «Животное» is a required full-width field with a shadcn Popover + Command search; never replace the form when changing the animal. Identify selections by «Бирка» or «Инв. №» and name, preserve drafts and the current selection on Escape/outside click/search failure. Keep existing-task and source-signal animal bindings read-only. Use 20px field spacing, full-width task title, paired deadline/priority and category/assignee, and the shared 50/50 footer.

Event history is a continuous vertical timeline across passports, the event journal and dashboard, with a line connecting event icons and no separate card borders or backgrounds. The dashboard keeps events in one column. Keep the type/icon, calendar date and labeled animal link together; show up to four meaningful kind-specific metrics with separate labels, values and units. Keep voided/unlinked status visible. An outlined «Подробности» button opens a Dialog with every payload field, calves, author/source metadata and expandable original Excel data. Event actions stay inside that dialog and retain permission checks and equal-width footers. Closing details restores focus to its trigger. Responsive layouts reserve a separate column for the timeline so the line never crosses metrics or actions.

Parent selection dialogs use a local draft: clicking a row or pressing Enter only marks it and leaves the dialog open. Always show two equal-width footer buttons, «Убрать связь» and either «Сохранить» when changed or «Отменить» when unchanged. Unlinking also requires Save; Escape, the close button and outside dismissal discard drafts. Show a checked selected row and a persistent selection summary, separate keyboard focus from actual selection, and use one bordered search field with an inset icon. Mother selection shows at most the first 30 eligible search results, with no pagination or load-more control; server-side search can find eligible animals outside the initial 30. Selection is applied to the animal form; the form still controls saving the passport.

Employees and roles are distinct: employee forms lead with required «ФИО» and a named role, with credentials in a separate «Вход в систему» section. Keep existing individual permission exceptions in a collapsed advanced section. Roles contain a name and permission set. Assignee options show only full name and role, never the login (including selected values and tooltips); preserve employee IDs and task permissions. In this picker, missing names show only «ФИО не указано». The staff management table still displays login separately for account administration.

Event timeline refinement: preserve the original full-width horizontal separators between events as well as the vertical connecting line. Keep the last event without a trailing separator. Place «Подробности» below the metrics, aligned with the left edge of the event text; it must not float at the right of a row. Keep the existing full-width button on narrow event containers.

CSV export uses shadcn Sonner notifications at bottom-right, with current theme tokens and 16px mobile insets. Show an indeterminate «Готовим CSV…» notification immediately, then replace it with success when the browser download starts or an error with an explicit retry. Never invent percentage progress or claim that the file has been saved to disk. Keep one export in flight across navigation, preserve its original filters, and reflect loading on the CSV button.

Task-plan filters reuse the animal registry's `.filters` / `.search` composition: inset Search icon, flexible search field and matching AppSelect controls in one wrapping row. Replace the personal-task checkbox with «Все задачи» / «Только мои задачи» in an AppSelect; preserve `mine=1` deep links, existing filters and pagination reset. The task panel already supplies outer padding: remove additional horizontal padding from its filters and pager, align them with the heading and counters, and avoid stacked vertical margins at the filters and footer.

Control suggestions share a spaced card layout: task title and labeled deadline, animal link and group, explanation, then a separated footer with source record details and the assignment action. Keep uncertainty visible and use real dates. Source-bound task forms initially focus the editable task title, never an info-tooltip trigger; hints remain available on hover and keyboard focus.

Use the official shadcn Textarea for narrative fields: task details/results, issue reports/comments, correction and decision reasons, veterinary clearance, and descriptive event notes/results. Match Input colors, borders, radius and focus styles in both themes. Start with four lines, allow vertical resizing and wrap long text; keep required/min/max-length rules and API fields unchanged. Multiline event fields span the form grid. Identifiers, names, dates, amounts and concise titles remain single-line controls.

Audit history uses the registry search/select/date toolbar without nested horizontal padding. Keep each entry compact: action, object, author full name and timestamp, with an explicit outline details button. The shared shadcn dialog contains metadata, at most three short change previews and a short reason; never render full snapshots in this dialog. Its 50/50 footer has Close and Full Report. The independent `#audit/<id>` report page shows all differences, full reasons, side-by-side before/after snapshots and extra source fields without JSON. Preserve filters/pagination on return and support direct links/reloads with audit access checks. Restore focus to the originating button on close; stack report columns on narrow screens.

Role cards have one uniform outline «Изменить» action opening the shared dialog, with name and the rights matrix for both base and custom roles. Never expand rights inside a card. Show rights/member counts for ordinary roles; chief-admin permissions remain fixed and visible in the same dialog, including protected actions. Ordinary role forms use equal-width Cancel/Save buttons; the fixed chief-admin form uses a full-width Close button. Keep existing employee assignments and individual exceptions when saving role-wide changes.

Data checks reuse the registry search toolbar and active-filter strip. Show text search, a searchable animal filter using the existing AnimalSelect Popover/Command, category and status selects. Clearly identify the selected animal by tag/inventory/name when arriving from a passport; include open and deferred issues for this link. Provide All Animals to clear only that filter and Reset Filters to restore the open list. Preserve combined filters/pagination in the URL, reset to page one on filter changes, and keep keyboard focus while searching. In mixed-status lists label the status of each issue. Preserve review actions and permissions.

Issue rows share one template: a neutral category icon, a clear title with wrapping category/status badges, description, labeled source rows and event date with icons, then an outlined «Подробности» affordance below the data. Keep horizontal list dividers and one focusable native button for the entire row, with no nested buttons. Manual reports must not be presented as Excel rows. Preserve all text, use responsive wrapping, and return focus to the row after closing its review dialog.
