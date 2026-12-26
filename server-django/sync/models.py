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
