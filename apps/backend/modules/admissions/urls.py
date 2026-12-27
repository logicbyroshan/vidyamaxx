from django.urls import path
from .views import (
    AdmissionApplicationDetailView,
    AdmissionApplicationListCreateView,
    AdmissionApproveView,
    AdmissionEnquiryDetailView,
    AdmissionEnquiryListCreateView,
    AdmissionEnrollView,
    AdmissionFormConfigView,
    ApplicantDocumentListCreateView,
)

urlpatterns = [
    path("enquiries/", AdmissionEnquiryListCreateView.as_view(), name="admissions-enquiries"),
    path("form-config/", AdmissionFormConfigView.as_view(), name="admissions-form-config"),
    path("enquiries/<uuid:pk>/", AdmissionEnquiryDetailView.as_view(), name="admissions-enquiry-detail"),
    path("applications/", AdmissionApplicationListCreateView.as_view(), name="admissions-applications"),
    path("applications/<uuid:pk>/", AdmissionApplicationDetailView.as_view(), name="admissions-application-detail"),
    path("applications/<uuid:pk>/approve/", AdmissionApproveView.as_view(), name="admissions-approve"),
    path("applications/<uuid:pk>/enroll/", AdmissionEnrollView.as_view(), name="admissions-enroll"),
    path("applications/<uuid:pk>/documents/", ApplicantDocumentListCreateView.as_view(), name="admissions-application-documents"),
]
