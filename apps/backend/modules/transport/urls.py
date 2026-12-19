from django.urls import path
from .views import PassDetail, PassList

urlpatterns = [
    path("passes/", PassList.as_view(), name="transport-passes"),
    path("passes/<uuid:pk>/", PassDetail.as_view(), name="transport-release"),
]
