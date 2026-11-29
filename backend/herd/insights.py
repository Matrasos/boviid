"""Explainable work suggestions from recorded facts; never writes medical events."""

from collections import defaultdict, Counter
from datetime import timedelta
import math
from django.db.models import Max
from django.utils import timezone
from .models import Animal, Event, FarmRules, WorkTask
from .domain import parse_date, text

DEFAULT_RULES = {
    "ultrasound_days": 35,
    "gestation_days": 280,
    "precalving_days": 21,
    "milk_gap_days": 45,
    "milk_drop_percent": 20,
    "scc_attention": 400,
}
RULE_LABELS = {
    "ultrasound_days": "Проверить запись УЗИ через, дней",
    "gestation_days": "Расчётный срок от осеменения до отёла, дней",
    "precalving_days": "Подготовка к отёлу за, дней",
    "milk_gap_days": "Интервал контроля дойки, дней",
    "milk_drop_percent": "Снижение контрольного удоя, %",
    "scc_attention": "Порог внимания по соматическим клеткам, тыс./мл",
}
RULE_BOUNDS = {
    "ultrasound_days": (20, 90),
    "gestation_days": (250, 310),
    "precalving_days": (1, 60),
    "milk_gap_days": (7, 90),
    "milk_drop_percent": (5, 90),
    "scc_attention": (50, 2000),
}


def rules():
    saved = FarmRules.objects.filter(pk=1).first()
    return {
        **DEFAULT_RULES,
        **(saved.values if saved else {}),
    }, saved.version if saved else 1


def number(v):
    try:
        n = float(str(v).replace(",", "."))
        return n if math.isfinite(n) and n >= 0 else None
    except (ValueError, TypeError):
        return None


def safe_date(v):
    try:
        return parse_date(v)
    except (ValueError, TypeError):
        return None


