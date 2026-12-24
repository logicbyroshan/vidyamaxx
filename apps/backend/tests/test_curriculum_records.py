from core.campuses.models import Branch
from core.organizations.models import School
from core.users.models import UserType
from modules.academics.models import ClassSubjectMapping, GradeClass, Section, Subject
from modules.hr.models import StaffAcademicAssignment, StaffProfile
from test_phase5_school_operations import phase5_env  # noqa: F401

URL = "/api/v1/academics/curriculum/"


def test_curriculum_save_reload_and_scope(phase5_env):
    env = phase5_env
    client, school, headers = env["client"], env["school"], env["headers"]
    membership = env["m_staff"]
    grade = GradeClass.objects.create(school=school, code="TEST-04", name="Class 4")
    section = Section.objects.create(
        school=school, grade_class=grade, name="A", code="4-A", class_teacher_id=membership.user_id,
    )
    science = Subject.objects.create(school=school, code="SCI", name="Science")
    history = Subject.objects.create(school=school, code="HIST", name="History")
    assigned = ClassSubjectMapping.objects.create(school=school, grade_class=grade, subject=science)
    unassigned = ClassSubjectMapping.objects.create(school=school, grade_class=grade, subject=history)
    staff = StaffProfile.objects.create(
        school=school, branch=membership.default_branch, membership=membership, full_name="Test Teacher", employee_code="TEST",
    )
    StaffAcademicAssignment.objects.create(
        school=school, branch=membership.default_branch, staff=staff, grade_class=grade, subject=science, section=section,
    )

    client.force_authenticate(user=env["staff_user"])
    syllabus_url = f"{URL}subjects/{assigned.id}/"
    note_url = f"{URL}class-notes/{grade.id}/"
    chapters = [{"id": "test-chapter", "title": "Introduction", "completed": True}]
    notes = {"monitors": "", "roomNote": "Test room", "ptmNote": "", "remarks": "Private test note"}

    initial = client.get(URL, **headers)
    assert initial.status_code == 200
    assert initial.data["editable_subjects"] == [str(assigned.id)]
    assert initial.data["class_teacher_grades"] == [str(grade.id)]
    assert client.put(syllabus_url, {"chapters": chapters}, format="json", **headers).status_code == 200
    assert client.put(note_url, notes, format="json", **headers).status_code == 200
    assert client.put(syllabus_url, {"chapters": chapters * 2}, format="json", **headers).status_code == 400
    assert client.put(f"{URL}subjects/{unassigned.id}/", {"chapters": chapters}, format="json", **headers).status_code == 403

    reloaded = client.get(URL, **headers)
    assert reloaded.data["chapters"] == {str(assigned.id): chapters}
    assert reloaded.data["notes"] == {str(grade.id): notes}
    other_branch = Branch.objects.create(school=school, code="OTHER", name="Other Campus")
    other_headers = {**headers, "HTTP_X_BRANCH_ID": str(other_branch.id)}
    assert client.get(URL, **other_headers).status_code == 403
    assert client.put(note_url, notes, format="json", **other_headers).status_code == 403

    unrelated_school = School.objects.create(tenant=school.tenant, name="Other School", short_code="TEST-OTHER")
    external_headers = {"HTTP_X_SCHOOL_ID": str(unrelated_school.id)}
    assert client.get(URL, **external_headers).status_code == 403

    client.force_authenticate(user=env["m_admin"].user)
    assert client.get(URL, **headers).data["notes"] == {}
    assert client.get(URL, **other_headers).data["chapters"] == {}
    assert client.put(note_url, notes, format="json", **headers).status_code == 403

    client.force_authenticate(user=env["staff_user"])
    membership.user_type = UserType.PARENT
    membership.save(update_fields=["user_type"])
    assert client.get(URL, **headers).status_code == 403
    assert client.put(syllabus_url, {"chapters": chapters}, format="json", **headers).status_code == 403
