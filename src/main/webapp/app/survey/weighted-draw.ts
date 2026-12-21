import { IChallenger } from 'app/shared/model/challenger.model';
import { MediaWeights } from 'app/entities/challenger-pool/challenger-pool.model';

/**
 * Source of random numbers in [0, 1), Math.random by default. Can be replaced in tests.
 */
export type RandomFn = () => number;

/**
 * Weight of a media missing from the weights (e.g. a media added to the pool after the weights file was written).
 */
export const DEFAULT_WEIGHT = 1;

/**
 * A pair of media drawn for a match, given by their indexes in the pool.
 */
export interface DrawnPair {
  first: number;
  second: number;
  /** True if the media were drawn uniformly because there were not enough media with a weight above 0 */
  uniform: boolean;
}

/**
 * Gets the weight of a media: its weight bounded between 0 and 1, or {@link DEFAULT_WEIGHT} if it is missing from the weights.
 */
export const getWeight = (mediaId: string, weights: MediaWeights): number => {
  const weight = Object.hasOwn(weights, mediaId) ? weights[mediaId] : undefined;
  if (typeof weight !== 'number' || !Number.isFinite(weight)) {
    return DEFAULT_WEIGHT;
  }
  return Math.min(1, Math.max(0, weight));
};

/**
 * Draws one of the candidates: the probability of a candidate is its weight divided by the sum of the weights of the candidates.
 * A candidate with a weight of 0 is never drawn.
 *
 * @returns the drawn candidate, or undefined if no candidate has a weight above 0
 */
export const drawWeighted = (
  candidates: number[],
  weightOf: (candidate: number) => number,
  random: RandomFn = Math.random,
): number | undefined => {
  const positiveCandidates = candidates.filter(candidate => weightOf(candidate) > 0);
  const total = positiveCandidates.reduce((sum, candidate) => sum + weightOf(candidate), 0);
  if (positiveCandidates.length === 0) {
    return undefined;
  }
  let threshold = random() * total;
  for (const candidate of positiveCandidates) {
    threshold -= weightOf(candidate);
    if (threshold < 0) {
      return candidate;
    }
  }
  // Floating point rounding: the threshold may not go below 0 with a random number very close to 1
  return positiveCandidates[positiveCandidates.length - 1];
};

/**
 * Draws the 2 media of a match from a pool.
 * <ul>
 *   <li>The probability of a media is its weight divided by the sum of the weights of the pool, a media with a weight of 0 is never drawn.</li>
 *   <li>A media missing from the weights has a weight of {@link DEFAULT_WEIGHT}: without weights, the draw is uniform.</li>
 *   <li>The second media is drawn among the other media, with the same weights. It never has the same ID as the first one.</li>
 *   <li>If less than 2 media (with different IDs) have a weight above 0, the media are drawn uniformly.</li>
 *   <li>The order of the 2 media is random, so that the position of a media does not depend on its weight.</li>
 * </ul>
 *
 * @returns the indexes of the 2 media in the pool, or undefined if the pool does not contain 2 media with different IDs
 */
export const drawPair = (pool: IChallenger[], weights: MediaWeights, random: RandomFn = Math.random): DrawnPair | undefined => {
  if (new Set(pool.map(media => media.id)).size < 2) {
    return undefined;
  }

  const weightsByIndex = pool.map(media => getWeight(media.id, weights));
  const weightedIds = new Set(pool.filter((_, index) => weightsByIndex[index] > 0).map(media => media.id));
  const uniform = weightedIds.size < 2;
  const weightOf = (index: number): number => (uniform ? DEFAULT_WEIGHT : weightsByIndex[index]);

  const indexes = pool.map((_, index) => index);
  const first = drawWeighted(indexes, weightOf, random)!;
  const others = indexes.filter(index => pool[index].id !== pool[first].id);
  // There is always another media with a weight above 0: 2 different IDs have a weight above 0, or the draw is uniform
  const second = drawWeighted(others, weightOf, random)!;

  return random() < 0.5 ? { first, second, uniform } : { first: second, second: first, uniform };
};
