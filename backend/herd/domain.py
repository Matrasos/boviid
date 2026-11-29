import math, re
from datetime import date, datetime
from rest_framework.exceptions import ValidationError, PermissionDenied
from django.utils import timezone

ROLES = {
    "zootechnician": "Зоотехник",
    "veterinarian": "Ветврач",
    "operator": "Оператор",
    "manager": "Руководитель",
    "admin": "Администратор",
}
WRITE_KINDS = {
    "admin": {
        "insemination",
        "calving",
        "milk",
        "treatment",
        "vet",
        "movement",
        "departure",
    },
    "zootechnician": {"insemination", "calving", "movement", "departure"},
    "veterinarian": {"treatment", "vet"},
    "operator": {"milk", "calving", "movement"},
    "manager": set(),
}
GROUP_ALIASES = {
    "дойное 1": "Дойная 1",
    "дойная гр. 1": "Дойная 1",
    "дойн.1": "Дойная 1",
    "дойное 2": "Дойная 2",
    "дойная гр. 2": "Дойная 2",
    "сухостойные": "Сухостой",
    "телки 6-12 мес": "Тёлки 6–12 мес.",
    "тёлки 6-12 мес.": "Тёлки 6–12 мес.",
}


def text(v):
    if v is None:
        return ""
    if (
        isinstance(v, (float, int))
        and not isinstance(v, bool)
        and float(v).is_integer()
    ):
        return str(int(v))
    return re.sub(r"\s+", " ", str(v)).strip()


def group_name(v):
    s = text(v)
    return GROUP_ALIASES.get(s.casefold(), s)


def parse_number(v):
    value = float(re.sub(r"\s+", "", text(v)).replace(",", "."))
    if not math.isfinite(value):
        raise ValueError("Число должно быть конечным.")
    return value


def parse_date(v):
    if isinstance(v, datetime):
        return v.date()
    if isinstance(v, date):
        return v
    if not text(v):
        return None
    for fmt in (
        "%Y-%m-%d",
        "%d.%m.%Y",
        "%d.%m.%y",
        "%d/%m/%Y",
        "%Y-%m-%d %H:%M:%S",
        "%Y-%m-%dT%H:%M:%S",
    ):
        try:
            return datetime.strptime(text(v), fmt).date()
        except ValueError:
            pass
    raise ValueError(f"Не распознана дата: {text(v)}")


def role(user):
    if user.is_superuser:
        return "admin"
    return next(
        (g for g in user.groups.values_list("name", flat=True) if g in ROLES), "manager"
    )


def require_role(user, roles):
    if role(user) not in set(roles) | {"admin"}:
        raise PermissionDenied("У вашей роли нет прав на это действие.")


def validate_event(kind, data, animal, exclude_event=None):
    if kind not in WRITE_KINDS["admin"]:
        raise ValidationError("Неизвестный вид события.")
    if kind in ("insemination", "calving", "milk") and animal.sex in (
        "male",
        "М",
        "м",
        "бычок",
    ):
        raise ValidationError(
            "Это событие доступно только для самок. Проверьте выбранную карточку."
        )
    try:
        day = parse_date(data.get("date"))
    except ValueError as e:
        raise ValidationError(str(e))
    if not day:
        raise ValidationError({"date": "Укажите дату события."})
    if day > timezone.localdate():
        raise ValidationError({"date": "Фактическое событие не может быть в будущем."})
    if animal.birth_date and day < animal.birth_date:
        raise ValidationError({"date": "Событие произошло до рождения животного."})
    active = animal.events.filter(voided_at=None).exclude(pk=exclude_event)
    exits = (
        active.filter(kind="departure").order_by("date").values_list("date", flat=True)
    )
    if exits and day > exits[0]:
        raise ValidationError(
            {
                "date": "Событие позже зарегистрированного выбытия. Уточните историю животного."
            }
        )
    if kind == "departure" and active.filter(date__gt=day).exists():
        raise ValidationError(
            {
                "date": "В истории есть события позже этой даты выбытия. Сначала уточните хронологию."
            }
        )
    p = data.get("payload", {})
    if not isinstance(p, dict):
        raise ValidationError("Ожидается объект полей события.")
    p = dict(p)
    required = {
        "insemination": ["bull"],
        "calving": ["calf_sex", "lactation"],
        "milk": ["milk_kg"],
        "treatment": ["diagnosis", "drug", "dose", "course_days", "withdrawal_days"],
        "vet": ["procedure"],
        "movement": ["to_group"],
        "departure": ["reason", "departure_type"],
    }[kind]
    for field in required:
        if p.get(field) is None or not text(p.get(field)):
            raise ValidationError({field: "Обязательное поле."})
    for field in (
        "milk_kg",
        "fat",
        "protein",
        "scc",
        "weight",
        "lactation",
        "course_days",
        "withdrawal_days",
        "dim",
    ):
        if p.get(field) not in (None, ""):
            try:
                value = parse_number(p[field])
            except (TypeError, ValueError):
                raise ValidationError({field: "Введите число."})
            if not math.isfinite(value) or value < 0:
                raise ValidationError(
                    {field: "Число должно быть конечным и неотрицательным."}
                )
            if field in ("fat", "protein") and value > 100:
                raise ValidationError({field: "Процент не может превышать 100."})
            if (
                field in ("lactation", "course_days", "withdrawal_days", "dim")
                and not value.is_integer()
            ):
                raise ValidationError({field: "Введите целое число."})
            if field in ("lactation", "course_days") and value < 1:
                raise ValidationError({field: "Минимальное значение — 1."})
            p[field] = value
    if kind == "movement":
        p["to_group"] = group_name(p["to_group"])
    for field, value in p.items():
        if isinstance(value, (dict, list)) or len(str(value)) > 2000:
            raise ValidationError({field: "Слишком длинное или неверное значение."})
    return day, p
