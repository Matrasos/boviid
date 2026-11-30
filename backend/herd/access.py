"""Role presets plus individual grants/revocations, checked on every request."""

from django.contrib.auth.models import User, Group
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from rest_framework.exceptions import PermissionDenied, ValidationError, NotFound
from rest_framework.response import Response
from rest_framework.views import APIView
from .domain import role, ROLES, WRITE_KINDS, text
from .models import AccessProfile, AccessRole, BaseRoleSettings, Audit, Event

CATALOG = {
    "overview.view": "Раздел: рабочий стол",
    "animals.view": "Раздел: животные и паспорта",
    "events.view": "Раздел: история событий",
    "issues.view": "Раздел: проверка данных",
    "holds.view": "Раздел: контроль молока",
    "animals.create": "Добавлять животных",
    "animals.edit": "Изменять паспорта животных",
    "events.edit": "Исправлять доступные виды событий",
    "events.void": "Аннулировать и восстанавливать доступные виды событий",
    "calves.create": "Регистрировать телят из отёла",
    **{f"events.{key}": f"Вносить: {label.lower()}" for key, label in Event.KINDS},
    "issues.flag": "Отмечать спорные данные и комментировать",
    "holds.manage": "Подтверждать последнюю дозу и допуск молока",
    "audit.view": "Смотреть журнал действий всех сотрудников",
    "export": "Выгружать реестр",
    "tasks.view": "Раздел: план работ",
    "tasks.manage": "Создавать, назначать и изменять задачи",
    "tasks.complete": "Выполнять назначенные мне задачи",
    "insights.view": "Смотреть контроль воспроизводства и доек",
    "passport.export": "Печатать полную выписку паспорта",
}
PROTECTED = {"users.manage", "issues.resolve", "imports.manage", "operations.configure"}
PRESETS = {
    key: {f"events.{kind}" for kind in kinds}
    | {
        "issues.flag",
        "overview.view",
        "animals.view",
        "events.view",
        "issues.view",
        "holds.view",
    }
    for key, kinds in WRITE_KINDS.items()
}
PRESETS["zootechnician"] |= {"animals.create", "animals.edit", "export"}
PRESETS["veterinarian"] |= {"holds.manage"}
for key in ("zootechnician", "veterinarian", "operator"):
    PRESETS[key] |= {"events.edit", "events.void"}
for key in ("zootechnician", "operator"):
    PRESETS[key] |= {"calves.create"}
PRESETS["manager"] |= {"audit.view", "export"}
for key in ("zootechnician", "veterinarian", "operator", "manager"):
    PRESETS[key] |= {"tasks.view", "insights.view", "passport.export"}
for key in ("zootechnician", "veterinarian", "operator"):
    PRESETS[key] |= {"tasks.complete"}
for key in ("zootechnician", "veterinarian", "manager"):
    PRESETS[key] |= {"tasks.manage"}
PRESETS["admin"] = set(CATALOG) | PROTECTED


def base_role(code):
    settings = BaseRoleSettings.objects.filter(pk=code).first()
    return {
        "code": code,
        "name": settings.name if settings else ROLES[code],
        "permissions": settings.permissions if settings else sorted(PRESETS[code]),
        "version": settings.version if settings else 0,
    }


def permissions(user):
    if not user.is_active:
        return set()
    if user.is_superuser:
        return set(CATALOG) | PROTECTED
    # A legacy group named admin must never elevate a non-superuser.
    profile = AccessProfile.objects.filter(user=user).select_related("custom_role").first()
    if profile and profile.custom_role_id:
        result = set(profile.custom_role.permissions) & set(CATALOG)
    else:
        code = role(user)
        result = set(base_role(code if code != "admin" else "manager")["permissions"]) & set(CATALOG)
    for key, allowed in (profile.overrides if profile else {}).items():
        if key in CATALOG:
            if allowed:
                result.add(key)
            else:
                result.discard(key)
    if "animals.view" not in result:
        result -= {
            "animals.create",
            "animals.edit",
            "export",
            "issues.flag",
            "holds.manage",
        } | {f"events.{k}" for k in WRITE_KINDS["admin"]}
    if "events.view" not in result:
        result -= {f"events.{k}" for k in WRITE_KINDS["admin"]}
    if "issues.view" not in result:
        result.discard("issues.flag")
    if "holds.view" not in result:
        result.discard("holds.manage")
    if not {"animals.view", "events.view"}.issubset(result):
        result -= {"events.edit", "events.void", "calves.create"}
    if "events.calving" not in result:
        result.discard("calves.create")
    if "animals.view" not in result:
        result -= {
            "tasks.view",
            "tasks.manage",
            "tasks.complete",
            "insights.view",
            "passport.export",
        }
    if "tasks.view" not in result:
        result -= {"tasks.manage", "tasks.complete", "insights.view"}
    if "events.view" not in result:
        result -= {"insights.view", "passport.export"}
    return result


