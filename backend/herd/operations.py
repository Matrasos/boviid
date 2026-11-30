"""Assigned work with explicit completion and explainable production checks."""

from django.contrib.auth.models import User
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db import transaction
from django.db.models import Q
from django.utils import timezone
from rest_framework.exceptions import ValidationError, NotFound, PermissionDenied
from rest_framework.response import Response
from rest_framework.views import APIView
from .models import WorkTask, FarmRules, Event, Audit
from .access import require, permissions, employee_identity
from .domain import text, parse_date
from .identity import identity_lock
from .insights import build_insights, rules, DEFAULT_RULES, RULE_LABELS, RULE_BOUNDS

CATEGORIES = {
    "general": "Уточнение данных",
    "reproduction": "Воспроизводство",
    "calving": "Родильное отделение",
    "milk": "Контрольная дойка / лаборатория",
    "vet": "Ветеринарная работа",
    "movement": "Перемещение",
    "documents": "Документы / выбытие",
}
EVENT_KINDS = {
    "reproduction": {"insemination", "vet"},
    "calving": {"calving"},
    "milk": {"milk"},
    "vet": {"treatment", "vet"},
    "movement": {"movement"},
    "documents": {"departure"},
}


def employee_label(user):
    return user.get_full_name().strip() or f"ФИО не указано · {user.username}"


def task_json(t):
    return {
        "id": t.pk,
        "animal_id": str(t.animal_id),
        "animal_label": t.animal.inj or t.animal.inventory,
        "title": t.title,
        "category": t.category,
        "due_date": t.due_date.isoformat(),
        "priority": t.priority,
        "status": t.status,
        "assignee_id": t.assignee_id,
        "assignee": employee_label(t.assignee)
        if t.assignee
        else "Не назначен",
        "description": t.description,
        "outcome": t.outcome,
        "source_key": t.source_key,
        "source_event_id": str(t.source_event_id) if t.source_event_id else None,
        "completion_event_id": str(t.completion_event_id)
        if t.completion_event_id
        else None,
        "completion_event_voided": bool(
            t.completion_event_id and t.completion_event.voided_at
        ),
        "version": t.version,
        "created_by": employee_label(t.created_by),
        "completed_by": employee_label(t.completed_by) if t.completed_by else None,
        "completed_at": t.completed_at.isoformat() if t.completed_at else None,
        "overdue": t.status in ("open", "progress")
        and t.due_date < timezone.localdate(),
    }


def task_query():
    return WorkTask.objects.select_related(
        "animal", "assignee", "created_by", "completed_by", "completion_event"
    )


def fields(t, data):
    for key, limit in (("title", 180), ("description", 4000)):
        if key in data:
            value = text(data[key])
            if len(value) > limit or (key == "title" and not value):
                raise ValidationError(
                    f"Проверьте поле {key}: максимум {limit} символов."
                )
            setattr(t, key, value)
    if "category" in data:
        if data["category"] not in CATEGORIES:
            raise ValidationError("Выберите вид работы.")
        t.category = data["category"]
    if "priority" in data:
        if data["priority"] not in ("normal", "high"):
            raise ValidationError("Выберите приоритет.")
        t.priority = data["priority"]
    if "due_date" in data:
        try:
            t.due_date = parse_date(data["due_date"])
        except (ValueError, TypeError):
            raise ValidationError("Укажите корректный срок.")
    if not t.title or not t.due_date:
        raise ValidationError("Укажите название и срок работы.")
    if "assignee_id" in data:
        value = data["assignee_id"]
        if value in (None, ""):
            t.assignee = None
        else:
            if not isinstance(value, int) or isinstance(value, bool):
                raise ValidationError("Выберите исполнителя.")
            assignee = User.objects.filter(pk=value, is_active=True).first()
            if not assignee or not (
                {"tasks.complete", "tasks.manage"} & permissions(assignee)
            ):
                raise ValidationError(
                    "Исполнитель отключён или не имеет права выполнять задачи."
                )
            t.assignee = assignee


class TaskDirectory(APIView):
    def get(self, request):
        require(request.user, "tasks.view")
        people = []
        if "tasks.manage" in permissions(request.user):
            people = [
                {**employee_identity(u), "name": employee_label(u)}
                for u in User.objects.filter(is_active=True).order_by(
                    "first_name", "last_name", "username"
                )
                if {"tasks.complete", "tasks.manage"} & permissions(u)
            ]
        return Response({"people": people, "categories": CATEGORIES})


