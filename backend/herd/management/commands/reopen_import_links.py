"""Reopen independently audited automatic links; dry run unless --apply is supplied."""

import hashlib
import json
from pathlib import Path
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.db.models import F
from herd.identity import identity_lock, refresh_review
from herd.event_workflows import event_snapshot
from herd.models import Animal, Event, EventRevision, Issue, Audit


class Command(BaseCommand):
    help = "Validate an audit manifest and return untouched automatic links to chief review."

    def add_arguments(self, parser):
        parser.add_argument("manifest")
        parser.add_argument("--apply", action="store_true")

    @transaction.atomic
    def handle(self, *args, **options):
        manifest = json.loads(Path(options["manifest"]).read_text(encoding="utf-8-sig"))
        records = manifest.get("records", [])
        if not records or len({r["event_id"] for r in records}) != len(records):
            raise CommandError("Manifest must contain distinct event IDs.")
        identity_lock()
        checked = []
        for row in records:
            e = (
                Event.objects.select_for_update()
                .filter(pk=row["event_id"])
                .first()
            )
            if not e:
                raise CommandError("Manifest event no longer exists.")
            digest = hashlib.sha256(
                json.dumps(e.raw, ensure_ascii=False, sort_keys=True).encode()
            ).hexdigest()
            if not (
                str(e.animal_id) == row["expected_animal_id"]
                and str(e.batch_id) == row["batch_id"]
                and e.batch.sha256 == manifest["source_sha256"]
                and e.source_sheet == row["sheet"]
                and e.source_row == row["row"]
                and e.date.isoformat() == row["date"]
                and digest == row["raw_sha256"]
                and e.version == 1
                and e.author_id is None
                and e.updated_by_id is None
                and e.voided_at is None
                and e.recorded_animal_id is None
                and not e.revisions.exists()
                and not Issue.objects.filter(event=e).exists()
            ):
                raise CommandError(
                    "Event changed or was reviewed since audit; entire repair cancelled."
                )
            ids = [c["id"] for c in row["candidates"]]
            if (
                len(set(ids)) < 2
                or e.animal_id is None
                or str(e.animal_id) not in ids
                or Animal.objects.filter(pk__in=ids, merged_into=None).count()
                != len(set(ids))
            ):
                raise CommandError("Candidate cards changed since audit.")
            if not row.get("reason"):
                raise CommandError("Audit reason is required.")
            checked.append((e, row, ids))
        if not options["apply"]:
            self.stdout.write(f"Validated {len(checked)} links. Dry run: no changes.")
            return
        affected = set()
        for e, row, ids in checked:
            old_animal = e.animal_id
            before = event_snapshot(e)
            e.animal = None
            e.version += 1
            e.save()
            issue = Issue.objects.create(
                category="link",
                title="Повторная проверка автоматической привязки",
                message=row["reason"],
                event=e,
                batch=e.batch,
                candidates=ids,
                evidence={
                    "audit": "departure_identity",
                    "previous_animal_id": str(old_animal),
                },
            )
            EventRevision.objects.create(
                event=e,
                version=e.version,
                action="relink_review",
                before=before,
                after=event_snapshot(e),
                reason=row["reason"],
            )
            Audit.objects.create(
                action="import.link_reopened",
                animal_id=old_animal,
                details={
                    "event_id": str(e.pk),
                    "issue_id": issue.pk,
                    "before": before,
                    "after": event_snapshot(e),
                    "candidates": ids,
                    "reason": row["reason"],
                },
            )
            affected.update(ids)
        Animal.objects.filter(pk__in=affected).update(version=F("version") + 1)
        refresh_review(affected)
        self.stdout.write(
            f"Reopened {len(checked)} automatic links. Source rows and event payloads preserved."
        )
