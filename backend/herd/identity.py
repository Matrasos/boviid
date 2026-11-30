"""Explicit, audited identity decisions. Original cards and source rows survive."""

import re
from django.db import connection
from django.db.models import Q, F
from rest_framework.exceptions import ValidationError
from .models import (
    Animal,
    Event,
    Identifier,
    Issue,
    MilkHold,
    MergeRecord,
    Audit,
    WorkTask,
)

MERGE_FIELDS = (
    "inventory",
    "inj",
    "name",
    "birth_date",
    "sex",
    "breed",
    "group",
    "status",
    "origin",
    "mother_id",
    "father_id",
)


def identity_lock():
    # Serializes application-managed tag changes, including concurrent inserts.
    if connection.vendor == "postgresql":
        with connection.cursor() as cursor:
            cursor.execute("SELECT pg_advisory_xact_lock(841107)")


def tag(value):
    return re.sub(r"\s+", "", value or "").upper()


def snapshot(a):
    return {
        "id": str(a.pk),
        **{
            k: str(getattr(a, k)) if getattr(a, k) is not None else None
            for k in MERGE_FIELDS
        },
        "version": a.version,
        "raw": a.raw,
        "source_row": a.source_row,
    }


def canonical_ids(ids):
    return list(
        dict.fromkeys(
            str(a.merged_into_id or a.pk) for a in Animal.objects.filter(pk__in=ids)
        )
    )


def related_issues(a):
    return issues_for_animals([a.pk])


def issues_for_animals(animal_ids):
    ids = set(map(str, animal_ids))
    if not ids:
        return Issue.objects.none()
    ids.update(map(str, Animal.objects.filter(merged_into_id__in=ids).values_list("pk", flat=True)))
    # Portable for PostgreSQL and SQLite; only identity/manual cases have candidates.
    candidate_issues = [
        pk
        for pk, candidates in Issue.objects.exclude(candidates=[]).values_list(
            "pk", "candidates"
        )
        if ids.intersection(candidates)
    ]
    return Issue.objects.filter(
        Q(animal_id__in=ids) | Q(event__animal_id__in=ids) | Q(pk__in=candidate_issues)
    ).distinct()


def refresh_review(ids):
    for a in Animal.objects.filter(pk__in=ids, merged_into=None):
        a.needs_review = (
            related_issues(a).filter(status__in=["open", "deferred"]).exists()
        )
        a.save(update_fields=["needs_review"])


