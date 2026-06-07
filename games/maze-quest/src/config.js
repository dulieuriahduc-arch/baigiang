export const CONFIG = {
  tileSize: 26,
  gridW: 23,
  gridH: 17,
  wallThickness: 2,
  keyGlow: true,
  maxDpr: 2,
  // Scoring per attempts (1st/2nd/3rd)
  attemptPoints: [2, 1, 0.5],
  // Finish placement bonus divisor rule
  finishBonus: {
    firstDiv: 2,
    secondDiv: 3,
    thirdDiv: 3,
    startDivFromRank: 4
  }
};
