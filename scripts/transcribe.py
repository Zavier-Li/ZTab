import io
import sys
from faster_whisper import WhisperModel

model = WhisperModel("base", device="cpu", compute_type="int8", local_files_only=True)
segments, _ = model.transcribe(io.BytesIO(sys.stdin.buffer.read()))
sys.stdout.buffer.write("".join(s.text for s in segments).encode("utf8"))
