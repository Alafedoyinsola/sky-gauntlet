"""Makes the narration clips in media/audio with a neural text-to-speech voice."""
import json, os, subprocess, sys, time
os.chdir(os.path.dirname(os.path.abspath(__file__)))
os.makedirs('audio', exist_ok=True)
VOICE = os.environ.get('VOICE', 'en-US-AndrewMultilingualNeural')  # warm, unhurried adult voice
RATE = os.environ.get('RATE', '-4%')
tot = 0
for k, t in json.load(open('narration.json', encoding='utf8')):
    f = f'audio/{k}.mp3'
    for attempt in range(5):
        if os.path.exists(f) and os.path.getsize(f) > 1000 and '--force' not in sys.argv: break
        r = subprocess.run([sys.executable, '-m', 'edge_tts', '--voice', VOICE, f'--rate={RATE}', '--text', t, '--write-media', f], capture_output=True, text=True)
        if r.returncode == 0: break
        time.sleep(2 + attempt * 2)
    else:
        sys.exit(f'TTS failed for {k}: {r.stderr[-300:]}')
    d = float(subprocess.run(['ffprobe', '-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', f], capture_output=True, text=True).stdout)
    tot += d; print(f'{k:<11}{d:5.1f}s')
print(f'total {tot:.1f}s')
