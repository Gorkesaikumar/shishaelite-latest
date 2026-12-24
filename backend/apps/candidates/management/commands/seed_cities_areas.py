from django.core.management.base import BaseCommand
from apps.candidates.models import Area, City


PRIMARY_CITIES = [
    {
        "name": "Bengaluru",
        "state": "Karnataka",
        "order": 1,
        "areas": [
            ("North", ["Yelahanka", "Hebbal", "Jakkur", "Devanahalli"]),
            ("South", ["JP Nagar", "Bannerghatta Road", "Electronic City"]),
            ("East", ["Whitefield", "Marathahalli", "Sarjapur Road"]),
            ("West", ["Vijayanagar", "Rajajinagar", "Nagarbhavi"]),
            ("Central", ["MG Road", "Indiranagar", "Malleshwaram"]),
        ],
    },
    {
        "name": "Hyderabad",
        "state": "Telangana",
        "order": 2,
        "areas": [
            ("West", ["Gachibowli", "Kondapur", "Miyapur"]),
            ("Central", ["Ameerpet", "Begumpet", "Somajiguda"]),
            ("North", ["Kompally", "Suchitra", "Bowenpally"]),
            ("East", ["Uppal", "LB Nagar", "Nagole"]),
            ("South", ["Attapur", "Mehdipatnam", "Shamshabad"]),
        ],
    },
    {
        "name": "Pune",
        "state": "Maharashtra",
        "order": 3,
        "areas": [
            ("West", ["Baner", "Wakad", "Hinjewadi"]),
            ("East", ["Kharadi", "Viman Nagar", "Hadapsar"]),
            ("Central", ["Shivajinagar", "Deccan"]),
            ("North", ["PCMC", "Chinchwad", "Akurdi"]),
            ("South", ["Katraj", "Kondhwa", "NIBM"]),
        ],
    },
    {
        "name": "Chennai",
        "state": "Tamil Nadu",
        "order": 4,
        "areas": [
            ("OMR", ["Sholinganallur", "Perungudi", "Thoraipakkam"]),
            ("North", ["Anna Nagar", "Mogappair"]),
            ("Central", ["T. Nagar", "Nungambakkam"]),
            ("South", ["Tambaram", "Velachery", "Medavakkam"]),
            ("West", ["Porur", "Ambattur"]),
        ],
    },
    {
        "name": "Mumbai Metropolitan Region",
        "state": "Maharashtra",
        "order": 5,
        "areas": [
            ("Western", ["Andheri", "Borivali", "Malad"]),
            ("Central", ["Dadar", "Chembur", "Ghatkopar"]),
            ("Navi Mumbai", ["Vashi", "Nerul", "Kharghar"]),
            ("Thane", ["Thane", "Majiwada"]),
            ("Extended", ["Panvel", "Mira Road"]),
        ],
    },
    {
        "name": "Mysuru",
        "state": "Karnataka",
        "order": 6,
        "areas": [
            ("", ["Vijayanagar", "Kuvempunagar", "Hebbal", "Hootagalli", "Jayalakshmipuram"]),
        ],
    },
    {
        "name": "Mangaluru",
        "state": "Karnataka",
        "order": 7,
        "areas": [
            ("", ["Bejai", "Kadri", "Kankanady", "Derebail", "Surathkal"]),
        ],
    },
    {
        "name": "Hubballi-Dharwad",
        "state": "Karnataka",
        "order": 8,
        "areas": [
            ("", ["Vidyanagar", "Gokul Road", "Keshwapur", "Navanagar", "Dharwad"]),
        ],
    },
]

ADDITIONAL_CITIES = [
    ("Kalaburagi", "Karnataka"),
    ("Raichur", "Karnataka"),
    ("Belagavi", "Karnataka"),
    ("Ballari", "Karnataka"),
    ("Vijayawada", "Andhra Pradesh"),
    ("Guntur", "Andhra Pradesh"),
    ("Visakhapatnam", "Andhra Pradesh"),
    ("Warangal", "Telangana"),
    ("Delhi", "Delhi"),
    ("Noida", "Uttar Pradesh"),
    ("Gurugram", "Haryana"),
    ("Jaipur", "Rajasthan"),
    ("Kolkata", "West Bengal"),
    ("Kochi", "Kerala"),
    ("Coimbatore", "Tamil Nadu"),
    ("Nagpur", "Maharashtra"),
    ("Nashik", "Maharashtra"),
    ("Indore", "Madhya Pradesh"),
    ("Bhopal", "Madhya Pradesh"),
]


class Command(BaseCommand):
    help = "Idempotently seed Indian cities and areas for ShikshaElite Teacher Registration."

    def handle(self, *args, **options):
        created_cities = 0
        created_areas = 0

        for city_data in PRIMARY_CITIES:
            city, created = City.objects.get_or_create(
                name=city_data["name"],
                defaults={
                    "state": city_data["state"],
                    "is_active": True,
                    "is_featured": True,
                    "display_order": city_data["order"],
                },
            )
            if created:
                created_cities += 1
            order = 1
            for zone, names in city_data["areas"]:
                for area_name in names:
                    _, a_created = Area.objects.get_or_create(
                        city=city,
                        name=area_name,
                        defaults={"zone": zone, "is_active": True, "display_order": order},
                    )
                    if a_created:
                        created_areas += 1
                    order += 1

        for idx, (city_name, state) in enumerate(ADDITIONAL_CITIES, start=20):
            _, created = City.objects.get_or_create(
                name=city_name,
                defaults={
                    "state": state,
                    "is_active": True,
                    "is_featured": False,
                    "display_order": idx,
                },
            )
            if created:
                created_cities += 1

        self.stdout.write(
            self.style.SUCCESS(
                f"City/area seed complete. Created {created_cities} cities and {created_areas} areas "
                f"(Total: {City.objects.count()} cities, {Area.objects.count()} areas)."
            )
        )