def build_insights(on=None):
    on = on or timezone.localdate()
    params, version = rules()
    animals = list(
        Animal.objects.filter(
            merged_into=None,
            status__iexact="в стаде",
            sex__in=["female", "Ж", "ж", "тёлка"],
        ).values("id", "inj", "inventory", "group", "needs_review")
    )
    grouped = defaultdict(lambda: defaultdict(list))
    qs = Event.objects.filter(
        animal_id__in=[a["id"] for a in animals],
        voided_at=None,
        date__lte=on,
        kind__in=["insemination", "calving", "milk", "departure"],
    ).order_by("animal_id", "-date", "-created_at")
    for e in qs.values(
        "id", "animal_id", "kind", "date", "payload", "source_sheet", "source_row"
    ):
        grouped[e["animal_id"]][e["kind"]].append(e)
    signals = []
    reproduction = []
    milk = []

    def add(a, e, section, kind, title, due, why, category):
        key = f"{kind}:{a['id']}:{e['id'] if e else 'none'}"
        signals.append(
            {
                "key": key,
                "section": section,
                "kind": kind,
                "title": title,
                "due_date": due.isoformat(),
                "animal_id": str(a["id"]),
                "animal_label": a["inj"] or a["inventory"],
                "inventory": a["inventory"],
                "group": a["group"],
                "needs_review": a["needs_review"],
                "source_event_id": str(e["id"]) if e else None,
                "source_date": e["date"].isoformat() if e else None,
                "source_sheet": e["source_sheet"] if e else "",
                "source_row": e["source_row"] if e else None,
                "why": why,
                "category": category,
            }
        )

    for a in animals:
        g = grouped[a["id"]]
        if g["departure"]:
            # Inconsistent active status must be resolved before planning procedures.
            add(
                a,
                g["departure"][0],
                "reproduction",
                "status_conflict",
                "Проверить статус животного",
                on,
                "В паспорте «в стаде», но записано выбытие. Производственные сроки не рассчитаны.",
                "general",
            )
            continue
        calving = g["calving"][0] if g["calving"] else None
        ai = g["insemination"][0] if g["insemination"] else None
        base = {
            "animal_id": str(a["id"]),
            "animal_label": a["inj"] or a["inventory"],
            "group": a["group"],
            "needs_review": a["needs_review"],
        }
        if ai and (not calving or ai["date"] > calving["date"]):
            p = ai["payload"]
            result = text(p.get("ultrasound_result")).casefold()
            scan = safe_date(p.get("ultrasound_date"))
            expected = None
            duplicate = sum(e["date"] == ai["date"] for e in g["insemination"]) > 1
            if (
                duplicate
                or (scan and (scan < ai["date"] or scan > on))
                or (result and not scan)
            ):
                state = "Проверить исходные сведения"
                add(
                    a,
                    ai,
                    "reproduction",
                    "reproduction_data",
                    state,
                    on,
                    "Несколько осеменений в один день либо результат УЗИ без корректной даты. Прогноз не строится.",
                    "general",
                )
            elif result in ("стельная", "стельна", "pregnant", "+"):
                state = "Стельность указана в УЗИ"
                expected = ai["date"] + timedelta(days=params["gestation_days"])
                due = expected - timedelta(days=params["precalving_days"])
                if expected < on:
                    add(
                        a,
                        ai,
                        "reproduction",
                        "calving_followup",
                        "Уточнить исход отёла",
                        expected,
                        f"Расчётная дата {expected:%d.%m.%Y} прошла, более поздний отёл не записан. Это может быть пропуск истории, а не задержка отёла.",
                        "calving",
                    )
                elif due <= on + timedelta(days=30):
                    add(
                        a,
                        ai,
                        "reproduction",
                        "precalving",
                        "Проверить подготовку к отёлу",
                        due,
                        f"В последнем УЗИ указана стельность. Ориентир отёла {expected:%d.%m.%Y}: дата осеменения + {params['gestation_days']} дней. Подтвердите план у специалиста.",
                        "calving",
                    )
            elif result in (
                "яловая",
                "нестельная",
                "не стельная",
                "отрицательный",
                "open",
                "-",
            ):
                state = "Стельность не подтверждена"
                add(
                    a,
                    ai,
                    "reproduction",
                    "open_review",
                    "Передать зоотехнику результат УЗИ",
                    scan or on,
                    "В последней записи результат отрицательный; более позднего осеменения или отёла нет. Следующее действие определяет специалист.",
                    "reproduction",
                )
            elif result:
                state = "Результат требует уточнения"
                add(
                    a,
                    ai,
                    "reproduction",
                    "reproduction_data",
                    state,
                    on,
                    "Текст результата не распознан однозначно. Автоматического вывода о стельности нет.",
                    "general",
                )
            else:
                state = "Нет результата УЗИ"
                due = ai["date"] + timedelta(days=params["ultrasound_days"])
                if due <= on + timedelta(days=30):
                    add(
                        a,
                        ai,
                        "reproduction",
                        "ultrasound",
                        "Проверить результат УЗИ",
                        due,
                        f"После последнего осеменения не записан результат. Срок задачи — через {params['ultrasound_days']} дней по настройке хозяйства; отсутствие записи не означает, что осмотр не проводился.",
                        "reproduction",
                    )
            reproduction.append(
                {
                    **base,
                    "source_event_id": str(ai["id"]),
                    "insemination_date": ai["date"].isoformat(),
                    "ultrasound_date": scan.isoformat() if scan else None,
                    "ultrasound_result": p.get("ultrasound_result"),
                    "state": state,
                    "expected_calving": expected.isoformat() if expected else None,
                }
            )
        samples = g["milk"]
        latest = samples[0] if samples else None
        lactating = a["group"].casefold().startswith(("дойн", "раздой", "новотель"))
        if not latest:
            if lactating:
                add(
                    a,
                    None,
                    "milk",
                    "missing_milk",
                    "Проверить наличие контрольной дойки",
                    on,
                    "Животное в дойной группе, но связанных контрольных измерений нет. Сначала проверьте неподвязанные записи.",
                    "milk",
                )
            continue
        age = (on - latest["date"]).days
        previous = samples[1] if len(samples) > 1 else None
        current_kg = number(latest["payload"].get("milk_kg"))
        old_kg = number(previous["payload"].get("milk_kg")) if previous else None
        scc = number(latest["payload"].get("scc"))
        drop = None
        comparable = bool(
            previous
            and calving
            and previous["date"] >= calving["date"]
            and 0 < (latest["date"] - previous["date"]).days <= params["milk_gap_days"]
            and old_kg
            and current_kg is not None
        )
        if comparable:
            drop = round((old_kg - current_kg) / old_kg * 100, 1)
        fresh = age <= params["milk_gap_days"]
        if lactating and not fresh:
            add(
                a,
                latest,
                "milk",
                "milk_gap",
                "Уточнить очередную контрольную дойку",
                latest["date"] + timedelta(days=params["milk_gap_days"]),
                f"Последнее измерение {latest['date']:%d.%m.%Y}, прошло {age} дней. Это проверка полноты данных, а не факт отсутствия доения.",
                "milk",
            )
        if (
            fresh
            and lactating
            and drop is not None
            and drop >= params["milk_drop_percent"]
        ):
            add(
                a,
                latest,
                "milk",
                "milk_drop",
                "Проверить снижение контрольного удоя",
                on,
                f"Два измерения одной известной лактации: {old_kg:g} → {current_kg:g} кг/сут.; снижение {drop:g}%. Порог внимания {params['milk_drop_percent']}%. Причину проверяет специалист.",
                "milk",
            )
        if fresh and scc is not None and scc >= params["scc_attention"]:
            add(
                a,
                latest,
                "milk",
                "scc",
                "Проверить лабораторный результат",
                on,
                f"Соматические клетки: {scc:g} тыс./мл; установленный порог внимания {params['scc_attention']}. Это не диагноз и не разрешение реализации молока.",
                "milk",
            )
        milk.append(
            {
                **base,
                "date": latest["date"].isoformat(),
                "milk_kg": current_kg,
                "previous_kg": old_kg,
                "previous_date": previous["date"].isoformat() if previous else None,
                "scc": scc,
                "drop_percent": drop,
                "fresh": fresh,
                "comparison_note": "Одна известная лактация"
                if comparable
                else "Недостаточно сопоставимых измерений одной лактации",
            }
        )
    existing = {
        f"{t.source_key.split(':')[0]}:{t.animal_id}:{t.source_event_id or 'none'}": {
            "id": t.pk,
            "status": t.status,
        }
        for t in WorkTask.objects.exclude(source_key="").order_by("pk")
    }
    for s in signals:
        s["task"] = existing.get(s["key"])
    signals.sort(key=lambda s: (s["due_date"], s["animal_label"], s["kind"]))
    latest = Event.objects.filter(voided_at=None, date__lte=on).aggregate(
        date=Max("date")
    )["date"]
    return {
        "as_of": on.isoformat(),
        "latest_record": latest.isoformat() if latest else None,
        "rules": params,
        "rules_version": version,
        "signals": signals,
        "reproduction": reproduction,
        "milk": milk,
        "summary": dict(Counter(s["section"] for s in signals)),
        "active_females": len(animals),
    }
