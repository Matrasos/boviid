"""One atomic, traceable migration of the nine agreed source sheets.

An inventory number is NOT an animal identity. Candidates are restricted by
birth and known departure dates. Ambiguity is retained for human review.
"""

import hashlib, re, zipfile
from collections import defaultdict, Counter
from datetime import date, datetime
from pathlib import Path
from openpyxl import load_workbook
from django.db import transaction, connection
from rest_framework.exceptions import ValidationError
from .models import Animal, Bull, Event, Identifier, ImportBatch, Issue, Audit
from .domain import text, parse_date, group_name, parse_number

SCHEMAS = {
    "Реестр": [
        "Инв. №",
        "ИНЖ",
        "Кличка",
        "Пол",
        "Порода",
        "Дата рождения",
        "Мать",
        "Отец",
        "Происхождение",
        "Номер страны происхождения",
        "Дата поступления",
        "Группа",
        "Статус",
        "Примечание",
    ],
    "Осеменения": [
        "Дата",
        "Инв. №",
        "Бык",
        "Семя с заданным полом",
        "Техник",
        "Как выявили готовность",
        "Дата УЗИ",
        "Результат УЗИ",
    ],
    "Отёлы": [
        "Дата отёла",
        "Инв. № коровы",
        "№ лактации",
        "Ход отёла",
        "Пол телёнка",
        "Вес телёнка, кг",
        "Инв. № телёнка",
        "Примечание",
    ],
    "Контрольные дойки": [
        "Animal ID",
        "Test date",
        "Milk (kg)",
        "Fat (%)",
        "Protein (%)",
        "SCC (x1000/ml)",
        "DIM",
    ],
    "Ветжурнал": [
        "Дата",
        "Животное",
        "Диагноз",
        "Препарат",
        "Доза",
        "Способ введения",
        "Курс, дн.",
        "Ожидание по молоку, дн.",
        "Ветврач",
    ],
    "Ветмероприятия": [
        "Дата",
        "ИНЖ",
        "Мероприятие",
        "Препарат / метод",
        "Серия",
        "Результат",
    ],
    "Перемещения": ["Дата", "Инв. №", "Откуда", "Куда", "Основание"],
    "Выбытие": [
        "Дата",
        "ИНЖ",
        "Инв. №",
        "Вид выбытия",
        "Причина",
        "Живой вес, кг",
        "Акт №",
    ],
    "Быки": ["Код", "Кличка", "Порода", "Поставщик", "Страна"],
}
EVENT_MAP = {
    "Осеменения": (
        "insemination",
        "Дата",
        "Инв. №",
        {
            "Бык": "bull",
            "Семя с заданным полом": "sexed",
            "Техник": "technician",
            "Как выявили готовность": "detection",
            "Дата УЗИ": "ultrasound_date",
            "Результат УЗИ": "ultrasound_result",
        },
    ),
    "Отёлы": (
        "calving",
        "Дата отёла",
        "Инв. № коровы",
        {
            "№ лактации": "lactation",
            "Ход отёла": "course",
            "Пол телёнка": "calf_sex",
            "Вес телёнка, кг": "weight",
            "Инв. № телёнка": "calf_inventory",
            "Примечание": "note",
        },
    ),
    "Контрольные дойки": (
        "milk",
        "Test date",
        "Animal ID",
        {
            "Milk (kg)": "milk_kg",
            "Fat (%)": "fat",
            "Protein (%)": "protein",
            "SCC (x1000/ml)": "scc",
            "DIM": "dim",
        },
    ),
    "Ветжурнал": (
        "treatment",
        "Дата",
        "Животное",
        {
            "Диагноз": "diagnosis",
            "Препарат": "drug",
            "Доза": "dose",
            "Способ введения": "route",
            "Курс, дн.": "course_days",
            "Ожидание по молоку, дн.": "withdrawal_days",
            "Ветврач": "vet",
        },
    ),
    "Ветмероприятия": (
        "vet",
        "Дата",
        "ИНЖ",
        {
            "Мероприятие": "procedure",
            "Препарат / метод": "drug",
            "Серия": "series",
            "Результат": "result",
        },
    ),
    "Перемещения": (
        "movement",
        "Дата",
        "Инв. №",
        {"Откуда": "from_group", "Куда": "to_group", "Основание": "reason"},
    ),
    "Выбытие": (
        "departure",
        "Дата",
        "ИНЖ",
        {
            "Вид выбытия": "departure_type",
            "Причина": "reason",
            "Живой вес, кг": "weight",
            "Акт №": "act",
        },
    ),
}


