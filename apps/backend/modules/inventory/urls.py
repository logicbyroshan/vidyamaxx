from django.urls import path

from .views import Delivery, Orders

urlpatterns = [
    path("", Orders.as_view()),
    path("<uuid:pk>/", Delivery.as_view()),
]
