from django.db import migrations
from herd.review_flags import sync_review_flags


def backfill(apps, schema_editor):
    alias = schema_editor.connection.alias
    sync_review_flags(
        apps.get_model("herd", "Animal").objects.using(alias),
        apps.get_model("herd", "Issue").objects.using(alias),
    )


class Migration(migrations.Migration):
    dependencies = [("herd", "0005_baserolesettings")]
    operations = [migrations.RunPython(backfill, migrations.RunPython.noop)]
