import { isValidJudgeId } from './judge-id';

describe('isValidJudgeId', () => {
  it.each(['a', 'judge-1', 'Judge_1.a-b~', 'C_12_judge_3f2b5c1e-8d4a-4f7e-9b2a-1c3d5e7f9a0b', 'x'.repeat(255)])(
    'should accept %s',
    judgeId => {
      expect(isValidJudgeId(judgeId)).toBe(true);
    },
  );

  it.each([null, undefined, '', 'judge 1', 'judge&id=2', 'judgé', 'judge/1', 'judge%201', 'x'.repeat(256)])('should reject %s', judgeId => {
    expect(isValidJudgeId(judgeId)).toBe(false);
  });
});
