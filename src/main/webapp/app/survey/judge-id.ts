/**
 * Name of the URL query parameter used to provide the judge ID of an external survey.
 */
export const JUDGE_ID_QUERY_PARAM = 'judgeId';

/**
 * Characters allowed unencoded in a URL query parameter (RFC 3986 unreserved characters),
 * max length of the judge_id column. Must be kept in sync with Constants.JUDGE_ID_REGEX on the server side.
 */
const JUDGE_ID_PATTERN = /^[A-Za-z0-9._~-]{1,255}$/;

export const isValidJudgeId = (judgeId: string | null | undefined): judgeId is string => !!judgeId && JUDGE_ID_PATTERN.test(judgeId);
