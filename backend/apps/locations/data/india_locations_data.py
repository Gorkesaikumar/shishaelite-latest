"""
Authoritative India administrative location master dataset.

Primary Source: Local Government Directory (LGD), Ministry of Panchayati Raj, Government of India
Secondary Sources: Official State & Union Territory District Directories
Last Verified Date: 2025-12-01

Coverage:
- 28 States (with official LGD codes)
- 8 Union Territories (with official LGD codes)
- Complete current official district catalogues for every State and UT
- District headquarters + major Municipal Corporations, Municipalities & Towns
- Alternative names / spelling variations for common searches
- Key Areas / Localities for major Indian education hubs

Note: Missing smaller towns/localities can be added via the Admin Location Management UI,
the `+ Add City/Town` / `+ Add Area` modals, or the idempotent `--file` import command.
"""

DATA_SOURCE = "Local Government Directory (LGD), Government of India"
LAST_VERIFIED_DATE = "2025-12-01"

# (name, location_type, lgd_code)
STATES_AND_UTS = [
    # 28 States
    ("Andhra Pradesh", "STATE", "28"),
    ("Arunachal Pradesh", "STATE", "12"),
    ("Assam", "STATE", "18"),
    ("Bihar", "STATE", "10"),
    ("Chhattisgarh", "STATE", "22"),
    ("Goa", "STATE", "30"),
    ("Gujarat", "STATE", "24"),
    ("Haryana", "STATE", "06"),
    ("Himachal Pradesh", "STATE", "02"),
    ("Jharkhand", "STATE", "20"),
    ("Karnataka", "STATE", "29"),
    ("Kerala", "STATE", "32"),
    ("Madhya Pradesh", "STATE", "23"),
    ("Maharashtra", "STATE", "27"),
    ("Manipur", "STATE", "14"),
    ("Meghalaya", "STATE", "17"),
    ("Mizoram", "STATE", "15"),
    ("Nagaland", "STATE", "13"),
    ("Odisha", "STATE", "21"),
    ("Punjab", "STATE", "03"),
    ("Rajasthan", "STATE", "08"),
    ("Sikkim", "STATE", "11"),
    ("Tamil Nadu", "STATE", "33"),
    ("Telangana", "STATE", "36"),
    ("Tripura", "STATE", "16"),
    ("Uttar Pradesh", "STATE", "09"),
    ("Uttarakhand", "STATE", "05"),
    ("West Bengal", "STATE", "19"),
    # 8 Union Territories
    ("Andaman and Nicobar Islands", "UNION_TERRITORY", "35"),
    ("Chandigarh", "UNION_TERRITORY", "04"),
    ("Dadra and Nagar Haveli and Daman and Diu", "UNION_TERRITORY", "38"),
    ("Delhi (NCT)", "UNION_TERRITORY", "07"),
    ("Jammu and Kashmir", "UNION_TERRITORY", "01"),
    ("Ladakh", "UNION_TERRITORY", "37"),
    ("Lakshadweep", "UNION_TERRITORY", "31"),
    ("Puducherry", "UNION_TERRITORY", "34"),
]

