package org.biodiful.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatCode;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import java.io.IOException;
import java.io.UncheckedIOException;
import java.util.Map;
import java.util.Optional;
import org.biodiful.domain.ChallengerPool;
import org.biodiful.repository.ChallengerPoolRepository;
import org.biodiful.service.MediaWeightsService.InvalidMediaWeightsException;
import org.biodiful.service.MediaWeightsService.InvalidMediaWeightsException.Reason;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;
import software.amazon.awssdk.core.exception.SdkClientException;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import software.amazon.awssdk.services.s3.model.S3Exception;

@ExtendWith(MockitoExtension.class)
class MediaWeightsServiceTest {

    private static final String WEIGHTS_URL = "https://test-bucket.s3.fr-par.scw.cloud/survey-1/pool-1/weights.json";

    @Mock
    private S3Service s3Service;

    @Mock
    private ChallengerPoolRepository challengerPoolRepository;

    private MediaWeightsService mediaWeightsService;

    @BeforeEach
    void setUp() {
        mediaWeightsService = new MediaWeightsService(s3Service, challengerPoolRepository);
    }

    // parse: valid files

    @Test
    void shouldParseInitialFileWithSameWeights() {
        Map<String, Double> weights = mediaWeightsService.parse("{ \"image001\": 1, \"image002\": 1, \"image003\": 1, \"image004\": 1 }");

        assertThat(weights).containsExactly(
            Map.entry("image001", 1.0),
            Map.entry("image002", 1.0),
            Map.entry("image003", 1.0),
            Map.entry("image004", 1.0)
        );
    }

    @Test
    void shouldParseFileDuringCampaign() {
        Map<String, Double> weights = mediaWeightsService.parse(
            "{ \"image001\": 0.2, \"image002\": 0.8, \"image003\": 0, \"image004\": 0.5, \"image005\": 1 }"
        );

        assertThat(weights).containsExactly(
            Map.entry("image001", 0.2),
            Map.entry("image002", 0.8),
            Map.entry("image003", 0.0),
            Map.entry("image004", 0.5),
            Map.entry("image005", 1.0)
        );
    }

    @Test
    void shouldParseMultilineFileWithExponentNotation() {
        Map<String, Double> weights = mediaWeightsService.parse("{\n  \"image001\": 5e-1,\n  \"image002\": 1.0E-2\n}\n");

        assertThat(weights).containsExactly(Map.entry("image001", 0.5), Map.entry("image002", 0.01));
    }

    @Test
    void shouldParseEmptyObject() {
        assertThat(mediaWeightsService.parse("{}")).isEmpty();
    }

    @Test
    void shouldConsiderWeightsAboveOneAsOne() {
        Map<String, Double> weights = mediaWeightsService.parse("{ \"image001\": 2, \"image002\": 1.5, \"image003\": 1e400 }");

        assertThat(weights).containsExactly(Map.entry("image001", 1.0), Map.entry("image002", 1.0), Map.entry("image003", 1.0));
    }

    @Test
    void shouldConsiderWeightsBelowZeroAsZero() {
        Map<String, Double> weights = mediaWeightsService.parse("{ \"image001\": -1, \"image002\": -0.5, \"image003\": -1e400 }");

        assertThat(weights).containsExactly(Map.entry("image001", 0.0), Map.entry("image002", 0.0), Map.entry("image003", 0.0));
    }

    @Test
    void shouldKeepMediaIdsAsWritten() {
        Map<String, Double> weights = mediaWeightsService.parse("{ \"Image 001\": 1, \"photo-éà_2\": 0.3 }");

        assertThat(weights).containsOnlyKeys("Image 001", "photo-éà_2");
    }

    @Test
    void shouldParseManyMedia() {
        StringBuilder json = new StringBuilder("{");
        for (int i = 0; i < 10_000; i++) {
            json.append(i == 0 ? "" : ",")
                .append("\"image")
                .append(i)
                .append("\":")
                .append((i % 10) / 10.0);
        }
        json.append("}");

        Map<String, Double> weights = mediaWeightsService.parse(json.toString());

        assertThat(weights).hasSize(10_000).containsEntry("image9999", 0.9);
    }

    // parse: invalid files

    @ParameterizedTest
    @ValueSource(strings = { "", "   ", "not json", "{ \"image001\": 1", "{ image001: 1 }", "{ \"image001\": NaN }" })
    void shouldRejectInvalidJson(String json) {
        assertThatThrownBy(() -> mediaWeightsService.parse(json))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isIn(Reason.NOT_JSON, Reason.NOT_AN_OBJECT);
    }

    @ParameterizedTest
    @ValueSource(strings = { "[]", "[{ \"image001\": 1 }]", "1", "\"image001\"", "null", "true" })
    void shouldRejectJsonWhichIsNotAnObject(String json) {
        assertThatThrownBy(() -> mediaWeightsService.parse(json))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isEqualTo(Reason.NOT_AN_OBJECT);
    }