def json_value(v):
    return v.isoformat() if isinstance(v, (date, datetime)) else v


def inj_key(v):
    return re.sub(r"\s+", "", text(v)).upper()


def read_workbook(file):
    file.seek(0)
    try:
        with zipfile.ZipFile(file) as z:
            if sum(i.file_size for i in z.infolist()) > 128 * 1024 * 1024:
                raise ValidationError("Распакованный файл превышает 128 МБ.")
        file.seek(0)
        wb = load_workbook(file, read_only=True, data_only=True)
        result = {}
        for name, expected in SCHEMAS.items():
            if name not in wb.sheetnames:
                raise ValidationError(f"Отсутствует лист «{name}».")
            rows = wb[name].iter_rows(values_only=True)
            headers = [text(v) for v in next(rows)]
            if headers != expected:
                raise ValidationError(
                    f"Заголовки листа «{name}» отличаются от шаблона кейса."
                )
            result[name] = [
                (
                    n,
                    {
                        key: json_value(row[i]) if i < len(row) else None
                        for i, key in enumerate(headers)
                    },
                )
                for n, row in enumerate(rows, 2)
                if any(v is not None for v in row)
            ]
        wb.close()
        return result
    except (zipfile.BadZipFile, KeyError, StopIteration) as e:
        raise ValidationError(
            "Не удалось прочитать XLSX: повреждённый файл или пустой лист."
        ) from e


