"""Cut the slide images from the frozen fixtures, evidence and demo video.

Needs Pillow (requirements.txt) and, for the simulator still, ffmpeg on PATH.
Run from the repository root:  python presentation/make_assets.py
"""
from pathlib import Path
import shutil
import subprocess
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
FIX = ROOT / "automation" / "fixtures"
OUT = ROOT / "presentation" / "assets"

CROPS = {
    "tc04_checks.png": ("TC04.png", (150, 760, 760, 1075)),   # glare hides the asthma mark
    "tc02_checks.png": ("TC02.png", (30, 725, 700, 940)),     # same rows, clear capture
    "tc11_phone.png": ("TC11.png", (40, 232, 760, 415)),      # UCI digits composed into the phone field
    "tc14_blank.png": ("TC14.png", (30, 553, 760, 735)),      # visibly blank email and insurance
}
WHOLE = ["TC01", "TC02", "TC03", "TC04", "TC05", "TC06", "TC08", "TC09",
         "TC10", "TC11", "TC12", "TC13", "TC14", "TC15"]


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (src, box) in CROPS.items():
        Image.open(FIX / src).crop(box).save(OUT / name, optimize=True)
    for case in WHOLE:
        im = Image.open(FIX / f"{case}.png").convert("RGB")
        im.thumbnail((720, 720))
        im.save(OUT / f"{case.lower()}.png", optimize=True)
    shutil.copy(ROOT / "evidence" / "chatgpt-web" / "Upload-limit.jpg", OUT / "upload_limit.jpg")
    # Frame of the local simulator showing the recorded TC04 discrepancy (02:40 in the demo).
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "160", "-i", str(ROOT / "Execution_Demo.mp4"),
                    "-frames:v", "1", str(OUT / "simulator.png")], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "2", "-i", str(ROOT / "Execution_Demo.mp4"),
                    "-frames:v", "1", str(OUT / "demo_cover.png")], check=True)


if __name__ == "__main__":
    main()
