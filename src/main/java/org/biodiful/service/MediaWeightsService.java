package org.biodiful.service;

import java.io.UncheckedIOException;
import java.util.Collections;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.Optional;
import org.biodiful.repository.ChallengerPoolRepository;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import software.amazon.awssdk.core.exception.SdkException;
import tools.jackson.core.JacksonException;
import tools.jackson.core.JsonParser;
import tools.jackson.core.JsonToken;
import tools.jackson.core.TokenStreamLocation;
import tools.jackson.core.json.JsonReadFeature;
import tools.jackson.databind.json.JsonMapper;

/**
 * Service reading and validating the media weights files of the challenger pools.
 * <p>
 * A weights file is a JSON object associating a media ID (the media file name without extension) to its draw weight:
 * <pre>{ "image001": 0.2, "image002": 0.8, "image003": 0 }</pre>
 * Weights are numbers: values below 0 are considered as 0 and values above 1 are considered as 1.
 * As the file is edited by hand, a comma after the last media is accepted.
 */
@Service
public class MediaWeightsService {

    private static final Logger LOG = LoggerFactory.getLogger(MediaWeightsService.class);

    /**
     * Maximum size of a weights file: largely enough for tens of thousands of media.
     */
    public static final int MAX_FILE_SIZE = 5 * 1024 * 1024;

    public static final double MIN_WEIGHT = 0.0;
    public static final double MAX_WEIGHT = 1.0;

    /**
     * JSON reader accepting a comma after the last media, as it is a common mistake when editing the file by hand.
     */
    private static final JsonMapper JSON_MAPPER = JsonMapper.builder().enable(JsonReadFeature.ALLOW_TRAILING_COMMA).build();

    private final S3Service s3Service;

    private final ChallengerPoolRepository challengerPoolRepository;

    public MediaWeightsService(S3Service s3Service, ChallengerPoolRepository challengerPoolRepository) {
        this.s3Service = s3Service;
        this.challengerPoolRepository = challengerPoolRepository;
    }

    /**
     * Gets the weights of the media of a pool, read from its weights file.
     * <p>
     * The file is read each time: an update of the file is taken into account from the next call.
     * The database is not used while the file is read from S3.
     *
     * @param surveyId the ID of the survey of the pool
     * @param poolId the ID of the pool
     * @return the weights by media ID (see {@link #loadWeights(String)}), or empty if the pool does not exist in this survey
     */
    public Optional<Map<String, Double>> findPoolWeights(Long surveyId, Long poolId) {
        LOG.debug("Request to get the media weights of pool {} of survey {}", poolId, surveyId);
        return challengerPoolRepository.findByIdAndSurveyId(poolId, surveyId).map(pool -> loadWeights(pool.getWeightsURL()));
    }

    /**
     * Reads the weights of the media from a weights file.
     * <p>
     * Never fails: if there is no weights file, or if it cannot be read or is invalid, no weights are returned,
     * so that all the media get the same weight (uniform draw).
     *
     * @param weightsUrl the S3 URL of the weights file, may be null
     * @return the weights by media ID, empty if there is no weights file or if it cannot be read or is invalid
     */
    public Map<String, Double> loadWeights(String weightsUrl) {
        if (weightsUrl == null || weightsUrl.isBlank()) {
            return Map.of();
        }
        try {
            return parse(s3Service.readTextFile(weightsUrl, MAX_FILE_SIZE));
        } catch (InvalidMediaWeightsException | S3Service.FileTooLargeException e) {
            LOG.warn("Weights file {} is invalid, the uniform draw is used: {}", weightsUrl, e.getMessage());
        } catch (IllegalArgumentException e) {
            LOG.warn("Weights file URL {} is invalid, the uniform draw is used: {}", weightsUrl, e.getMessage());
        } catch (SdkException | UncheckedIOException e) {
            LOG.warn("Weights file {} cannot be read, the uniform draw is used: {}", weightsUrl, e.getMessage());
        } catch (RuntimeException e) {
            LOG.error("Unexpected error while reading weights file {}, the uniform draw is used", weightsUrl, e);
        }
        return Map.of();
    }

    /**
     * Checks the weights file of a pool when the pool is saved.
     * <p>
     * The weights file is optional: if it cannot be read (not uploaded yet, missing permission...), it is accepted,
     * and the uniform draw will be used as long as it cannot be read.
     *
     * @param weightsUrl the S3 URL of the weights file
     * @throws IllegalArgumentException if the URL is not a valid S3 file URL
     * @throws InvalidMediaWeightsException if the file can be read but its content is invalid
     */
    public void validateWeightsFile(String weightsUrl) {
        String content;
        try {
            content = s3Service.readTextFile(weightsUrl, MAX_FILE_SIZE);
        } catch (S3Service.FileTooLargeException e) {
            throw new InvalidMediaWeightsException(InvalidMediaWeightsException.Reason.TOO_LARGE, null, e.getMessage());
        } catch (SdkException | UncheckedIOException e) {
            LOG.warn("Weights file {} cannot be read, the uniform draw will be used: {}", weightsUrl, e.getMessage());
            return;
        }
        parse(content);
    }

