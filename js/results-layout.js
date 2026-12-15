// Where the results screen's text sits. Pro challenge adds a line per stage, so its
// layout is spaced out; the normal layout keeps its original positions.
export function resultsLayout(challenge) {
  return {
    leftX: 120,
    columnWidth: 640,
    columnRight: 760,
    headingY: challenge ? 80 : 130,
    scoreY: challenge ? 210 : 250,
    rankY: challenge ? 290 : 300,
    fieldNoteY: 336,
    totalChallengeY: challenge ? 378 : 360,
    rowStartY: challenge ? 430 : 380,
    rowStep: challenge ? 150 : 130,
    detailOffset: challenge ? 54 : 64,
    challengeOffset: challenge ? 94 : 96,
    badgeX: challenge ? 520 : 540,
  };
}