@transaction.atomic
def import_workbook(file, filename, user=None):
    # Serialize initial migrations across web workers before checking emptiness.
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(1987042101)")
    file.seek(0)
    blob = file.read(10 * 1024 * 1024 + 1)
    if len(blob) > 10 * 1024 * 1024:
        raise ValidationError("Максимальный размер файла — 10 МБ.")
    digest = hashlib.sha256(blob).hexdigest()
    previous = ImportBatch.objects.filter(sha256=digest).first()
    if previous:
        return previous, True
    if ImportBatch.objects.exists() or Animal.objects.exists():
        raise ValidationError(
            "Начальная миграция уже выполнена или есть карточки. Повтор того же файла безопасен. Обновлённый Excel требует согласования правил изменений; события добавляйте в приложении."
        )
    tables = read_workbook(file)
    batch = ImportBatch.objects.create(
        filename=Path(filename).name, sha256=digest, user=user
    )
    issues = []
    animals = []
    by_inv = defaultdict(list)
    by_inj = defaultdict(list)
    by_name = defaultdict(list)

    def issue(category, title, message, **kwargs):
        issues.append(
            Issue(
                batch=batch, category=category, title=title, message=message, **kwargs
            )
        )

    bulls = {}
    for row, r in tables["Быки"]:
        b = Bull.objects.create(
            code=text(r["Код"]),
            name=text(r["Кличка"]),
            breed=text(r["Порода"]),
            supplier=text(r["Поставщик"]),
            country=text(r["Страна"]),
            raw=r,
        )
        for key in (
            b.code,
            b.name,
            f"{b.code} {b.name}",
            f"{b.name} {b.code}",
            f"{b.name} ({b.code})",
            f"{b.code} ({b.name})",
        ):
            bulls[key.casefold()] = b
    for row, r in tables["Реестр"]:
        try:
            born = parse_date(r["Дата рождения"])
        except ValueError as e:
            raise ValidationError(f"Реестр, строка {row}: {e}")
        a = Animal(
            inventory=text(r["Инв. №"]),
            inj=text(r["ИНЖ"]),
            name=text(r["Кличка"]),
            birth_date=born,
            sex={"тёлка": "female", "бычок": "male"}.get(
                text(r["Пол"]), text(r["Пол"])
            ),
            breed=text(r["Порода"]),
            group=group_name(r["Группа"]),
            status=text(r["Статус"]),
            origin=text(r["Происхождение"]),
            source_row=row,
            batch=batch,
            raw=r,
        )
        animals.append(a)
        by_inv[a.inventory].append(a)
        if a.inj:
            by_inj[inj_key(a.inj)].append(a)
        if a.name:
            by_name[a.name.casefold()].append(a)
    Animal.objects.bulk_create(animals)
    Identifier.objects.bulk_create(
        [
            Identifier(animal=a, kind=k, value=v)
            for a in animals
            for k, v in [("inventory", a.inventory), ("inj", a.inj)]
            if v
        ]
    )
    for label, index in [("Инвентарный номер", by_inv), ("ИНЖ", by_inj)]:
        for key, values in index.items():
            if len(values) > 1:
                for a in values:
                    a.needs_review = True
                issue(
                    "identity",
                    f"{label} {key}: несколько карточек",
                    "Карточки сохранены отдельно. Проверьте повторное использование номера, дубли и перебирковку.",
                    animal=values[0],
                    candidates=[str(a.id) for a in values],
                    evidence={
                        "sheet": "Реестр",
                        "rows": [a.source_row for a in values],
                    },
                )
    for a in animals:
        if not a.inj:
            a.needs_review = True
            issue(
                "identity",
                "Отсутствует ИНЖ",
                "Нужна проверка бирки по первичному учёту.",
                animal=a,
                evidence={"sheet": "Реестр", "row": a.source_row},
            )
    departures = {}
    for _, r in tables["Выбытие"]:
        key, inv = inj_key(r["ИНЖ"]), text(r["Инв. №"])
        # A reused inventory number is not proof that an unknown tag belongs to
        # the current animal. Only mutually consistent evidence bounds its life.
        exact = by_inj.get(key, []) if key else by_inv.get(inv, [])
        if len(exact) == 1:
            d = parse_date(r["Дата"])
            if (
                d
                and (not inv or exact[0].inventory == inv)
                and (not exact[0].birth_date or exact[0].birth_date <= d)
            ):
                departures[exact[0].id] = min(departures.get(exact[0].id, d), d)

    def match(value, day, allow_name=True):
        value = text(value)
        upper = inj_key(value)
        candidates = by_inj.get(upper, []) or by_inv.get(value, [])
        if not candidates:
            combined = re.match(r"^(\d+)\s+(.+)$", value)
            if combined:
                candidates = [
                    a
                    for a in by_inv.get(combined[1], [])
                    if a.name.casefold() == combined[2].casefold()
                ]
        if not candidates and allow_name:
            candidates = by_name.get(value.casefold(), [])
        valid = [
            a
            for a in candidates
            if (not day or not a.birth_date or a.birth_date <= day)
            and (not day or not departures.get(a.id) or day <= departures[a.id])
        ]
        if len(valid) == 1:
            return valid[0], valid, ""
        if candidates:
            return (
                None,
                valid or candidates,
                "Несколько возможных животных или дата вне известного периода жизни.",
            )
        if upper.startswith("T"):
            suggestion = by_inj.get("KZ" + upper, [])
            if suggestion:
                return (
                    None,
                    suggestion,
                    "Похожий ИНЖ без префикса KZ. Нужна проверка, автоматической замены нет.",
                )
        return None, [], "Нет однозначной карточки в реестре."

    for a in animals:
        mother = text(a.raw.get("Мать"))
        father = text(a.raw.get("Отец"))
        if mother:
            m, c, reason = match(mother, a.birth_date)
            if (
                m
                and m.id != a.id
                and m.birth_date
                and a.birth_date
                and m.birth_date < a.birth_date
            ):
                a.mother = m
            else:
                issue(
                    "parent",
                    "Не определена мать",
                    reason or "Проверьте даты рождения и происхождение.",
                    animal=a,
                    candidates=[str(x.id) for x in c],
                    evidence={"value": mother, "row": a.source_row},
                )
        if father:
            a.father = bulls.get(father.casefold())
            if not a.father:
                issue(
                    "parent",
                    "Не определён отец",
                    "Значение не найдено в справочнике быков.",
                    animal=a,
                    evidence={"value": father, "row": a.source_row},
                )
    Animal.objects.bulk_update(animals, ["mother", "father", "needs_review"])
    events = []
    for sheet, (kind, date_col, id_col, mapping) in EVENT_MAP.items():
        for row, r in tables[sheet]:
            try:
                day = parse_date(r[date_col])
            except ValueError as e:
                raise ValidationError(f"{sheet}, строка {row}: {e}")
            if not day:
                raise ValidationError(f"{sheet}, строка {row}: отсутствует дата.")
            a, c, reason = match(r[id_col], day)
            if kind == "departure":
                # Both identifiers must agree; do not silently override a conflict.
                inv = text(r["Инв. №"])
                if a and inv and a.inventory != inv:
                    a = None
                    reason = "ИНЖ и инвентарный номер указывают на разные карточки."
                if not text(r[id_col]):
                    a, c, reason = match(inv, day)
            p = {field: r[key] for key, field in mapping.items()}
            for field in (
                "milk_kg",
                "fat",
                "protein",
                "scc",
                "dim",
                "lactation",
                "weight",
                "course_days",
                "withdrawal_days",
            ):
                if field in p and p[field] not in (None, ""):
                    try:
                        p[field] = parse_number(p[field])
                    except (ValueError, TypeError):
                        raise ValidationError(
                            f"{sheet}, строка {row}: неверное число в поле {field}."
                        )
            for field in ("from_group", "to_group"):
                if field in p:
                    p[field] = group_name(p[field])
            e = Event(
                animal=a,
                kind=kind,
                date=day,
                payload=p,
                raw=r,
                source_sheet=sheet,
                source_row=row,
                batch=batch,
            )
            events.append(e)
            if not a:
                issue(
                    "link",
                    f"{dict(Event.KINDS)[kind]}: {text(r[id_col]) or 'без номера'}",
                    reason,
                    event=e,
                    candidates=[str(x.id) for x in c],
                    evidence={"sheet": sheet, "row": row, "value": r[id_col]},
                )
            if kind == "calving" and text(p.get("calf_inventory")):
                calf, cc, why = match(p["calf_inventory"], day, False)
                if calf and calf.birth_date == day:
                    p["calf_id"] = str(calf.id)
                else:
                    issue(
                        "calf",
                        "Телёнок не сопоставлен с реестром",
                        "Номер телёнка не найден однозначно с датой рождения в день отёла.",
                        event=e,
                        animal=a,
                        candidates=[str(x.id) for x in cc],
                        evidence={
                            "sheet": sheet,
                            "row": row,
                            "calf": p["calf_inventory"],
                        },
                    )
    Event.objects.bulk_create(events, batch_size=2000)
    Issue.objects.bulk_create(issues, batch_size=1000)
    # Flags reflect every unresolved issue, including event and parent links.
    from .identity import refresh_review

    refresh_review()
    report = {
        "sheets": {k: len(v) for k, v in tables.items()},
        "rows": sum(len(v) for v in tables.values()),
        "animals": len(animals),
        "events": len(events),
        "linked_events": sum(e.animal_id is not None for e in events),
        "unlinked_events": sum(e.animal_id is None for e in events),
        "issues": len(issues),
        "issue_categories": dict(Counter(i.category for i in issues)),
        "as_of": max(e.date for e in events).isoformat() if events else None,
    }
    batch.report = report
    batch.save(update_fields=["report"])
    Audit.objects.create(
        user=user,
        action="import.completed",
        details={"batch": str(batch.id), "report": report},
    )
    return batch, False