class Tasks(APIView):
    def get(self, request):
        from .api import page

        require(request.user, "tasks.view")
        qs = task_query().order_by("due_date", "pk")
        status = request.query_params.get("status", "active")
        if status == "active":
            qs = qs.filter(status__in=["open", "progress"])
        elif status != "all":
            qs = qs.filter(status=status)
        if request.query_params.get("mine") == "1":
            qs = qs.filter(assignee=request.user)
        if request.query_params.get("animal"):
            try:
                qs = qs.filter(animal_id=request.query_params["animal"])
            except (DjangoValidationError, ValueError, TypeError):
                raise ValidationError("Некорректный идентификатор животного.")
        if request.query_params.get("category"):
            qs = qs.filter(category=request.query_params["category"])
        day = timezone.localdate()
        if request.query_params.get("due") == "overdue":
            qs = qs.filter(due_date__lt=day, status__in=["open", "progress"])
        if request.query_params.get("due") == "today":
            qs = qs.filter(due_date=day)
        if q := text(request.query_params.get("q")):
            qs = qs.filter(
                Q(title__icontains=q)
                | Q(animal__inj__icontains=q)
                | Q(animal__inventory__icontains=q)
                | Q(assignee__username__icontains=q)
                | Q(assignee__first_name__icontains=q)
                | Q(assignee__last_name__icontains=q)
            )
        result = page(qs, request, task_json)
        result["totals"] = {
            "active": WorkTask.objects.filter(status__in=["open", "progress"]).count(),
            "mine": WorkTask.objects.filter(
                status__in=["open", "progress"], assignee=request.user
            ).count(),
            "overdue": WorkTask.objects.filter(
                status__in=["open", "progress"], due_date__lt=day
            ).count(),
            "unassigned": WorkTask.objects.filter(
                status__in=["open", "progress"], assignee=None
            ).count(),
        }
        return Response(result)

    @transaction.atomic
    def post(self, request):
        from .api import get_animal

        require(request.user, "tasks.manage")
        identity_lock()
        a = get_animal(request.data.get("animal_id"), True)
        t = WorkTask(animal=a, created_by=request.user)
        signal_key = text(request.data.get("source_key"))
        if signal_key:
            require(request.user, "insights.view")
            if WorkTask.objects.filter(source_key=signal_key).exists():
                raise ValidationError(
                    "По этой подсказке уже есть задача. Откройте её в плане работ."
                )
            signal = next(
                (
                    s
                    for s in build_insights()["signals"]
                    if s["key"] == signal_key and s["animal_id"] == str(a.pk)
                ),
                None,
            )
            if not signal:
                raise ValidationError(
                    "Подсказка уже изменилась. Обновите контрольный список."
                )
            if signal["task"]:
                raise ValidationError(
                    "По этой подсказке уже есть задача. Откройте её в плане работ."
                )
            t.source_key = signal_key
            t.source_event_id = signal["source_event_id"]
        fields(t, request.data)
        t.save()
        Audit.objects.create(
            user=request.user,
            action="task.created",
            animal=a,
            details={"task_id": t.pk, "after": task_json(t)},
        )
        return Response(task_json(t), status=201)


