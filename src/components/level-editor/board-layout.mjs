import { lawnTypes, lawnProperties } from '../game-data/lawns.mjs';

export function getStageRows(draft) {
  const local = draft.unsupportedRawObjects || [];
  const types = draft.stageSource === 'CurrentLevel' ? local : lawnTypes;
  const stage = types.find(object => object.aliases?.includes(draft.stage));
  const reference = /^RTID\((.+)@(LawnProps|CurrentLevel)\)$/.exec(stage?.objdata?.Properties || '');
  const properties = reference?.[2] === 'CurrentLevel' ? local : lawnProperties;
  const rows = Number(properties.find(object => object.aliases?.includes(reference?.[1]))?.objdata?.RowCount ?? 5);
  return Number.isInteger(rows) && rows > 0 ? rows : 5;
}
