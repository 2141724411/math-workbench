from django.urls import path

from . import views

urlpatterns = [
    path('auth/login', views.login_view, name='auth-login'),
    path('auth/callback', views.callback_view, name='auth-callback'),
    path('auth/me', views.me_view, name='auth-me'),
    path('auth/logout', views.logout_view, name='auth-logout'),
    path('healthz', views.healthz, name='healthz'),
]
