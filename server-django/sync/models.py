from django.db import models


class StudySnapshot(models.Model):
    owner_sub = models.CharField(max_length=128, db_index=True)
    revision = models.PositiveIntegerField()
    payload = models.JSONField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['owner_sub', 'revision'], name='uniq_owner_rev'),
        ]
        indexes = [
            models.Index(fields=['owner_sub', '-revision'], name='idx_owner_rev_desc'),
        ]
        ordering = ['-revision']

    def __str__(self):
        return f'{self.owner_sub} @ r{self.revision}'


class AttemptEvent(models.Model):
    """作答事件（只追加，client_event_id 幂等去重）"""
    owner_sub = models.CharField(max_length=128, db_index=True)
    client_event_id = models.CharField(max_length=64)
    question_id = models.CharField(max_length=64)
    kp = models.CharField(max_length=128, blank=True, default='')
    subject = models.CharField(max_length=16, blank=True, default='')
    mode = models.CharField(max_length=16, blank=True, default='bank')
    is_correct = models.BooleanField(default=False)
    elapsed_ms = models.BigIntegerField(null=True, blank=True)
    hint_level = models.SmallIntegerField(default=0)
    occurred_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['owner_sub', 'client_event_id'], name='uniq_attempt_client')]
        indexes = [models.Index(fields=['owner_sub', '-occurred_at'], name='idx_attempt_time'), models.Index(fields=['owner_sub', 'question_id'], name='idx_attempt_q')]


class HintEvent(models.Model):
    owner_sub = models.CharField(max_length=128, db_index=True)
    client_event_id = models.CharField(max_length=64)
    question_id = models.CharField(max_length=64)
    level = models.SmallIntegerField()
    occurred_at = models.DateTimeField()
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        constraints = [models.UniqueConstraint(fields=['owner_sub', 'client_event_id'], name='uniq_hint_client')]


class ActivityLog(models.Model):
    owner_sub = models.CharField(max_length=128, db_index=True)
    day = models.DateField()
    seconds = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        indexes = [models.Index(fields=['owner_sub', 'day'], name='idx_activity_day')]
