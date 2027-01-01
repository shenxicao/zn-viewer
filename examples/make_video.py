"""Makes walking_animals.mp4, the sample of the animal tracking. Everything in it is computed; nothing was filmed.
python3 examples/make_video.py   (needs numpy, scipy and ffmpeg with libx264)
40 seconds, 25 frames a second, 480 x 360 pixels: a pale dish with a dark rim, and four dark animals 18 pixels long.
A walks 220 px from second 4 to 12. B walks 260 px from second 8 to 23. C walks on an arc of 60 px radius, 240 px long,
from second 15 to 37. D sits all the time. Before and after a walk an animal sits still."""
import subprocess
from pathlib import Path
import numpy as np
from scipy.ndimage import gaussian_filter
here = Path(__file__).resolve().parent; W, H, FPS, T = 480, 360, 25, 1000
y, x = np.mgrid[:H, :W].astype(float); rng = np.random.default_rng(8); r = np.hypot(x - 240, y - 180)
ground = 196 - 14 * (r / 172) ** 2 + 30 * gaussian_filter(rng.standard_normal((H, W)), 3); ground[r > 172] = 96; ground = gaussian_filter(ground, .8)

def part(t, a, b): return min(1, max(0, (t - a) / (b - a)))
def where(t):  # x, y and direction of every animal at second t
    a, b, c = part(t, 4, 12), part(t, 8, 23), np.pi + 4 * part(t, 15, 37)
    return [(130 + 220 * a, 90, 0), (110 + 240 * b, 150 + 100 * b, np.arctan2(100, 240)), (215 + 60 * np.cos(c), 255 + 60 * np.sin(c), c + np.pi / 2), (290, 50, .6)]

go = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'rawvideo', '-pix_fmt', 'gray', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-', '-vf', 'scale=out_color_matrix=bt709:out_range=tv,format=yuv420p',
                       '-c:v', 'libx264', '-crf', '24', '-preset', 'slow', '-g', '100', '-movflags', '+faststart', '-fflags', '+bitexact', str(here / 'walking_animals.mp4')], stdin=subprocess.PIPE)
for t in range(T):
    im = ground.copy()
    for cx, cy, d in where(t / FPS):
        u, v = (x - cx) * np.cos(d) + (y - cy) * np.sin(d), -(x - cx) * np.sin(d) + (y - cy) * np.cos(d)
        im -= 135 / (1 + np.exp(6 * (np.hypot(u / 9, v / 4) - 1)))
    go.stdin.write(np.clip(im + rng.normal(0, 1.5, im.shape), 0, 255).astype(np.uint8).tobytes())
go.stdin.close(); raise SystemExit(go.wait())
