import { BrandMark } from "@/components/brand-mark";
import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  LayoutDashboard,
  CalendarDays,
  Tag,
  ClipboardList,
  ShieldAlert,
  Milk,
  History,
  Users,
  Upload,
  Search,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  ChevronRight,
  Menu,
  ArrowUpRight,
} from "lucide-react";
import { api, message } from "@/api";
import type { Animal, Page, User } from "@/types";
import { can } from "./workflow-ui";
import { Button } from "./ui/button";
import { ThemeTabs } from "./theme-toggle";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
  DialogHeader,
} from "./ui/dialog";
import {
  Command,
  CommandInput,
  CommandList,
  CommandGroup,
  CommandItem,
} from "./ui/command";
import { Sheet, SheetContent, SheetTitle, SheetDescription } from "./ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from "./ui/tooltip";

export const nav = [
  ["overview", "Рабочий стол", LayoutDashboard],
  ["animals", "Животные", Tag],
  ["operations", "План и контроль", CalendarDays],
  ["events", "Журнал событий", ClipboardList],
  ["holds", "Контроль молока", Milk],
  ["issues", "Проверка данных", ShieldAlert],
  ["staff", "Сотрудники и роли", Users],
  ["audit", "История действий", History],
  ["imports", "Исходные данные", Upload],
] as const;
export const navAccess: Record<string, string> = {
  overview: "overview.view",
  animals: "animals.view",
  operations: "tasks.view",
  events: "events.view",
  holds: "holds.view",
  issues: "issues.view",
  staff: "users.manage",
  audit: "audit.view",
  imports: "imports.manage",
};
const groups = [
  {
    title: "Хозяйство",
    keys: ["overview", "animals", "operations", "events", "holds"],
  },
  { title: "Управление", keys: ["issues", "staff", "audit", "imports"] },
];

