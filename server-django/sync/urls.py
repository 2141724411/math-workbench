from django.urls import path

from . import views

urlpatterns = [
    path('status', views.status_view, name='sync-status'),
    path('state', views.state_dispatch, name='sync-state'),
    path('history', views.history_view, name='sync-history'),
]
