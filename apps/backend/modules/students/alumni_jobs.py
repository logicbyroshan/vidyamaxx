"""Branch-scoped employer listings and applications managed by school administrators."""

from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import serializers, status
from rest_framework.response import Response
from rest_framework.views import APIView

from .alumni import SchoolAdmin, directory
from .alumni_job_services import close_job, job_is_open, post_job, record_application, update_status
from .models import AlumniJob, AlumniJobApplication


class JobSerializer(serializers.ModelSerializer):
    is_open = serializers.SerializerMethodField()

    class Meta:
        model = AlumniJob
        fields = ("id", "title", "organization", "location", "description", "closes_on", "is_open")
        read_only_fields = ("id", "is_open")

    def get_is_open(self, job):
        return job_is_open(job)

    def validate_closes_on(self, date):
        if date and date < timezone.localdate():
            raise serializers.ValidationError("Choose today's date or a future date.")
        return date


class ApplicationSerializer(serializers.ModelSerializer):
    full_name = serializers.CharField(source="alumnus.student.full_name", read_only=True)
    admission_number = serializers.CharField(source="alumnus.student.admission_number", read_only=True)

    class Meta:
        model = AlumniJobApplication
        fields = ("id", "full_name", "admission_number", "status", "notes")
        read_only_fields = ("id", "full_name", "admission_number")


class ApplicationInput(serializers.Serializer):
    admission_number = serializers.CharField(max_length=50)
    notes = serializers.CharField(max_length=2000, allow_blank=True, default="")


class StatusInput(serializers.Serializer):
    status = serializers.ChoiceField(choices=AlumniJobApplication.Status.choices)


def jobs(request):
    return AlumniJob.objects.for_school(request.school.id).for_branch(getattr(request.branch, "id", None))


def applications(job):
    return job.applications.filter(
        school_id=job.school_id, branch_id=job.branch_id, alumnus__school_id=job.school_id,
        alumnus__branch_id=job.branch_id, alumnus__student__deleted_at__isnull=True,
    ).select_related("alumnus__student")


class AlumniJobsView(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = JobSerializer

    def get(self, request):
        return Response({"results": JobSerializer(jobs(request), many=True).data})

    def post(self, request):
        serializer = JobSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        job = post_job(
            school=request.school, branch=request.branch, actor=request.membership, job_data=serializer.validated_data,
        )
        return Response(JobSerializer(job).data, status=status.HTTP_201_CREATED)


class AlumniJobCloseView(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = JobSerializer

    def post(self, request, job_id):
        job = close_job(jobs=jobs(request), job_id=job_id, actor=request.membership)
        return Response(JobSerializer(job).data)


class AlumniJobApplicationsView(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = ApplicationInput

    def get(self, request, job_id):
        job = get_object_or_404(jobs(request), pk=job_id)
        return Response({"results": ApplicationSerializer(applications(job), many=True).data})

    def post(self, request, job_id):
        data = ApplicationInput(data=request.data)
        data.is_valid(raise_exception=True)
        result = record_application(
            jobs=jobs(request), job_id=job_id, alumni=directory(request),
            actor=request.membership, **data.validated_data,
        )
        return Response(ApplicationSerializer(result).data, status=status.HTTP_201_CREATED)


class AlumniJobApplicationStatusView(APIView):
    permission_classes = [SchoolAdmin]
    serializer_class = StatusInput

    def patch(self, request, job_id, pk):
        job = get_object_or_404(jobs(request), pk=job_id)
        data = StatusInput(data=request.data)
        data.is_valid(raise_exception=True)
        application = update_status(
            applications=applications(job), application_id=pk, new_status=data.validated_data["status"],
            actor=request.membership,
        )
        return Response(ApplicationSerializer(application).data)
