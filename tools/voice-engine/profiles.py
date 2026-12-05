"""Format profiles for the voice engine.

Each profile sets the default length and the beats the curator should fill.
The model still only selects and orders Dean's passages; it does not write the body.
"""

PROFILES = {
    "x_post": {
        "format": "x_post",
        "words": 180,
        "beats": ["Hook", "Point", "Example or receipt", "Close"],
    },
    "x_thread": {
        "format": "x_thread",
        "words": 420,
        "beats": ["Hook", "Point 1", "Point 2", "Point 3", "Close"],
    },
    "linkedin": {
        "format": "linkedin",
        "words": 240,
        "beats": ["Hook", "Story", "Lesson", "Close"],
    },
    "social": {
        "format": "social",
        "words": 160,
        "beats": ["Hook", "Point", "Example", "Close"],
    },
    "origin": {
        "format": "origin",
        "words": 320,
        "beats": ["Hook", "Before", "The build", "What went wrong", "What I learned", "Close"],
    },
    "story": {
        "format": "story",
        "words": 350,
        "beats": ["Hook", "Scene", "Turn", "Lesson", "Close"],
    },
    "case_study": {
        "format": "case_study",
        "words": 500,
        "beats": ["Context", "Problem", "Build", "Result", "Lesson"],
    },
    "script": {
        "format": "script",
        "words": 320,
        "beats": ["Hook", "Origin", "What it is", "Proof", "Close"],
    },
    "podcast": {
        "format": "podcast",
        "words": 800,
        "beats": ["Intro", "Story", "Point", "Counterpoint", "Close"],
    },
    "spoken": {
        "format": "spoken",
        "words": 500,
        "beats": ["Hook", "Scene", "Detail", "Point", "Close"],
    },
    "article": {
        "format": "article",
        "words": 900,
        "beats": ["Lede", "Context", "Evidence", "Complication", "Resolution"],
    },
    "meeting": {
        "format": "meeting",
        "words": 400,
        "beats": ["Context", "Decisions", "Actions", "Open questions"],
    },
    "email": {
        "format": "email",
        "words": 180,
        "beats": ["Greeting", "Point", "Detail", "Ask", "Close"],
    },
    "landing": {
        "format": "landing",
        "words": 260,
        "beats": ["Hook", "Problem", "Proof", "Offer", "Close"],
    },
}
