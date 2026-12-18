'use strict';

// Gebruik de gedeelde borden van de huidige reis. Bij een remix met dezelfde
// opname tonen we de tegelnaam en de maker van het meest recente bord.
window.patrickFamilyClips = function patrickFamilyClips({boards, first}) {
  const tripBoards = typeof boards === 'function' ? boards() : boards;
  const clips = new Map();
  for (const board of [...tripBoards].sort((a, b) => b.id - a.id)) {
    for (const {source, name} of board.pads) {
      if (!/^clip:[a-f0-9]{32}$/.test(source) || clips.has(source)) continue;
      clips.set(source, {
        source,
        name: name.trim() || 'Familieopname',
        author: first(board.person),
        board: board.title
      });
    }
  }
  return [...clips.values()];
};
