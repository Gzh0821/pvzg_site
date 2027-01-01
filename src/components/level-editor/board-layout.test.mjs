import test from 'node:test';
import assert from 'node:assert/strict';
import { getStageRows } from './board-layout.mjs';
import { stageOptions } from './stage-registry.mjs';
import { applyBoardTool } from './board-editing.mjs';
import { createEmptyBoardRuleSystem } from './board-rule-codec.mjs';
import { createEmptyObjectiveSystem, getMoldedSquares, setMoldedSquares } from './objective-codec.mjs';

test('all pool variants expose six rows while ordinary lawns retain five', () => {
  for (const stage of ['PoolStage', 'PoolWateryStage', 'PoolWideStage', 'PoolNightStage', 'PoolNightWateryStage', 'PoolNightWideStage']) {
    assert.equal(getStageRows({ stage, stageSource: 'LevelModules' }), 6, stage);
  }
  assert.equal(getStageRows({ stage: 'EgyptStage', stageSource: 'LevelModules' }), 5);
});

test('PvP stages are selectable and use their native row counts', () => {
  for (const [stage, rows] of [['PvPStage', 5], ['PvPPoolStage', 6]]) {
    assert.ok(stageOptions.some(option => option.value === stage), stage);
    assert.equal(getStageRows({ stage, stageSource: 'LevelModules' }), rows, stage);
  }
});

test('local lawn references resolve their own properties without changing namespaces', () => {
  const draft = { stage: 'Custom', stageSource: 'CurrentLevel', unsupportedRawObjects: [
    { aliases: ['Custom'], objdata: { Properties: 'RTID(CustomProps@CurrentLevel)' } },
    { aliases: ['CustomProps'], objdata: { RowCount: 7 } }
  ] };
  assert.equal(getStageRows(draft), 7);
  draft.stageSource = 'LevelModules';
  assert.equal(getStageRows(draft), 5);
});

test('sixth-row mold and rail edits survive native serialization', () => {
  const draft = { stage: 'PoolStage', stageSource: 'LevelModules', boardItems: [],
    boardRules: createEmptyBoardRuleSystem(), objectives: createEmptyObjectiveSystem() };
  applyBoardTool(draft, 'rails', '', 5, 3);
  assert.deepEqual(draft.boardRules.modules[0].objdata.Rails, [{ Column: 3, RowStart: 0, RowEnd: 5 }]);
  applyBoardTool(draft, 'mold', '', 5, 2);
  assert.deepEqual(getMoldedSquares(draft.objectives.starObjectives[0].objdata), [{ GridX: 2, GridY: 5 }]);
  const data = { MoldMatrix: ['000000000', '000000000', '000000000', '000000000', '000000000', '001000000'] };
  setMoldedSquares(data, getMoldedSquares(data));
  assert.deepEqual(data, { MoldedSquares: [{ GridX: 2, GridY: 5 }] });
});
