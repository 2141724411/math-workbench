from django.contrib import admin

from .models import StudySnapshot


@admin.register(StudySnapshot)
class StudySnapshotAdmin(admin.ModelAdmin):
    list_display = ('owner_sub', 'revision', 'created_at')
    list_filter = ('created_at',)
    search_fields = ('owner_sub',)
    readonly_fields = ('owner_sub', 'revision', 'created_at')

    def has_add_permission(self, request):
        return False
