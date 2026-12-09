from pathlib import Path
import shutil

from reportlab.lib import colors
from reportlab.lib.enums import TA_RIGHT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import mm
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.pdfbase import pdfmetrics
from reportlab.platypus import (
    BaseDocTemplate,
    Frame,
    KeepTogether,
    PageTemplate,
    Paragraph,
    Spacer,
    Table,
    TableStyle,
)


ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "output" / "pdf" / "Andrew_Chung_Public_CV.pdf"
SITE_COPY = ROOT / "assets" / "documents" / "Andrew_Chung_Public_CV.pdf"

OUTPUT.parent.mkdir(parents=True, exist_ok=True)
SITE_COPY.parent.mkdir(parents=True, exist_ok=True)

PAGE_W, PAGE_H = A4
MARGIN_X = 16 * mm
MARGIN_TOP = 13 * mm
MARGIN_BOTTOM = 13 * mm

NAVY = colors.HexColor("#102C44")
BLUE = colors.HexColor("#17679A")
INK = colors.HexColor("#15202A")
MUTED = colors.HexColor("#52616D")
LINE = colors.HexColor("#D9E1E7")
PALE = colors.HexColor("#EDF5FA")


def register_fonts():
    candidates = [
        ("DejaVu", Path("/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf"), Path("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf")),
        ("DejaVu", Path("C:/Windows/Fonts/DejaVuSans.ttf"), Path("C:/Windows/Fonts/DejaVuSans-Bold.ttf")),
        ("Aptos", Path("C:/Windows/Fonts/Aptos.ttf"), Path("C:/Windows/Fonts/Aptos-Bold.ttf")),
        ("Arial", Path("C:/Windows/Fonts/arial.ttf"), Path("C:/Windows/Fonts/arialbd.ttf")),
    ]
    for family, regular, bold in candidates:
        if regular.exists() and bold.exists():
            pdfmetrics.registerFont(TTFont(f"{family}-Regular", str(regular)))
            pdfmetrics.registerFont(TTFont(f"{family}-Bold", str(bold)))
            return f"{family}-Regular", f"{family}-Bold"
    return "Helvetica", "Helvetica-Bold"


FONT, FONT_BOLD = register_fonts()

name_style = ParagraphStyle(
    "Name",
    fontName=FONT_BOLD,
    fontSize=22,
    leading=24,
    textColor=NAVY,
    spaceAfter=2,
)
role_style = ParagraphStyle(
    "Role",
    fontName=FONT,
    fontSize=9.5,
    leading=12,
    textColor=MUTED,
)
contact_style = ParagraphStyle(
    "Contact",
    fontName=FONT,
    fontSize=7.8,
    leading=10,
    textColor=BLUE,
    alignment=TA_RIGHT,
)
section_style = ParagraphStyle(
    "Section",
    fontName=FONT_BOLD,
    fontSize=9.2,
    leading=11,
    textColor=NAVY,
    spaceBefore=5,
    spaceAfter=3,
    borderWidth=0,
    borderColor=LINE,
)
entry_title_style = ParagraphStyle(
    "EntryTitle",
    fontName=FONT_BOLD,
    fontSize=10.1,
    leading=12.7,
    textColor=INK,
)
entry_meta_style = ParagraphStyle(
    "EntryMeta",
    fontName=FONT,
    fontSize=7.5,
    leading=9.2,
    textColor=MUTED,
    alignment=TA_RIGHT,
)
body_style = ParagraphStyle(
    "Body",
    fontName=FONT,
    fontSize=9.1,
    leading=12.2,
    textColor=INK,
    spaceAfter=1.5,
)
bullet_style = ParagraphStyle(
    "Bullet",
    parent=body_style,
    leftIndent=8,
    firstLineIndent=-5,
    bulletIndent=0,
    spaceAfter=0.8,
)
small_style = ParagraphStyle(
    "Small",
    fontName=FONT,
    fontSize=8.3,
    leading=10.8,
    textColor=INK,
)


