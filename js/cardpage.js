// The phone side of the score card: draw the card from the link, then offer
// the phone's own share sheet (or a plain image download).

import { decodeCard, drawCard } from './card.js';

const img = document.getElementById('card');
const msg = document.getElementById('msg');
const card = decodeCard(location.hash);

if (!card) {
  msg.textContent = "This score card link looks incomplete. Scan the code on the booth screen again, or play a run yourself!";
  document.getElementById('actions').hidden = false;
  document.getElementById('share').hidden = true;
  document.getElementById('save').hidden = true;
} else {
  const canvas = Object.assign(document.createElement('canvas'), { width: 1200, height: 630 });
  drawCard(canvas.getContext('2d'), card);
  img.src = canvas.toDataURL('image/png');
  img.alt = `Sky Gauntlet score card: ${card.tag} scored ${card.total} points.`;
  img.hidden = false;
  document.title = `${card.tag} · ${card.total} · Sky Gauntlet`;
  document.getElementById('actions').hidden = false;

  const name = `sky-gauntlet-${card.tag}-${card.total}.png`;
  const blob = () => new Promise((res) => canvas.toBlob(res, 'image/png'));
  const text = `I scored ${card.total} in Sky Gauntlet${card.eventName ? ` at ${card.eventName}` : ''}. Can you beat it?`;

  document.getElementById('share').addEventListener('click', async () => {
    try {
      const file = new File([await blob()], name, { type: 'image/png' });
      if (navigator.canShare?.({ files: [file] })) await navigator.share({ files: [file], text });
      else if (navigator.share) await navigator.share({ text, url: location.href });
      else { await navigator.clipboard.writeText(location.href); msg.textContent = 'Link copied.'; }
    } catch (err) { if (err?.name !== 'AbortError') msg.textContent = 'Sharing is not available here. Use Save image instead.'; }
  });
  document.getElementById('save').addEventListener('click', async () => {
    const url = URL.createObjectURL(await blob());
    const a = Object.assign(document.createElement('a'), { href: url, download: name });
    document.body.append(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  });
}

// A new link pasted into the same tab only changes the #fragment: start over with it.
addEventListener('hashchange', () => location.reload());