def merge_cards(issue, data, user, note):
    from .api import get_animal
    from .merge_workflows import capture_undo, fingerprint

    source_id, target_id = data.get("source_id"), data.get("target_id")
    if not source_id or not target_id or source_id == target_id:
        raise ValidationError("Выберите две разные карточки.")
    candidates = canonical_ids(issue.candidates)
    if source_id not in candidates or target_id not in candidates:
        raise ValidationError("Обе карточки должны быть участниками этого замечания.")
    locked = list(
        Animal.objects.select_for_update()
        .filter(pk__in=[source_id, target_id])
        .order_by("pk")
    )
    if len(locked) != 2:
        raise ValidationError("Карточка не найдена.")
    source = next(a for a in locked if str(a.pk) == source_id)
    target = next(a for a in locked if str(a.pk) == target_id)
    if source.merged_into_id or target.merged_into_id:
        raise ValidationError("Карточка уже объединена. Обновите список.")
    versions = data.get("versions", {})
    if not isinstance(versions, dict) or any(
        versions.get(str(a.pk)) != a.version for a in locked
    ):
        raise ValidationError(
            "Одна из карточек изменилась. Закройте сравнение и откройте его заново."
        )
    before = {"source": snapshot(source), "target": snapshot(target)}
    undo_data = capture_undo(source, target)
    choices = data.get("fields", {})
    if not isinstance(choices, dict) or any(
        k not in MERGE_FIELDS or v not in ("source", "target")
        for k, v in choices.items()
    ):
        raise ValidationError("Некорректный выбор полей.")
    for field in MERGE_FIELDS:
        if getattr(source, field) != getattr(target, field):
            if field not in choices:
                raise ValidationError(f"Выберите итоговое значение поля {field}.")
            if choices[field] == "source":
                setattr(target, field, getattr(source, field))
    if not target.inj:
        raise ValidationError(
            "Перед объединением укажите подтверждённую бирку в паспорте."
        )
    if any(
        tag(v) == tag(target.inj)
        for v in Animal.objects.filter(merged_into=None)
        .exclude(pk__in=[source_id, target_id])
        .values_list("inj", flat=True)
    ):
        raise ValidationError(
            "Выбранная бирка есть у третьей карточки. Сначала уточните её номер."
        )
    events = Event.objects.filter(animal_id__in=[source_id, target_id], voided_at=None)
    if target.birth_date and events.filter(date__lt=target.birth_date).exists():
        raise ValidationError(
            "Выбранная дата рождения позже событий. Сначала уточните паспорта и историю."
        )
    departure = events.filter(kind="departure").order_by("date").first()
    if departure and events.filter(date__gt=departure.date).exists():
        raise ValidationError(
            "Объединение создаст события после выбытия. Уточните, одно ли это животное."
        )
    if departure and target.status.casefold() == "в стаде":
        raise ValidationError(
            "В истории есть выбытие. Выберите соответствующий статус."
        )
    if (
        target.sex in ("male", "М", "м", "бычок")
        and events.filter(kind__in=["milk", "calving", "insemination"]).exists()
    ):
        raise ValidationError("У самца не может быть доек, осеменений или отёлов.")
    # A merge must not turn an ancestor into its own descendant.
    if (
        target.sex in ("male", "М", "м", "бычок")
        and Animal.objects.filter(mother_id__in=[source_id, target_id]).exists()
    ):
        raise ValidationError(
            "Животное с подтверждённым потомством в качестве матери не может быть самцом."
        )
    for a in locked:
        parent_id = a.mother_id
        visited = set()
        while parent_id:
            if str(parent_id) in (source_id, target_id) or parent_id in visited:
                raise ValidationError(
                    "Нельзя объединить животных с родственной связью мать–потомок."
                )
            visited.add(parent_id)
            parent = get_animal(parent_id)
            parent_id = parent.mother_id
    if target.mother_id and target.birth_date:
        mother = get_animal(target.mother_id)
        if mother.birth_date and mother.birth_date >= target.birth_date:
            raise ValidationError("Мать должна родиться раньше животного.")
    if (
        target.birth_date
        and Animal.objects.filter(
            mother_id__in=[source_id, target_id], birth_date__lte=target.birth_date
        ).exists()
    ):
        raise ValidationError("Выбранная дата рождения не согласуется с потомством.")
    moved = Event.objects.filter(animal=source).count()
    Event.objects.filter(animal=source, recorded_animal=None).update(
        recorded_animal=source
    )
    Event.objects.filter(animal=source).update(animal=target)
    MilkHold.objects.filter(animal=source).update(animal=target)
    WorkTask.objects.filter(animal=source).update(
        animal=target, version=F("version") + 1
    )
    Animal.objects.filter(mother=source).update(mother=target, version=F("version") + 1)
    # Flatten redirects; archived source records themselves remain untouched.
    Animal.objects.filter(merged_into=source).update(merged_into=target)
    for identifier in source.identifiers.all():
        Identifier.objects.get_or_create(
            animal=target,
            kind=identifier.kind,
            value=identifier.value,
            defaults={"current": False},
        )
    for kind in ("inventory", "inj"):
        for value in (
            getattr(source, kind),
            before["target"][kind],
            getattr(target, kind),
        ):
            if value:
                Identifier.objects.get_or_create(
                    animal=target, kind=kind, value=value, defaults={"current": False}
                )
        target.identifiers.filter(kind=kind).update(current=False)
        target.identifiers.filter(kind=kind, value=getattr(target, kind)).update(
            current=True
        )
    source.merged_into = target
    source.version += 1
    source.save()
    target.version += 1
    target.save()
    MergeRecord.objects.create(
        source=source,
        target=target,
        user=user,
        issue=issue,
        reason=note,
        before=before,
        choices=choices,
        moved_events=moved,
        undo_data=undo_data,
        after_state={"digest": fingerprint(source, target)},
    )
    Audit.objects.create(
        user=user,
        action="animal.merged",
        animal=target,
        details={
            "issue": issue.pk,
            "source_id": source_id,
            "before": before,
            "after": snapshot(target),
            "reason": note,
            "moved_events": moved,
        },
    )
    # Multi-card problems stay open until all candidates have a decision.
    remaining = canonical_ids(issue.candidates)
    issue.status = "resolved" if len(remaining) <= 1 else "open"
    return target
