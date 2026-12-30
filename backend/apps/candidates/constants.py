"""Shared catalogues and constants for the ShikshaElite Teacher Talent Network."""

CONSENT_VERSION = "v1.0-2027"

CONSENT_TEXTS = {
    "DECLARATION": "I confirm that the information provided is accurate and complete.",
    "RECRUITMENT_PROCESSING": (
        "I consent to ShikshaElite storing and processing my information for "
        "recruitment and placement purposes."
    ),
    "CONTACT_PERMISSION": (
        "I agree that ShikshaElite may contact me by phone, WhatsApp or email "
        "regarding suitable opportunities."
    ),
}

GENDER_OPTIONS = [
    ("MALE", "Male"),
    ("FEMALE", "Female"),
    ("OTHER", "Other"),
    ("PREFER_NOT_TO_SAY", "Prefer not to say"),
]

EXPERIENCE_RANGE_OPTIONS = [
    "Less than 1 year",
    "1–2 years",
    "3–5 years",
    "6–10 years",
    "10+ years",
]

PREVIOUS_DESIGNATION_OPTIONS = [
    "Pre-Primary Teacher",
    "PRT Teacher",
    "TGT Teacher",
    "PGT Teacher",
    "Subject Matter Expert",
    "Lecturer / Faculty",
    "HOD / Coordinator",
    "Vice Principal",
    "Principal",
    "Other",
]

CLASSES_TAUGHT_OPTIONS = [
    "Nursery–UKG",
    "Classes 1–5",
    "Classes 6–8",
    "Classes 9–10",
    "Classes 11–12",
    "Degree / College",
]

HIGHEST_QUALIFICATION_OPTIONS = [
    "PUC / 12th",
    "Diploma",
    "Bachelor's Degree",
    "Master's Degree",
    "Integrated Degree",
    "Doctorate / PhD",
    "Other",
]

TEACHING_QUALIFICATION_STATUS_OPTIONS = [
    "B.Ed",
    "D.El.Ed",
    "Both B.Ed and D.El.Ed",
    "Pursuing B.Ed",
    "Pursuing D.El.Ed",
    "Other teaching qualification",
    "No teaching qualification",
    "Not applicable",
]

ELIGIBILITY_CERTIFICATE_OPTIONS = [
    "CTET",
    "KSET",
    "UGC NET",
    "JRF",
    "State TET",
    "Other",
    "None",
]

OPPORTUNITY_OPTIONS = [
    "Pre-Primary Teacher",
    "Primary Teacher (PRT)",
    "Trained Graduate Teacher (TGT)",
    "Post Graduate Teacher (PGT)",
    "Subject Matter Expert",
    "NEET / JEE Faculty",
    "IIT / NEET Foundation Faculty",
    "Lecturer / Assistant Professor",
    "Principal",
    "Vice Principal",
    "Academic Coordinator",
    "Head of Department (HOD)",
    "Special Educator",
    "School Counsellor",
    "Academic Administration",
    "Other",
]

SUBJECT_OPTIONS = [
    "English",
    "Mathematics",
    "Science",
    "Physics",
    "Chemistry",
    "Biology",
    "Social Science",
    "History",
    "Geography",
    "Economics",
    "Accountancy",
    "Business Studies",
    "Computer Science / IT",
    "Hindi",
    "Kannada",
    "Telugu",
    "Sanskrit",
    "Physical Education",
    "Environmental Studies",
    "Other",
]

CURRICULUM_OPTIONS = [
    "CBSE",
    "ICSE",
    "State Board",
    "IGCSE",
    "IB",
    "Cambridge",
    "Any Curriculum",
]

RELOCATION_OPTIONS = [
    ("YES", "Yes"),
    ("NO", "No"),
    ("DEPENDS", "Depends on location and salary"),
]

JOINING_AVAILABILITY_OPTIONS = [
    "Immediately",
    "Within 15 days",
    "Within 30 days",
    "Within 45 days",
    "Within 60 days",
    "Negotiable",
]

COMMON_LANGUAGES = [
    "English",
    "Hindi",
    "Kannada",
    "Telugu",
    "Tamil",
    "Malayalam",
    "Marathi",
    "Bengali",
    "Gujarati",
    "Punjabi",
    "Urdu",
    "Sanskrit",
    "Odia",
]

INDIAN_STATES = [
    "Andhra Pradesh",
    "Arunachal Pradesh",
    "Assam",
    "Bihar",
    "Chhattisgarh",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Madhya Pradesh",
    "Maharashtra",
    "Manipur",
    "Meghalaya",
    "Mizoram",
    "Nagaland",
    "Odisha",
    "Punjab",
    "Rajasthan",
    "Sikkim",
    "Tamil Nadu",
    "Telangana",
    "Tripura",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
    "Andaman and Nicobar Islands",
    "Chandigarh",
    "Dadra and Nagar Haveli and Daman and Diu",
    "Delhi",
    "Jammu and Kashmir",
    "Ladakh",
    "Lakshadweep",
    "Puducherry",
]

MAX_PREFERRED_CITIES = 5
MAX_AREAS_PER_CITY = 5
MAX_RESUME_SIZE_BYTES = 2 * 1024 * 1024  # 2 MB (2,097,152 bytes)
MAX_PHOTO_SIZE_BYTES = 1 * 1024 * 1024  # 1 MB (1,048,576 bytes)
