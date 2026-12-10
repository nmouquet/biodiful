package org.biodiful.config;

/**
 * Application constants.
 */
public final class Constants {

    // Regex for acceptable logins
    public static final String LOGIN_REGEX = "^(?>[a-zA-Z0-9!$&*+=?^_`{|}~.-]+@[a-zA-Z0-9-]+(?:\\.[a-zA-Z0-9-]+)*)|(?>[_.@A-Za-z0-9-]+)$";

    // Regex for acceptable judge IDs provided in the URL of external surveys:
    // characters allowed unencoded in a URL query parameter (RFC 3986 unreserved characters), max length of the judge_id column
    public static final String JUDGE_ID_REGEX = "^[A-Za-z0-9._~-]{1,255}$";

    public static final String SYSTEM = "system";
    public static final String DEFAULT_LANGUAGE = "fr";

    private Constants() {}
}
