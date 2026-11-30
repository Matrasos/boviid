import uuid
from django.conf import settings
from django.db import models


class ImportBatch(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    filename = models.CharField(max_length=255)
    sha256 = models.CharField(max_length=64, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    report = models.JSONField(default=dict)


class Bull(models.Model):
    code = models.CharField(max_length=80, unique=True)
    name = models.CharField(max_length=120)
    breed = models.CharField(max_length=120, blank=True)
    supplier = models.CharField(max_length=200, blank=True)
    country = models.CharField(max_length=120, blank=True)
    raw = models.JSONField(default=dict)


class Animal(models.Model):
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    inventory = models.CharField(max_length=80, db_index=True)
    inj = models.CharField(max_length=80, blank=True, db_index=True)
    name = models.CharField(max_length=120, blank=True, db_index=True)
    birth_date = models.DateField(null=True)
    sex = models.CharField(max_length=16, default="female")
    breed = models.CharField(max_length=120, blank=True)
    group = models.CharField(max_length=120, blank=True, db_index=True)
    status = models.CharField(max_length=40, default="в стаде", db_index=True)
    origin = models.CharField(max_length=200, blank=True)
    mother = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.SET_NULL,
        related_name="offspring",
    )
    father = models.ForeignKey(Bull, null=True, blank=True, on_delete=models.SET_NULL)
    raw = models.JSONField(default=dict)
    source_row = models.PositiveIntegerField(null=True)
    batch = models.ForeignKey(ImportBatch, null=True, on_delete=models.PROTECT)
    needs_review = models.BooleanField(default=False)
    updated_at = models.DateTimeField(auto_now=True)
    version = models.PositiveIntegerField(default=1)
    state_baseline = models.JSONField(default=dict)
    birth_event = models.ForeignKey(
        "Event", null=True, on_delete=models.PROTECT, related_name="registered_calves"
    )
    merged_into = models.ForeignKey(
        "self",
        null=True,
        blank=True,
        on_delete=models.PROTECT,
        related_name="merged_cards",
    )


class Identifier(models.Model):
    animal = models.ForeignKey(
        Animal, on_delete=models.CASCADE, related_name="identifiers"
    )
    kind = models.CharField(max_length=16)
    value = models.CharField(max_length=120, db_index=True)
    current = models.BooleanField(default=True)
    recorded_at = models.DateTimeField(auto_now_add=True)


class Event(models.Model):
    KINDS = [
        ("insemination", "Осеменение"),
        ("calving", "Отёл"),
        ("milk", "Контрольная дойка"),
        ("treatment", "Лечение"),
        ("vet", "Ветмероприятие"),
        ("movement", "Перемещение"),
        ("departure", "Выбытие"),
    ]
    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    animal = models.ForeignKey(
        Animal, null=True, on_delete=models.PROTECT, related_name="events"
    )
    kind = models.CharField(max_length=24, choices=KINDS, db_index=True)
    date = models.DateField(db_index=True)
    payload = models.JSONField(default=dict)
    raw = models.JSONField(default=dict)
    source_sheet = models.CharField(max_length=100, blank=True)
    source_row = models.PositiveIntegerField(null=True)
    batch = models.ForeignKey(ImportBatch, null=True, on_delete=models.PROTECT)
    author = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)
    recorded_animal = models.ForeignKey(
        Animal, null=True, on_delete=models.PROTECT, related_name="original_events"
    )
    version = models.PositiveIntegerField(default=1)
    voided_at = models.DateTimeField(null=True)
    void_reason = models.TextField(blank=True)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
        related_name="event_updates",
    )
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        indexes = [models.Index(fields=["animal", "date"])]
        constraints = [
            models.UniqueConstraint(
                fields=["batch", "source_sheet", "source_row"],
                name="one_event_per_source_row",
            )
        ]


class Issue(models.Model):
    category = models.CharField(max_length=40)
    title = models.CharField(max_length=240)
    message = models.TextField()
    status = models.CharField(max_length=16, default="open", db_index=True)
    event = models.ForeignKey(Event, null=True, on_delete=models.PROTECT)
    animal = models.ForeignKey(Animal, null=True, on_delete=models.PROTECT)
    batch = models.ForeignKey(ImportBatch, null=True, on_delete=models.PROTECT)
    candidates = models.JSONField(default=list)
    evidence = models.JSONField(default=dict)
    resolution = models.TextField(blank=True)
    resolved_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    updated_at = models.DateTimeField(auto_now=True)