    @Test
    void shouldAcceptCommaAfterTheLastMedia() {
        String json = "{\n  \"54098950562_1c0c3705d0\" : 1,\n  \"54098950637_8858354eb2\": 1,\n  \"54099811646_481bbaec10\": 0,\n}\n";

        Map<String, Double> weights = mediaWeightsService.parse(json);

        assertThat(weights).containsExactly(
            Map.entry("54098950562_1c0c3705d0", 1.0),
            Map.entry("54098950637_8858354eb2", 1.0),
            Map.entry("54099811646_481bbaec10", 0.0)
        );
    }

    @ParameterizedTest
    @ValueSource(strings = { "{ \"image001\": 1,, }", "{ , }", "{ \"image001\": 1 \"image002\": 1, }" })
    void shouldStillRejectOtherCommaMistakes(String json) {
        assertThatThrownBy(() -> mediaWeightsService.parse(json))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isEqualTo(Reason.NOT_JSON);
    }

    @Test
    void shouldLocateTheErrorInTheFile() {
        // A missing closing quote: the error is located on the line of the media
        String json = "{\n  \"image001\": 1,\n  \"image002: 0.5,\n}\n";

        assertThatThrownBy(() -> mediaWeightsService.parse(json)).isInstanceOfSatisfying(InvalidMediaWeightsException.class, e -> {
            assertThat(e.getReason()).isEqualTo(Reason.NOT_JSON);
            assertThat(e.getLine()).isNotNull().isGreaterThanOrEqualTo(3);
            assertThat(e.getColumn()).isNotNull().isPositive();
            assertThat(e.getMessage()).contains("line " + e.getLine() + ", column " + e.getColumn());
        });
    }

    @Test
    void shouldLocateMissingComma() {
        String json = "{\n  \"image001\": 1\n  \"image002\": 0.5\n}";

        assertThatThrownBy(() -> mediaWeightsService.parse(json)).isInstanceOfSatisfying(InvalidMediaWeightsException.class, e -> {
            assertThat(e.getReason()).isEqualTo(Reason.NOT_JSON);
            assertThat(e.getLine()).isEqualTo(3);
            assertThat(e.getColumn()).isEqualTo(3);
        });
    }

    @Test
    void shouldLocateContentAfterTheObject() {
        assertThatThrownBy(() -> mediaWeightsService.parse("{ \"image001\": 1 }\n{}")).isInstanceOfSatisfying(
            InvalidMediaWeightsException.class,
            e -> {
                assertThat(e.getReason()).isEqualTo(Reason.NOT_JSON);
                assertThat(e.getLine()).isEqualTo(2);
                assertThat(e.getColumn()).isEqualTo(1);
            }
        );
    }

    @Test
    void shouldNotLocateErrorsWhichAreNotJsonSyntaxErrors() {
        assertThatThrownBy(() -> mediaWeightsService.parse("{ \"image001\": \"1\" }")).isInstanceOfSatisfying(
            InvalidMediaWeightsException.class,
            e -> {
                assertThat(e.getLine()).isNull();
                assertThat(e.getColumn()).isNull();
            }
        );
    }

    @Test
    void shouldRejectContentAfterTheObject() {
        assertThatThrownBy(() -> mediaWeightsService.parse("{ \"image001\": 1 } { \"image002\": 1 }"))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isEqualTo(Reason.NOT_JSON);
    }

    @ParameterizedTest
    @ValueSource(strings = { "\"0.5\"", "null", "true", "{ \"weight\": 1 }", "[1]" })
    void shouldRejectWeightWhichIsNotANumber(String weight) {
        assertThatThrownBy(() -> mediaWeightsService.parse("{ \"image001\": 1, \"image002\": " + weight + " }")).isInstanceOfSatisfying(
            InvalidMediaWeightsException.class,
            e -> {
                assertThat(e.getReason()).isEqualTo(Reason.NOT_A_NUMBER);
                assertThat(e.getMediaId()).isEqualTo("image002");
            }
        );
    }

    @Test
    void shouldRejectDuplicateMediaId() {
        assertThatThrownBy(() ->
            mediaWeightsService.parse("{ \"image001\": 1, \"image002\": 0.5, \"image001\": 0 }")
        ).isInstanceOfSatisfying(InvalidMediaWeightsException.class, e -> {
            assertThat(e.getReason()).isEqualTo(Reason.DUPLICATE_MEDIA_ID);
            assertThat(e.getMediaId()).isEqualTo("image001");
        });
    }

    @ParameterizedTest
    @ValueSource(strings = { "", " " })
    void shouldRejectEmptyMediaId(String mediaId) {
        assertThatThrownBy(() -> mediaWeightsService.parse("{ \"" + mediaId + "\": 1 }"))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isEqualTo(Reason.EMPTY_MEDIA_ID);
    }

    // validateWeightsFile