class TaskDetail(APIView):
    @transaction.atomic
    def patch(self, request, pk):
        require(request.user, "tasks.view")
        identity_lock()
        t = WorkTask.objects.select_for_update().filter(pk=pk).first()
        if not t:
            raise NotFound()
        manager = "tasks.manage" in permissions(request.user)
        if not manager and not (
            "tasks.complete" in permissions(request.user)
            and t.assignee_id == request.user.pk
        ):
            raise PermissionDenied(
                "Изменить эту задачу может ответственный исполнитель или сотрудник с правом назначения."
            )
        if request.data.get("version") != t.version:
            raise ValidationError("Задача уже изменена. Обновите список.")
        action = request.data.get("action")
        reason = text(request.data.get("reason"))
        if not 8 <= len(reason) <= 4000:
            raise ValidationError(
                "Укажите результат или основание: от 8 до 4000 символов."
            )
        before = task_json(t)
        if action == "edit":
            if not manager:
                raise PermissionDenied("Нужно право назначения задач.")
            if t.status not in ("open", "progress"):
                raise ValidationError("Сначала верните задачу в работу.")
            fields(t, request.data)
        elif action in ("start", "complete", "cancel", "reopen"):
            if action in ("cancel", "reopen") and not manager:
                raise PermissionDenied("Нужно право назначения задач.")
            if action == "reopen":
                if t.status not in ("done", "cancelled"):
                    raise ValidationError("Задача уже в работе.")
                t.status = "open"
                t.completed_at = None
                t.completed_by = None
                t.completion_event = None
                t.outcome = ""
            else:
                if t.status not in ("open", "progress"):
                    raise ValidationError("Задача уже закрыта.")
                if action == "start":
                    t.status = "progress"
                elif action == "cancel":
                    t.status = "cancelled"
                    t.outcome = reason
                else:
                    event_id = request.data.get("completion_event_id")
                    if event_id:
                        require(request.user, "events.view")
                        try:
                            event = Event.objects.filter(
                                pk=event_id, animal=t.animal, voided_at=None
                            ).first()
                        except (DjangoValidationError, ValueError, TypeError):
                            event = None
                        if not event or (
                            t.category in EVENT_KINDS
                            and event.kind not in EVENT_KINDS[t.category]
                        ):
                            raise ValidationError(
                                "Выберите действующее событие подходящего вида из паспорта этого животного."
                            )
                        t.completion_event = event
                    t.status = "done"
                    t.outcome = reason
                    t.completed_at = timezone.now()
                    t.completed_by = request.user
        else:
            raise ValidationError("Неизвестное действие.")
        t.version += 1
        t.save()
        Audit.objects.create(
            user=request.user,
            action=f"task.{action}",
            animal=t.animal,
            details={
                "task_id": t.pk,
                "before": before,
                "after": task_json(t),
                "reason": reason,
            },
        )
        return Response(task_json(t))


class Insights(APIView):
    def get(self, request):
        require(request.user, "insights.view")
        data = build_insights()
        section = request.query_params.get("section", "reproduction")
        if section not in ("reproduction", "milk"):
            raise ValidationError("Неизвестный раздел.")
        rows = [s for s in data["signals"] if s["section"] == section]
        if q := text(request.query_params.get("q")).casefold():
            rows = [
                s
                for s in rows
                if q
                in (
                    s["animal_label"] + s["inventory"] + s["title"] + s["group"]
                ).casefold()
            ]
        if request.query_params.get("kind"):
            rows = [s for s in rows if s["kind"] == request.query_params["kind"]]
        try:
            n = max(1, int(request.query_params.get("page", 1)))
        except ValueError:
            n = 1
        return Response(
            {
                "as_of": data["as_of"],
                "latest_record": data["latest_record"],
                "summary": data["summary"],
                "rules": data["rules"],
                "count": len(rows),
                "page": n,
                "pages": max(1, (len(rows) + 29) // 30),
                "results": rows[(n - 1) * 30 : n * 30],
                "register": data[section],
                "active_females": data["active_females"],
            }
        )


class Rules(APIView):
    def get(self, request):
        require(request.user, "insights.view")
        values, version = rules()
        return Response(
            {
                "values": values,
                "version": version,
                "labels": RULE_LABELS,
                "bounds": RULE_BOUNDS,
            }
        )

    @transaction.atomic
    def patch(self, request):
        require(request.user, "operations.configure")
        identity_lock()
        row, _ = FarmRules.objects.get_or_create(pk=1)
        if request.data.get("version") != row.version:
            raise ValidationError("Настройки уже изменились.")
        values = request.data.get("values")
        if not isinstance(values, dict) or set(values) != set(DEFAULT_RULES):
            raise ValidationError("Передайте все параметры контроля.")
        for key, value in values.items():
            low, high = RULE_BOUNDS[key]
            if type(value) is not int or not low <= value <= high:
                raise ValidationError(f"{RULE_LABELS[key]}: от {low} до {high}.")
        reason = text(request.data.get("reason"))
        if not 8 <= len(reason) <= 4000:
            raise ValidationError("Укажите основание изменения параметров.")
        before = {**DEFAULT_RULES, **row.values}
        row.values = values
        row.version += 1
        row.updated_by = request.user
        row.save()
        Audit.objects.create(
            user=request.user,
            action="operations.rules_updated",
            details={"before": before, "after": values, "reason": reason},
        )
        return Response({"ok": True})
