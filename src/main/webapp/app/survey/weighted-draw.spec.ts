import { IChallenger } from 'app/shared/model/challenger.model';
import { MediaWeights } from 'app/entities/challenger-pool/challenger-pool.model';
import { DEFAULT_WEIGHT, RandomFn, drawPair, drawWeighted, getWeight } from './weighted-draw';

/** Deterministic random numbers (Park-Miller generator), so that statistical tests always give the same result */
const seededRandom = (seed: number): RandomFn => {
  const modulus = 2147483647;
  let state = (seed % (modulus - 1)) + 1;
  return () => {
    state = (state * 48271) % modulus;
    return (state - 1) / (modulus - 1);
  };
};

/** Returns the given random numbers, in order */
const sequence = (...values: number[]): RandomFn => {
  const remaining = [...values];
  return () => {
    const value = remaining.shift();
    if (value === undefined) {
      throw new Error('No more random numbers');
    }
    return value;
  };
};

const media = (...ids: string[]): IChallenger[] => ids.map(id => ({ id, url: `https://bucket.s3.fr-par.scw.cloud/pool/${id}.jpg` }));

const DRAWS = 100_000;

/** Tolerance of the statistical tests: about 6 standard deviations of a proportion measured on DRAWS draws */
const TOLERANCE = 0.01;

const expectProportionClose = (actual: number, expected: number): void => {
  expect(Math.abs(actual - expected)).toBeLessThan(TOLERANCE);
};

/** Draws many pairs and counts, for each media ID, how many times it is drawn first (before the random order) and in a pair */
const drawMany = (pool: IChallenger[], weights: MediaWeights, seed = 42): { pairs: Map<string, number>; pairKeys: Map<string, number> } => {
  const random = seededRandom(seed);
  const pairs = new Map<string, number>();
  const pairKeys = new Map<string, number>();
  for (let i = 0; i < DRAWS; i++) {
    const pair = drawPair(pool, weights, random)!;
    for (const index of [pair.first, pair.second]) {
      pairs.set(pool[index].id, (pairs.get(pool[index].id) ?? 0) + 1);
    }
    const key = [pool[pair.first].id, pool[pair.second].id].join('|');
    pairKeys.set(key, (pairKeys.get(key) ?? 0) + 1);
  }
  return { pairs, pairKeys };
};

