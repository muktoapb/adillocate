"""Invented content for one fictional municipality, Bandar Seri Adilan. No real people or places."""

# name, need index. Two high-need areas (Kampung Teluk Jati, Desa Embun Pagi) send few requests on purpose.
NEIGHBOURHOODS = [
    ("Kampung Teluk Jati", 88, 0.35), ("Desa Embun Pagi", 81, 0.45), ("Taman Bayu Lestari", 74, 1.0),
    ("Kampung Sungai Kenari", 69, 1.0), ("Taman Cahaya Rimba", 62, 1.1), ("Pangsa Seri Adilan", 58, 1.2),
    ("Taman Puncak Selasih", 51, 1.0), ("Kampung Bukit Mengkuang", 46, 0.9), ("Taman Warisan Kota", 45, 1.4),
    ("Desa Tasik Kristal", 37, 1.5), ("Taman Aman Permata", 28, 1.7), ("Bandar Seri Adilan Pusat", 21, 1.9),
]
CATEGORIES = ["Roads", "Drainage", "Public facilities", "Accessibility", "Community programmes"]
PLACES = [
    "Jalan Kenanga", "Jalan Melur 3", "Lorong Cempaka", "Jalan Tasik", "Persiaran Utama", "Jalan Pasar Lama",
    "Lorong Mawar 7", "Jalan Sekolah", "Jalan Dahlia 2", "Lorong Surau", "Jalan Padang", "Jalan Teratai 5",
]

# category: [(title, description, urgency range, cost range in RM, people range)]
TEMPLATES = {
    "Roads": [
        ("Repair potholes on {p}", "Several deep potholes have opened since the last heavy rain. Motorcyclists swerve into the other lane to avoid them.", (3, 5), (18_000, 65_000), (150, 1800)),
        ("Replace broken street lights on {p}", "Most of the lights along this stretch are out. Residents returning from evening shifts walk home in the dark.", (3, 5), (20_000, 60_000), (120, 900)),
        ("Add a speed hump near {p}", "Drivers use this road as a shortcut and pass the playground too fast. Parents have asked for a hump and clear signs.", (2, 4), (6_000, 15_000), (80, 600)),
        ("Repaint the crossing on {p}", "The crossing lines have faded and drivers no longer stop for schoolchildren in the morning.", (2, 4), (3_000, 9_000), (200, 1200)),
        ("Resurface the worn section of {p}", "The surface has cracked along the whole section and holds water after rain. Patching no longer lasts.", (2, 4), (70_000, 180_000), (400, 3000)),
    ],
    "Drainage": [
        ("Clear and repair the drain along {p}", "The drain wall has collapsed and is full of silt. Water enters the nearest houses whenever it rains for more than an hour.", (4, 5), (45_000, 140_000), (200, 2200)),
        ("Replace the damaged culvert at {p}", "The culvert is cracked and the road above it has begun to sink. Lorries still use it every day.", (3, 5), (60_000, 160_000), (150, 1500)),
        ("Cover the open drain beside {p}", "The drain is deep and has no cover. An elderly resident fell in last month while stepping aside for a car.", (3, 5), (12_000, 38_000), (60, 500)),
        ("Widen the outlet drain near {p}", "Water backs up here because the outlet is too narrow. The car park floods several times a year.", (2, 4), (50_000, 120_000), (100, 900)),
    ],
    "Public facilities": [
        ("Repair the playground at {p}", "The swing frame is rusted through and the rubber floor has lifted. The area is taped off but children still play there.", (2, 4), (25_000, 75_000), (150, 900)),
        ("Fix the roof of the community hall near {p}", "The roof leaks over the stage and the electrical board. Classes are cancelled when it rains.", (3, 4), (35_000, 95_000), (300, 1600)),
        ("Refurbish the public toilets at {p}", "Two of the four toilets do not flush and the doors do not lock. Stallholders and customers rely on them.", (2, 4), (18_000, 55_000), (250, 2100)),
        ("Add benches and shade at {p}", "People wait here for the bus in full sun. Older residents have asked for a covered place to sit.", (1, 3), (8_000, 24_000), (80, 700)),
        ("Replace the library air conditioning near {p}", "The reading room is too hot to use in the afternoon, when most students come to study.", (1, 3), (15_000, 40_000), (100, 800)),
    ],
    "Accessibility": [
        ("Build a ramp at the clinic on {p}", "The clinic entrance has four steps and no handrail. Wheelchair users are carried in by relatives.", (3, 5), (8_000, 26_000), (40, 450)),
        ("Lower the kerbs along {p}", "The kerbs are too high for wheelchairs and pushchairs, so people travel on the road instead.", (2, 4), (14_000, 42_000), (60, 700)),
        ("Lay tactile paving at {p}", "Blind residents have no guide to the crossing or the bus stop at this junction.", (2, 4), (16_000, 48_000), (20, 300)),
        ("Repair the lift at the flats on {p}", "One of the two lifts has been out of order for weeks. Residents on the upper floors who cannot use stairs are staying home.", (4, 5), (55_000, 130_000), (180, 800)),
    ],
    "Community programmes": [
        ("Start an after-school reading club at {p}", "Volunteers are ready to run two sessions a week. They need books, tables and a small budget for materials.", (1, 3), (5_000, 16_000), (30, 160)),
        ("Run a health screening day at {p}", "Many older residents have not had a check-up in years. A yearly day with blood pressure and sugar tests would reach them.", (2, 4), (7_000, 20_000), (120, 700)),
        ("Set up a community garden on {p}", "An unused plot has become a dumping spot. Neighbours have offered to look after it once it is cleared and fenced.", (1, 2), (9_000, 28_000), (40, 260)),
        ("Offer job skills classes at {p}", "Young adults have asked for short evening courses in repair work and basic accounting.", (2, 3), (12_000, 36_000), (30, 220)),
        ("Hold a flood readiness workshop at {p}", "Families near the river want to know what to pack, whom to call and where to go when the water rises.", (2, 4), (3_000, 9_000), (90, 600)),
    ],
}

QUESTIONS = [
    ("Which house numbers are affected most often?", "Numbers 12 to 28 on the lower side. The last time was three weeks ago."),
    ("Is the work on council land or private land?", "It is on the council reserve beside the road. The residents' association checked the plan."),
    ("How did you estimate the cost?", "A local contractor visited and gave us a written estimate, which we rounded up."),
    ("Has anyone been hurt because of this?", "Yes, two minor injuries this year. Both were treated at the clinic."),
]
REJECT_REASONS = [
    "This road is maintained by the state road department. We have passed your report to them.",
    "The same work was completed last month under an existing contract.",
    "The site is privately owned, so council funds cannot be used here.",
]
