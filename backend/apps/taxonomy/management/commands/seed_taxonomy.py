from django.core.management.base import BaseCommand
from django.utils.text import slugify
from apps.taxonomy.models import (
    CurriculumBoard,
    InstitutionType,
    LeadershipCategory,
    Location,
    NonTeachingDepartment,
    Qualification,
    Subject,
    TeachingCategory,
)


class Command(BaseCommand):
    help = "Seeds the authoritative ShikshaElite education-sector job taxonomy from the developer brief."

    def handle(self, *args, **options):
        teaching = [
            ("Pre-Primary", "Nursery Teacher, Montessori Teacher, Pre-KG Teacher, LKG Teacher, UKG Teacher, Kindergarten Teacher"),
            ("Primary (PRT)", "PRT English, Mathematics, EVS, Science, Social Studies, Hindi, Kannada and other languages"),
            ("Secondary (TGT)", "TGT Mathematics, Science, Physics, Chemistry, Biology, English, Social Science, Hindi, Kannada and other languages"),
            ("Senior Secondary (PGT)", "PGT Physics, Chemistry, Mathematics, Biology, English, Commerce, Economics, Accountancy, Computer Science"),
            ("Competitive Exam Faculty", "JEE, NEET, CET, Foundation, Olympiad and other exam-preparation faculty"),
            ("Specialist Teaching", "Special Educator, Art, Music, Dance, Physical Education, Sports, Robotics, Coding and Vocational Trainer"),
        ]
        for idx, (name, examples) in enumerate(teaching, start=1):
            TeachingCategory.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "example_designations": examples, "display_order": idx, "is_active": True},
            )

        non_teaching = [
            ("Administration", "School Administrator, Office Executive, Office Manager, Documentation Executive"),
            ("Admissions and Parent Relations", "Admission Counsellor, Admission Manager, Parent Relations Executive, Enrolment Executive"),
            ("Accounts and Finance", "Accountant, Accounts Executive, Finance Manager, Fee Collection Executive"),
            ("Human Resources", "HR Executive, HR Manager, Recruiter, Talent Acquisition Specialist, Payroll Executive"),
            ("IT and Technology", "IT Administrator, Technical Support, ERP Executive, System Administrator, Network Support"),
            ("Academic Support", "Librarian, Lab Assistant, Student Counsellor, Career Counsellor, Examination Coordinator"),
            ("Operations and Facilities", "Transport In-charge, Hostel Warden, Facility Manager, Purchase Executive, Storekeeper"),
            ("Marketing and Communications", "Digital Marketing Executive, SEO Executive, Graphic Designer, Social Media Executive, PRO"),
            ("Front Office and Services", "Receptionist, Front Office Executive, Customer Support, Nurse, Clinic Assistant"),
        ]
        for idx, (name, examples) in enumerate(non_teaching, start=1):
            NonTeachingDepartment.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "example_designations": examples, "display_order": idx, "is_active": True},
            )

        leadership = [
            "Principal",
            "Vice Principal",
            "Head of School",
            "Academic Director",
            "HOD",
            "Academic Coordinator",
            "KG Coordinator",
            "School Operations Head",
            "Head of Admissions",
            "Centre Director",
        ]
        for idx, name in enumerate(leadership, start=1):
            LeadershipCategory.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "display_order": idx, "is_active": True},
            )

        subjects = [
            "Mathematics",
            "Physics",
            "Chemistry",
            "Biology",
            "English",
            "Social Science",
            "Computer Science",
            "Commerce & Accountancy",
            "Economics",
            "Hindi",
            "Kannada",
            "Languages",
            "EVS & General Science",
            "Robotics & Coding",
            "Special Education",
            "Physical Education & Sports",
        ]
        for idx, name in enumerate(subjects, start=1):
            Subject.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "display_order": idx, "is_active": True},
            )

        qualifications = [
            ("B.Ed", "TEACHING"),
            ("D.El.Ed", "TEACHING"),
            ("NTT (Nursery Teacher Training)", "TEACHING"),
            ("Montessori Diploma", "TEACHING"),
            ("M.Ed", "LEADERSHIP"),
            ("Bachelor's Degree (BA/BSc/BCom/BTech)", "ALL"),
            ("Master's Degree (MA/MSc/MCom/MBA/MTech)", "ALL"),
            ("PhD", "LEADERSHIP"),
            ("CTET / State TET", "TEACHING"),
        ]
        for idx, (name, scope) in enumerate(qualifications, start=1):
            Qualification.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "role_scope": scope, "display_order": idx, "is_active": True},
            )

        boards = ["CBSE", "ICSE", "IB", "Cambridge / IGCSE", "State Board", "Not Applicable"]
        for idx, name in enumerate(boards, start=1):
            CurriculumBoard.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "display_order": idx, "is_active": True},
            )

        inst_types = [
            "K-12 School",
            "Preschool",
            "College / PU College",
            "University",
            "Coaching & Test-Prep Centre",
            "Vocational & Training Institute",
            "EdTech Company",
        ]
        for idx, name in enumerate(inst_types, start=1):
            InstitutionType.objects.update_or_create(
                slug=slugify(name),
                defaults={"name": name, "display_order": idx, "is_active": True},
            )

        locations = [
            ("Bengaluru", "Bengaluru Urban", "Karnataka"),
            ("Mysuru", "Mysuru", "Karnataka"),
            ("New Delhi", "New Delhi", "Delhi"),
            ("Gurugram", "Gurugram", "Haryana"),
            ("Noida", "Gautam Buddha Nagar", "Uttar Pradesh"),
            ("Mumbai", "Mumbai", "Maharashtra"),
            ("Pune", "Pune", "Maharashtra"),
            ("Hyderabad", "Hyderabad", "Telangana"),
            ("Chennai", "Chennai", "Tamil Nadu"),
            ("Kolkata", "Kolkata", "West Bengal"),
            ("Ahmedabad", "Ahmedabad", "Gujarat"),
            ("Jaipur", "Jaipur", "Rajasthan"),
            ("Pan-India", "", "India"),
        ]
        for city, district, state in locations:
            Location.objects.update_or_create(
                city=city,
                state=state,
                country="India",
                defaults={"district": district, "is_active": True},
            )

        self.stdout.write(self.style.SUCCESS("ShikshaElite taxonomy seeded successfully."))
