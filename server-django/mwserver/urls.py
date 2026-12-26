from django.contrib import admin
from django.urls import include, path

urlpatterns = [
    path('django-admin/', admin.site.urls),
    path('', include('oidc_auth.urls')),
    path('api/sync/', include('sync.urls')),
]
