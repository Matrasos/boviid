from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("herd", "0004_farmrules_worktask")]

    operations = [
        migrations.CreateModel(
            name="BaseRoleSettings",
            fields=[
                ("code", models.CharField(max_length=32, primary_key=True, serialize=False)),
                ("name", models.CharField(max_length=100)),
                ("permissions", models.JSONField(default=list)),
                ("version", models.PositiveIntegerField(default=0)),
            ],
        ),
    ]
