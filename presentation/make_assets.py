"""Cut the slide images from the frozen fixtures, evidence and demo video.

Needs Pillow (requirements.txt) and, for the simulator still, ffmpeg on PATH.
Run from the repository root:  python presentation/make_assets.py
"""
from pathlib import Path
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


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for name, (src, box) in CROPS.items():
        Image.open(FIX / src).crop(box).save(OUT / name, optimize=True)
    # Frame of the local simulator showing the recorded TC04 discrepancy (02:40 in the demo).
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "160", "-i", str(ROOT / "Execution_Demo.mp4"),
                    "-frames:v", "1", str(OUT / "simulator.png")], check=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-ss", "2", "-i", str(ROOT / "Execution_Demo.mp4"),
                    "-frames:v", "1", str(OUT / "demo_cover.png")], check=True)


if __name__ == "__main__":
    main()
