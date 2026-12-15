import test from 'node:test';
import assert from 'node:assert/strict';
import { resultsLayout } from '../js/results-layout.js';

function lineGap(upper, lower) {
  const upperBottom = upper.y + Math.ceil(upper.size * 0.2);
  const lowerTop = lower.y - Math.ceil(lower.size * 0.8);
  return lowerTop - upperBottom;
}

test('Pro results keep text separated and inside the left-column bounds', () => {
  const layout = resultsLayout(true);
  assert.equal(layout.leftX, 120);
  assert.equal(layout.columnRight, 760);
  assert.equal(layout.columnWidth, 640);

  for (const showFieldNote of [false, true]) {
    const lines = [
      { y: layout.headingY, size: 34 },
      { y: layout.scoreY, size: 120 },
      { y: layout.rankY, size: 28 },
      ...(showFieldNote ? [{ y: layout.fieldNoteY, size: 20 }] : []),
      { y: layout.totalChallengeY, size: 20 },
    ];
    for (let i = 0; i < 3; i++) {
      const rowY = layout.rowStartY + i * layout.rowStep;
      lines.push(
        { y: rowY, size: 26 },
        { y: rowY + layout.detailOffset, size: 22 },
        { y: rowY + layout.challengeOffset, size: 18 },
      );
    }

    for (let i = 1; i < lines.length; i++) {
      assert.ok(lineGap(lines[i - 1], lines[i]) >= 14, `${lines[i - 1].y} → ${lines[i].y}`);
    }
    assert.ok(lines.at(-1).y + Math.ceil(lines.at(-1).size * 0.2) <= 830);
  }

  assert.ok(layout.badgeX + 40 + 6 * 26 <= layout.columnRight);
  assert.equal(layout.rowStartY + 2 * layout.rowStep + layout.challengeOffset, 824);
});

test('non-Pro results keep their existing text coordinates', () => {
  assert.deepEqual(resultsLayout(false), {
    leftX: 120,
    columnWidth: 640,
    columnRight: 760,
    headingY: 130,
    scoreY: 250,
    rankY: 300,
    fieldNoteY: 336,
    totalChallengeY: 360,
    rowStartY: 380,
    rowStep: 130,
    detailOffset: 64,
    challengeOffset: 96,
    badgeX: 540,
  });
});
