import { PageHeader } from "@/components/page-header";
import { useId, useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  Tag,
  ShieldAlert,
  ClipboardList,
  CircleCheck,
  CalendarDays,
  ChevronDown,
  ChevronUp,
  Plus,
} from "lucide-react";
import { Pie, PieChart, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./ui/chart";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { DashboardCard, DashboardLink } from "./dashboard-card";
import { can } from "./workflow-ui";
import type { User, Event, Hold } from "@/types";
import { day, num, useData } from "@/api";

// GET /api/dashboard/ считает herd_animal без merged_into; active — только «в стаде».
// События — herd_event без voided_at, замечания — herd_issue со статусом open.
// groups/statuses/issue_categories — COUNT(id) по соответствующей группировке на сервере.
export type DashboardData = {
  animals: number;
  active: number;
  events: number;
  unlinked: number;
  issues: number;
  groups: { group: string; count: number }[];
  statuses: { status: string; count: number }[];
  issue_categories: { category: string; count: number }[];
  as_of: string | null;
  recent_events: Event[];
  holds: Hold[];
};
const categoryNames: Record<string, string> = {
  link: "Найти животное для событий",
  identity: "Проверить бирки и дубли",
  parent: "Уточнить родителей",
  calf: "Сопоставить телят с паспортами",
  data: "Уточнить данные паспортов",
};

function TaskPreview({
  user,
  revision,
  onCreate,
}: {
  user: User;
  revision: number;
  onCreate: () => void;
}) {
  const manager = can(user, "tasks.manage");
  // Итоги /tasks/ берутся из herd_worktask: open + progress; mine — assignee текущего
  // сотрудника, overdue — due_date раньше сегодняшней даты хозяйства. Это не длина списка.
  const planHref = manager ? "#operations" : "#operations?mine=1";
  const { data, error } = useData<{
    totals: { active: number; mine: number; overdue: number };
    results: {
      id: number;
      title: string;
      due_date: string;
      animal_label: string;
      assignee: string;
      overdue: boolean;
    }[];
  }>(
    manager ? "/tasks/?status=active" : "/tasks/?mine=1&status=active",
    revision,
  );
  return (
    <DashboardCard
      className="task-preview"
      title={manager ? "Задачи хозяйства" : "Мои задачи"}
      action={
        manager && (
          <Button variant="outline" size="sm" onClick={onCreate}>
            <Plus size={15} />
            Создать задачу
          </Button>
        )
      }
      footer={
        <DashboardLink href={planHref}>
          {manager ? "Открыть план работ" : "Все мои задачи"}
        </DashboardLink>
      }
    >
      {error ? (
        <p className="error" role="alert">
          {error}
        </p>
      ) : !data ? (
        <p className="muted" role="status">
          Загружаем план…
        </p>
      ) : (
        <>
          <div className="dashboard-task-stats">
            <a href={planHref}>
              <span>{manager ? "Открытые задачи" : "Назначено мне"}</span>
              <strong>
                {num(manager ? data.totals.active : data.totals.mine)}
              </strong>
              <ArrowUpRight size={16} aria-hidden="true" />
            </a>
            {manager && (
              <a
                href="#operations?due=overdue"
                className={data.totals.overdue ? "has-overdue" : undefined}
              >
                <span>Просрочено</span>
                <strong>{num(data.totals.overdue)}</strong>
                <ArrowUpRight size={16} aria-hidden="true" />
              </a>
            )}
          </div>
          {data.results.length ? (
            <div className="mini-task-list">
              {data.results.slice(0, 3).map((t) => (
                <a
                  href={
                    planHref +
                    (manager ? "?q=" : "&q=") +
                    encodeURIComponent(t.title)
                  }
                  key={t.id}
                >
                  <span
                    className={
                      t.overdue ? "task-status-dot overdue" : "task-status-dot"
                    }
                  />
                  <span>
                    <strong>{t.title}</strong>
                    <small>
                      {t.animal_label} · {day(t.due_date)}
                      {manager && " · " + t.assignee}
                    </small>
                  </span>
                  <ArrowUpRight size={15} aria-hidden="true" />
                </a>
              ))}
            </div>
          ) : (
            <div className="quiet-empty">
              <CircleCheck size={22} />
              <span>
                {manager
                  ? "Открытых задач пока нет"
                  : "Вам пока не назначили задачи"}
              </span>
            </div>
          )}
        </>
      )}
    </DashboardCard>
  );
}

export function DashboardView({
  data: d,
  user,
  daily,
  events,
  revision,
  onCreateTask,
}: {
  data: DashboardData;
  user: User;
  daily: ReactNode;
  events: ReactNode;
  revision: number;
  onCreateTask: () => void;
}) {
  const [allGroups, setAllGroups] = useState(false);
  const groupsId = useId();
  const activeStatus =
    d.statuses.find((s) => s.status.toLocaleLowerCase() === "в стаде")
      ?.status || "в стаде";
  // Доля связанных событий: (все неаннулированные − без animal_id) / все × 100.
  // Округляем только подпись; наличие связи само по себе не оценивает качество записи.
  const linked = Math.max(0, d.events - d.unlinked);
  const percent = d.events ? Math.round((linked / d.events) * 100) : 0;
  const sections = [
    {
      title: "Карточки в реестре",
      value: d.animals,
      subtitle: "Включая выбывших животных",
      icon: Tag,
      path: "animals",
      permission: "animals.view",
      featured: true,
    },
    {
      title: "Активные карточки",
      value: d.active,
      subtitle: "Статус «В стаде»",
      icon: CircleCheck,
      path: "animals?status=" + encodeURIComponent(activeStatus),
      permission: "animals.view",
    },
    {
      title: "События в истории",
      value: d.events,
      subtitle: "Без аннулированных записей",
      icon: ClipboardList,
      path: "events",
      permission: "events.view",
    },
    {
      title: "Вопросы к данным",
      value: d.issues,
      subtitle: "Ожидают проверки сотрудником",
      icon: ShieldAlert,
      path: "issues",
      permission: "issues.view",
    },
  ];
  return (
    <div className="dashboard-view">
      <PageHeader title="Рабочий стол">
        <span className="today-chip">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString("ru-RU", {
            timeZone: "Asia/Qyzylorda",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
      </PageHeader>
      <div className="metric-grid">
        {sections.map((s) => (
          <Card
            className={"metric-card" + (s.featured ? " metric-featured" : "")}
            key={s.title}
          >
            <div className="metric-top">
              <span>{s.title}</span>
              <s.icon size={19} />
            </div>
            <strong className="metric-number">{num(s.value)}</strong>
            <div className="metric-bottom">
              <span>{s.subtitle}</span>
              {can(user, s.permission) && (
                <a href={"#" + s.path} aria-label={"Открыть: " + s.title}>
                  <ArrowUpRight size={18} />
                </a>
              )}
            </div>
          </Card>
        ))}
      </div>
      {can(user, "animals.view") && daily}
      <div className="dashboard-bento">
        {can(user, "tasks.view") && (
          <TaskPreview
            user={user}
            revision={revision}
            onCreate={onCreateTask}
          />
        )}
        {can(user, "issues.view") && (
          <DashboardCard
            className="attention-panel"
            title="Проверить данные"
            meta={`Замечаний: ${num(d.issues)}`}
            footer={
              <DashboardLink href="#issues">
                Открыть проверку данных
              </DashboardLink>
            }
          >
            {d.issue_categories.length ? (
              d.issue_categories.map((x) => (
                <a
                  className="attention-row"
                  href={"#issues?category=" + x.category}
                  key={x.category}
                >
                  <span>{categoryNames[x.category] || x.category}</span>
                  <strong>{num(x.count)}</strong>
                  <ArrowUpRight size={16} aria-hidden="true" />
                </a>
              ))
            ) : (
              <div className="quiet-empty">
                <CircleCheck size={22} />
                Открытых замечаний нет
              </div>
            )}
          </DashboardCard>
        )}
        <DashboardCard
          className="herd-distribution"
          title="Животные по группам"
          meta={`В стаде · ${num(d.active)}`}
          footer={
            d.groups.length > 6 ? (
              <Button
                variant="outline"
                className="group-expand dashboard-card-link"
                aria-expanded={allGroups}
                aria-controls={groupsId}
                onClick={() => setAllGroups((v) => !v)}
              >
                {allGroups
                  ? "Свернуть список"
                  : `Показать все группы (${d.groups.length})`}
                {allGroups ? (
                  <ChevronUp size={16} />
                ) : (
                  <ChevronDown size={16} />
                )}
              </Button>
            ) : can(user, "animals.view") ? (
              <DashboardLink
                href={"#animals?status=" + encodeURIComponent(activeStatus)}
              >
                Открыть животных
              </DashboardLink>
            ) : undefined
          }
        >
          <div className="group-chart" id={groupsId}>
            {d.groups.length ? (
              (allGroups ? d.groups : d.groups.slice(0, 6)).map((g, i) => (
                <button
                  className="group-chart-row"
                  disabled={!can(user, "animals.view") || !g.group}
                  onClick={() => {
                    location.hash =
                      "animals?status=" +
                      encodeURIComponent(activeStatus) +
                      (g.group ? "&group=" + encodeURIComponent(g.group) : "");
                  }}
                  aria-label={`${g.group || "Группа не указана"}: ${num(g.count)} карточек`}
                  key={g.group}
                >
                  <div>
                    <span>{g.group || "Группа не указана"}</span>
                    <strong>{num(g.count)}</strong>
                  </div>
                  <div className="group-chart-track">
                    <div
                      style={{
                        // Шкала сравнивает численность групп с самой большой группой,
                        // поэтому 100% ширины — максимум, а не доля всего поголовья.
                        width: `${(g.count / Math.max(1, ...d.groups.map((x) => x.count))) * 100}%`,
                        opacity: Math.max(0.45, 1 - i * 0.075),
                      }}
                    />
                  </div>
                </button>
              ))
            ) : (
              <p className="quiet-empty">Активных карточек пока нет.</p>
            )}
          </div>
        </DashboardCard>
        <DashboardCard
          className="data-quality"
          title="События и животные"
          meta={`Записей: ${num(d.events)}`}
          footer={
            d.unlinked && can(user, "issues.view") ? (
              <DashboardLink href="#issues?category=link">
                Разобрать записи без животного
              </DashboardLink>
            ) : can(user, "events.view") ? (
              <DashboardLink href="#events">
                Открыть журнал событий
              </DashboardLink>
            ) : undefined
          }
        >
          {d.events ? (
            <div className="link-chart">
              <ChartContainer
                config={{
                  linked: { label: "С животным", color: "var(--primary)" },
                  unlinked: {
                    label: "Без животного",
                    color: "var(--chart-muted)",
                  },
                }}
                className="link-donut"
                aria-label={`${num(linked)} событий связаны с паспортами, ${num(d.unlinked)} без связи`}
              >
                <PieChart accessibilityLayer>
                  <Pie
                    data={[
                      { name: "linked", value: linked },
                      { name: "unlinked", value: d.unlinked },
                    ]}
                    dataKey="value"
                    nameKey="name"
                    innerRadius="73%"
                    outerRadius="94%"
                    strokeWidth={0}
                    startAngle={90}
                    endAngle={-270}
                    isAnimationActive={false}
                  >
                    <Cell fill="var(--primary)" />
                    <Cell fill="var(--chart-muted)" />
                  </Pie>
                  <ChartTooltip content={<ChartTooltipContent hideLabel />} />
                </PieChart>
              </ChartContainer>
              <div className="donut-center" aria-hidden="true">
                <strong>{percent}%</strong>
                <span>событий связано</span>
              </div>
            </div>
          ) : (
            <div className="quiet-empty">Событий пока нет</div>
          )}
          <div className="chart-legend">
            <span>
              <i />С животным<strong>{num(linked)}</strong>
            </span>
            <span>
              <i className="muted-dot" />
              Без животного<strong>{num(d.unlinked)}</strong>
            </span>
          </div>
        </DashboardCard>
        {can(user, "events.view") && (
          <DashboardCard
            className="recent-activity"
            title="Последние записи"
            meta="По времени добавления"
            footer={
              <DashboardLink href="#events">
                Открыть журнал событий
              </DashboardLink>
            }
          >
            {events}
          </DashboardCard>
        )}
      </div>
    </div>
  );
}