def section(title):
    return Table(
        [[Paragraph(title.upper(), section_style), ""]],
        colWidths=[65 * mm, None],
        style=TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "BOTTOM"),
                ("LINEBELOW", (0, 0), (-1, -1), 0.6, BLUE),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 0),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
            ]
        ),
    )


def entry(company, role, dates, bullets):
    heading = Table(
        [[Paragraph(f"{company}<br/><font color='#52616D'>{role}</font>", entry_title_style), Paragraph(dates, entry_meta_style)]],
        colWidths=[PAGE_W - (2 * MARGIN_X) - 36 * mm, 36 * mm],
        style=TableStyle(
            [
                ("VALIGN", (0, 0), (-1, -1), "TOP"),
                ("LEFTPADDING", (0, 0), (-1, -1), 0),
                ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                ("TOPPADDING", (0, 0), (-1, -1), 3),
                ("BOTTOMPADDING", (0, 0), (-1, -1), 1.5),
            ]
        ),
    )
    content = [heading]
    for bullet in bullets:
        content.append(Paragraph(f"• {bullet}", bullet_style))
    return KeepTogether(content)


def footer(canvas, doc):
    canvas.saveState()
    canvas.setStrokeColor(LINE)
    canvas.setLineWidth(0.5)
    canvas.line(MARGIN_X, 9 * mm, PAGE_W - MARGIN_X, 9 * mm)
    canvas.setFont(FONT, 6.5)
    canvas.setFillColor(MUTED)
    canvas.drawString(MARGIN_X, 5.7 * mm, "Electrical engineering portfolio")
    canvas.drawRightString(PAGE_W - MARGIN_X, 5.7 * mm, f"Andrew Chung / {doc.page}")
    canvas.restoreState()


doc = BaseDocTemplate(
    str(OUTPUT),
    pagesize=A4,
    leftMargin=MARGIN_X,
    rightMargin=MARGIN_X,
    topMargin=MARGIN_TOP,
    bottomMargin=MARGIN_BOTTOM,
    title="Andrew Chung - Public CV",
    author="Andrew Chung",
    subject="Electrical engineering, embedded systems and robotics",
    invariant=1,
)
frame = Frame(
    MARGIN_X,
    MARGIN_BOTTOM,
    PAGE_W - 2 * MARGIN_X,
    PAGE_H - MARGIN_TOP - MARGIN_BOTTOM,
    leftPadding=0,
    rightPadding=0,
    topPadding=0,
    bottomPadding=0,
)
doc.addPageTemplates([PageTemplate(id="cv", frames=[frame], onPage=footer)])

story = []
header = Table(
    [[
        Paragraph("Andrew Chung", name_style),
        Paragraph(
            '<link href="mailto:andrew.noah.chung@gmail.com">andrew.noah.chung@gmail.com</link><br/>'
            '<link href="https://www.linkedin.com/in/22anc/">linkedin.com/in/22anc</link><br/>'
            '<link href="https://andrewchung.engineer/">andrewchung.engineer</link>',
            contact_style,
        ),
    ], [Paragraph("Electrical engineering / embedded systems / robotics", role_style), ""]],
    colWidths=[PAGE_W - 2 * MARGIN_X - 62 * mm, 62 * mm],
    style=TableStyle(
        [
            ("SPAN", (1, 0), (1, 1)),
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("LEFTPADDING", (0, 0), (-1, -1), 0),
            ("RIGHTPADDING", (0, 0), (-1, -1), 0),
            ("TOPPADDING", (0, 0), (-1, -1), 0),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 0),
        ]
    ),
)
story.extend([header, Spacer(1, 4)])