function SearchPalette({ user, close }: { user: User; close: () => void }) {
  const [q, setQ] = useState("");
  const [results, setResults] = useState<Animal[]>([]);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const allowed = can(user, "animals.view");
  useEffect(() => {
    setResults([]);
    setError("");
    if (!q.trim() || !allowed) {
      setLoading(false);
      return;
    }
    const controller = new AbortController();
    setLoading(true);
    const timer = setTimeout(() => {
      api<Page<Animal>>("/animals/?q=" + encodeURIComponent(q.trim()), {
        signal: controller.signal,
      })
        .then((data) => {
          setResults(data.results.slice(0, 7));
          setLoading(false);
        })
        .catch((e) => {
          if (e.name !== "AbortError") {
            setError(message(e));
            setLoading(false);
          }
        });
    }, 250);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [q, allowed]);
  function open(path: string) {
    location.hash = path;
    close();
  }
  const sections = nav.filter(
    ([key, title]) =>
      can(user, navAccess[key]) &&
      title.toLocaleLowerCase().includes(q.toLocaleLowerCase().trim()),
  );
  return (
    <Command shouldFilter={false} className="global-command">
      <CommandInput
        aria-label="Поиск по бирке или разделу"
        placeholder={
          allowed ? "Бирка, инвентарный номер или раздел…" : "Название раздела…"
        }
        value={q}
        onValueChange={setQ}
      />
      <CommandList>
        {loading && (
          <p className="command-message" role="status">
            Ищем в реестре…
          </p>
        )}
        {error && (
          <p className="command-message text-destructive" role="alert">
            {error}
          </p>
        )}
        {results.length > 0 && (
          <CommandGroup heading="Животные">
            {results.map((a) => (
              <CommandItem
                key={a.id}
                value={a.id}
                onSelect={() => open("animals/" + a.id)}
              >
                <Tag />
                <span className="command-animal">
                  <strong>{a.inj || "Бирка не указана"}</strong>
                  <small>
                    Инв. № {a.inventory} · {a.name || a.group || a.status}
                  </small>
                </span>
                <ArrowUpRight className="ml-auto" />
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {sections.length > 0 && (
          <CommandGroup heading="Разделы">
            {sections.map(([key, title, Icon]) => (
              <CommandItem key={key} value={key} onSelect={() => open(key)}>
                <Icon />
                {title}
                <ChevronRight className="ml-auto" />
              </CommandItem>
            ))}
          </CommandGroup>
        )}
        {!loading && !error && !results.length && !sections.length && (
          <p className="command-message">
            Ничего не найдено. Проверьте номер или название.
          </p>
        )}
      </CommandList>
      <div className="command-footer">
        <span>↑ ↓ выбрать · Enter открыть</span>
        <span>Esc закрыть</span>
      </div>
    </Command>
  );
}

export function AppShell({
  user,
  route,
  onLogout,
  children,
}: {
  user: User;
  route: string;
  onLogout: () => void;
  children: ReactNode;
}) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem("boviid-sidebar") === "compact";
    } catch {
      return false;
    }
  });
  const [mobile, setMobile] = useState(false);
  const [search, setSearch] = useState(false);
  const searchTriggerRef = useRef<HTMLButtonElement>(null);
  const mobileMenuRef = useRef<HTMLButtonElement>(null);
  const section = route.split(/[/?]/)[0];
  useEffect(() => {
    setMobile(false);
    setSearch(false);
  }, [route]);
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setMobile(false);
        setSearch((s) => !s);
      }
    };
    window.addEventListener("keydown", handler);
    return () => window.removeEventListener("keydown", handler);
  }, []);
  const toggle = () => {
    setCollapsed((v) => {
      try {
        localStorage.setItem("boviid-sidebar", v ? "full" : "compact");
      } catch {}
      return !v;
    });
  };
  const navigation = (compact: boolean, desktop = false) => (
    <>
      <a
        href={
          "#" +
          (nav.find(([key]) => can(user, navAccess[key]))?.[0] || "overview")
        }
        className="brand"
        aria-label="Стадо — начало"
      >
        <BrandMark className="brand-mark" size={38} />
        <span className="nav-label">Стадо</span>
      </a>
      <div className="sidebar-controls">
        <div className="nav-caption">Навигация</div>
        {desktop && (
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                variant="ghost"
                className="sidebar-action desktop-sidebar-toggle"
                aria-label={collapsed ? "Развернуть меню" : "Свернуть меню"}
                aria-expanded={!collapsed}
                aria-controls="desktop-navigation"
                onClick={toggle}
              >
                {collapsed ? (
                  <PanelLeftOpen size={19} aria-hidden="true" />
                ) : (
                  <PanelLeftClose size={19} aria-hidden="true" />
                )}
                <span className="nav-label">
                  {collapsed ? "Развернуть" : "Свернуть"}
                </span>
              </Button>
            </TooltipTrigger>
            {compact && (
              <TooltipContent side="right">Развернуть меню</TooltipContent>
            )}
          </Tooltip>
        )}
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              ref={desktop ? searchTriggerRef : undefined}
              variant="ghost"
              className="sidebar-action sidebar-search"
              aria-label="Поиск по бирке или разделу"
              aria-keyshortcuts="Control+k Meta+k"
              onClick={() => {
                setMobile(false);
                setSearch(true);
              }}
            >
              <Search size={19} aria-hidden="true" />
              <span className="nav-label">Поиск</span>
              {desktop && <kbd className="sidebar-shortcut">Ctrl K</kbd>}
            </Button>
          </TooltipTrigger>
          {compact && (
            <TooltipContent side="right">Поиск · Ctrl K</TooltipContent>
          )}
        </Tooltip>
      </div>
      <nav
        id={desktop ? "desktop-navigation" : undefined}
        aria-label="Основная навигация"
      >
        {groups.map((group) => {
          const links = nav.filter(
            ([key]) => group.keys.includes(key) && can(user, navAccess[key]),
          );
          return (
            links.length > 0 && (
              <div className="nav-group" key={group.title}>
                <div className="nav-caption">{group.title}</div>
                {links.map(([key, text, Icon]) => (
                  <Tooltip key={key}>
                    <TooltipTrigger asChild>
                      <a
                        href={"#" + key}
                        className={section === key ? "active" : ""}
                        aria-current={section === key ? "page" : undefined}
                        aria-label={text}
                      >
                        <Icon size={19} />
                        <span className="nav-label">{text}</span>
                      </a>
                    </TooltipTrigger>
                    {compact && (
                      <TooltipContent side="right">{text}</TooltipContent>
                    )}
                  </Tooltip>
                ))}
              </div>
            )
          );
        })}
      </nav>
      <div className="sidebar-bottom">
        <ThemeTabs compact={compact} />
        <div className="user">
          <span className="user-avatar">
            {(user.full_name || user.username).slice(0, 1).toUpperCase()}
          </span>
          <div className="nav-label">
            <strong>{user.full_name || user.username}</strong>
            <small>{user.role_name}</small>
          </div>
          <Button
            variant="ghost"
            size="icon"
            title="Выйти"
            aria-label="Выйти"
            onClick={onLogout}
          >
            <LogOut size={17} />
          </Button>
        </div>
      </div>
    </>
  );
  return (
    <TooltipProvider delayDuration={250}>
      <div
        className={"app redesigned-app" + (collapsed ? " sidebar-compact" : "")}
      >
        <a
          className="skip-link"
          href="#main-content"
          onClick={(e) => {
            e.preventDefault();
            document.getElementById("main-content")?.focus();
          }}
        >
          Перейти к содержимому
        </a>
        <aside className="sidebar desktop-sidebar">
          {navigation(collapsed, true)}
        </aside>
        <Sheet open={mobile} onOpenChange={setMobile}>
          <SheetContent
            side="left"
            className="mobile-sidebar"
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              if (!search) mobileMenuRef.current?.focus();
            }}
          >
            <SheetTitle className="sr-only">Меню Стадо</SheetTitle>
            <SheetDescription className="sr-only">
              Разделы, доступные вашей роли
            </SheetDescription>
            {navigation(false)}
          </SheetContent>
        </Sheet>
        <div className="workspace">
          <main className="content" id="main-content" tabIndex={-1}>
            <Button
              ref={mobileMenuRef}
              variant="outline"
              className="mobile-menu"
              aria-label="Открыть меню"
              aria-expanded={mobile}
              onClick={() => setMobile(true)}
            >
              <Menu size={19} aria-hidden="true" />
              Меню
            </Button>
            {children}
            <footer>
              <span>Стадо</span>
              <span>История животного начинается с точной записи.</span>
            </footer>
          </main>
        </div>
        <Dialog open={search} onOpenChange={setSearch}>
          <DialogContent
            className="search-dialog sm:max-w-xl"
            showCloseButton={false}
            onCloseAutoFocus={(event) => {
              event.preventDefault();
              const trigger = searchTriggerRef.current;
              if (trigger?.getClientRects().length) trigger.focus();
              else mobileMenuRef.current?.focus();
            }}
          >
            <DialogHeader className="sr-only">
              <DialogTitle>Быстрый поиск</DialogTitle>
              <DialogDescription>
                Найдите животное или перейдите в доступный раздел.
              </DialogDescription>
            </DialogHeader>
            {search && (
              <SearchPalette user={user} close={() => setSearch(false)} />
            )}
          </DialogContent>
        </Dialog>
      </div>
    </TooltipProvider>
  );
}