    /**
     * Parses the content of a weights file.
     *
     * @param json the content of the weights file
     * @return the weights by media ID, in the order of the file, with values clamped between {@value #MIN_WEIGHT} and {@value #MAX_WEIGHT}
     * @throws InvalidMediaWeightsException if the content is not a valid weights file
     */
    public Map<String, Double> parse(String json) {
        Map<String, Double> weights = new LinkedHashMap<>();
        try (JsonParser parser = JSON_MAPPER.createParser(json)) {
            if (parser.nextToken() != JsonToken.START_OBJECT) {
                throw new InvalidMediaWeightsException(InvalidMediaWeightsException.Reason.NOT_AN_OBJECT, null, "not a JSON object");
            }
            JsonToken token;
            while ((token = parser.nextToken()) == JsonToken.PROPERTY_NAME) {
                String mediaId = parser.currentName();
                if (mediaId.isBlank()) {
                    throw new InvalidMediaWeightsException(InvalidMediaWeightsException.Reason.EMPTY_MEDIA_ID, null, "empty media ID");
                }
                if (weights.containsKey(mediaId)) {
                    throw new InvalidMediaWeightsException(
                        InvalidMediaWeightsException.Reason.DUPLICATE_MEDIA_ID,
                        mediaId,
                        "duplicate media ID " + mediaId
                    );
                }
                JsonToken valueToken = parser.nextToken();
                if (valueToken != JsonToken.VALUE_NUMBER_INT && valueToken != JsonToken.VALUE_NUMBER_FLOAT) {
                    throw new InvalidMediaWeightsException(
                        InvalidMediaWeightsException.Reason.NOT_A_NUMBER,
                        mediaId,
                        "weight of " + mediaId + " is not a number"
                    );
                }
                weights.put(mediaId, clamp(parser.getDoubleValue()));
            }
            if (token != JsonToken.END_OBJECT) {
                throw InvalidMediaWeightsException.notJson("unexpected token " + token, parser.currentTokenLocation());
            }
            if (parser.nextToken() != null) {
                throw InvalidMediaWeightsException.notJson("unexpected content after the JSON object", parser.currentTokenLocation());
            }
        } catch (JacksonException e) {
            throw InvalidMediaWeightsException.notJson(e.getOriginalMessage(), e.getLocation());
        }
        return Collections.unmodifiableMap(weights);
    }

    private static double clamp(double weight) {
        // Very large numbers are parsed as infinity, which is clamped to the maximum weight
        return Math.clamp(weight, MIN_WEIGHT, MAX_WEIGHT);
    }

    /**
     * Thrown when the content of a weights file is invalid.
     */
    public static class InvalidMediaWeightsException extends RuntimeException {

        private static final long serialVersionUID = 1L;

        public enum Reason {
            NOT_JSON,
            NOT_AN_OBJECT,
            EMPTY_MEDIA_ID,
            DUPLICATE_MEDIA_ID,
            NOT_A_NUMBER,
            TOO_LARGE,
        }

        private final Reason reason;

        private final String mediaId;

        private final Integer line;

        private final Integer column;

        public InvalidMediaWeightsException(Reason reason, String mediaId, String message) {
            this(reason, mediaId, message, null, null);
        }

        private InvalidMediaWeightsException(Reason reason, String mediaId, String message, Integer line, Integer column) {
            super("Invalid weights file: " + message + (line == null ? "" : " (line " + line + ", column " + column + ")"));
            this.reason = reason;
            this.mediaId = mediaId;
            this.line = line;
            this.column = column;
        }

        /**
         * Creates an exception for a content which is not valid JSON, located where the error was detected.
         *
         * @param message the technical description of the error
         * @param location the location of the error, may be null or unknown
         */
        static InvalidMediaWeightsException notJson(String message, TokenStreamLocation location) {
            boolean known = location != null && location.getLineNr() > 0 && location.getColumnNr() > 0;
            return new InvalidMediaWeightsException(
                Reason.NOT_JSON,
                null,
                message,
                known ? location.getLineNr() : null,
                known ? location.getColumnNr() : null
            );
        }

        public Reason getReason() {
            return reason;
        }

        /**
         * @return the media ID concerned by the error, or null if the error does not concern a specific media
         */
        public String getMediaId() {
            return mediaId;
        }

        /**
         * @return the line (starting at 1) where the error was detected, or null if unknown
         */
        public Integer getLine() {
            return line;
        }

        /**
         * @return the column (starting at 1) where the error was detected, or null if unknown
         */
        public Integer getColumn() {
            return column;
        }
    }
}
