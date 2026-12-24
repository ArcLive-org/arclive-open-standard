# Writes production.pdf: an invented two-page script laid out as Final Draft prints a locked script, with printed
# scene numbers in both margins, the page labels 12. and 12A., a speech broken across the page with (MORE) and
# (CONT'D), CONTINUED lines, and an omitted scene. Run once by hand; the PDF is kept beside it.
#   python make-production.py   (needs reportlab)
from reportlab.pdfgen import canvas
from reportlab.lib.pagesizes import letter

ACTION, DIALOGUE, PAREN, CHARACTER, NUM_L, NUM_R = 108, 180, 209, 252, 72, 540

c = canvas.Canvas("production.pdf", pagesize=letter, invariant=1)
c.setTitle("Production fixture")


def page(label, rows):
    """Each row is one line of the page: a list of (x, text). None is a blank line."""
    c.setFont("Courier", 12)
    c.drawString(504, 747, label)
    y = 711
    for row in rows:
        for x, text in row or []:
            c.drawString(x, y, text)
        y -= 12
    c.showPage()


page("12.", [
    [(NUM_L, "12"), (ACTION, "INT. KITCHEN - NIGHT"), (NUM_R, "12")],
    None,
    [(ACTION, "Mara pours two cups of coffee and sets one in front")],
    [(ACTION, "of the empty chair.")],
    None,
    [(CHARACTER, "MARA")],
    [(PAREN, "(quietly)")],
    [(DIALOGUE, "You always said the kitchen was the")],
    [(DIALOGUE, "warmest room in the house. You were")],
    [(DIALOGUE, "right about that.")],
    [(CHARACTER, "(MORE)")],
    None,
    [(460, "(CONTINUED)")],
])
page("12A.", [
    [(NUM_L, "12"), (ACTION, "CONTINUED:")],
    [(CHARACTER, "MARA (CONT'D)")],
    [(DIALOGUE, "You were wrong about everything else.")],
    None,
    [(NUM_L, "13"), (ACTION, "OMITTED"), (NUM_R, "13")],
    None,
    [(NUM_L, "13A"), (ACTION, "EXT. BACK PORCH - CONTINUOUS"), (NUM_R, "13A")],
    None,
    [(ACTION, "The screen door bangs shut behind her.")],
    None,
    [(430, "CUT TO:")],
])
c.save()
