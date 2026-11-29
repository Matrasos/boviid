import { useState, type ReactNode } from "react";
import {
  ArrowUpRight,
  ArrowRight,
  Tag,
  ShieldAlert,
  ClipboardList,
  CircleCheck,
  CalendarDays,
  Link2,
  Layers,
  Clock3,
  Milk,
} from "lucide-react";
import { Pie, PieChart, Cell } from "recharts";
import { ChartContainer, ChartTooltip, ChartTooltipContent } from "./ui/chart";
import { Card } from "./ui/card";
import { Button } from "./ui/button";
import { Badge } from "./ui/badge";
import { can } from "./workflow-ui";
import type { User, Event, Hold } from "@/types";
import { day, num, useData } from "@/api";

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
  link: "Связи событий",
  identity: "Идентификация",
  parent: "Происхождение",
  calf: "Учёт телят",
  data: "Данные паспорта",
};

function TaskPreview() {
  const { data, error } = useData<{
    totals: { active: number; mine: number; overdue: number };
    results: {
      id: number;
      title: string;
      due_date: string;
      animal_label: string;
      overdue: boolean;
    }[];
  }>("/tasks/?mine=1&status=active");
  return (
    <Card className="bento-card task-preview">
      <div className="section-head">
        <div>
          <span className="section-kicker">Мой день</span>
          <h2>Ближайшие задачи</h2>
        </div>
        <CalendarDays size={20} />
      </div>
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
          <div className="task-preview-count">
            <strong>{num(data.totals.mine)}</strong>
            <span>назначено мне</span>
            <Badge variant="outline">
              {num(data.totals.overdue)} просрочено в хозяйстве
            </Badge>
          </div>
          {data.results.length ? (
            <div className="mini-task-list">
              {data.results.slice(0, 3).map((t) => (
                <a href="#operations?mine=1" key={t.id}>
                  <span
                    className={
                      t.overdue ? "task-status-dot overdue" : "task-status-dot"
                    }
                  />
                  <span>
                    <strong>{t.title}</strong>
                    <small>
                      {t.animal_label} · {day(t.due_date)}
                    </small>
                  </span>
                  <ArrowUpRight size={15} />
                </a>
              ))}
            </div>
          ) : (
            <div className="quiet-empty">
              <CircleCheck size={22} />
              <span>
                Назначенных задач нет
                <small>
                  Общий план и подсказки доступны в разделе контроля.
                </small>
              </span>
            </div>
          )}
        </>
      )}
      <a className="panel-bottom-link" href="#operations">
        Открыть план работ <ArrowRight size={16} />
      </a>
    </Card>
  );
}

export function DashboardView({
  data: d,
  user,
  daily,
  events,
}: {
  data: DashboardData;
  user: User;
  daily: ReactNode;
  events: ReactNode;
}) {
  const [allGroups, setAllGroups] = useState(false);
  const activeStatus =
    d.statuses.find((s) => s.status.toLocaleLowerCase() === "в стаде")
      ?.status || "в стаде";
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
      <div className="page-head">
        <div>
          <h1>Рабочий стол</h1>
          <p>Стадо, задачи и события — всё под рукой.</p>
        </div>
        <span className="today-chip">
          <CalendarDays size={16} />
          {new Date().toLocaleDateString("ru-RU", {
            timeZone: "Asia/Qyzylorda",
            day: "numeric",
            month: "long",
            year: "numeric",
          })}
        </span>
      </div>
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
      <div className="dashboard-bento">
        {can(user, "animals.view") && (
          <div className="dashboard-quick">{daily}</div>
        )}
        {can(user, "tasks.view") && <TaskPreview />}
        <Card className="bento-card herd-distribution">
          <div className="section-head">
            <div>
              <span className="section-kicker">Структура стада</span>
              <h2>Распределение по группам</h2>
              <p>Активные карточки в учёте</p>
            </div>
            <Layers size={20} />
          </div>
          <div className="group-chart">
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
          {d.groups.length > 6 && (
            <Button
              variant="ghost"
              size="sm"
              className="group-expand"
              onClick={() => setAllGroups((v) => !v)}
            >
              {allGroups
                ? "Показать основные группы"
                : `Все группы · ${d.groups.length}`}
            </Button>
          )}
          <p className="panel-note">
            Число карточек может отличаться от фактического поголовья: спорные
            идентификаторы требуют сверки.
          </p>
        </Card>
        <Card className="bento-card data-quality">
          <div className="section-head">
            <div>
              <span className="section-kicker">Полнота учёта</span>
              <h2>Связь с паспортами</h2>
            </div>
            <Link2 size={20} />
          </div>
          {d.events ? (
            <div className="link-chart">
              <ChartContainer
                config={{
                  linked: { label: "Связаны", color: "var(--primary)" },
                  unlinked: { label: "Без связи", color: "var(--chart-muted)" },
                }}
                className="link-donut"
                aria-label={`${num(linked)} событий связаны с паспортами, ${num(d.unlinked)} без связи`}
              >
                <PieChart accessibilityLayer>
                  <Pie
                    data={[
                      { name: "Связаны", value: linked },
                      { name: "Без связи", value: d.unlinked },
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
                <span>событий связаны</span>
              </div>
            </div>
          ) : (
            <div className="quiet-empty">Событий пока нет</div>
          )}
          <div className="chart-legend">
            <span>
              <i />
              Связаны с карточками<strong>{num(linked)}</strong>
            </span>
            <span>
              <i className="muted-dot" />
              Без установленной связи<strong>{num(d.unlinked)}</strong>
            </span>
          </div>
          <p className="micro-note">
            Наличие связи ещё не подтверждает правильность данных.
          </p>
        </Card>
        {can(user, "events.view") && (
          <Card className="bento-card recent-activity">
            <div className="section-head">
              <div>
                <span className="section-kicker">Лента хозяйства</span>
                <h2>Последние добавленные события</h2>
                <p>Новые записи и ранее собранная история</p>
              </div>
              <Button variant="outline" size="sm" asChild>
                <a href="#events">
                  Весь журнал <ArrowUpRight size={15} />
                </a>
              </Button>
            </div>
            {events}
          </Card>
        )}
        {can(user, "issues.view") && (
          <Card className="bento-card attention-panel">
            <div className="section-head">
              <div>
                <span className="section-kicker">На контроле</span>
                <h2>Требует внимания</h2>
              </div>
              <ShieldAlert size={20} />
            </div>
            {d.issue_categories.length ? (
              d.issue_categories.map((x) => (
                <a
                  className="attention-row"
                  href={"#issues?category=" + x.category}
                  key={x.category}
                >
                  <span>{categoryNames[x.category] || x.category}</span>
                  <strong>{num(x.count)}</strong>
                  <ArrowUpRight size={15} />
                </a>
              ))
            ) : (
              <div className="quiet-empty">
                <CircleCheck size={22} />
                Открытых замечаний нет
              </div>
            )}
            <p className="panel-note">
              Объединение карточек подтверждает главный администратор. История
              изменений сохраняется.
            </p>
            {can(user, "holds.view") && (
              <a className="panel-bottom-link" href="#holds">
                <Milk size={17} /> Ограничения по молоку{" "}
                <ArrowRight size={16} />
              </a>
            )}
          </Card>
        )}
      </div>
      {d.as_of && (
        <div className="data-freshness">
          <Clock3 size={15} />
          Исходная история по {day(d.as_of)}. Новые записи сотрудников дополняют
          её.
        </div>
      )}
    </div>
  );
}