def require(user, key):
    if key not in permissions(user):
        raise PermissionDenied(
            "У вас нет права на это действие. Обратитесь к главному администратору."
        )


def employee_identity(user):
    r = "admin" if user.is_superuser else role(user)
    if r == "admin" and not user.is_superuser:
        r = "manager"
    p = AccessProfile.objects.filter(user=user).select_related("custom_role").first()
    if not user.is_superuser and p and p.custom_role_id:
        r = f"custom:{p.custom_role_id}"
    return {
        "id": user.id,
        "username": user.username,
        "full_name": user.get_full_name().strip(),
        "role": r,
        "role_name": "Главный администратор"
        if r == "admin"
        else (p.custom_role.name if p and p.custom_role_id else base_role(r)["name"]),
    }


def user_json(user, staff=False):
    rights = permissions(user)
    data = {
        **employee_identity(user),
        "permissions": sorted(rights),
        "write_kinds": sorted(
            k for k in WRITE_KINDS["admin"] if f"events.{k}" in rights
        ),
    }
    if staff:
        p = AccessProfile.objects.filter(user=user).first()
        data.update(
            is_active=user.is_active,
            overrides=p.overrides if p else {},
            version=p.version if p else 1,
        )
    return data


def update_user(user, data, actor, creating=False):
    before = user_json(user, True) if not creating else None
    r = data.get("role", before["role"] if before else "manager")
    custom = (
        AccessRole.objects.filter(pk=int(r.split(":")[1])).first()
        if isinstance(r, str) and r.startswith("custom:") and r.split(":")[1].isdigit()
        else None
    )
    if not isinstance(r, str) or r not in ROLES and not custom:
        raise ValidationError("Выберите существующую роль.")
    active = data.get("is_active", user.is_active)
    if not isinstance(active, bool):
        raise ValidationError("Некорректный статус сотрудника.")
    if user.pk == actor.pk and (r != "admin" or not active):
        raise ValidationError(
            "Нельзя отключить собственную учётную запись или снять с себя роль главного администратора."
        )
    if user.is_superuser and user.is_active and (r != "admin" or not active):
        if (
            not User.objects.filter(is_superuser=True, is_active=True)
            .exclude(pk=user.pk)
            .exists()
        ):
            raise ValidationError(
                "В хозяйстве должен остаться действующий главный администратор."
            )
    overrides = data.get(
        "overrides", before["overrides"] if before and r == before["role"] else {}
    )
    if not isinstance(overrides, dict) or any(
        k not in CATALOG or type(v) is not bool for k, v in overrides.items()
    ):
        raise ValidationError(
            "Некорректный набор прав. Подтверждение совпадений и управление сотрудниками доступны только главному администратору."
        )
    if creating or "full_name" in data:
        full_name = data.get("full_name")
        if not isinstance(full_name, str) or not full_name.strip():
            raise ValidationError("Укажите ФИО сотрудника.")
        full_name = full_name.strip()
        if len(full_name) > 150:
            raise ValidationError("ФИО — не более 150 символов.")
        user.first_name = full_name
        user.last_name = ""
    password = data.get("password")
    if creating and not password:
        raise ValidationError("Задайте пароль сотрудника.")
    if password:
        if not isinstance(password, str) or len(password) > 256:
            raise ValidationError("Некорректный пароль.")
        try:
            validate_password(password, user)
        except DjangoValidationError as exc:
            raise ValidationError({"password": exc.messages})
        user.set_password(password)
    user.is_superuser = r == "admin"
    user.is_staff = user.is_superuser
    user.is_active = active
    user.save()
    group, _ = Group.objects.get_or_create(name="manager" if custom else r)
    user.groups.set([group])
    profile, _ = AccessProfile.objects.get_or_create(user=user)
    profile.overrides = {} if r == "admin" else overrides
    profile.custom_role = custom
    profile.version += 0 if creating else 1
    profile.save()
    Audit.objects.create(
        user=actor,
        action="user.created" if creating else "user.updated",
        details={
            "staff_id": user.id,
            "username": user.username,
            "before": before,
            "after": user_json(user, True),
            "password_changed": bool(password),
        },
    )
    return user_json(user, True)


class Staff(APIView):
    def get(self, request):
        require(request.user, "users.manage")
        users = [user_json(u, True) for u in User.objects.order_by("username")]
        bases = [
            {**base_role(code), "members": sum(u["role"] == code for u in users)}
            for code in ROLES if code != "admin"
        ]
        customs = list(AccessRole.objects.all())
        return Response(
            {
                "users": users,
                "catalog": CATALOG,
                "roles": {
                    **{r["code"]: r["name"] for r in bases},
                    "admin": "Главный администратор",
                    **{f"custom:{r.pk}": r.name for r in customs},
                },
                "base_roles": bases,
                "custom_roles": [
                    {
                        "id": r.pk,
                        "name": r.name,
                        "permissions": r.permissions,
                        "version": r.version,
                        "members": r.members.count(),
                    }
                    for r in customs
                ],
                "presets": {
                    **{r["code"]: r["permissions"] for r in bases},
                    "admin": sorted(PRESETS["admin"]),
                    **{
                        f"custom:{r.pk}": r.permissions
                        for r in customs
                    },
                },
            }
        )

    @transaction.atomic
    def post(self, request):
        # Serialize access changes, including concurrent chief-admin changes.
        list(User.objects.select_for_update().order_by("pk"))
        require(request.user, "users.manage")
        username = text(request.data.get("username"))
        user = User(username=username)
        try:
            User._meta.get_field("username").clean(username, user)
        except DjangoValidationError as exc:
            raise ValidationError({"username": exc.messages})
        if User.objects.filter(username__iexact=username).exists():
            raise ValidationError("Этот логин уже занят.")
        return Response(update_user(user, request.data, request.user, True), status=201)


