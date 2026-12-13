# /// script
# requires-python = ">=3.10,<3.14"
# dependencies = ["faster-whisper>=1.2", "numpy"]
# ///
"""Imprime la transcripción de un video, una frase por línea con su segundo. Nada si no hay voz."""
import os
import subprocess
import sys

import numpy as np

video = sys.argv[1]
pistas = subprocess.run(["ffprobe", "-v", "error", "-select_streams", "a", "-show_entries", "stream=index", "-of", "csv=p=0", video],
                        capture_output=True, text=True, check=True).stdout.strip()
if pistas:
    # Se decodifica con ffmpeg porque faster-whisper falla con algunas versiones de PyAV.
    pcm = subprocess.run(["ffmpeg", "-v", "error", "-i", video, "-vn", "-ac", "1", "-ar", "16000", "-f", "f32le", "-"],
                         capture_output=True, check=True).stdout
    from faster_whisper import WhisperModel
    modelo = WhisperModel(os.environ.get("WHISPER_MODELO", "small"), device="cpu", compute_type="int8")
    frases, _ = modelo.transcribe(np.frombuffer(pcm, dtype=np.float32), vad_filter=True)
    for f in frases:
        if f.no_speech_prob < 0.6:
            print(f"[{f.start:.1f}s] {f.text.strip()}")
