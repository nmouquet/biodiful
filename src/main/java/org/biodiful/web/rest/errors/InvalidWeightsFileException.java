package org.biodiful.web.rest.errors;

import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.web.ErrorResponseException;
import tech.jhipster.web.rest.errors.ProblemDetailWithCause;

/**
 * Thrown when the weights file of a challenger pool is invalid.
 * The message key is translated client side ({@code error.weightsfile.*}) with the parameters:
 * {@code param0} the pool order, {@code param1} the weights file URL, {@code param2} the media ID concerned (may be empty),
 * {@code param3} and {@code param4} the line and column of the error (may be empty).
 */
public class InvalidWeightsFileException extends ErrorResponseException {

    private static final long serialVersionUID = 1L;

    public static final String INVALID_URL = "invalidurl";

    public InvalidWeightsFileException(String errorKey, Integer poolOrder, String weightsUrl, String mediaId) {
        this(errorKey, poolOrder, weightsUrl, mediaId, null, null);
    }

    public InvalidWeightsFileException(
        String errorKey,
        Integer poolOrder,
        String weightsUrl,
        String mediaId,
        Integer line,
        Integer column
    ) {
        super(
            HttpStatus.BAD_REQUEST,
            ProblemDetailWithCause.ProblemDetailWithCauseBuilder.instance()
                .withStatus(HttpStatus.BAD_REQUEST.value())
                .withType(ErrorConstants.DEFAULT_TYPE)
                .withTitle("Invalid weights file!")
                .withProperty("message", "error.weightsfile." + errorKey)
                .withProperty(
                    "params",
                    Map.of(
                        "param0",
                        String.valueOf(poolOrder),
                        "param1",
                        String.valueOf(weightsUrl),
                        "param2",
                        mediaId == null ? "" : mediaId,
                        "param3",
                        line == null ? "" : String.valueOf(line),
                        "param4",
                        column == null ? "" : String.valueOf(column)
                    )
                )
                .build(),
            null
        );
    }
}
