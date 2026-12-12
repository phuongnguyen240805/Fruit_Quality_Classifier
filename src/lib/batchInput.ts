import { HttpError } from './auth';
import { isFruit } from './domain';

export function parseBatchInput(body: Record<string, unknown>) {
  const {
    code,
    name,
    fruitType,
    supplier,
    quantity,
    unit,
    receivedAt,
    notes,
    rottenThreshold = 20,
  } = body;
  if (
    typeof code !== 'string' ||
    !/^[A-Za-z0-9_-]{1,50}$/.test(code) ||
    typeof name !== 'string' ||
    !name.trim() ||
    name.length > 100 ||
    !isFruit(fruitType) ||
    typeof quantity !== 'number' ||
    !Number.isInteger(quantity) ||
    quantity < 1 ||
    quantity > 2147483647 ||
    typeof unit !== 'string' ||
    !unit.trim() ||
    unit.length > 30 ||
    typeof receivedAt !== 'string' ||
    !/^\d{4}-\d{2}-\d{2}$/.test(receivedAt) ||
    !Number.isFinite(Date.parse(receivedAt)) ||
    new Date(receivedAt).toISOString().slice(0, 10) !== receivedAt ||
    typeof rottenThreshold !== 'number' ||
    !Number.isFinite(rottenThreshold) ||
    rottenThreshold < 0 ||
    rottenThreshold > 100 ||
    (supplier != null &&
      (typeof supplier !== 'string' || supplier.length > 150)) ||
    (notes != null && (typeof notes !== 'string' || notes.length > 4000))
  )
    throw new HttpError(400, 'Thông tin lô không hợp lệ');
  return {
    code,
    name: name.trim(),
    fruitType,
    supplier: typeof supplier === 'string' ? supplier : null,
    quantity,
    unit: unit.trim(),
    receivedAt: new Date(`${receivedAt}T00:00:00+07:00`),
    notes: typeof notes === 'string' ? notes : null,
    rottenThreshold,
  };
}
