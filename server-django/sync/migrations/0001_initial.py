from django.db import migrations, models


class Migration(migrations.Migration):
    initial = True
    dependencies = []
    operations = [
        migrations.CreateModel(
            name='StudySnapshot',
            fields=[
                ('id', models.BigAutoField(auto_created=True, primary_key=True, serialize=False, verbose_name='ID')),
                ('owner_sub', models.CharField(db_index=True, max_length=128)),
                ('revision', models.PositiveIntegerField()),
                ('payload', models.JSONField()),
                ('created_at', models.DateTimeField(auto_now_add=True)),
            ],
            options={
                'ordering': ['-revision'],
                'constraints': [models.UniqueConstraint(fields=['owner_sub', 'revision'], name='uniq_owner_rev')],
                'indexes': [models.Index(fields=['owner_sub', '-revision'], name='idx_owner_rev_desc')],
            },
        ),
    ]
