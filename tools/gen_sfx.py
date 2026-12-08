# Generate longer sound effects / ambience via the ElevenLabs API (key from ELEVENLABS_API_KEY).
# usage: python gen_sfx.py out.mp3 seconds loop(0/1) "prompt"
import os, sys, json, urllib.request, winreg

def key():
    k = os.environ.get("ELEVENLABS_API_KEY")
    if k:
        return k
    with winreg.OpenKey(winreg.HKEY_CURRENT_USER, "Environment") as h:
        return winreg.QueryValueEx(h, "ELEVENLABS_API_KEY")[0]

out, secs, loop, prompt = sys.argv[1], float(sys.argv[2]), sys.argv[3] == "1", sys.argv[4]
body = {"text": prompt, "duration_seconds": secs, "prompt_influence": 0.5}
if loop:
    body["loop"] = True
req = urllib.request.Request("https://api.elevenlabs.io/v1/sound-generation?output_format=mp3_44100_128",
                             data=json.dumps(body).encode(), method="POST",
                             headers={"xi-api-key": key(), "Content-Type": "application/json"})
try:
    with urllib.request.urlopen(req, timeout=180) as r:
        data = r.read()
except urllib.error.HTTPError as e:
    print("HTTP", e.code, e.read()[:300]); sys.exit(1)
open(out, "wb").write(data)
print(out, len(data))
