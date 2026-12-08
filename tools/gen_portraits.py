# Generate style-matched portraits (3 expressions) from Blender reference renders via Vertex AI.
import os, subprocess, sys
from concurrent.futures import ThreadPoolExecutor
from PIL import Image

ROOT = r"C:\Users\PC\Documents\GITHUBprojects\Farming"
REFS = os.path.join(ROOT, "tools", "refs")
ART = os.path.join(ROOT, "assets", "art", "portraits")
os.makedirs(ART, exist_ok=True)
V = r"C:\Users\PC\.claude\skills\vertex-image\vertex_image.py"

DESC = {
    "hazel": "a friendly young woman with copper-red hair in a bun, wearing a green dress with a cream apron",
    "tobias": "a kind old fisherman with white hair and a big fluffy white beard, orange shirt and dark suspenders",
    "mira": "a confident woman carpenter with tan skin, dark brown hair tied with a teal bandana, cream shirt and brown leather work apron",
    "pip": "an energetic 9-year-old kid with blond hair, a red cap, yellow and blue striped shirt and blue overalls",
    "june": "a kind elderly woman mayor with a silver hair bun, round glasses, purple shawl over a cream blouse",
    "felix": "a cheerful young musician with auburn hair under a forest-green knit beanie, mustard-yellow scarf and brown jacket",
}
EXPR = {
    "happy": "a warm, friendly closed-mouth smile",
    "sad": "a disappointed, slightly frowning expression with eyebrows tilted upward",
    "joy": "delighted, a big open-mouthed happy smile, rosy blushing cheeks and sparkling eyes",
}

def compose(name):
    src = Image.open(os.path.join(REFS, name + ".png")).convert("RGBA")
    bg = Image.new("RGBA", src.size, (255, 0, 255, 255))
    bg.alpha_composite(src)
    p = os.path.join(REFS, name + "_mag.png")
    bg.convert("RGB").save(p)
    return p

def job(args):
    name, ex = args
    ref = compose(name)
    out = os.path.join(ART, f"{name}_{ex}.png")
    prompt = (f"Using the reference image of this low-poly 3D video game character ({DESC[name]}), create a polished character portrait bust "
              f"for the game's dialogue box in exactly the same art style as the reference: chunky smooth toy-like 3D shapes, a simple rounded head, "
              f"big glossy black oval eyes, small simple facial features, soft clean colors, the same hair, colors and clothing as the reference. "
              f"Soft studio lighting with a warm rim light, head and shoulders, centered, facing the viewer, slightly turned. Expression: {EXPR[ex]}. "
              f"Solid flat pure magenta #FF00FF background, no text.")
    for attempt in range(3):
        r = subprocess.run([sys.executable, V, prompt, "--out", out, "--ref", ref, "--aspect", "1:1", "--key", "magenta"], capture_output=True, text=True)
        cut = out.replace(".png", "_cut.png")
        if os.path.exists(cut):
            os.makedirs(os.path.join(ROOT, "tools", "portraits_raw"), exist_ok=True); Image.open(cut).save(os.path.join(ROOT, "tools", "portraits_raw", f"{name}_{ex}.png"))
            os.remove(cut)
            return f"{name}_{ex} ok"
    return f"{name}_{ex} FAILED {r.stderr[-200:]}"

jobs = [(n, e) for n in DESC for e in EXPR]
with ThreadPoolExecutor(6) as ex:
    for res in ex.map(job, jobs):
        print(res, flush=True)
