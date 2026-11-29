import { useState } from "react";
import { UserPlus, ShieldCheck, Plus, Pencil } from "lucide-react";
import { api, useData, message } from "./api";
import type { User } from "./types";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Checkbox } from "@/components/ui/checkbox";
import {
  NativeSelect,
  NativeSelectOption,
} from "@/components/ui/native-select";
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
type AccessData = {
  users: StaffUser[];
  roles: Record<string, string>;
  presets: Record<string, string[]>;
  catalog: Record<string, string>;
  custom_roles: CustomRole[];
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
            {matrix.map(([label, keys]) => (
              <TableRow key={label}>
                <TableCell>{label}</TableCell>
                {keys.map((key, i) => (
                  <TableCell key={i}>
                    {key ? (
                      <Checkbox
                        aria-label={catalog[key]}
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
        {matrix.map(([label, keys]) => (
          <fieldset key={label}>
            <legend>{label}</legend>
            <div>
              {keys.map(
                (key, i) =>
                  key && (
                    <label key={key}>
                      <Checkbox
                        aria-label={catalog[key]}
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
  const [rev, setRev] = useState(0),
    [employee, setEmployee] = useState<StaffUser | "new" | null>(null),
    [role, setRole] = useState<CustomRole | "new" | null>(null);
  const { data, error, loading } = useData<AccessData>("/staff/", rev);
  const saved = () => {
    setEmployee(null);
    setRole(null);
    setRev((x) => x + 1);
    window.dispatchEvent(new Event("boviid-access-updated"));
  };
  return (
    <>
      <div className="page-head">
        <div>
          <div className="eyebrow">УПРАВЛЕНИЕ ХОЗЯЙСТВОМ</div>
          <h1>Сотрудники и роли</h1>
          <p>
            Каждому сотруднику — нужные разделы и действия. Все изменения прав
            сохраняются в журнале.
          </p>
        </div>
      </div>
      <ErrorMessage text={error} />
      {loading ? (
        <p role="status">Загружаем сотрудников…</p>
      ) : (
        data && (
          <Tabs defaultValue="staff">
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
                      Отключённый сотрудник не может войти и работать с данными.
                    </p>
                  </div>
                  <Button onClick={() => setEmployee("new")}>
                    <UserPlus size={16} />
                    Добавить сотрудника
                  </Button>
                </div>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Сотрудник</TableHead>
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
                          <strong>{u.full_name || u.username}</strong>
                          <div className="muted small">
                            {u.username}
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
                            aria-label={`Настроить доступ ${u.username}`}
                          >
                            <Pencil size={14} />
                            Настроить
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
                      Четыре роли из задания и главный администратор.
                      Дополнительно можно создать свои.
                    </p>
                  </div>
                  <Button onClick={() => setRole("new")}>
                    <Plus size={16} />
                    Создать роль
                  </Button>
                </div>
                <div className="role-list">
                  {Object.entries(data.roles).map(([key, name]) => {
                    const custom = data.custom_roles.find(
                      (x) => `custom:${x.id}` === key,
                    );
                    return (
                      <div className="role-item" key={key}>
                        <ShieldCheck size={20} />
                        <div>
                          <strong>{name}</strong>
                          <p>
                            {key === "admin"
                              ? "Все разделы, сотрудники и подтверждение объединения"
                              : `${data.presets[key].length} прав · ${custom ? "своя роль" : "базовая роль из задания"}`}
                          </p>
                        </div>
                        {custom ? (
                          <Button
                            variant="outline"
                            onClick={() => setRole(custom)}
                          >
                            Изменить
                          </Button>
                        ) : (
                          <details>
                            <summary>Права</summary>
                            <ul>
                              {data.presets[key]
                                .filter((k) => data.catalog[k])
                                .map((k) => (
                                  <li key={k}>{data.catalog[k]}</li>
                                ))}
                            </ul>
                          </details>
                        )}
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
      title={employee ? `Доступ · ${employee.username}` : "Новый сотрудник"}
      description="Выберите роль и при необходимости уточните права только этого сотрудника."
      onClose={onClose}
    >
      <form onSubmit={save}>
        <div className="form-grid">
          <TextField
            name="staff-name"
            label="Имя сотрудника"
            value={name}
            onChange={setName}
            maxLength={150}
          />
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
          <label className="field">
            Роль
            <NativeSelect
              aria-label="Роль сотрудника"
              value={role}
              onChange={(e) => {
                setRole(e.target.value);
                setOverrides({});
              }}
            >
              {Object.entries(data.roles).map(([key, label]) => (
                <NativeSelectOption key={key} value={key}>
                  {label}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </label>
        </div>
        <label className="checkline">
          <Checkbox
            checked={active}
            onCheckedChange={(v) => setActive(v === true)}
          />
          Сотрудник может входить в приложение
        </label>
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
}: {
  data: AccessData;
  role: CustomRole | null;
  onClose: () => void;
  onSave: () => void;
}) {
  const [name, setName] = useState(role?.name || ""),
    [rights, setRights] = useState<string[]>(role?.permissions || []),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      await api(role ? `/roles/${role.id}/` : "/roles/", {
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
        role
          ? `Изменения применятся ко всем сотрудникам этой роли (${role.members}). Индивидуальные исключения сохранятся.`
          : "Отметьте разделы и действия, которые будут доступны сотрудникам этой роли."
      }
      onClose={onClose}
    >
      <form onSubmit={save}>
        <TextField
          name="role-name"
          label="Название роли"
          value={name}
          onChange={setName}
          required
          maxLength={100}
        />
        <RightsMatrix
          rights={rights}
          setRights={setRights}
          catalog={data.catalog}
        />
        <ErrorMessage text={error} />
        <div className="modal-actions">
          <Button variant="outline" type="button" onClick={onClose}>
            Отмена
          </Button>
          <Button disabled={busy}>
            {busy ? "Сохраняем…" : "Сохранить роль"}
          </Button>
        </div>
      </form>
    </Window>
  );
}
