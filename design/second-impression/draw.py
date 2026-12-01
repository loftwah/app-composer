"""Draw Ruth Vale's two-ink hurricane lantern. The resulting SVG is editable."""
import math
import random
from pathlib import Path

OUT = Path(__file__).resolve().parents[2] / "public/share/sites/ruth-vale"
rng = random.Random(1201)
ink = "#172f29"
ember = "#ce4929"
paper = "#f1e8cd"
shell = "M172 129 Q147 156 147 202 Q146 224 165 243 Q178 253 215 251 Q253 249 267 226 Q279 207 271 174 Q268 148 247 128 Z"
flame = "M197 223 C180 205 207 188 204 165 C218 174 224 185 217 198 Q228 196 231 182 Q247 210 223 226 Z"
svg = [f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 360" fill="none"><title>Second Impression lantern print</title><defs><clipPath id="sun"><circle cx="214" cy="183" r="133"/></clipPath><clipPath id="glass"><path d="{shell}"/></clipPath></defs>']


def path(d, fill="none", stroke="none", width=1):
    svg.append(f'<path d="{d}" fill="{fill}" stroke="{stroke}" stroke-width="{width}" stroke-linejoin="round" stroke-linecap="round"/>')


def strokes(lines, color, width):
    path(" ".join(lines), stroke=color, width=width)

# Uneven brayer edge and thin channels in the second plate.
points = []
for i in range(240):
    a = i * math.tau / 240
    r = 133 + rng.uniform(-1.2, 1.2)
    points.append(f"{214+r*math.cos(a):.1f},{183+r*math.sin(a):.1f}")
outline = " ".join(points)
svg.append(f'<g id="vermilion-plate"><polygon points="{outline}" fill="{ember}"/></g>')
svg.append('<g id="brayer-marks" clip-path="url(#sun)">')
marks = [(rng.randrange(70, 359), rng.randrange(49, 321)) for _ in range(310)]
strokes([f'M{x} {y} l{rng.randrange(2, 15)} -2' for x, y in marks], paper, .65)
svg.append('</g><g id="lantern-key-plate" transform="rotate(-8 210 184)">')
# Carry handle, chimney, globe and guard.
path("M135 185 C94 150 108 72 139 41 C163 15 220 6 245 30 Q288 65 278 166", stroke=ink, width=6)
path("M135 182 C103 149 112 81 143 47", stroke=paper, width=1.1)
path("M191 72 Q185 65 190 59 C197 52 208 60 204 72", stroke=ink, width=5)
path(shell, paper, ink, 5)
svg.append('<g clip-path="url(#glass)">')
strokes([f'M{x} 135 q-22 53 -6 95' for x in range(148,173,4)], ink, 2)
strokes([f'M{x} 126 q29 61 15 92' for x in range(245,272,4)], ink, 1.7)
path("M189 231 Q209 209 240 226 L239 247 174 247 Z",ink)
path(flame, ember)
path("M208 222 Q198 211 216 195 Q212 203 220 209 Q225 215 215 222Z",paper)
svg.append('</g>')
path("M156 123 Q164 106 180 98 L183 79 Q194 72 216 79 L226 97 Q246 99 255 119 L264 126 Q218 143 157 132Z",ink)
path("M170 119 Q205 128 250 119 M183 110 Q211 116 234 109 M193 82 L190 96 M202 81 L202 96 M212 82 L215 97",stroke=paper,width=2)
path("M158 121 Q141 118 137 134 C133 159 132 200 133 228 Q131 244 153 255 M254 120 Q273 113 278 132 L286 216 Q288 234 267 246",stroke=ink,width=12)
path("M157 122 Q143 120 141 134 L138 215 M278 138 L284 214",stroke=paper,width=1.6)
path("M158 143 Q210 178 265 234 M257 142 Q212 178 163 232",stroke=ink,width=4)
path("M159 247 Q172 240 185 239 L186 228 Q208 235 230 226 L236 237 Q261 241 269 251 L276 275 Q283 284 275 293 Q219 316 145 298 Q137 291 145 270Z",ink)
path("M150 273 Q200 288 269 267 M149 289 Q208 304 271 285 M173 250 Q212 259 250 246 M178 265 L186 255 M187 266 L196 256 M197 266 L205 257 M207 265 L214 256",stroke=paper,width=2)
svg.append('</g><g id="registration" stroke="#172f29" stroke-width="1.3">')
for x,y in [(53,47),(355,306)]:
    path(f"M{x-8} {y} h16 M{x} {y-8} v16",stroke=ink)
svg.append('</g></svg>')
(OUT / "lantern.svg").write_text("\n".join(svg) + "\n")
(OUT / "mark.svg").write_text(f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><title>Second Impression wick mark</title>
<rect width="64" height="64" rx="10" fill="{ink}"/><path d="M16 49L22 43L24 19L20 16L28 13L29 9H35L36 13L44 16L40 20L43 42L48 48L46 53H17Z" fill="{paper}"/><path d="M25 41C21 33 33 27 31 21Q39 27 35 33Q38 33 39 28Q43 39 34 42Z" fill="{ember}"/></svg>\n''')
