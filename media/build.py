"""Cuts media/raw footage into scenes, lays the narration on each, and renders
Sky-Gauntlet-demo.mp4 (1080p30, H.264 + AAC) plus captions.srt for YouTube."""
import json, os, shutil, subprocess, sys
os.chdir(os.path.dirname(os.path.abspath(__file__)))
meta = json.load(open('scenes.json'))
# Extra footage recorded outside the browser (WebStorm, Junie): replaces a scene
# with the same key, or is inserted after the key named in "after".
if os.path.exists('ide-scenes.json'):
    for extra in json.load(open('ide-scenes.json', encoding='utf8'))['scenes']:
        keys = [s['key'] for s in meta['scenes']]
        if extra['key'] in keys: meta['scenes'][keys.index(extra['key'])]['segs'] = extra['segs']
        else: meta['scenes'].insert(keys.index(extra['after']) + 1, {'key': extra['key'], 'segs': extra['segs']})
text = dict(json.load(open('narration.json', encoding='utf8')))
SRC, OUT, TMP = meta['video'], 'Sky-Gauntlet-demo.mp4', 'build'
shutil.rmtree(TMP, ignore_errors=True); os.makedirs(TMP)
VENC = ['-c:v', 'libx264', '-preset', 'medium', '-crf', '17', '-pix_fmt', 'yuv420p', '-r', '30']
LEAD = 0.35  # voice starts this long into each scene

def run(*a):
    r = subprocess.run(['ffmpeg', '-y', '-v', 'error', *a], capture_output=True, text=True)
    if r.returncode: sys.exit(r.stderr)
def duration(f):
    return float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout)

outs, srt, clock = [], [], 0.0
for i, s in enumerate(meta['scenes']):
    parts = []
    for j, seg in enumerate(s['segs']):
        f = f'{TMP}/s{i:02d}_{j}.mp4'
        fade = f',fade=t=in:st=0:d=0.25' if j else ''
        if isinstance(seg[0], str) and seg[0].startswith('img:'):  # a still, with a slow push-in
            img, d = seg[0][4:], seg[1]
            zoom = f"zoompan=z='1+0.04*on/{int(d * 30)}':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=1:s=1920x1080:fps=30"
            run('-loop', '1', '-framerate', '30', '-t', f'{d:.3f}', '-i', img, '-vf', f'scale=3840:2160:flags=lanczos,{zoom}{fade}', '-an', *VENC, f)
        else:  # [a, b] from the recorded game, or [file, a, b]
            src, a, b = (seg[0], seg[1], seg[2]) if isinstance(seg[0], str) else (SRC, seg[0], seg[1])
            run('-ss', f'{a:.3f}', '-to', f'{b:.3f}', '-i', src, '-vf', f'setpts=PTS-STARTPTS,scale=1920:1080:flags=lanczos,fps=30{fade}', '-an', *VENC, f)
        parts.append(f)
    lst = f'{TMP}/s{i:02d}.txt'
    open(lst, 'w').write(''.join(f"file '{os.path.basename(p)}'\n" for p in parts))
    silent = f'{TMP}/s{i:02d}_v.mp4'
    run('-f', 'concat', '-safe', '0', '-i', lst, '-c', 'copy', silent)
    D, A = duration(silent), duration(f"audio/{s['key']}.mp3")
    T = max(D, A + LEAD + 0.45)
    vf = f'tpad=stop_mode=clone:stop_duration={T - D + 0.05:.3f},fade=t=in:st=0:d={0.8 if i == 0 else 0.3}'
    if i == len(meta['scenes']) - 1: vf += f',fade=t=out:st={T - 1.5:.3f}:d=1.5'
    out = f'{TMP}/scene{i:02d}.mp4'
    ms = int(LEAD * 1000)
    run('-i', silent, '-i', f"audio/{s['key']}.mp3", '-filter_complex', f'[0:v]{vf}[v];[1:a]adelay={ms}|{ms},apad,atrim=0:{T:.3f},aresample=48000[a]',
        '-map', '[v]', '-map', '[a]', '-t', f'{T:.3f}', *VENC, '-c:a', 'aac', '-b:a', '192k', out)
    outs.append(out)
    srt.append((clock + LEAD, clock + LEAD + A, text[s['key']])); clock += T
    print(f"{s['key']:<10} footage {D:5.1f}s  voice {A:5.1f}s  ->  {T:5.1f}s")

lst = f'{TMP}/all.txt'
open(lst, 'w').write(''.join(f"file '{os.path.basename(f)}'\n" for f in outs))
run('-f', 'concat', '-safe', '0', '-i', lst, '-af', 'loudnorm=I=-16:TP=-1.5:LRA=11', *VENC, '-ar', '48000', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', OUT)

ts = lambda x: f'{int(x // 3600):02d}:{int(x % 3600 // 60):02d}:{int(x % 60):02d},{int(round(x % 1 * 1000)) % 1000:03d}'
with open('captions.srt', 'w', encoding='utf8') as f:
    for n, (a, b, t) in enumerate(srt, 1): f.write(f'{n}\n{ts(a)} --> {ts(b)}\n{t}\n\n')
final = duration(OUT)
print(f'\n{OUT}  {final:.1f}s  {os.path.getsize(OUT) / 1e6:.1f} MB')
if final > 180: sys.exit(f'{OUT} is over the 3-minute limit.')