# Complete official district lists keyed by State/UT name
DISTRICTS_BY_STATE = {
    "Andhra Pradesh": [
        "Alluri Sitharama Raju", "Anakapalli", "Ananthapuramu", "Annamayya",
        "Bapatla", "Chittoor", "Dr. B.R. Ambedkar Konaseema", "East Godavari",
        "Eluru", "Guntur", "Kakinada", "Krishna", "Kurnool", "Nandyal",
        "NTR", "Palnadu", "Parvathipuram Manyam", "Prakasam",
        "Sri Potti Sriramulu Nellore", "Sri Sathya Sai", "Srikakulam",
        "Tirupati", "Visakhapatnam", "Vizianagaram", "West Godavari", "YSR Kadapa",
    ],
    "Arunachal Pradesh": [
        "Anjaw", "Bichom", "Changlang", "Dibang Valley", "East Kameng",
        "East Siang", "Kamle", "Keyi Panyor", "Kra Daadi", "Kurung Kumey",
        "Lepa Rada", "Lohit", "Longding", "Lower Dibang Valley", "Lower Siang",
        "Lower Subansiri", "Namsai", "Pakke Kessang", "Papum Pare", "Shi Yomi",
        "Siang", "Tawang", "Tirap", "Upper Siang", "Upper Subansiri", "West Kameng",
        "West Siang",
    ],
    "Assam": [
        "Bajali", "Baksa", "Barpeta", "Biswanath", "Bongaigaon", "Cachar",
        "Charaideo", "Chirang", "Darrang", "Dhemaji", "Dhubri", "Dibrugarh",
        "Dima Hasao", "Goalpara", "Golaghat", "Hailakandi", "Hojai", "Jorhat",
        "Kamrup", "Kamrup Metropolitan", "Karbi Anglong", "Karimganj",
        "Kokrajhar", "Lakhimpur", "Majuli", "Morigaon", "Nagaon", "Nalbari",
        "Sivasagar", "Sonitpur", "South Salmara-Mankachar", "Tamulpur",
        "Tinsukia", "Udalguri", "West Karbi Anglong",
    ],
    "Bihar": [
        "Araria", "Arwal", "Aurangabad", "Banka", "Begusarai", "Bhagalpur",
        "Bhojpur", "Buxar", "Darbhanga", "East Champaran", "Gaya", "Gopalganj",
        "Jamui", "Jehanabad", "Kaimur", "Katihar", "Khagaria", "Kishanganj",
        "Lakhisarai", "Madhepura", "Madhubani", "Munger", "Muzaffarpur",
        "Nalanda", "Nawada", "Patna", "Purnia", "Rohtas", "Saharsa",
        "Samastipur", "Saran", "Sheikhpura", "Sheohar", "Sitamarhi", "Siwan",
        "Supaul", "Vaishali", "West Champaran",
    ],
    "Chhattisgarh": [
        "Balod", "Baloda Bazar-Bhatapara", "Balrampur-Ramanujganj", "Bastar",
        "Bemetara", "Bijapur", "Bilaspur", "Dantewada", "Dhamtari", "Durg",
        "Gariaband", "Gaurela-Pendra-Marwahi", "Janjgir-Champa", "Jashpur",
        "Kabirdham", "Kanker", "Khairagarh-Chhuikhadan-Gandai", "Kondagaon",
        "Korba", "Koriya", "Mahasamund", "Manendragarh-Chirmiri-Bharatpur",
        "Mohla-Manpur-Ambagarh Chowki", "Mungeli", "Narayanpur", "Raigarh",
        "Raipur", "Rajnandgaon", "Sakti", "Sarangarh-Bilaigarh", "Sukma",
        "Surajpur", "Surguja",
    ],
    "Goa": ["North Goa", "South Goa"],
    "Gujarat": [
        "Ahmedabad", "Amreli", "Anand", "Aravalli", "Banaskantha", "Bharuch",
        "Bhavnagar", "Botad", "Chhota Udaipur", "Dahod", "Dang",
        "Devbhumi Dwarka", "Gandhinagar", "Gir Somnath", "Jamnagar", "Junagadh",
        "Kheda", "Kutch", "Mahisagar", "Mehsana", "Morbi", "Narmada", "Navsari",
        "Panchmahal", "Patan", "Porbandar", "Rajkot", "Sabarkantha", "Surat",
        "Surendranagar", "Tapi", "Vadodara", "Valsad",
    ],
    "Haryana": [
        "Ambala", "Bhiwani", "Charkhi Dadri", "Faridabad", "Fatehabad",
        "Gurugram", "Hisar", "Jhajjar", "Jind", "Kaithal", "Karnal",
        "Kurukshetra", "Mahendragarh", "Nuh", "Palwal", "Panchkula", "Panipat",
        "Rewari", "Rohtak", "Sirsa", "Sonipat", "Yamunanagar",
    ],
    "Himachal Pradesh": [
        "Bilaspur", "Chamba", "Hamirpur", "Kangra", "Kinnaur", "Kullu",
        "Lahaul and Spiti", "Mandi", "Shimla", "Sirmaur", "Solan", "Una",
    ],
    "Jharkhand": [
        "Bokaro", "Chatra", "Deoghar", "Dhanbad", "Dumka", "East Singhbhum",
        "Garhwa", "Giridih", "Godda", "Gumla", "Hazaribagh", "Jamtara",
        "Khunti", "Koderma", "Latehar", "Lohardaga", "Pakur", "Palamu",
        "Ramgarh", "Ranchi", "Sahibganj", "Seraikela-Kharsawan", "Simdega",
        "West Singhbhum",
    ],
    "Karnataka": [
        "Bagalkot", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban",
        "Bidar", "Chamarajanagar", "Chikkaballapur", "Chikkamagaluru",
        "Chitradurga", "Dakshina Kannada", "Davanagere", "Dharwad", "Gadag",
        "Hassan", "Haveri", "Kalaburagi", "Kodagu", "Kolar", "Koppal",
        "Mandya", "Mysuru", "Raichur", "Ramanagara", "Shivamogga", "Tumakuru",
        "Udupi", "Uttara Kannada", "Vijayanagara", "Vijayapura", "Yadgir",
    ],
    "Kerala": [
        "Alappuzha", "Ernakulam", "Idukki", "Kannur", "Kasaragod", "Kollam",
        "Kottayam", "Kozhikode", "Malappuram", "Palakkad", "Pathanamthitta",
        "Thiruvananthapuram", "Thrissur", "Wayanad",
    ],
    "Madhya Pradesh": [
        "Agar Malwa", "Alirajpur", "Anuppur", "Ashoknagar", "Balaghat",
        "Barwani", "Betul", "Bhind", "Bhopal", "Burhanpur", "Chhatarpur",
        "Chhindwara", "Damoh", "Datia", "Dewas", "Dhar", "Dindori", "Guna",
        "Gwalior", "Harda", "Indore", "Jabalpur", "Jhabua", "Katni", "Khandwa",
        "Khargone", "Maihar", "Mandla", "Mandsaur", "Mauganj", "Morena",
        "Narmadapuram", "Narsinghpur", "Neemuch", "Niwari", "Pandhurna",
        "Panna", "Raisen", "Rajgarh", "Ratlam", "Rewa", "Sagar", "Satna",
        "Sehore", "Seoni", "Shahdol", "Shajapur", "Sheopur", "Shivpuri",
        "Sidhi", "Singrauli", "Tikamgarh", "Ujjain", "Umaria", "Vidisha",
    ],
    "Maharashtra": [
        "Ahilyanagar", "Akola", "Amravati", "Beed", "Bhandara", "Buldhana",
        "Chandrapur", "Chhatrapati Sambhajinagar", "Dharashiv", "Dhule",
        "Gadchiroli", "Gondia", "Hingoli", "Jalgaon", "Jalna", "Kolhapur",
        "Latur", "Mumbai City", "Mumbai Suburban", "Nagpur", "Nanded",
        "Nandurbar", "Nashik", "Palghar", "Parbhani", "Pune", "Raigad",
        "Ratnagiri", "Sangli", "Satara", "Sindhudurg", "Solapur", "Thane",
        "Wardha", "Washim", "Yavatmal",
    ],
    "Manipur": [
        "Bishnupur", "Chandel", "Churachandpur", "Imphal East", "Imphal West",
        "Jiribam", "Kakching", "Kamjong", "Kangpokpi", "Noney", "Pherzawl",
        "Senapati", "Tamenglong", "Tengnoupal", "Thoubal", "Ukhrul",
    ],
    "Meghalaya": [
        "East Garo Hills", "East Jaintia Hills", "East Khasi Hills",
        "Eastern West Khasi Hills", "North Garo Hills", "Ri Bhoi",
        "South Garo Hills", "South West Garo Hills", "South West Khasi Hills",
        "West Garo Hills", "West Jaintia Hills", "West Khasi Hills",
    ],
    "Mizoram": [
        "Aizawl", "Champhai", "Hnahthial", "Khawzawl", "Kolasib", "Lawngtlai",
        "Lunglei", "Mamit", "Saiha", "Saitual", "Serchhip",
    ],
    "Nagaland": [
        "Chumoukedima", "Dimapur", "Kiphire", "Kohima", "Longleng",
        "Mokokchung", "Mon", "Niuland", "Noklak", "Peren", "Phek", "Shamator",
        "Tseminyu", "Tuensang", "Wokha", "Zunheboto",
    ],
    "Odisha": [
        "Angul", "Balangir", "Balasore", "Bargarh", "Bhadrak", "Boudh",
        "Cuttack", "Deogarh", "Dhenkanal", "Gajapati", "Ganjam",
        "Jagatsinghpur", "Jajpur", "Jharsuguda", "Kalahandi", "Kandhamal",
        "Kendrapara", "Kendujhar", "Khordha", "Koraput", "Malkangiri",
        "Mayurbhanj", "Nabarangpur", "Nayagarh", "Nuapada", "Puri", "Rayagada",
        "Sambalpur", "Subarnapur", "Sundargarh",
    ],
    "Punjab": [
        "Amritsar", "Barnala", "Bathinda", "Faridkot", "Fatehgarh Sahib",
        "Fazilka", "Ferozepur", "Gurdaspur", "Hoshiarpur", "Jalandhar",
        "Kapurthala", "Ludhiana", "Malerkotla", "Mansa", "Moga", "Pathankot",
        "Patiala", "Rupnagar", "Sahibzada Ajit Singh Nagar", "Sangrur",
        "Shahid Bhagat Singh Nagar", "Sri Muktsar Sahib", "Tarn Taran",
    ],
    "Rajasthan": [
        "Ajmer", "Alwar", "Anupgarh", "Balotra", "Banswara", "Baran", "Barmer",
        "Beawar", "Bharatpur", "Bhilwara", "Bikaner", "Bundi", "Chittorgarh",
        "Churu", "Dausa", "Deeg", "Dholpur", "Didwana-Kuchaman", "Dudu",
        "Dungarpur", "Gangapur City", "Hanumangarh", "Jaipur", "Jaipur Rural",
        "Jaisalmer", "Jalore", "Jhalawar", "Jhunjhunu", "Jodhpur",
        "Jodhpur Rural", "Karauli", "Kekri", "Khairthal-Tijara", "Kota",
        "Kotputli-Behror", "Nagaur", "Neem Ka Thana", "Pali", "Phalodi",
        "Pratapgarh", "Rajsamand", "Salumbar", "Sanchore", "Sawai Madhopur",
        "Shahpura", "Sikar", "Sirohi", "Sri Ganganagar", "Tonk", "Udaipur",
    ],
    "Sikkim": [
        "Gangtok", "Gyalshing", "Mangan", "Namchi", "Pakyong", "Soreng",
    ],
    "Tamil Nadu": [
        "Ariyalur", "Chengalpattu", "Chennai", "Coimbatore", "Cuddalore",
        "Dharmapuri", "Dindigul", "Erode", "Kallakurichi", "Kanchipuram",
        "Kanyakumari", "Karur", "Krishnagiri", "Madurai", "Mayiladuthurai",
        "Nagapattinam", "Namakkal", "Nilgiris", "Perambalur", "Pudukkottai",
        "Ramanathapuram", "Ranipet", "Salem", "Sivaganga", "Tenkasi",
        "Thanjavur", "Theni", "Thoothukudi", "Tiruchirappalli", "Tirunelveli",
        "Tirupathur", "Tiruppur", "Tiruvallur", "Tiruvannamalai", "Tiruvarur",
        "Vellore", "Viluppuram", "Virudhunagar",
    ],
    "Telangana": [
        "Adilabad", "Bhadradri Kothagudem", "Hanumakonda", "Hyderabad",
        "Jagtial", "Jangaon", "Jayashankar Bhupalpally", "Jogulamba Gadwal",
        "Kamareddy", "Karimnagar", "Khammam", "Kumuram Bheem Asifabad",
        "Mahabubabad", "Mahabubnagar", "Mancherial", "Medak",
        "Medchal-Malkajgiri", "Mulugu", "Nagarkurnool", "Nalgonda",
        "Narayanpet", "Nirmal", "Nizamabad", "Peddapalli", "Rajanna Sircilla",
        "Rangareddy", "Sangareddy", "Siddipet", "Suryapet", "Vikarabad",
        "Wanaparthy", "Warangal", "Yadadri Bhuvanagiri",
    ],
    "Tripura": [
        "Dhalai", "Gomati", "Khowai", "North Tripura", "Sepahijala",
        "South Tripura", "Unakoti", "West Tripura",
    ],
    "Uttar Pradesh": [
        "Agra", "Aligarh", "Ambedkar Nagar", "Amethi", "Amroha", "Auraiya",
        "Ayodhya", "Azamgarh", "Baghpat", "Bahraich", "Ballia", "Balrampur",
        "Banda", "Barabanki", "Bareilly", "Basti", "Bhadohi", "Bijnor",
        "Budaun", "Bulandshahr", "Chandauli", "Chitrakoot", "Deoria", "Etah",
        "Etawah", "Farrukhabad", "Fatehpur", "Firozabad", "Gautam Buddha Nagar",
        "Ghaziabad", "Ghazipur", "Gonda", "Gorakhpur", "Hamirpur", "Hapur",
        "Hardoi", "Hathras", "Jalaun", "Jaunpur", "Jhansi", "Kannauj",
        "Kanpur Dehat", "Kanpur Nagar", "Kasganj", "Kaushambi", "Kheri",
        "Kushinagar", "Lalitpur", "Lucknow", "Maharajganj", "Mahoba",
        "Mainpuri", "Mathura", "Mau", "Meerut", "Mirzapur", "Moradabad",
        "Muzaffarnagar", "Pilibhit", "Pratapgarh", "Prayagraj", "Raebareli",
        "Rampur", "Saharanpur", "Sambhal", "Sant Kabir Nagar", "Shahjahanpur",
        "Shamli", "Shrawasti", "Siddharthnagar", "Sitapur", "Sonbhadra",
        "Sultanpur", "Unnao", "Varanasi",
    ],
    "Uttarakhand": [
        "Almora", "Bageshwar", "Chamoli", "Champawat", "Dehradun", "Haridwar",
        "Nainital", "Pauri Garhwal", "Pithoragarh", "Rudraprayag",
        "Tehri Garhwal", "Udham Singh Nagar", "Uttarkashi",
    ],
    "West Bengal": [
        "Alipurduar", "Bankura", "Birbhum", "Cooch Behar", "Dakshin Dinajpur",
        "Darjeeling", "Hooghly", "Howrah", "Jalpaiguri", "Jhargram",
        "Kalimpong", "Kolkata", "Malda", "Murshidabad", "Nadia",
        "North 24 Parganas", "Paschim Bardhaman", "Paschim Medinipur",
        "Purba Bardhaman", "Purba Medinipur", "Purulia", "South 24 Parganas",
        "Uttar Dinajpur",
    ],
    # Union Territories
    "Andaman and Nicobar Islands": [
        "Nicobar", "North and Middle Andaman", "South Andaman",
    ],
    "Chandigarh": ["Chandigarh"],
    "Dadra and Nagar Haveli and Daman and Diu": [
        "Dadra and Nagar Haveli", "Daman", "Diu",
    ],
    "Delhi (NCT)": [
        "Central Delhi", "East Delhi", "New Delhi", "North Delhi",
        "North East Delhi", "North West Delhi", "Shahdara", "South Delhi",
        "South East Delhi", "South West Delhi", "West Delhi",
    ],
    "Jammu and Kashmir": [
        "Anantnag", "Bandipora", "Baramulla", "Budgam", "Doda", "Ganderbal",
        "Jammu", "Kathua", "Kishtwar", "Kulgam", "Kupwara", "Poonch",
        "Pulwama", "Rajouri", "Ramban", "Reasi", "Samba", "Shopian",
        "Srinagar", "Udhampur",
    ],
    "Ladakh": ["Kargil", "Leh"],
    "Lakshadweep": ["Lakshadweep"],
    "Puducherry": ["Karaikal", "Mahe", "Puducherry", "Yanam"],
}

