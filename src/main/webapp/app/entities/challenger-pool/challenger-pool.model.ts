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

export type NewChallengerPool = Omit<IChallengerPool, 'id'> & { id: null };