describe('Weighted draw', () => {
  describe('getWeight', () => {
    it('should return the weight of the media', () => {
      expect(getWeight('image001', { image001: 0.2 })).toBe(0.2);
      expect(getWeight('image001', { image001: 0 })).toBe(0);
      expect(getWeight('image001', { image001: 1 })).toBe(1);
    });

    it('should return a weight of 1 for a media missing from the weights', () => {
      expect(DEFAULT_WEIGHT).toBe(1);
      expect(getWeight('image005', { image001: 0.2 })).toBe(1);
      expect(getWeight('image005', {})).toBe(1);
    });

    it('should bound the weight between 0 and 1', () => {
      expect(getWeight('image001', { image001: 3 })).toBe(1);
      expect(getWeight('image001', { image001: -0.5 })).toBe(0);
    });

    it('should return a weight of 1 for a weight which is not a finite number', () => {
      expect(getWeight('image001', { image001: Number.NaN })).toBe(1);
      expect(getWeight('image001', { image001: Number.POSITIVE_INFINITY })).toBe(1);
      expect(getWeight('image001', { image001: '0.5' } as unknown as MediaWeights)).toBe(1);
      expect(getWeight('image001', { image001: null } as unknown as MediaWeights)).toBe(1);
    });

    it('should not use properties inherited from Object as weights', () => {
      expect(getWeight('constructor', {})).toBe(1);
      expect(getWeight('toString', {})).toBe(1);
      expect(getWeight('constructor', { constructor: 0 })).toBe(0);
    });
  });

  describe('drawWeighted', () => {
    // Weights 0.2, 0 and 0.8: the random number (in [0, 1)) is multiplied by the total 1.0
    const weights = [0.2, 0, 0.8];
    const weightOf = (index: number): number => weights[index];

    it('should draw a candidate according to its share of the total weight', () => {
      expect(drawWeighted([0, 1, 2], weightOf, () => 0)).toBe(0);
      expect(drawWeighted([0, 1, 2], weightOf, () => 0.19)).toBe(0);
      expect(drawWeighted([0, 1, 2], weightOf, () => 0.2)).toBe(2);
      expect(drawWeighted([0, 1, 2], weightOf, () => 0.999999)).toBe(2);
    });

    it('should never draw a candidate with a weight of 0', () => {
      const random = seededRandom(1);
      for (let i = 0; i < 1000; i++) {
        expect(drawWeighted([0, 1, 2], weightOf, random)).not.toBe(1);
      }
    });

    it('should only draw among the given candidates', () => {
      expect(drawWeighted([1, 2], weightOf, () => 0)).toBe(2);
      expect(drawWeighted([0], weightOf, () => 0.9)).toBe(0);
    });

    it('should return undefined without candidate with a weight above 0', () => {
      expect(drawWeighted([1], weightOf, () => 0.5)).toBeUndefined();
      expect(drawWeighted([], weightOf, () => 0.5)).toBeUndefined();
    });

    it('should draw the last candidate when rounding errors prevent the threshold from going below 0', () => {
      const tenths = (): number => 0.1;
      // 0.1 * 10 is 0.9999999999999999 when summed, and 1 - 1e-17 rounds to 1
      expect(drawWeighted([0, 1, 2, 3, 4, 5, 6, 7, 8, 9], tenths, () => 1 - 1e-17)).toBe(9);
    });
  });

  describe('drawPair', () => {
    it('should draw the first media with the weights, then the second one among the others with the same weights', () => {
      const pool = media('image001', 'image002', 'image003');
      // Weights 0.5, 0.25, 0.25 (total 1): 0.6 draws image002 first
      // Then among image001 and image003 (total 0.75): 0.9 * 0.75 = 0.675 draws image003
      // Then 0.1 < 0.5 keeps the order
      const pair = drawPair(pool, { image001: 0.5, image002: 0.25, image003: 0.25 }, sequence(0.6, 0.9, 0.1));

      expect(pair).toEqual({ first: 1, second: 2, uniform: false });
    });

    it('should swap the 2 media half of the time', () => {
      const pool = media('image001', 'image002', 'image003');

      const pair = drawPair(pool, { image001: 0.5, image002: 0.25, image003: 0.25 }, sequence(0.6, 0.9, 0.5));

      expect(pair).toEqual({ first: 2, second: 1, uniform: false });
    });

    it('should draw media proportionally to their weights', () => {
      // Example of the brief: image002 favored, image003 excluded, image005 just added to the pool
      const pool = media('image001', 'image002', 'image003', 'image004', 'image005');
      const weights = { image001: 0.2, image002: 0.8, image003: 0, image004: 0.5, image005: 1 };

      const { pairs } = drawMany(pool, weights);

      // Expected share of the pairs containing each media, computed from the rules:
      // P(m) = P(m first) + sum over f != m of P(f first) * w(m) / (W - w(f))
      const ids = Object.keys(weights) as (keyof typeof weights)[];
      const total = ids.reduce((sum, id) => sum + weights[id], 0);
      for (const id of ids) {
        const expected =
          weights[id] / total +
          ids
            .filter(other => other !== id)
            .reduce((sum, other) => sum + (weights[other] / total) * (weights[id] / (total - weights[other])), 0);
        expectProportionClose((pairs.get(id) ?? 0) / DRAWS, expected);
      }
      expect(pairs.get('image003')).toBeUndefined();
    });

    it('should never draw a media with a weight of 0', () => {
      const pool = media('image001', 'image002', 'image003', 'image004');

      const { pairs } = drawMany(pool, { image001: 0, image002: 1, image003: 0, image004: 0.3 });

      expect([...pairs.keys()].sort()).toEqual(['image002', 'image004']);
      expect(pairs.get('image002')).toBe(DRAWS);
      expect(pairs.get('image004')).toBe(DRAWS);
    });

    it('should give a weight of 1 to the media missing from the weights', () => {
      const pool = media('image001', 'image002', 'image003');

      // image003 is missing: same weight as image002, and 4 times the weight of image001
      const { pairs } = drawMany(pool, { image001: 0.25, image002: 1 });

      expect(Math.abs((pairs.get('image002') ?? 0) - (pairs.get('image003') ?? 0)) / DRAWS).toBeLessThan(0.01);
      expect(pairs.get('image001')! / DRAWS).toBeLessThan(0.5);
    });

    it('should draw uniformly without weights', () => {
      const pool = media('image001', 'image002', 'image003', 'image004');

      const { pairs } = drawMany(pool, {});

      for (const challenger of pool) {
        expectProportionClose((pairs.get(challenger.id) ?? 0) / DRAWS, 0.5);
      }
    });

    it('should draw uniformly when all the weights are equal', () => {
      const pool = media('image001', 'image002', 'image003', 'image004');

      const { pairs } = drawMany(pool, { image001: 0.3, image002: 0.3, image003: 0.3, image004: 0.3 });

      for (const challenger of pool) {
        expectProportionClose((pairs.get(challenger.id) ?? 0) / DRAWS, 0.5);
      }
    });

    it('should place each media first and second equally, whatever its weight', () => {
      const pool = media('image001', 'image002');

      const { pairKeys } = drawMany(pool, { image001: 1, image002: 0.1 });

      expectProportionClose((pairKeys.get('image001|image002') ?? 0) / DRAWS, 0.5);
      expectProportionClose((pairKeys.get('image002|image001') ?? 0) / DRAWS, 0.5);
    });

    it.each<[string, MediaWeights]>([
      ['all the weights are 0', { image001: 0, image002: 0, image003: 0 }],
      ['only one media has a weight above 0', { image001: 0, image002: 0.7, image003: 0 }],
    ])('should draw uniformly when %s', (_, weights) => {
      const pool = media('image001', 'image002', 'image003');

      const { pairs } = drawMany(pool, weights);

      expect(drawPair(pool, weights, seededRandom(1))?.uniform).toBe(true);
      for (const challenger of pool) {
        expectProportionClose((pairs.get(challenger.id) ?? 0) / DRAWS, 2 / 3);
      }
    });

    it('should not draw uniformly when at least 2 media have a weight above 0', () => {
      const pool = media('image001', 'image002', 'image003');

      expect(drawPair(pool, { image001: 0, image002: 0.7, image003: 0.1 }, seededRandom(1))?.uniform).toBe(false);
    });

    it('should never draw 2 media with the same ID', () => {
      const pool = media('image001', 'image001', 'image002', 'image002', 'image003');
      const random = seededRandom(7);

      for (let i = 0; i < 1000; i++) {
        const pair = drawPair(pool, { image003: 0 }, random)!;
        expect(pool[pair.first].id).not.toBe(pool[pair.second].id);
      }
    });

    it('should draw uniformly when the only media with a weight above 0 are duplicates of the same ID', () => {
      const pool = media('image001', 'image001', 'image002');

      expect(drawPair(pool, { image002: 0 }, seededRandom(1))?.uniform).toBe(true);
    });

    it.each<[string, IChallenger[]]>([
      ['is empty', []],
      ['contains only one media', media('image001')],
      ['contains only media with the same ID', media('image001', 'image001')],
    ])('should not draw a pair when the pool %s', (_, pool) => {
      expect(drawPair(pool, {}, seededRandom(1))).toBeUndefined();
    });

    it('should draw the 2 media of a pool of 2 media', () => {
      const pool = media('image001', 'image002');

      const pair = drawPair(pool, {}, seededRandom(3))!;

      expect([pair.first, pair.second].sort()).toEqual([0, 1]);
    });

    it('should use Math.random by default', () => {
      const randomSpy = jest.spyOn(Math, 'random').mockReturnValue(0);

      const pair = drawPair(media('image001', 'image002', 'image003'), {});

      expect(randomSpy).toHaveBeenCalledTimes(3);
      // 0 draws the first media, then the first of the others, then keeps the order
      expect(pair).toEqual({ first: 0, second: 1, uniform: false });
      randomSpy.mockRestore();
    });

    it('should draw quickly in a pool of thousands of media', () => {
      const pool = media(...Array.from({ length: 5000 }, (_, i) => `image${i}`));
      const weights: MediaWeights = Object.fromEntries(pool.map((m, i) => [m.id, (i % 10) / 10]));
      const random = seededRandom(5);

      const start = performance.now();
      for (let i = 0; i < 100; i++) {
        drawPair(pool, weights, random);
      }

      expect(performance.now() - start).toBeLessThan(1000);
    });
  });
});