# Detailed cities/towns keyed by (state_name, district_name):
# Each entry: (city_name, location_type, default_pin_code, alternative_names)
# Districts not listed explicitly below still receive their district headquarters automatically as a base record.
CITIES_DETAILED = {
    # TELANGANA (33 districts — rich coverage)
    ("Telangana", "Hyderabad"): [
        ("Hyderabad", "MUNICIPAL_CORPORATION", "500001", ["Hyd", "Bhagyanagar"]),
        ("Secunderabad", "MUNICIPAL_CORPORATION", "500003", ["Sec-bad"]),
        ("Golconda", "TOWN", "500008", []),
        ("Charminar", "TOWN", "500002", []),
    ],
    ("Telangana", "Rangareddy"): [
        ("Gachibowli", "MUNICIPAL_CORPORATION", "500032", []),
        ("Shamshabad", "MUNICIPALITY", "501218", []),
        ("Rajendranagar", "MUNICIPAL_CORPORATION", "500030", []),
        ("Ibrahimpatnam", "MUNICIPALITY", "501506", []),
        ("Shadnagar", "MUNICIPALITY", "509216", []),
        ("Manikonda", "MUNICIPALITY", "500089", []),
        ("Narsingi", "MUNICIPALITY", "500075", []),
        ("Badangpet", "MUNICIPAL_CORPORATION", "500058", []),
        ("Serilingampally", "MUNICIPAL_CORPORATION", "500019", []),
        ("Chevella", "TOWN", "501503", []),
        ("Maheshwaram", "TOWN", "501359", []),
    ],
    ("Telangana", "Medchal-Malkajgiri"): [
        ("Medchal", "MUNICIPALITY", "501401", []),
        ("Kompally", "MUNICIPALITY", "500100", []),
        ("Malkajgiri", "MUNICIPAL_CORPORATION", "500047", []),
        ("Uppal", "MUNICIPAL_CORPORATION", "500039", []),
        ("Kukatpally", "MUNICIPAL_CORPORATION", "500072", []),
        ("Alwal", "MUNICIPAL_CORPORATION", "500010", []),
        ("Bachupally", "MUNICIPALITY", "500090", []),
        ("Boduppal", "MUNICIPAL_CORPORATION", "500092", []),
        ("Peerzadiguda", "MUNICIPAL_CORPORATION", "500098", []),
        ("Dundigal", "MUNICIPALITY", "500043", []),
        ("Ghatkesar", "MUNICIPALITY", "501301", []),
        ("Nizampet", "MUNICIPAL_CORPORATION", "500090", []),
    ],
    ("Telangana", "Hanumakonda"): [
        ("Hanamkonda", "MUNICIPAL_CORPORATION", "506001", ["Hanumakonda"]),
        ("Kazipet", "MUNICIPAL_CORPORATION", "506003", []),
        ("Parkal", "MUNICIPALITY", "506164", []),
    ],
    ("Telangana", "Warangal"): [
        ("Warangal", "MUNICIPAL_CORPORATION", "506002", ["WGL"]),
        ("Narsampet", "MUNICIPALITY", "506132", []),
        ("Wardhannapet", "MUNICIPALITY", "506313", []),
    ],
    ("Telangana", "Nizamabad"): [
        ("Nizamabad", "MUNICIPAL_CORPORATION", "503001", ["NZB", "Indur"]),
        ("Armoor", "MUNICIPALITY", "503224", []),
        ("Bodhan", "MUNICIPALITY", "503185", []),
        ("Bheemgal", "MUNICIPALITY", "503307", []),
    ],
    ("Telangana", "Karimnagar"): [
        ("Karimnagar", "MUNICIPAL_CORPORATION", "505001", []),
        ("Huzurabad", "MUNICIPALITY", "505468", []),
        ("Jammikunta", "MUNICIPALITY", "505122", []),
        ("Choppandandi", "MUNICIPALITY", "505415", []),
    ],
    ("Telangana", "Khammam"): [
        ("Khammam", "MUNICIPAL_CORPORATION", "507001", []),
        ("Sathupalli", "MUNICIPALITY", "507303", []),
        ("Madhira", "MUNICIPALITY", "507203", []),
        ("Wyra", "MUNICIPALITY", "507165", []),
    ],
    ("Telangana", "Nalgonda"): [
        ("Nalgonda", "MUNICIPALITY", "508001", []),
        ("Miryalaguda", "MUNICIPALITY", "508207", []),
        ("Devarakonda", "MUNICIPALITY", "508248", []),
        ("Nakrekal", "MUNICIPALITY", "508211", []),
    ],
    ("Telangana", "Sangareddy"): [
        ("Sangareddy", "MUNICIPALITY", "502001", []),
        ("Patancheru", "MUNICIPAL_CORPORATION", "502319", []),
        ("Zaheerabad", "MUNICIPALITY", "502220", []),
        ("Sadashivpet", "MUNICIPALITY", "502291", []),
        ("Ameenpur", "MUNICIPALITY", "502032", []),
    ],
    ("Telangana", "Siddipet"): [
        ("Siddipet", "MUNICIPALITY", "502103", []),
        ("Gajwel", "MUNICIPALITY", "502278", []),
        ("Husnabad", "MUNICIPALITY", "505467", []),
        ("Dubbak", "MUNICIPALITY", "502108", []),
    ],
    ("Telangana", "Mahabubnagar"): [
        ("Mahabubnagar", "MUNICIPALITY", "509001", ["Palamuru"]),
        ("Jadcherla", "MUNICIPALITY", "509301", []),
        ("Bhoothpur", "MUNICIPALITY", "509382", []),
    ],
    ("Telangana", "Adilabad"): [
        ("Adilabad", "MUNICIPALITY", "504001", []),
        ("Utnoor", "TOWN", "504311", []),
    ],
    ("Telangana", "Bhadradri Kothagudem"): [
        ("Kothagudem", "MUNICIPALITY", "507101", []),
        ("Palvancha", "MUNICIPALITY", "507115", []),
        ("Bhadrachalam", "TOWN", "507111", []),
        ("Yellandu", "MUNICIPALITY", "507123", []),
    ],
    ("Telangana", "Jagtial"): [
        ("Jagtial", "MUNICIPALITY", "505327", []),
        ("Korutla", "MUNICIPALITY", "505326", []),
        ("Metpally", "MUNICIPALITY", "505325", []),
    ],
    ("Telangana", "Kamareddy"): [
        ("Kamareddy", "MUNICIPALITY", "503111", []),
        ("Banswada", "MUNICIPALITY", "503187", []),
        ("Yellareddy", "MUNICIPALITY", "503122", []),
    ],
    ("Telangana", "Mancherial"): [
        ("Mancherial", "MUNICIPALITY", "504208", []),
        ("Bellampalli", "MUNICIPALITY", "504251", []),
        ("Chennur", "MUNICIPALITY", "504201", []),
    ],
    ("Telangana", "Peddapalli"): [
        ("Peddapalli", "MUNICIPALITY", "505172", []),
        ("Ramagundam", "MUNICIPAL_CORPORATION", "505208", []),
        ("Godavarikhani", "MUNICIPAL_CORPORATION", "505209", []),
        ("Manthani", "MUNICIPALITY", "505184", []),
    ],
    ("Telangana", "Suryapet"): [
        ("Suryapet", "MUNICIPALITY", "508213", []),
        ("Kodad", "MUNICIPALITY", "508206", []),
        ("Huzurnagar", "MUNICIPALITY", "508204", []),
    ],
    ("Telangana", "Yadadri Bhuvanagiri"): [
        ("Bhongir", "MUNICIPALITY", "508116", ["Bhuvanagiri"]),
        ("Choutuppal", "MUNICIPALITY", "508252", []),
        ("Alair", "MUNICIPALITY", "508101", []),
    ],
    ("Telangana", "Medak"): [
        ("Medak", "MUNICIPALITY", "502110", []),
        ("Toopran", "MUNICIPALITY", "502334", []),
        ("Narsapur", "MUNICIPALITY", "502313", []),
    ],
    ("Telangana", "Nirmal"): [
        ("Nirmal", "MUNICIPALITY", "504106", []),
        ("Bhainsa", "MUNICIPALITY", "504103", []),
        ("Khanapur", "MUNICIPALITY", "504203", []),
    ],
    ("Telangana", "Vikarabad"): [
        ("Vikarabad", "MUNICIPALITY", "501101", []),
        ("Tandur", "MUNICIPALITY", "501141", []),
        ("Parigi", "MUNICIPALITY", "501501", []),
    ],
    ("Telangana", "Wanaparthy"): [
        ("Wanaparthy", "MUNICIPALITY", "509103", []),
        ("Kothakota", "MUNICIPALITY", "509381", []),
    ],
    ("Telangana", "Rajanna Sircilla"): [
        ("Sircilla", "MUNICIPALITY", "505301", []),
        ("Vemulawada", "MUNICIPALITY", "505302", []),
    ],
    ("Telangana", "Jangaon"): [("Jangaon", "MUNICIPALITY", "506167", [])],
    ("Telangana", "Jayashankar Bhupalpally"): [("Bhupalpally", "MUNICIPALITY", "506169", [])],
    ("Telangana", "Jogulamba Gadwal"): [("Gadwal", "MUNICIPALITY", "509125", [])],
    ("Telangana", "Kumuram Bheem Asifabad"): [
        ("Asifabad", "TOWN", "504293", []),
        ("Kagaznagar", "MUNICIPALITY", "504296", []),
    ],
    ("Telangana", "Mahabubabad"): [("Mahabubabad", "MUNICIPALITY", "506101", [])],
    ("Telangana", "Mulugu"): [("Mulugu", "TOWN", "506343", [])],
    ("Telangana", "Nagarkurnool"): [
        ("Nagarkurnool", "MUNICIPALITY", "509209", []),
        ("Kalwakurthy", "MUNICIPALITY", "509324", []),
    ],
    ("Telangana", "Narayanpet"): [("Narayanpet", "MUNICIPALITY", "509210", [])],

    # ANDHRA PRADESH (key cities)
    ("Andhra Pradesh", "NTR"): [
        ("Vijayawada", "MUNICIPAL_CORPORATION", "520001", ["Bezwada"]),
        ("Ibrahimpatnam", "TOWN", "521456", []),
        ("Nandigama", "MUNICIPALITY", "521185", []),
    ],
    ("Andhra Pradesh", "Visakhapatnam"): [
        ("Visakhapatnam", "MUNICIPAL_CORPORATION", "530001", ["Vizag", "Waltair"]),
        ("Bheemunipatnam", "MUNICIPAL_CORPORATION", "531163", []),
    ],
    ("Andhra Pradesh", "Guntur"): [
        ("Guntur", "MUNICIPAL_CORPORATION", "522001", []),
        ("Tenali", "MUNICIPALITY", "522201", []),
        ("Mangalagiri", "MUNICIPAL_CORPORATION", "522503", []),
    ],
    ("Andhra Pradesh", "Tirupati"): [
        ("Tirupati", "MUNICIPAL_CORPORATION", "517501", []),
        ("Srikalahasti", "MUNICIPALITY", "517644", []),
        ("Gudur", "MUNICIPALITY", "524101", []),
    ],
    ("Andhra Pradesh", "Sri Potti Sriramulu Nellore"): [
        ("Nellore", "MUNICIPAL_CORPORATION", "524001", []),
        ("Kavali", "MUNICIPALITY", "524201", []),
    ],
    ("Andhra Pradesh", "Kurnool"): [
        ("Kurnool", "MUNICIPAL_CORPORATION", "518001", []),
        ("Adoni", "MUNICIPALITY", "518301", []),
    ],
    ("Andhra Pradesh", "East Godavari"): [
        ("Rajamahendravaram", "MUNICIPAL_CORPORATION", "533101", ["Rajahmundry"]),
    ],
    ("Andhra Pradesh", "Kakinada"): [
        ("Kakinada", "MUNICIPAL_CORPORATION", "533001", []),
        ("Tuni", "MUNICIPALITY", "533401", []),
    ],
    ("Andhra Pradesh", "Ananthapuramu"): [
        ("Anantapur", "MUNICIPAL_CORPORATION", "515001", ["Ananthapuramu"]),
    ],
    ("Andhra Pradesh", "YSR Kadapa"): [
        ("Kadapa", "MUNICIPAL_CORPORATION", "516001", ["Cuddapah"]),
        ("Proddatur", "MUNICIPALITY", "516360", []),
    ],
    ("Andhra Pradesh", "Eluru"): [("Eluru", "MUNICIPAL_CORPORATION", "534001", [])],
    ("Andhra Pradesh", "Krishna"): [("Machilipatnam", "MUNICIPAL_CORPORATION", "521001", [])],
    ("Andhra Pradesh", "Prakasam"): [("Ongole", "MUNICIPAL_CORPORATION", "523001", [])],
    ("Andhra Pradesh", "Srikakulam"): [("Srikakulam", "MUNICIPAL_CORPORATION", "532001", [])],
    ("Andhra Pradesh", "Vizianagaram"): [("Vizianagaram", "MUNICIPAL_CORPORATION", "535001", [])],
    ("Andhra Pradesh", "West Godavari"): [("Bhimavaram", "MUNICIPALITY", "534201", [])],
    ("Andhra Pradesh", "Chittoor"): [("Chittoor", "MUNICIPAL_CORPORATION", "517001", [])],
    ("Andhra Pradesh", "Nandyal"): [("Nandyal", "MUNICIPALITY", "518501", [])],
    ("Andhra Pradesh", "Bapatla"): [("Bapatla", "MUNICIPALITY", "522101", [])],
    ("Andhra Pradesh", "Annamayya"): [("Rayachoti", "MUNICIPALITY", "516269", []), ("Madanapalle", "MUNICIPALITY", "517325", [])],
    ("Andhra Pradesh", "Palnadu"): [("Narasaraopet", "MUNICIPALITY", "522601", [])],
    ("Andhra Pradesh", "Anakapalli"): [("Anakapalli", "MUNICIPAL_CORPORATION", "531001", [])],
    ("Andhra Pradesh", "Dr. B.R. Ambedkar Konaseema"): [("Amalapuram", "MUNICIPALITY", "533201", [])],
    ("Andhra Pradesh", "Sri Sathya Sai"): [("Puttaparthi", "TOWN", "515134", []), ("Hindupur", "MUNICIPALITY", "515201", [])],
    ("Andhra Pradesh", "Parvathipuram Manyam"): [("Parvathipuram", "MUNICIPALITY", "535501", [])],
    ("Andhra Pradesh", "Alluri Sitharama Raju"): [("Paderu", "TOWN", "531024", [])],

    # KARNATAKA
    ("Karnataka", "Bengaluru Urban"): [
        ("Bengaluru", "MUNICIPAL_CORPORATION", "560001", ["Bangalore", "BLR"]),
        ("Yelahanka", "MUNICIPAL_CORPORATION", "560064", []),
        ("Anekal", "TOWN", "562106", []),
        ("Kengeri", "MUNICIPAL_CORPORATION", "560060", []),
    ],
    ("Karnataka", "Bengaluru Rural"): [
        ("Devanahalli", "TOWN", "562110", []),
        ("Doddaballapura", "MUNICIPALITY", "561203", []),
        ("Hosakote", "MUNICIPALITY", "562114", []),
        ("Nelamangala", "TOWN", "562123", []),
    ],
    ("Karnataka", "Mysuru"): [("Mysuru", "MUNICIPAL_CORPORATION", "570001", ["Mysore"])],
    ("Karnataka", "Dakshina Kannada"): [
        ("Mangaluru", "MUNICIPAL_CORPORATION", "575001", ["Mangalore"]),
        ("Bantwal", "TOWN", "574211", []),
        ("Puttur", "MUNICIPALITY", "574201", []),
    ],
    ("Karnataka", "Dharwad"): [
        ("Hubballi", "MUNICIPAL_CORPORATION", "580020", ["Hubli"]),
        ("Dharwad", "MUNICIPAL_CORPORATION", "580001", []),
    ],
    ("Karnataka", "Belagavi"): [("Belagavi", "MUNICIPAL_CORPORATION", "590001", ["Belgaum"])],
    ("Karnataka", "Kalaburagi"): [("Kalaburagi", "MUNICIPAL_CORPORATION", "585101", ["Gulbarga"])],
    ("Karnataka", "Ballari"): [("Ballari", "MUNICIPAL_CORPORATION", "583101", ["Bellary"])],
    ("Karnataka", "Udupi"): [
        ("Udupi", "MUNICIPALITY", "576101", []),
        ("Manipal", "MUNICIPALITY", "576104", []),
        ("Kundapura", "TOWN", "576201", []),
    ],
    ("Karnataka", "Shivamogga"): [("Shivamogga", "MUNICIPAL_CORPORATION", "577201", ["Shimoga"])],
    ("Karnataka", "Tumakuru"): [("Tumakuru", "MUNICIPAL_CORPORATION", "572101", ["Tumkur"])],
    ("Karnataka", "Davanagere"): [("Davanagere", "MUNICIPAL_CORPORATION", "577001", [])],
    ("Karnataka", "Vijayapura"): [("Vijayapura", "MUNICIPAL_CORPORATION", "586101", ["Bijapur"])],
    ("Karnataka", "Mandya"): [("Mandya", "MUNICIPALITY", "571401", [])],
    ("Karnataka", "Vijayanagara"): [("Hosapete", "MUNICIPALITY", "583201", ["Hospet"])],
    ("Karnataka", "Raichur"): [("Raichur", "MUNICIPALITY", "584101", [])],

    # MAHARASHTRA
    ("Maharashtra", "Mumbai City"): [("Mumbai", "MUNICIPAL_CORPORATION", "400001", ["Bombay"])],
    ("Maharashtra", "Mumbai Suburban"): [
        ("Andheri", "MUNICIPAL_CORPORATION", "400053", []),
        ("Bandra", "MUNICIPAL_CORPORATION", "400050", []),
        ("Borivali", "MUNICIPAL_CORPORATION", "400091", []),
        ("Kurla", "MUNICIPAL_CORPORATION", "400070", []),
    ],
    ("Maharashtra", "Pune"): [
        ("Pune", "MUNICIPAL_CORPORATION", "411001", ["Poona"]),
        ("Pimpri-Chinchwad", "MUNICIPAL_CORPORATION", "411018", ["PCMC"]),
        ("Hinjawadi", "CENSUS_TOWN", "411057", ["Hinjewadi"]),
        ("Baramati", "MUNICIPALITY", "413102", []),
    ],
    ("Maharashtra", "Thane"): [
        ("Thane", "MUNICIPAL_CORPORATION", "400601", []),
        ("Navi Mumbai", "MUNICIPAL_CORPORATION", "400703", []),
        ("Kalyan-Dombivli", "MUNICIPAL_CORPORATION", "421301", ["Kalyan", "Dombivli"]),
        ("Mira-Bhayandar", "MUNICIPAL_CORPORATION", "401105", []),
        ("Ulhasnagar", "MUNICIPAL_CORPORATION", "421001", []),
    ],
    ("Maharashtra", "Nagpur"): [("Nagpur", "MUNICIPAL_CORPORATION", "440001", [])],
    ("Maharashtra", "Nashik"): [("Nashik", "MUNICIPAL_CORPORATION", "422001", ["Nasik"])],
    ("Maharashtra", "Chhatrapati Sambhajinagar"): [("Chhatrapati Sambhajinagar", "MUNICIPAL_CORPORATION", "431001", ["Aurangabad"])],
    ("Maharashtra", "Raigad"): [
        ("Panvel", "MUNICIPAL_CORPORATION", "410206", []),
        ("Alibaug", "MUNICIPALITY", "402201", []),
    ],
    ("Maharashtra", "Palghar"): [
        ("Vasai-Virar", "MUNICIPAL_CORPORATION", "401202", []),
        ("Palghar", "MUNICIPALITY", "401404", []),
    ],
    ("Maharashtra", "Kolhapur"): [("Kolhapur", "MUNICIPAL_CORPORATION", "416001", [])],
    ("Maharashtra", "Solapur"): [("Solapur", "MUNICIPAL_CORPORATION", "413001", [])],

    # TAMIL NADU
    ("Tamil Nadu", "Chennai"): [("Chennai", "MUNICIPAL_CORPORATION", "600001", ["Madras"])],
    ("Tamil Nadu", "Coimbatore"): [("Coimbatore", "MUNICIPAL_CORPORATION", "641001", ["Kovai"])],
    ("Tamil Nadu", "Madurai"): [("Madurai", "MUNICIPAL_CORPORATION", "625001", [])],
    ("Tamil Nadu", "Tiruchirappalli"): [("Tiruchirappalli", "MUNICIPAL_CORPORATION", "620001", ["Trichy"])],
    ("Tamil Nadu", "Salem"): [("Salem", "MUNICIPAL_CORPORATION", "636001", [])],
    ("Tamil Nadu", "Vellore"): [("Vellore", "MUNICIPAL_CORPORATION", "632001", [])],
    ("Tamil Nadu", "Chengalpattu"): [
        ("Tambaram", "MUNICIPAL_CORPORATION", "600045", []),
        ("Chengalpattu", "MUNICIPALITY", "603001", []),
    ],
    ("Tamil Nadu", "Erode"): [("Erode", "MUNICIPAL_CORPORATION", "638001", [])],
    ("Tamil Nadu", "Tirunelveli"): [("Tirunelveli", "MUNICIPAL_CORPORATION", "627001", [])],
    ("Tamil Nadu", "Tiruppur"): [("Tiruppur", "MUNICIPAL_CORPORATION", "641601", [])],
    ("Tamil Nadu", "Thoothukudi"): [("Thoothukudi", "MUNICIPAL_CORPORATION", "628001", ["Tuticorin"])],

    # KERALA
    ("Kerala", "Thiruvananthapuram"): [("Thiruvananthapuram", "MUNICIPAL_CORPORATION", "695001", ["Trivandrum"])],
    ("Kerala", "Ernakulam"): [
        ("Kochi", "MUNICIPAL_CORPORATION", "682001", ["Cochin", "Ernakulam"]),
        ("Aluva", "MUNICIPALITY", "683101", []),
    ],
    ("Kerala", "Kozhikode"): [("Kozhikode", "MUNICIPAL_CORPORATION", "673001", ["Calicut"])],
    ("Kerala", "Thrissur"): [("Thrissur", "MUNICIPAL_CORPORATION", "680001", ["Trichur"])],
    ("Kerala", "Kollam"): [("Kollam", "MUNICIPAL_CORPORATION", "691001", ["Quilon"])],
    ("Kerala", "Kannur"): [("Kannur", "MUNICIPAL_CORPORATION", "670001", ["Cannanore"])],

    # DELHI (NCT)
    ("Delhi (NCT)", "New Delhi"): [("New Delhi", "MUNICIPAL_CORPORATION", "110001", ["Delhi"])],
    ("Delhi (NCT)", "South Delhi"): [("Saket", "MUNICIPAL_CORPORATION", "110017", ["Hauz Khas"])],
    ("Delhi (NCT)", "South West Delhi"): [("Dwarka", "MUNICIPAL_CORPORATION", "110075", [])],
    ("Delhi (NCT)", "East Delhi"): [("Preet Vihar", "MUNICIPAL_CORPORATION", "110092", [])],
    ("Delhi (NCT)", "North West Delhi"): [("Rohini", "MUNICIPAL_CORPORATION", "110085", [])],
    ("Delhi (NCT)", "Central Delhi"): [("Connaught Place", "MUNICIPAL_CORPORATION", "110001", ["Daryaganj"])],

    # UTTAR PRADESH
    ("Uttar Pradesh", "Gautam Buddha Nagar"): [
        ("Noida", "MUNICIPALITY", "201301", ["New Okhla"]),
        ("Greater Noida", "MUNICIPALITY", "201308", []),
    ],
    ("Uttar Pradesh", "Lucknow"): [("Lucknow", "MUNICIPAL_CORPORATION", "226001", [])],
    ("Uttar Pradesh", "Ghaziabad"): [("Ghaziabad", "MUNICIPAL_CORPORATION", "201001", [])],
    ("Uttar Pradesh", "Varanasi"): [("Varanasi", "MUNICIPAL_CORPORATION", "221001", ["Banaras", "Kashi"])],
    ("Uttar Pradesh", "Prayagraj"): [("Prayagraj", "MUNICIPAL_CORPORATION", "211001", ["Allahabad"])],
    ("Uttar Pradesh", "Agra"): [("Agra", "MUNICIPAL_CORPORATION", "282001", [])],
    ("Uttar Pradesh", "Kanpur Nagar"): [("Kanpur", "MUNICIPAL_CORPORATION", "208001", [])],
    ("Uttar Pradesh", "Meerut"): [("Meerut", "MUNICIPAL_CORPORATION", "250001", [])],
    ("Uttar Pradesh", "Ayodhya"): [("Ayodhya", "MUNICIPAL_CORPORATION", "224123", ["Faizabad"])],

    # HARYANA
    ("Haryana", "Gurugram"): [("Gurugram", "MUNICIPAL_CORPORATION", "122001", ["Gurgaon"])],
    ("Haryana", "Faridabad"): [("Faridabad", "MUNICIPAL_CORPORATION", "121001", [])],
    ("Haryana", "Panchkula"): [("Panchkula", "MUNICIPAL_CORPORATION", "134109", [])],
    ("Haryana", "Hisar"): [("Hisar", "MUNICIPAL_CORPORATION", "125001", [])],
    ("Haryana", "Karnal"): [("Karnal", "MUNICIPAL_CORPORATION", "132001", [])],

    # GUJARAT
    ("Gujarat", "Ahmedabad"): [("Ahmedabad", "MUNICIPAL_CORPORATION", "380001", ["Amdavad"])],
    ("Gujarat", "Surat"): [("Surat", "MUNICIPAL_CORPORATION", "395003", [])],
    ("Gujarat", "Vadodara"): [("Vadodara", "MUNICIPAL_CORPORATION", "390001", ["Baroda"])],
    ("Gujarat", "Rajkot"): [("Rajkot", "MUNICIPAL_CORPORATION", "360001", [])],
    ("Gujarat", "Gandhinagar"): [("Gandhinagar", "MUNICIPAL_CORPORATION", "382010", [])],

    # RAJASTHAN
    ("Rajasthan", "Jaipur"): [("Jaipur", "MUNICIPAL_CORPORATION", "302001", ["Pink City"])],
    ("Rajasthan", "Jodhpur"): [("Jodhpur", "MUNICIPAL_CORPORATION", "342001", [])],
    ("Rajasthan", "Kota"): [("Kota", "MUNICIPAL_CORPORATION", "324001", [])],
    ("Rajasthan", "Udaipur"): [("Udaipur", "MUNICIPAL_CORPORATION", "313001", [])],
    ("Rajasthan", "Ajmer"): [("Ajmer", "MUNICIPAL_CORPORATION", "305001", [])],

    # WEST BENGAL
    ("West Bengal", "Kolkata"): [("Kolkata", "MUNICIPAL_CORPORATION", "700001", ["Calcutta"])],
    ("West Bengal", "Howrah"): [("Howrah", "MUNICIPAL_CORPORATION", "711101", [])],
    ("West Bengal", "North 24 Parganas"): [("Bidhannagar", "MUNICIPAL_CORPORATION", "700091", ["Salt Lake"])],
    ("West Bengal", "Darjeeling"): [("Siliguri", "MUNICIPAL_CORPORATION", "734001", []), ("Darjeeling", "MUNICIPALITY", "734101", [])],

    # MADHYA PRADESH
    ("Madhya Pradesh", "Indore"): [("Indore", "MUNICIPAL_CORPORATION", "452001", [])],
    ("Madhya Pradesh", "Bhopal"): [("Bhopal", "MUNICIPAL_CORPORATION", "462001", [])],
    ("Madhya Pradesh", "Jabalpur"): [("Jabalpur", "MUNICIPAL_CORPORATION", "482001", [])],
    ("Madhya Pradesh", "Gwalior"): [("Gwalior", "MUNICIPAL_CORPORATION", "474001", [])],
    ("Madhya Pradesh", "Ujjain"): [("Ujjain", "MUNICIPAL_CORPORATION", "456001", [])],

    # PUNJAB & CHANDIGARH
    ("Punjab", "Ludhiana"): [("Ludhiana", "MUNICIPAL_CORPORATION", "141001", [])],
    ("Punjab", "Amritsar"): [("Amritsar", "MUNICIPAL_CORPORATION", "143001", [])],
    ("Punjab", "Jalandhar"): [("Jalandhar", "MUNICIPAL_CORPORATION", "144001", [])],
    ("Punjab", "Sahibzada Ajit Singh Nagar"): [("Mohali", "MUNICIPAL_CORPORATION", "160055", ["SAS Nagar"])],
    ("Chandigarh", "Chandigarh"): [("Chandigarh", "MUNICIPAL_CORPORATION", "160001", [])],

    # BIHAR / JHARKHAND / ODISHA / ASSAM
    ("Bihar", "Patna"): [("Patna", "MUNICIPAL_CORPORATION", "800001", [])],
    ("Bihar", "Gaya"): [("Gaya", "MUNICIPAL_CORPORATION", "823001", [])],
    ("Bihar", "Muzaffarpur"): [("Muzaffarpur", "MUNICIPAL_CORPORATION", "842001", [])],
    ("Jharkhand", "Ranchi"): [("Ranchi", "MUNICIPAL_CORPORATION", "834001", [])],
    ("Jharkhand", "East Singhbhum"): [("Jamshedpur", "MUNICIPAL_CORPORATION", "831001", ["Tatanagar"])],
    ("Odisha", "Khordha"): [("Bhubaneswar", "MUNICIPAL_CORPORATION", "751001", [])],
    ("Odisha", "Cuttack"): [("Cuttack", "MUNICIPAL_CORPORATION", "753001", [])],
    ("Assam", "Kamrup Metropolitan"): [("Guwahati", "MUNICIPAL_CORPORATION", "781001", [])],

    # GOA / UTTARAKHAND / HIMACHAL / J&K / PUDUCHERRY
    ("Goa", "North Goa"): [("Panaji", "MUNICIPAL_CORPORATION", "403001", ["Panjim"])],
    ("Goa", "South Goa"): [("Margao", "MUNICIPALITY", "403601", ["Madgaon"])],
    ("Uttarakhand", "Dehradun"): [("Dehradun", "MUNICIPAL_CORPORATION", "248001", [])],
    ("Uttarakhand", "Haridwar"): [("Haridwar", "MUNICIPAL_CORPORATION", "249401", []), ("Roorkee", "MUNICIPAL_CORPORATION", "247667", [])],
    ("Himachal Pradesh", "Shimla"): [("Shimla", "MUNICIPAL_CORPORATION", "171001", [])],
    ("Jammu and Kashmir", "Srinagar"): [("Srinagar", "MUNICIPAL_CORPORATION", "190001", [])],
    ("Jammu and Kashmir", "Jammu"): [("Jammu", "MUNICIPAL_CORPORATION", "180001", [])],
    ("Puducherry", "Puducherry"): [("Puducherry", "MUNICIPALITY", "605001", ["Pondicherry"])],

    # Duplicate city name test/real-world support examples:
    # (e.g., Aurangabad exists in Bihar and previously in Maharashtra; Pratapgarh in UP & Rajasthan;
    #  Ibrahimpatnam in Telangana/Rangareddy & AP/NTR; Bilaspur in HP & Chhattisgarh;
    #  Hamirpur in HP & UP; Balrampur in UP & Chhattisgarh)
}

