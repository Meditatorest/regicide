# 弑君者 · 开幕旁白生成（edge-tts + 轻母带）
# 用法：python 弑君者-配音.py "On the continent of Hope, four kingdoms once stood side by side." intro-1
# 会在 assets/voice/ 下生成 intro-1.mp3 和 intro-1.vtt
# 声音：en-US-ChristopherNeural，rate -12%，pitch -18Hz；110Hz +2dB，短混响，句尾 400ms 静音

import os
import sys
import subprocess

import numpy as np
import soundfile as sf

HERE = os.path.dirname(os.path.abspath(__file__))
VOICE_DIR = os.path.join(HERE, "assets", "voice")
PY = sys.executable

VOICE = "en-US-ChristopherNeural"
RATE = "-50%"
PITCH = "-18Hz"


def synth(text, name):
    os.makedirs(VOICE_DIR, exist_ok=True)
    raw = os.path.join(VOICE_DIR, name + ".raw.mp3")
    out = os.path.join(VOICE_DIR, name + ".mp3")
    vtt = os.path.join(VOICE_DIR, name + ".vtt")
    subprocess.run([
        PY, "-m", "edge_tts",
        "--voice", VOICE, "--rate=" + RATE, "--pitch=" + PITCH,
        "--text", text,
        "--write-media", raw,
        "--write-subtitles", vtt,
    ], check=True)
    return raw, out


def master(raw, out):
    x, sr = sf.read(raw, dtype="float32", always_2d=False)
    if x.ndim > 1:
        x = x.mean(axis=1)

    # 110Hz +2dB（钟形），同时把 4kHz 以上轻轻压一点，显得年纪更大
    n = len(x)
    spec = np.fft.rfft(x)
    freqs = np.fft.rfftfreq(n, 1 / sr)
    boost = 2.0 * np.exp(-((freqs - 110.0) / 70.0) ** 2)
    shelf = -2.5 / (1.0 + np.exp(-(freqs - 4000.0) / 1200.0))
    spec *= 10 ** ((boost + shelf) / 20)
    x = np.fft.irfft(spec, n).astype("float32")

    # 短混响：12ms 预延迟 + 指数衰减噪声 IR，湿声 13%
    ir_len = int(0.42 * sr)
    t = np.arange(ir_len) / sr
    ir = np.random.RandomState(7).randn(ir_len) * np.exp(-t / 0.13)
    ir = np.convolve(ir, np.ones(4) / 4, mode="same")
    pre = int(0.012 * sr)
    ir = np.concatenate([np.zeros(pre), ir])[:ir_len]
    ir = ir / np.sqrt(np.sum(ir ** 2))
    wet = np.convolve(x, ir, mode="full")[:len(x)] * 0.13
    y = x + wet

    # 苍老感：轻微嗓音颤动（4.8Hz）+ 极轻的胸腔起伏（0.6Hz），再加软饱和
    tt = np.arange(len(y)) / sr
    trem = 1.0 + 0.022 * np.sin(2 * np.pi * 4.8 * tt) + 0.02 * np.sin(2 * np.pi * 0.6 * tt)
    y = y * trem
    y = np.tanh(y * 1.15) / np.tanh(1.15)

    # 句尾 400ms 静音（句与句之间天然留白）
    y = np.concatenate([y, np.zeros(int(0.4 * sr), dtype="float32")])

    peak = float(np.max(np.abs(y))) or 1.0
    y = (y / peak * 0.9).astype("float32")
    sf.write(out, y, sr, format="MP3")
    return len(y) / sr


def main():
    if len(sys.argv) < 3:
        print("用法: python 弑君者-配音.py \"台词\" 文件名(不带扩展名)")
        return 1
    text = sys.argv[1]
    name = sys.argv[2]
    raw, out = synth(text, name)
    dur = master(raw, out)
    try:
        os.remove(raw)
    except OSError:
        pass
    print("ok", out, round(dur, 2), "s", os.path.getsize(out), "bytes")
    return 0


if __name__ == "__main__":
    sys.exit(main())
