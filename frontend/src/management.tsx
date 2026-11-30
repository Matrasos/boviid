import { PageHeader } from "@/components/page-header";
import { useRef, useState } from "react";
import { UserPlus, ShieldCheck, Plus, Pencil, ChevronDown } from "lucide-react";
import { api, useData, message } from "./api";
import type { User } from "./types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import { AppSelect, AppSelectOption } from "@/components/app-select";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Window, TextField, ErrorMessage } from "@/components/workflow-ui";
import { FieldLabel } from "@/components/field-label";

type StaffUser = User & {
  is_active: boolean;
  overrides: Record<string, boolean>;
  version: number;
};
type CustomRole = {
  id: number;
  name: string;
  permissions: string[];
  version: number;
  members: number;
};
type BaseRole = Omit<CustomRole, "id"> & { code: string };
type ManagedRole = Omit<CustomRole, "id"> & {
  key: string;
  endpoint: string;
  locked?: boolean;
};
type AccessData = {
  users: StaffUser[];
  roles: Record<string, string>;
  presets: Record<string, string[]>;
  catalog: Record<string, string>;
  custom_roles: CustomRole[];
  base_roles: BaseRole[];
};
const matrix: [string, (string | null)[]][] = [
  ["Рабочий стол", ["overview.view", null, null, null]],
  [
    "Животные и паспорта",
    ["animals.view", "animals.create", "animals.edit", "export"],
  ],
  ["История событий", ["events.view", null, "events.edit", null]],
  ["Аннулирование и восстановление событий", [null, null, "events.void", null]],
  ["Паспорта телят из отёла", [null, "calves.create", null, null]],
  ["Осеменения", [null, "events.insemination", null, null]],
  ["Отёлы", [null, "events.calving", null, null]],
  ["Контрольные дойки", [null, "events.milk", null, null]],
  ["Лечение", [null, "events.treatment", null, null]],
  ["Вакцинации и ветмероприятия", [null, "events.vet", null, null]],
  ["Перемещения", [null, "events.movement", null, null]],
  ["Выбытие", [null, "events.departure", null, null]],
  ["Проверка данных", ["issues.view", "issues.flag", null, null]],
  ["Контроль молока", ["holds.view", null, "holds.manage", null]],
  ["Журнал действий сотрудников", ["audit.view", null, null, null]],
  ["План работ и назначение", ["tasks.view", null, "tasks.manage", null]],
  ["Выполнение своих задач", [null, null, "tasks.complete", null]],
  ["Контроль воспроизводства и доек", ["insights.view", null, null, null]],
  ["Полная выписка паспорта", [null, null, null, "passport.export"]],
];
function dependencies(key: string) {
  if (["tasks.manage", "tasks.complete"].includes(key))
    return ["tasks.view", "animals.view"];
  if (key === "tasks.view") return ["animals.view"];
  if (key === "insights.view")
    return ["tasks.view", "animals.view", "events.view"];
  if (key === "passport.export") return ["animals.view", "events.view"];
  if (key.startsWith("events.") && key !== "events.view")
    return ["events.view", "animals.view"];
  if (["animals.create", "animals.edit", "export"].includes(key))
    return ["animals.view"];
  if (key === "calves.create")
    return ["events.calving", "events.view", "animals.view"];
  if (key === "holds.manage") return ["holds.view", "animals.view"];
  if (key === "issues.flag") return ["issues.view", "animals.view"];
  return [];
}
function RightsMatrix({
  rights,
  setRights,
  catalog,
  locked = false,
}: {
  rights: string[];
  setRights: (r: string[]) => void;
  catalog: Record<string, string>;
  locked?: boolean;
}) {
  const rows: typeof matrix = locked
    ? [
        ...matrix,
        ["Сотрудники и роли", [null, null, "users.manage", null]],
        [
          "Решение спорных данных и объединение",
          [null, null, "issues.resolve", null],
        ],
        ["Управление исходными данными", [null, null, "imports.manage", null]],
        [
          "Настройка производственного контроля",
          [null, null, "operations.configure", null],
        ],
      ]
    : matrix;
  const toggle = (key: string, enabled: boolean) => {
    const next = new Set(rights);
    if (enabled) {
      next.add(key);
      dependencies(key).forEach((x) => next.add(x));
    } else {
      next.delete(key);
      Object.keys(catalog)
        .filter((x) => dependencies(x).includes(key))
        .forEach((x) => next.delete(x));
    }
    setRights([...next]);
  };
  return (
    <div className="rights-matrix">
      <div className="rights-table">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Раздел</TableHead>
              <TableHead>Просмотр</TableHead>
              <TableHead>Добавление</TableHead>
              <TableHead>Изменение</TableHead>
              <TableHead>Выгрузка</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {rows.map(([label, keys]) => (
              <TableRow key={label}>
                <TableCell>{label}</TableCell>
                {keys.map((key, i) => (
                  <TableCell key={i}>
                    {key ? (
                      <Checkbox
                        aria-label={catalog[key] || label}
                        checked={locked || rights.includes(key)}
                        disabled={locked}
                        onCheckedChange={(v) => toggle(key, v === true)}
                      />
                    ) : (
                      <span className="muted">—</span>
                    )}
                  </TableCell>
                ))}
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <div className="rights-mobile">
        {rows.map(([label, keys]) => (
          <fieldset key={label}>
            <legend>{label}</legend>
            <div>
              {keys.map(
                (key, i) =>
                  key && (
                    <label key={key}>
                      <Checkbox
                        aria-label={catalog[key] || label}
                        checked={locked || rights.includes(key)}
                        disabled={locked}
                        onCheckedChange={(v) => toggle(key, v === true)}
                      />
                      {["Просмотр", "Добавление", "Изменение", "Выгрузка"][i]}
                    </label>
                  ),
              )}
            </div>
          </fieldset>
        ))}
      </div>
      <p className="small muted">
        «Проверка данных → Добавление» позволяет отметить проблему и оставить
        комментарий. «Контроль молока → Изменение» — подтвердить дозу и допуск.
        Исправление и аннулирование применяются только к разрешённым видам
        событий. Объединение, окончательные решения, роли и сотрудники доступны
        только главному администратору.
      </p>
    </div>
  );
}

export function StaffPage({ current }: { current: User }) {
  const [activeTab, setActiveTab] = useState("staff"),
    [rev, setRev] = useState(0),
    [employee, setEmployee] = useState<StaffUser | "new" | null>(null),
    [role, setRole] = useState<ManagedRole | "new" | null>(null);
  const roleTrigger = useRef<HTMLButtonElement | null>(null);
  const { data, error, loading } = useData<AccessData>("/staff/", rev);
  const saved = () => {
    setEmployee(null);
    setRole(null);
    setRev((x) => x + 1);
    window.dispatchEvent(new Event("boviid-access-updated"));
  };
  return (
    <>
      <PageHeader title="Сотрудники и роли">
        {data &&
          !loading &&
          (activeTab === "staff" ? (
            <Button onClick={() => setEmployee("new")}>
              <UserPlus size={16} />
              Добавить сотрудника
            </Button>
          ) : (
            <Button
              onClick={(e) => {
                roleTrigger.current = e.currentTarget;
                setRole("new");
              }}
            >
              <Plus size={16} />
              Создать роль
            </Button>
          ))}
      </PageHeader>
      <ErrorMessage text={error} />
      {loading ? (
        <p role="status">Загружаем сотрудников…</p>
      ) : (
        data && (
          <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList>
              <TabsTrigger value="staff">
                Сотрудники · {data.users.length}
              </TabsTrigger>
              <TabsTrigger value="roles">Роли и доступы</TabsTrigger>
            </TabsList>
            <TabsContent value="staff">
              <section className="panel">
                <div className="section-head">
                  <div>
                    <h2>Команда хозяйства</h2>
                    <p>
                      Учётные записи сотрудников: ФИО, роль и доступ к входу.
                    </p>
                  </div>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>ФИО</TableHead>
                      <TableHead>Роль</TableHead>
                      <TableHead>Статус</TableHead>
                      <TableHead>Доступ</TableHead>
                      <TableHead />
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {data.users.map((u) => (
                      <TableRow key={u.id}>
                        <TableCell>
                          <strong>{u.full_name || "ФИО не указано"}</strong>
                          <div className="muted small">
                            Логин: {u.username}
                            {u.id === current.id && " · это вы"}
                          </div>
                        </TableCell>
                        <TableCell>{u.role_name}</TableCell>
                        <TableCell>
                          <Badge
                            variant={u.is_active ? "secondary" : "outline"}
                          >
                            {u.is_active ? "Активен" : "Отключён"}
                          </Badge>
                        </TableCell>
                        <TableCell>
                          {u.role === "admin"
                            ? "Все права"
                            : Object.keys(u.overrides).length
                              ? "Индивидуальные права"
                              : "По роли"}
                        </TableCell>
                        <TableCell>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setEmployee(u)}
                            aria-label={`Изменить сотрудника ${u.full_name || u.username}`}
                          >
                            <Pencil size={14} />
                            Изменить
                          </Button>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </section>
            </TabsContent>
            <TabsContent value="roles">
              <section className="panel">
                <div className="section-head">
                  <div>
                    <h2>Роли хозяйства</h2>
                    <p>
                      Роль — название и набор прав. Её можно назначить
                      нескольким сотрудникам.
                    </p>
                  </div>
                </div>
                <div className="role-list">
                  {Object.entries(data.roles).map(([key, name]) => {
                    const custom = data.custom_roles.find(
                      (x) => `custom:${x.id}` === key,
                    );
                    const base = data.base_roles.find((x) => x.code === key);
                    const definition: ManagedRole = {
                      key,
                      name,
                      permissions: data.presets[key],
                      version: custom?.version ?? base?.version ?? 0,
                      members:
                        custom?.members ??
                        base?.members ??
                        data.users.filter((u) => u.role === key).length,
                      endpoint: custom
                        ? `/roles/${custom.id}/`
                        : `/roles/base/${key}/`,
                      locked: key === "admin",
                    };
                    return (
                      <div className="role-item" key={key}>
                        <ShieldCheck size={20} />
                        <div>
                          <strong>{name}</strong>
                          <p>
                            {key === "admin"
                              ? "Все разделы, сотрудники и подтверждение объединения"
                              : `Прав: ${definition.permissions.length} · Сотрудников: ${definition.members}`}
                          </p>
                        </div>
                        <Button
                          variant="outline"
                          aria-label={`Изменить роль «${name}»`}
                          onClick={(e) => {
                            roleTrigger.current = e.currentTarget;
                            setRole(definition);
                          }}
                        >
                          <Pencil size={16} aria-hidden="true" />
                          Изменить
                        </Button>
                      </div>
                    );
                  })}
                </div>
              </section>
            </TabsContent>
          </Tabs>
        )
      )}
      {data && employee && (
        <StaffForm
          data={data}
          employee={employee === "new" ? null : employee}
          onClose={() => setEmployee(null)}
          onSave={saved}
        />
      )}
      {data && role && (
        <RoleForm
          data={data}
          role={role === "new" ? null : role}
          onClose={() => setRole(null)}
          onSave={saved}
          onCloseAutoFocus={(e) => {
            if (roleTrigger.current?.isConnected) {
              e.preventDefault();
              roleTrigger.current.focus();
            }
          }}
        />
      )}
    </>
  );
}

function StaffForm({
  data,
  employee,
  onClose,
  onSave,
}: {
  data: AccessData;
  employee: StaffUser | null;
  onClose: () => void;
  onSave: () => void;
}) {
  const [username, setUsername] = useState(employee?.username || ""),
    [name, setName] = useState(employee?.full_name || ""),
    [password, setPassword] = useState(""),
    [role, setRole] = useState(employee?.role || "operator"),
    [active, setActive] = useState(employee?.is_active ?? true),
    [overrides, setOverrides] = useState<Record<string, boolean>>(
      employee?.overrides || {},
    ),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const base = data.presets[role] || [],
    rights = Object.keys(data.catalog).filter(
      (k) => overrides[k] ?? base.includes(k),
    );
  const changeRights = (selected: string[]) =>
    setOverrides(
      Object.fromEntries(
        Object.keys(data.catalog)
          .filter((k) => selected.includes(k) !== base.includes(k))
          .map((k) => [k, selected.includes(k)]),
      ),
    );
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(employee ? `/staff/${employee.id}/` : "/staff/", {
        method: employee ? "PATCH" : "POST",
        body: JSON.stringify({
          username,
          full_name: name,
          password,
          role,
          is_active: active,
          overrides,
          version: employee?.version,
        }),
      });
      onSave();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title={employee ? "Изменить сотрудника" : "Новый сотрудник"}
      description="Укажите ФИО, назначьте роль и настройте вход в приложение."
      onClose={onClose}
    >
      <form className="staff-form" onSubmit={save}>
        <div className="form-grid">
          <TextField
            name="staff-name"
            label="ФИО"
            value={name}
            onChange={setName}
            maxLength={150}
            required
          />
          <div className="field">
            <FieldLabel htmlFor="staff-role" label="Роль" required />
            <AppSelect
              id="staff-role"
              aria-label="Роль сотрудника"
              required
              value={role}
              onValueChange={(value) => {
                setRole(value);
                setOverrides({});
              }}
            >
              {Object.entries(data.roles).map(([key, label]) => (
                <AppSelectOption key={key} value={key}>
                  {label}
                </AppSelectOption>
              ))}
            </AppSelect>
          </div>
        </div>
        <section
          className="staff-login-section"
          aria-labelledby="staff-login-heading"
        >
          <h3 id="staff-login-heading">Вход в систему</h3>
          <div className="form-grid">
            <TextField
              name="staff-login"
              label="Логин"
              value={username}
              onChange={setUsername}
              required
              disabled={!!employee}
            />
            <TextField
              name="staff-password"
              label={
                employee
                  ? "Новый пароль (если нужно сменить)"
                  : "Пароль (от 10 символов)"
              }
              type="password"
              autoComplete="new-password"
              value={password}
              onChange={setPassword}
              minLength={10}
              required={!employee}
            />
          </div>
          <label className="checkline">
            <Checkbox
              checked={active}
              onCheckedChange={(v) => setActive(v === true)}
            />
            Сотрудник может входить в приложение
          </label>
        </section>
        <details className="staff-rights-details">
          <summary>
            <span>
              Индивидуальные права
              {Object.keys(overrides).length > 0 &&
                ` · исключения: ${Object.keys(overrides).length}`}
            </span>
            <ChevronDown size={16} />
          </summary>
          <p className="muted small">
            По умолчанию сотрудник получает права своей роли. Здесь можно
            настроить исключения только для него.
          </p>
          <div className="section-head">
            <h3>Доступ к разделам и действиям</h3>
            {role !== "admin" && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => setOverrides({})}
              >
                Вернуть права роли
              </Button>
            )}
          </div>
          {role === "admin" && (
            <p className="notice">
              Главный администратор всегда имеет полный доступ, подтверждает
              объединение карточек и управляет сотрудниками.
            </p>
          )}
          <RightsMatrix
            rights={rights}
            setRights={changeRights}
            catalog={data.catalog}
            locked={role === "admin"}
          />
        </details>
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy}>
            {busy ? "Сохраняем…" : "Сохранить сотрудника"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
function RoleForm({
  data,
  role,
  onClose,
  onSave,
  onCloseAutoFocus,
}: {
  data: AccessData;
  role: ManagedRole | null;
  onClose: () => void;
  onSave: () => void;
  onCloseAutoFocus?: React.ComponentProps<typeof Window>["onCloseAutoFocus"];
}) {
  const [name, setName] = useState(role?.name || ""),
    [rights, setRights] = useState<string[]>(role?.permissions || []),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const locked = !!role?.locked;
  async function save(e: React.FormEvent) {
    e.preventDefault();
    if (locked || busy) return;
    setBusy(true);
    setError("");
    try {
      await api(role ? role.endpoint : "/roles/", {
        method: role ? "PATCH" : "POST",
        body: JSON.stringify({
          name,
          permissions: rights,
          version: role?.version,
        }),
      });
      onSave();
    } catch (e) {
      setError(message(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <Window
      title={role ? "Изменить роль" : "Создать роль"}
      description={
        locked
          ? "Главный администратор всегда имеет полный доступ. Название и права этой роли закреплены."
          : role
            ? `Изменения применятся ко всем сотрудникам этой роли (${role.members}). Индивидуальные исключения сохранятся.`
            : "Отметьте разделы и действия, которые будут доступны сотрудникам этой роли."
      }
      onClose={onClose}
      onCloseAutoFocus={onCloseAutoFocus}
    >
      <form onSubmit={save}>
        <TextField
          name="role-name"
          label="Название роли"
          value={name}
          onChange={setName}
          required
          maxLength={100}
          disabled={locked || busy}
        />
        <RightsMatrix
          rights={rights}
          setRights={setRights}
          catalog={data.catalog}
          locked={locked}
        />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            {locked ? "Закрыть" : "Отмена"}
          </Button>
          {!locked && (
            <Button disabled={busy}>
              {busy ? "Сохраняем…" : "Сохранить роль"}
            </Button>
          )}
        </div>
      </form>
    </Window>
  );
}