# Key Areas / Localities keyed by (state, district, city):
# Each entry: (area_name, pin_code)
AREAS_DETAILED = {
    ("Telangana", "Hyderabad", "Hyderabad"): [
        ("Banjara Hills", "500034"),
        ("Jubilee Hills", "500033"),
        ("Madhapur", "500081"),
        ("Hitec City", "500081"),
        ("Kondapur", "500084"),
        ("Ameerpet", "500016"),
        ("Begumpet", "500016"),
        ("Somajiguda", "500082"),
        ("Abids", "500001"),
        ("Dilsukhnagar", "500060"),
        ("Himayatnagar", "500029"),
        ("Koti", "500095"),
        ("Mehdipatnam", "500028"),
        ("Tolichowki", "500008"),
    ],
    ("Telangana", "Hyderabad", "Secunderabad"): [
        ("Marredpally", "500026"),
        ("Tarnaka", "500017"),
        ("Trimulgherry", "500015"),
        ("Begumpet", "500016"),
        ("Sainikpuri", "500094"),
    ],
    ("Telangana", "Rangareddy", "Gachibowli"): [
        ("Financial District", "500032"),
        ("Nanakramguda", "500032"),
        ("Raidurgam", "500032"),
        ("Kondapur", "500084"),
        ("Kokapet", "500075"),
    ],
    ("Telangana", "Medchal-Malkajgiri", "Kompally"): [
        ("Suchitra Circle", "500067"),
        ("Petbasheerabad", "500067"),
        ("Bowenpally", "500011"),
    ],
    ("Telangana", "Nizamabad", "Nizamabad"): [
        ("Subhash Nagar", "503002"),
        ("Vinayak Nagar", "503001"),
        ("Pragathi Nagar", "503001"),
        ("Armoor Road", "503003"),
    ],
    ("Karnataka", "Bengaluru Urban", "Bengaluru"): [
        ("Indiranagar", "560038"),
        ("Koramangala", "560034"),
        ("Whitefield", "560066"),
        ("Jayanagar", "560041"),
        ("HSR Layout", "560102"),
        ("Electronic City", "560100"),
        ("Marathahalli", "560037"),
        ("Hebbal", "560024"),
        ("Malleshwaram", "560003"),
        ("JP Nagar", "560078"),
        ("Banashankari", "560070"),
    ],
    ("Maharashtra", "Pune", "Pune"): [
        ("Kothrud", "411038"),
        ("Viman Nagar", "411014"),
        ("Koregaon Park", "411001"),
        ("Baner", "411045"),
        ("Wakad", "411057"),
        ("Hadapsar", "411028"),
        ("Aundh", "411007"),
    ],
    ("Maharashtra", "Mumbai Suburban", "Andheri"): [
        ("Andheri West", "400053"),
        ("Andheri East", "400069"),
        ("Powai", "400076"),
        ("Juhu", "400049"),
    ],
    ("Tamil Nadu", "Chennai", "Chennai"): [
        ("Adyar", "600020"),
        ("Anna Nagar", "600040"),
        ("Velachery", "600042"),
        ("T. Nagar", "600017"),
        ("OMR / Sholinganallur", "600119"),
        ("Mylapore", "600004"),
    ],
    ("Andhra Pradesh", "NTR", "Vijayawada"): [
        ("Benz Circle", "520010"),
        ("Patamata", "520010"),
        ("Moghalrajpuram", "520010"),
        ("Governorpet", "520002"),
    ],
    ("Andhra Pradesh", "Visakhapatnam", "Visakhapatnam"): [
        ("MVP Colony", "530017"),
        ("Madhurawada", "530048"),
        ("Gajuwaka", "530026"),
        ("Dwaraka Nagar", "530016"),
    ],
    ("Uttar Pradesh", "Gautam Buddha Nagar", "Noida"): [
        ("Sector 18", "201301"),
        ("Sector 62", "201309"),
        ("Sector 137", "201305"),
        ("Sector 44", "201301"),
    ],
    ("Haryana", "Gurugram", "Gurugram"): [
        ("DLF Phase 1", "122002"),
        ("DLF Phase 3 / Cyber City", "122002"),
        ("Sector 56", "122011"),
        ("Sohna Road", "122018"),
    ],
}
