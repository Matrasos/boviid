"""Reversible merges with a complete dependency snapshot and conflict detection."""

import hashlib
import json
from django.core.serializers.json import DjangoJSONEncoder
from django.db import transaction
from django.db.models import F
from django.utils import timezone
from rest_framework.views import APIView
from rest_framework.response import Response
from rest_framework.exceptions import ValidationError, NotFound
from .models import (
    Animal,
    Event,
    Identifier,
    MilkHold,
    MergeRecord,
    Issue,
    Audit,
    WorkTask,
)
from .access import require
from .domain import text, parse_date
from .identity import MERGE_FIELDS, identity_lock, refresh_review


def plain(value):
    return json.loads(json.dumps(value, cls=DjangoJSONEncoder))


def capture_undo(source, target):
    return plain(
        {
            "events": list(source.events.values("id", "recorded_animal_id")),
            "holds": list(
                MilkHold.objects.filter(animal=source).values_list("pk", flat=True)
            ),
            "children": list(
                Animal.objects.filter(mother=source).values_list("pk", flat=True)
            ),
            "redirects": list(
                Animal.objects.filter(merged_into=source).values_list("pk", flat=True)
            ),
            "identifiers": list(target.identifiers.values("id", "current")),
            "source_baseline": source.state_baseline,
            "tasks": list(source.work_tasks.values_list("pk", flat=True)),
            "target_baseline": target.state_baseline,
        }
    )


def fingerprint(source, target, with_tasks=True):
    ids = [source.pk, target.pk]
    value = {
        "animals": list(
            Animal.objects.filter(pk__in=ids)
            .order_by("pk")
            .values("id", *MERGE_FIELDS, "merged_into_id", "state_baseline")
        ),
        "events": list(
            Event.objects.filter(animal_id__in=ids)
            .order_by("pk")
            .values(
                "id",
                "version",
                "animal_id",
                "recorded_animal_id",
                "payload",
                "date",
                "voided_at",
            )
        ),
        "holds": list(
            MilkHold.objects.filter(animal_id__in=ids).order_by("pk").values()
        ),
        "children": list(
            Animal.objects.filter(mother_id__in=ids)
            .order_by("pk")
            .values("id", "mother_id", "version", "birth_event_id")
        ),
        "redirects": list(
            Animal.objects.filter(merged_into_id__in=ids)
            .order_by("pk")
            .values("id", "merged_into_id")
        ),
        "identifiers": list(
            Identifier.objects.filter(animal_id__in=ids).order_by("pk").values()
        ),
    }
    if with_tasks:
        value["tasks"] = list(
            WorkTask.objects.filter(animal_id__in=ids).order_by("pk").values()
        )
    return hashlib.sha256(
        json.dumps(value, cls=DjangoJSONEncoder, sort_keys=True).encode()
    ).hexdigest()


def undo_reason(record):
    if record.reverted_at:
        return "Объединение уже отменено."
    if not record.undo_data:
        return "Для старого объединения отсутствует снимок связей. Требуется ручная сверка."
    if record.source.merged_into_id != record.target_id or record.target.merged_into_id:
        return "Есть более позднее объединение. Сначала разберите его."
    with_tasks = "tasks" in record.undo_data
    if (
        not with_tasks
        and WorkTask.objects.filter(
            animal_id__in=[record.source_id, record.target_id]
        ).exists()
    ):
        return "У старого объединения нет снимка задач. Требуется ручная сверка."
    if fingerprint(record.source, record.target, with_tasks) != record.after_state.get(
        "digest"
    ):
        return "После объединения изменились паспорта, события, потомство, допуски или задачи. Автоматическая отмена заблокирована, чтобы не потерять последующие изменения."
    return ""


def merge_json(record):
    reason = undo_reason(record)
    return {
        "id": record.pk,
        "source_id": str(record.source_id),
        "source_label": record.source.inj or record.source.inventory,
        "target_id": str(record.target_id),
        "created_at": record.created_at,
        "user": record.user.username if record.user else "Система",
        "reason": record.reason,
        "moved_events": record.moved_events,
        "can_undo": not reason,
        "blocked_reason": reason,
        "reverted_at": record.reverted_at,
        "revert_reason": record.revert_reason,
    }


class UndoMerge(APIView):
    @transaction.atomic
    def post(self, request, pk):
        require(request.user, "issues.resolve")
        identity_lock()
        record = MergeRecord.objects.select_for_update().filter(pk=pk).first()
        if not record:
            raise NotFound()
        locked = list(
            Animal.objects.select_for_update()
            .filter(pk__in=[record.source_id, record.target_id])
            .order_by("pk")
        )
        source = next(a for a in locked if a.pk == record.source_id)
        target = next(a for a in locked if a.pk == record.target_id)
        record.source, record.target = source, target
        reason = text(request.data.get("reason"))
        if not 8 <= len(reason) <= 4000:
            raise ValidationError("Укажите основание отмены: от 8 до 4000 символов.")
        if request.data.get("version") != target.version:
            raise ValidationError("Паспорт уже изменён. Обновите страницу.")
        problem = undo_reason(record)
        if problem:
            raise ValidationError(problem)
        data = record.undo_data
        for event in data["events"]:
            Event.objects.filter(pk=event["id"]).update(
                animal=source, recorded_animal_id=event["recorded_animal_id"]
            )
        MilkHold.objects.filter(pk__in=data["holds"]).update(animal=source)
        WorkTask.objects.filter(pk__in=data.get("tasks", [])).update(
            animal=source, version=F("version") + 1
        )
        for child in Animal.objects.filter(pk__in=data["children"]):
            child.mother = source
            child.version += 1
            child.save()
        Animal.objects.filter(pk__in=data["redirects"]).update(merged_into=source)
        original_ids = [x["id"] for x in data["identifiers"]]
        target.identifiers.exclude(pk__in=original_ids).delete()
        for row in data["identifiers"]:
            target.identifiers.filter(pk=row["id"]).update(current=row["current"])
        for a, key in ((source, "source"), (target, "target")):
            before = record.before[key]
            for field in MERGE_FIELDS:
                value = before[field]
                if field == "birth_date":
                    value = parse_date(value)
                setattr(a, field, value)
            a.state_baseline = data[f"{key}_baseline"]
            a.version += 1
            if a == source:
                a.merged_into = None
            a.save()
        issue = Issue.objects.select_for_update().get(pk=record.issue_id)
        issue.status = "open"
        issue.animal = target
        issue.resolution = f"Объединение отменено: {reason}"
        issue.resolved_by = None
        issue.save()
        record.reverted_at = timezone.now()
        record.reverted_by = request.user
        record.revert_reason = reason
        record.save()
        refresh_review([source.pk, target.pk])
        Audit.objects.create(
            user=request.user,
            action="animal.merge_reverted",
            animal=target,
            details={
                "merge_id": record.pk,
                "source_id": str(source.pk),
                "reason": reason,
                "restored_events": len(data["events"]),
            },
        )
        return Response(
            {"ok": True, "source_id": str(source.pk), "target_id": str(target.pk)}
        )
