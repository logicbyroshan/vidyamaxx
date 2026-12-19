from django.urls import path

from .views import Beds, CheckIn, CheckOut

urlpatterns = [
    path("beds/", Beds.as_view()),
    path("beds/<uuid:pk>/assign/", CheckIn.as_view()),
    path("beds/<uuid:pk>/release/", CheckOut.as_view()),
]
