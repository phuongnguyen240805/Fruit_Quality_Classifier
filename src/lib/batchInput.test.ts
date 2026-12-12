/** @jest-environment node */
import { parseBatchInput } from './batchInput';

const valid = {
  code: 'MANGO-01',
  name: 'Xoài thử nghiệm',
  fruitType: 'mango',
  quantity: 100,
  unit: 'quả',
  receivedAt: '2026-12-12',
  rottenThreshold: 20,
};

describe('Batch input', () => {
  it('records the received date at midnight Vietnam time', () => {
    expect(parseBatchInput(valid).receivedAt.toISOString()).toBe(
      '2026-12-11T17:00:00.000Z'
    );
  });

  it.each([
    { quantity: 2147483648 },
    { quantity: 1.5 },
    { receivedAt: '2026-02-30' },
    { fruitType: 'tomato' },
    { rottenThreshold: NaN },
    { code: '../test' },
  ])('rejects invalid metadata: %s', (override) => {
    expect(() => parseBatchInput({ ...valid, ...override })).toThrow();
  });
});