class Audit(models.Model):
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    action = models.CharField(max_length=80)
    animal = models.ForeignKey(Animal, null=True, on_delete=models.SET_NULL)
    details = models.JSONField(default=dict)
    created_at = models.DateTimeField(auto_now_add=True)


class MilkHold(models.Model):
    event = models.OneToOneField(Event, on_delete=models.PROTECT)
    animal = models.ForeignKey(Animal, on_delete=models.PROTECT)
    last_dose = models.DateTimeField(null=True)
    days = models.PositiveIntegerField()
    released_at = models.DateTimeField(null=True)
    released_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    release_note = models.TextField(blank=True)


class BaseRoleSettings(models.Model):
    code = models.CharField(max_length=32, primary_key=True)
    name = models.CharField(max_length=100)
    permissions = models.JSONField(default=list)
    version = models.PositiveIntegerField(default=0)


class AccessRole(models.Model):
    name = models.CharField(max_length=100, unique=True)
    permissions = models.JSONField(default=list)
    version = models.PositiveIntegerField(default=1)


class AccessProfile(models.Model):
    user = models.OneToOneField(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name="access_profile",
    )
    overrides = models.JSONField(default=dict)
    version = models.PositiveIntegerField(default=1)
    custom_role = models.ForeignKey(
        AccessRole, null=True, on_delete=models.PROTECT, related_name="members"
    )


class MergeRecord(models.Model):
    source = models.ForeignKey(
        Animal, on_delete=models.PROTECT, related_name="merge_records"
    )
    target = models.ForeignKey(
        Animal, on_delete=models.PROTECT, related_name="merge_history"
    )
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    issue = models.ForeignKey(Issue, on_delete=models.PROTECT)
    reason = models.TextField()
    before = models.JSONField()
    choices = models.JSONField(default=dict)
    moved_events = models.PositiveIntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    undo_data = models.JSONField(default=dict)
    after_state = models.JSONField(default=dict)
    reverted_at = models.DateTimeField(null=True)
    reverted_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.SET_NULL,
        related_name="reverted_merges",
    )
    revert_reason = models.TextField(blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["source"],
                condition=models.Q(reverted_at__isnull=True),
                name="one_active_merge_per_source",
            )
        ]


class EventRevision(models.Model):
    event = models.ForeignKey(Event, on_delete=models.PROTECT, related_name="revisions")
    version = models.PositiveIntegerField()
    action = models.CharField(max_length=20)
    before = models.JSONField()
    after = models.JSONField()
    reason = models.TextField()
    user = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.SET_NULL
    )
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["event", "version"], name="event_revision_version"
            )
        ]


class WorkTask(models.Model):
    animal = models.ForeignKey(
        Animal, on_delete=models.PROTECT, related_name="work_tasks"
    )
    title = models.CharField(max_length=180)
    category = models.CharField(max_length=24, default="general")
    due_date = models.DateField(db_index=True)
    priority = models.CharField(max_length=12, default="normal")
    status = models.CharField(max_length=16, default="open", db_index=True)
    assignee = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.PROTECT,
        related_name="farm_tasks",
    )
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.PROTECT,
        related_name="created_farm_tasks",
    )
    source_event = models.ForeignKey(
        Event, null=True, on_delete=models.PROTECT, related_name="suggested_tasks"
    )
    completion_event = models.ForeignKey(
        Event, null=True, on_delete=models.PROTECT, related_name="completed_tasks"
    )
    source_key = models.CharField(max_length=150, blank=True)
    description = models.TextField(blank=True)
    outcome = models.TextField(blank=True)
    completed_at = models.DateTimeField(null=True)
    completed_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        null=True,
        on_delete=models.PROTECT,
        related_name="finished_farm_tasks",
    )
    version = models.PositiveIntegerField(default=1)
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(
                fields=["source_key"],
                condition=~models.Q(source_key=""),
                name="one_task_per_signal",
            )
        ]
        indexes = [models.Index(fields=["assignee", "status", "due_date"])]


class FarmRules(models.Model):
    id = models.PositiveSmallIntegerField(primary_key=True, default=1, editable=False)
    values = models.JSONField(default=dict)
    version = models.PositiveIntegerField(default=1)
    updated_by = models.ForeignKey(
        settings.AUTH_USER_MODEL, null=True, on_delete=models.PROTECT
    )
    updated_at = models.DateTimeField(auto_now=True)