class Roles(APIView):
    @transaction.atomic
    def post(self, request):
        require(request.user, "users.manage")
        name = text(request.data.get("name"))
        rights = request.data.get("permissions")
        validate_role_name(name)
        validate_rights(rights)
        r = AccessRole.objects.create(name=name, permissions=sorted(set(rights)))
        Audit.objects.create(
            user=request.user,
            action="role.created",
            details={"role_id": r.pk, "name": name, "permissions": r.permissions},
        )
        return Response({"id": r.pk}, status=201)


def validate_rights(rights):
    if not isinstance(rights, list) or any(
        not isinstance(k, str) or k not in CATALOG for k in rights
    ):
        raise ValidationError(
            "Выберите права из списка. Главный администратор — отдельная защищённая роль."
        )


def validate_role_name(name, custom_id=None, base_code=None):
    names = [base_role(code)["name"] for code in ROLES if code not in ("admin", base_code)]
    if (
        not name or len(name) > 100
        or name.casefold() in {"главный администратор", "администратор", *(n.casefold() for n in names)}
        or AccessRole.objects.filter(name__iexact=name).exclude(pk=custom_id).exists()
    ):
        raise ValidationError("Укажите уникальное название роли до 100 символов.")


class BaseRoleDetail(APIView):
    @transaction.atomic
    def patch(self, request, code):
        require(request.user, "users.manage")
        if code == "admin":
            raise ValidationError("Главный администратор всегда имеет полный доступ.")
        if code not in ROLES:
            raise NotFound()
        name = text(request.data.get("name"))
        rights = request.data.get("permissions")
        validate_role_name(name, base_code=code)
        validate_rights(rights)
        # The initial version is 0. Lock after get_or_create to reject concurrent
        # first edits too, while preserving all existing group assignments.
        BaseRoleSettings.objects.get_or_create(
            code=code, defaults={"name": ROLES[code], "permissions": sorted(PRESETS[code])},
        )
        settings = BaseRoleSettings.objects.select_for_update().get(pk=code)
        if request.data.get("version") != settings.version:
            raise ValidationError("Роль уже изменена. Обновите страницу.")
        before = {"name": settings.name, "permissions": settings.permissions}
        settings.name = name
        settings.permissions = sorted(set(rights))
        settings.version += 1
        settings.save()
        Audit.objects.create(
            user=request.user, action="role.updated",
            details={"role_code": code, "before": before,
                     "after": {"name": settings.name, "permissions": settings.permissions}},
        )
        return Response({"ok": True})


class RoleDetail(APIView):
    @transaction.atomic
    def patch(self, request, pk):
        require(request.user, "users.manage")
        r = AccessRole.objects.select_for_update().filter(pk=pk).first()
        if not r:
            raise NotFound()
        if request.data.get("version") != r.version:
            raise ValidationError("Роль уже изменена. Обновите страницу.")
        name = text(request.data.get("name"))
        rights = request.data.get("permissions")
        validate_role_name(name, custom_id=pk)
        validate_rights(rights)
        before = {"name": r.name, "permissions": r.permissions}
        r.name, r.permissions = name, sorted(set(rights))
        r.version += 1
        r.save()
        Audit.objects.create(
            user=request.user,
            action="role.updated",
            details={
                "role_id": r.pk,
                "before": before,
                "after": {"name": name, "permissions": r.permissions},
            },
        )
        return Response({"ok": True})


class StaffDetail(APIView):
    @transaction.atomic
    def patch(self, request, pk):
        users = list(User.objects.select_for_update().order_by("pk"))
        actor = next((u for u in users if u.pk == request.user.pk), request.user)
        require(actor, "users.manage")
        user = next((u for u in users if u.pk == pk), None)
        if not user:
            raise NotFound()
        p, _ = AccessProfile.objects.get_or_create(user=user)
        if request.data.get("version") != p.version:
            raise ValidationError("Права сотрудника уже изменены. Обновите страницу.")
        result = update_user(user, request.data, actor)
        if user.pk == actor.pk and request.data.get("password"):
            from django.contrib.auth import update_session_auth_hash

            update_session_auth_hash(request, user)
        return Response(result)