    @Test
    void shouldAcceptValidWeightsFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 0.2 }");

        assertThatCode(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL)).doesNotThrowAnyException();
    }

    @Test
    void shouldReadWeightsFileWithMaxSize() {
        when(s3Service.readTextFile(WEIGHTS_URL, MediaWeightsService.MAX_FILE_SIZE)).thenReturn("{}");

        assertThatCode(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL)).doesNotThrowAnyException();
    }

    @Test
    void shouldRejectInvalidWeightsFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": \"high\" }");

        assertThatThrownBy(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isEqualTo(Reason.NOT_A_NUMBER);
    }

    @Test
    void shouldRejectTooLargeWeightsFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(new S3Service.FileTooLargeException(WEIGHTS_URL, 10));

        assertThatThrownBy(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL))
            .isInstanceOf(InvalidMediaWeightsException.class)
            .extracting("reason")
            .isEqualTo(Reason.TOO_LARGE);
    }

    @Test
    void shouldRejectInvalidWeightsUrl() {
        when(s3Service.readTextFile(eq("not-a-url"), anyInt())).thenThrow(new IllegalArgumentException("Invalid S3 URL"));

        assertThatThrownBy(() -> mediaWeightsService.validateWeightsFile("not-a-url")).isInstanceOf(IllegalArgumentException.class);
    }

    @Test
    void shouldAcceptMissingWeightsFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(NoSuchKeyException.builder().statusCode(404).build());

        assertThatCode(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL)).doesNotThrowAnyException();
    }

    @Test
    void shouldAcceptForbiddenWeightsFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(S3Exception.builder().statusCode(403).build());

        assertThatCode(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL)).doesNotThrowAnyException();
    }

    @Test
    void shouldAcceptUnreachableWeightsFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(SdkClientException.create("Unable to connect"));

        assertThatCode(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL)).doesNotThrowAnyException();
    }

    @Test
    void shouldAcceptWeightsFileInterruptedWhileReading() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(
            new UncheckedIOException("Connection reset", new IOException("Connection reset"))
        );

        assertThatCode(() -> mediaWeightsService.validateWeightsFile(WEIGHTS_URL)).doesNotThrowAnyException();
    }

    // loadWeights

    @Test
    void shouldLoadWeightsFromFile() {
        when(s3Service.readTextFile(WEIGHTS_URL, MediaWeightsService.MAX_FILE_SIZE)).thenReturn(
            "{ \"image001\": 0.2, \"image002\": 2, \"image003\": -1, }"
        );

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).containsExactly(
            Map.entry("image001", 0.2),
            Map.entry("image002", 1.0),
            Map.entry("image003", 0.0)
        );
    }

    @Test
    void shouldReadWeightsFileAtEachLoad() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 1 }", "{ \"image001\": 0 }");

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).containsExactly(Map.entry("image001", 1.0));
        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).containsExactly(Map.entry("image001", 0.0));
    }

    @ParameterizedTest
    @ValueSource(strings = { "", "  " })
    void shouldLoadNoWeightsWithoutWeightsFile(String weightsUrl) {
        assertThat(mediaWeightsService.loadWeights(weightsUrl)).isEmpty();
        assertThat(mediaWeightsService.loadWeights(null)).isEmpty();
        verify(s3Service, never()).readTextFile(anyString(), anyInt());
    }

    @Test
    void shouldLoadNoWeightsFromInvalidFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": \"high\" }");

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).isEmpty();
    }

    @Test
    void shouldLoadNoWeightsFromTooLargeFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(new S3Service.FileTooLargeException(WEIGHTS_URL, 10));

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).isEmpty();
    }

    @Test
    void shouldLoadNoWeightsFromInvalidUrl() {
        when(s3Service.readTextFile(eq("not-a-url"), anyInt())).thenThrow(new IllegalArgumentException("Invalid S3 URL"));

        assertThat(mediaWeightsService.loadWeights("not-a-url")).isEmpty();
    }

    @Test
    void shouldLoadNoWeightsFromMissingFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(NoSuchKeyException.builder().statusCode(404).build());

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).isEmpty();
    }

    @Test
    void shouldLoadNoWeightsFromUnreachableFile() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(SdkClientException.create("Unable to connect"));

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).isEmpty();
    }

    @Test
    void shouldLoadNoWeightsOnUnexpectedError() {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(new IllegalStateException("Unexpected"));

        assertThat(mediaWeightsService.loadWeights(WEIGHTS_URL)).isEmpty();
    }

    // findPoolWeights

    @Test
    void shouldFindWeightsOfPool() {
        when(challengerPoolRepository.findByIdAndSurveyId(2L, 1L)).thenReturn(
            Optional.of(new ChallengerPool().id(2L).weightsURL(WEIGHTS_URL))
        );
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 0.5 }");

        assertThat(mediaWeightsService.findPoolWeights(1L, 2L)).contains(Map.of("image001", 0.5));
    }

    @Test
    void shouldFindNoWeightsForPoolWithoutWeightsFile() {
        when(challengerPoolRepository.findByIdAndSurveyId(2L, 1L)).thenReturn(Optional.of(new ChallengerPool().id(2L)));

        assertThat(mediaWeightsService.findPoolWeights(1L, 2L)).contains(Map.of());
        verify(s3Service, never()).readTextFile(anyString(), anyInt());
    }

    @Test
    void shouldNotFindWeightsOfUnknownPool() {
        when(challengerPoolRepository.findByIdAndSurveyId(2L, 1L)).thenReturn(Optional.empty());

        assertThat(mediaWeightsService.findPoolWeights(1L, 2L)).isEmpty();
    }
}
