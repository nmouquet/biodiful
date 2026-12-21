export interface IChallengerPool {
  id?: number;
  poolOrder?: number;
  /** URL to S3 folder containing challenger images (e.g., https://bucket.s3.region.amazonaws.com/folder/) */
  challengersURL?: string;
  numberOfMatches?: number;
  matchesDescription?: string;
  introductionMessage?: string;
  /** Optional URL to a JSON file on S3 giving a draw weight to each media of the pool: { "mediaId": weight } */
  weightsURL?: string | null;
  surveyId?: number | null;
}

/**
 * Draw weights of the media of a pool, by media ID (the media file name without extension).
 * A media missing from the weights has a weight of 1.
 */
export type MediaWeights = Record<string, number>;

export type NewChallengerPool = Omit<IChallengerPool, 'id'> & { id: null };
