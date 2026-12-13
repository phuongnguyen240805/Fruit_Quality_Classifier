/** @jest-environment node */
import { recommendations } from './recommendations';

const input = {
  fruitType: 'apple',
  qualityStatus: 'fresh',
  fruitConfidence: 95,
  qualityConfidence: 85,
  reviewRequired: false,
};
const originalFetch = global.fetch;
const originalKey = process.env.GEMINI_API_KEY;
const originalModel = process.env.GEMINI_MODEL;

afterEach(() => {
  global.fetch = originalFetch;
  if (originalKey === undefined) delete process.env.GEMINI_API_KEY;
  else process.env.GEMINI_API_KEY = originalKey;
  if (originalModel === undefined) delete process.env.GEMINI_MODEL;
  else process.env.GEMINI_MODEL = originalModel;
});

it('labels local recommendations honestly when Gemini is not configured', async () => {
  delete process.env.GEMINI_API_KEY;
  global.fetch = jest.fn();
  expect(await recommendations(input)).toContain('Gemini chưa cấu hình');
  expect(global.fetch).not.toHaveBeenCalled();
});

it('requests real server-side recommendations with only classification metadata', async () => {
  process.env.GEMINI_API_KEY = 'test-secret';
  process.env.GEMINI_MODEL = 'test-model';
  global.fetch = jest.fn().mockResolvedValue({
    ok: true,
    json: async () => ({
      candidates: [
        {
          content: {
            parts: [
              { thought: true, text: 'private thought' },
              { text: 'Kiểm tra định kỳ.' },
            ],
          },
        },
      ],
    }),
  });
  expect(await recommendations(input)).toBe(
    'Khuyến nghị Gemini AI:\nKiểm tra định kỳ.'
  );
  const options = (global.fetch as jest.Mock).mock.calls[0][1];
  expect(options.body).not.toContain('test-secret');
  expect(JSON.parse(options.body).contents[0].parts[0].text).not.toMatch(
    /image|email|owner/i
  );
});

it.each([false, true])(
  'keeps classification usable on an API error or empty output',
  async (ok) => {
    process.env.GEMINI_API_KEY = 'test-secret';
    process.env.GEMINI_MODEL = 'test-model';
    global.fetch = jest.fn().mockResolvedValue({ ok, json: async () => ({}) });
    expect(
      await recommendations({
        ...input,
        qualityStatus: 'rotten',
        reviewRequired: true,
      })
    ).toContain('Gemini tạm không khả dụng');
  }
);
