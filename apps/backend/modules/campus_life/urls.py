from django.urls import path
from .views import (
    AchievementDetailView,
    AchievementListCreateView,
    CanteenMenuDetailView,
    CanteenMenuListCreateView,
    CelebrationTemplateDetailView,
    CelebrationTemplateListCreateView,
    CelebrationWishHistoryView,
    LostFoundDetailView,
    LostFoundListCreateView,
    PTMAppointmentDetailView,
    PTMAppointmentListCreateView,
    PTMAppointmentLiveView,
    PTMSessionDetailView,
    PTMSessionListCreateView,
    PTMSessionLiveView,
    SendCelebrationWishView,
    UpcomingCelebrationsView,
)

urlpatterns = [
    # 1. Celebrations & Birthday Wishes
    path("celebrations/upcoming/", UpcomingCelebrationsView.as_view(), name="cl-celebrations-upcoming"),
    path("celebrations/wish/", SendCelebrationWishView.as_view(), name="cl-celebrations-wish"),
    path("celebrations/history/", CelebrationWishHistoryView.as_view(), name="cl-celebrations-history"),
    path("celebrations/templates/", CelebrationTemplateListCreateView.as_view(), name="cl-celebrations-templates"),
    path("celebrations/templates/<uuid:pk>/", CelebrationTemplateDetailView.as_view(), name="cl-celebrations-template-detail"),

    # 2. PTM Scheduler
    path("ptm/sessions/", PTMSessionListCreateView.as_view(), name="cl-ptm-sessions"),
    path("ptm/sessions/<uuid:pk>/", PTMSessionDetailView.as_view(), name="cl-ptm-session-detail"),
    path("ptm/sessions/<uuid:pk>/live/", PTMSessionLiveView.as_view(), name="cl-ptm-session-live"),
    path("ptm/appointments/", PTMAppointmentListCreateView.as_view(), name="cl-ptm-appointments"),
    path("ptm/appointments/<uuid:pk>/", PTMAppointmentDetailView.as_view(), name="cl-ptm-appointment-detail"),
    path("ptm/appointments/<uuid:pk>/live/", PTMAppointmentLiveView.as_view(), name="cl-ptm-appointment-live"),

    # 3. Lost & Found Desk
    path("lost-found/", LostFoundListCreateView.as_view(), name="cl-lost-found"),
    path("lost-found/<uuid:pk>/", LostFoundDetailView.as_view(), name="cl-lost-found-detail"),

    # 4. Achievements & Awards
    path("achievements/", AchievementListCreateView.as_view(), name="cl-achievements"),
    path("achievements/<uuid:pk>/", AchievementDetailView.as_view(), name="cl-achievement-detail"),

    # 5. Canteen & Meal Menu
    path("canteen/", CanteenMenuListCreateView.as_view(), name="cl-canteen"),
    path("canteen/<uuid:pk>/", CanteenMenuDetailView.as_view(), name="cl-canteen-detail"),
]