story.append(section("Professional experience"))
story.append(entry(
    "Anduril Industries",
    "Electrical Engineering Intern",
    "Nov. 2026 to present",
    [
        "Develop electronic hardware and build automated test infrastructure and verification procedures.",
    ],
))
story.append(entry(
    "Switchmode Power Supplies Pty Ltd",
    "Electronics Engineer Trainee",
    "Jun. to Nov. 2026",
    [
        "Tested, maintained and repaired low- and high-voltage power supplies and equipment.",
        "Developed a custom bench tester to detect output voltage glitches.",
    ],
))
story.append(entry(
    "UNSW Casual Academic",
    "Senior Lab Demonstrator",
    "Dec. 2023 to present",
    [
        "Teach and assess practical labs, workshops and exams in electrical engineering and design.",
        "Courses: ELEC1111, ELEC2133, ELEC3106, ELEC3117, ELEC4123, DESN1000 and DESN2000.",
    ],
))
story.append(entry(
    "UNSW Electrical Engineering and Telecommunications Society",
    "President",
    "Sep. 2024 to Jan. 2026",
    [
        "Led a team of 50+ students and coordinated with faculty, industry and alumni.",
        "In 2025, the society delivered 100+ events, recorded 2.5 million views and provided 4,000 hours of course support.",
    ],
))
story.append(entry(
    "UNSW Deans Engineering Unit",
    "Student Ambassador",
    "Sep. 2023 to present",
    ["Support prospective students and help run engineering outreach events."],
))

story.append(section("Education"))
story.append(entry(
    "University of New South Wales (UNSW)",
    "Bachelor of Electrical Engineering (Honours) / Master of Electrical Engineering",
    "2023 to 2027",
    [],
))

story.append(section("Selected projects"))
story.append(entry(
    "UNSW Skylabs",
    "Avionics &amp; Payload Team Lead",
    "May 2026 to present",
    [
        "Design, build and test ESP32- and STM32-based flight telemetry boards with LoRa, GNSS and onboard sensing.",
        "Joined Skylabs in August 2025; now lead a 14-person team. Represented UNSW at AIAA Design/Build/Fly in Wichita.",
    ],
))
story.append(entry(
    "rUNSWift",
    "Behaviours &amp; Hardware Team Member",
    "Dec. 2024 to Dec. 2026",
    [
        "Developed and tested Python and C++ software with ROS 2 for NAO and Booster K1 robots.",
        'Coordinated the Sydney-side team during RoboCup 2025 and co-authored the <link href="https://hsl.robocup.org/wp-content/uploads/2026/03/rUNSWift-tdp-69730fadbaa05.pdf" color="#17679A">2026 team description paper</link>.',
    ],
))
story.append(entry(
    "Kiku, Metroboard, Dual USB-C and Dash",
    "Personal embedded systems projects",
    "Selected work",
    [
        "Built an STM32 pocket audio player and a 290+ LED live Sydney rail display using TfNSW GTFS real-time data.",
        "Built a protected USB 2.0 Framework card and adapted an ESP32 vehicle prototype into Dash, a desk companion.",
    ],
))

story.append(section("Skills and recognition"))
skills = Table(
    [[
        Paragraph("<b>Technical</b><br/>C, C++, Python, Assembly, KiCad, LTspice, MATLAB, Simulink, ROS 2, PCB design, embedded systems, RF/GNSS, electronics testing and repair", small_style),
        Paragraph("<b>Recognition</b><br/>Australian Defence Force Future Innovators Award (2020); City of Ryde Young Volunteer of the Year nominee (2022); Duke of Edinburgh Bronze", small_style),
    ]],
    colWidths=[(PAGE_W - 2 * MARGIN_X) * 0.58, (PAGE_W - 2 * MARGIN_X) * 0.42],
    style=TableStyle(
        [
            ("VALIGN", (0, 0), (-1, -1), "TOP"),
            ("BACKGROUND", (0, 0), (-1, -1), PALE),
            ("BOX", (0, 0), (-1, -1), 0.5, LINE),
            ("INNERGRID", (0, 0), (-1, -1), 0.5, LINE),
            ("LEFTPADDING", (0, 0), (-1, -1), 6),
            ("RIGHTPADDING", (0, 0), (-1, -1), 6),
            ("TOPPADDING", (0, 0), (-1, -1), 5),
            ("BOTTOMPADDING", (0, 0), (-1, -1), 5),
        ]
    ),
)
story.append(skills)

doc.build(story)
shutil.copy2(OUTPUT, SITE_COPY)
print(f"Wrote {OUTPUT}")
print(f"Wrote {SITE_COPY}")
