import os
import subprocess
import venv
from pathlib import Path

root = Path(__file__).resolve().parents[1] / "output" / "asr"
python = root / ("Scripts/python.exe" if os.name == "nt" else "bin/python")
if not python.exists():
    venv.create(root, with_pip=True)
subprocess.run([python, "-m", "pip", "install", "faster-whisper==1.2.1", "ctranslate2==4.6.0", "setuptools<81"], check=True)
subprocess.run([python, "-c", "from faster_whisper import WhisperModel; WhisperModel('base', device='cpu', compute_type='int8')"],
               env={"HF_HUB_DOWNLOAD_TIMEOUT": "120", **os.environ}, check=True)
