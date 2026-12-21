package org.biodiful.web.rest;

import static org.assertj.core.api.Assertions.assertThat;
import static org.biodiful.domain.SurveyAsserts.*;
import static org.biodiful.web.rest.TestUtil.createUpdateProxyForBean;
import static org.hamcrest.Matchers.hasItem;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

import jakarta.persistence.EntityManager;
import java.util.Random;
import java.util.concurrent.atomic.AtomicLong;
import org.biodiful.IntegrationTest;
import org.biodiful.domain.Answer;
import org.biodiful.domain.ChallengerPool;
import org.biodiful.domain.Survey;
import org.biodiful.domain.enumeration.Language;
import org.biodiful.repository.AnswerRepository;
import org.biodiful.repository.SurveyRepository;
import org.biodiful.security.AuthoritiesConstants;
import org.biodiful.service.S3Service;
import org.biodiful.service.dto.SurveyDTO;
import org.biodiful.service.mapper.SurveyMapper;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.webmvc.test.autoconfigure.AutoConfigureMockMvc;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.transaction.annotation.Transactional;
import software.amazon.awssdk.services.s3.model.NoSuchKeyException;
import tools.jackson.databind.ObjectMapper;

/**
 * Integration tests for the {@link SurveyResource} REST controller.
 */
@IntegrationTest
@AutoConfigureMockMvc
@WithMockUser
class SurveyResourceIT {

    private static final String DEFAULT_SURVEY_NAME = "AAAAAAAAAA";
    private static final String UPDATED_SURVEY_NAME = "BBBBBBBBBB";

    private static final String DEFAULT_SURVEY_DESCRIPTION = "AAAAAAAAAA";
    private static final String UPDATED_SURVEY_DESCRIPTION = "BBBBBBBBBB";

    private static final String DEFAULT_CONTACTS_DESCRIPTION = "AAAAAAAAAA";
    private static final String UPDATED_CONTACTS_DESCRIPTION = "BBBBBBBBBB";

    private static final String DEFAULT_FRIENDLY_URL = "AAAAAAAAAA";
    private static final String UPDATED_FRIENDLY_URL = "BBBBBBBBBB";

    private static final String DEFAULT_PHOTO_URL = "AAAAAAAAAA";
    private static final String UPDATED_PHOTO_URL = "BBBBBBBBBB";

    private static final String DEFAULT_LOGOS_URL = "AAAAAAAAAA";
    private static final String UPDATED_LOGOS_URL = "BBBBBBBBBB";

    private static final String DEFAULT_FORM_URL = "AAAAAAAAAA";
    private static final String UPDATED_FORM_URL = "BBBBBBBBBB";

    private static final Boolean DEFAULT_OPEN = false;
    private static final Boolean UPDATED_OPEN = true;

    private static final Language DEFAULT_LANGUAGE = Language.FR;
    private static final Language UPDATED_LANGUAGE = Language.EN;

    private static final Boolean DEFAULT_UNIQUE_CHALLENGERS = false;
    private static final Boolean UPDATED_UNIQUE_CHALLENGERS = true;

    private static final Boolean DEFAULT_EXTERNAL = false;
    private static final Boolean UPDATED_EXTERNAL = true;

    private static final String ENTITY_API_URL = "/api/surveys";
    private static final String ENTITY_API_URL_ID = ENTITY_API_URL + "/{id}";

    private static Random random = new Random();
    private static AtomicLong longCount = new AtomicLong(random.nextInt() + 2 * Integer.MAX_VALUE);

    @Autowired
    private ObjectMapper om;

    @Autowired
    private SurveyRepository surveyRepository;

    @Autowired
    private AnswerRepository answerRepository;

    @Autowired
    private SurveyMapper surveyMapper;

    @Autowired
    private EntityManager em;

    @Autowired
    private MockMvc restSurveyMockMvc;

    @MockitoBean
    private S3Service s3Service;

    private Survey survey;

    private Survey insertedSurvey;

    /**
     * Create an entity for this test.
     *
     * This is a static method, as tests for other entities might also need it,
     * if they test an entity which requires the current entity.
     */
    public static Survey createEntity() {
        Survey survey = new Survey()
            .surveyName(DEFAULT_SURVEY_NAME)
            .surveyDescription(DEFAULT_SURVEY_DESCRIPTION)
            .contactsDescription(DEFAULT_CONTACTS_DESCRIPTION)
            .friendlyURL(DEFAULT_FRIENDLY_URL)
            .photoURL(DEFAULT_PHOTO_URL)
            .logosURL(DEFAULT_LOGOS_URL)
            .formURL(DEFAULT_FORM_URL)
            .open(DEFAULT_OPEN)
            .language(DEFAULT_LANGUAGE)
            .uniqueChallengers(DEFAULT_UNIQUE_CHALLENGERS)
            .external(DEFAULT_EXTERNAL);

        ChallengerPool pool1 = new ChallengerPool()
            .poolOrder(1)
            .challengersURL("https://api.flickr.com/pool1")
            .numberOfMatches(10)
            .matchesDescription("Test pool 1 description");
        survey.addChallengerPool(pool1);

        return survey;
    }

    /**
     * Create an updated entity for this test.
     *
     * This is a static method, as tests for other entities might also need it,
     * if they test an entity which requires the current entity.
     */
    public static Survey createUpdatedEntity() {
        Survey survey = new Survey()
            .surveyName(UPDATED_SURVEY_NAME)
            .surveyDescription(UPDATED_SURVEY_DESCRIPTION)
            .contactsDescription(UPDATED_CONTACTS_DESCRIPTION)
            .friendlyURL(UPDATED_FRIENDLY_URL)
            .photoURL(UPDATED_PHOTO_URL)
            .logosURL(UPDATED_LOGOS_URL)
            .formURL(UPDATED_FORM_URL)
            .open(UPDATED_OPEN)
            .language(UPDATED_LANGUAGE)
            .uniqueChallengers(UPDATED_UNIQUE_CHALLENGERS)
            .external(UPDATED_EXTERNAL);

        ChallengerPool pool1 = new ChallengerPool()
            .poolOrder(1)
            .challengersURL("https://api.flickr.com/pool1-updated")
            .numberOfMatches(20)
            .matchesDescription("Updated pool 1 description");
        survey.addChallengerPool(pool1);

        return survey;
    }

    @BeforeEach
    void initTest() {
        survey = createEntity();
    }

    @AfterEach
    void cleanup() {
        if (insertedSurvey != null) {
            surveyRepository.delete(insertedSurvey);
            insertedSurvey = null;
        }
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurvey() throws Exception {
        long databaseSizeBeforeCreate = getRepositoryCount();
        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);
        var returnedSurveyDTO = om.readValue(
            restSurveyMockMvc
                .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString(),
            SurveyDTO.class
        );

        // Validate the Survey in the database
        assertIncrementedRepositoryCount(databaseSizeBeforeCreate);
        var returnedSurvey = surveyMapper.toEntity(returnedSurveyDTO);
        assertSurveyUpdatableFieldsEquals(returnedSurvey, getPersistedSurvey(returnedSurvey));

        insertedSurvey = returnedSurvey;
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithExistingId() throws Exception {
        // Create the Survey with an existing ID
        survey.setId(1L);
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        long databaseSizeBeforeCreate = getRepositoryCount();

        // An entity with an existing ID cannot be created, so this API call must fail
        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeCreate);
    }

    @Test
    @Transactional
    void getSurveyResponsesCount() throws Exception {
        Answer entity = AnswerResourceIT.createEntity();
        entity.setSurvey(survey);

        surveyRepository.saveAndFlush(survey);
        answerRepository.saveAndFlush(entity);

        restSurveyMockMvc
            .perform(get("/api/surveys/{id}/judges-count", survey.getId()).contentType(MediaType.APPLICATION_JSON))
            .andExpect(status().isOk())
            .andExpect(content().string("1"));
    }

    @Test
    @Transactional
    void checkSurveyNameIsRequired() throws Exception {
        long databaseSizeBeforeTest = getRepositoryCount();
        // set the field null
        survey.setSurveyName(null);

        // Create the Survey, which fails.
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        assertSameRepositoryCount(databaseSizeBeforeTest);
    }

    @Test
    @Transactional
    void checkFormURLIsRequired() throws Exception {
        long databaseSizeBeforeTest = getRepositoryCount();
        // set the field null
        survey.setFormURL(null);

        // Create the Survey, which fails.
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        assertSameRepositoryCount(databaseSizeBeforeTest);
    }

    @Test
    @Transactional
    void checkOpenIsRequired() throws Exception {
        long databaseSizeBeforeTest = getRepositoryCount();
        // set the field null
        survey.setOpen(null);

        // Create the Survey, which fails.
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        assertSameRepositoryCount(databaseSizeBeforeTest);
    }

    @Test
    @Transactional
    void checkLanguageIsRequired() throws Exception {
        long databaseSizeBeforeTest = getRepositoryCount();
        // set the field null
        survey.setLanguage(null);

        // Create the Survey, which fails.
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        assertSameRepositoryCount(databaseSizeBeforeTest);
    }

    @Test
    @Transactional
    void checkUniqueChallengersIsRequired() throws Exception {
        long databaseSizeBeforeTest = getRepositoryCount();
        // set the field null
        survey.setUniqueChallengers(null);

        // Create the Survey, which fails.
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        assertSameRepositoryCount(databaseSizeBeforeTest);
    }

    @Test
    @Transactional
    void checkExternalIsRequired() throws Exception {
        long databaseSizeBeforeTest = getRepositoryCount();
        // set the field null
        survey.setExternal(null);

        // Create the Survey, which fails.
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        restSurveyMockMvc
            .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isBadRequest());

        assertSameRepositoryCount(databaseSizeBeforeTest);
    }

    @Test
    @Transactional
    void getAllSurveys() throws Exception {
        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);

        // Get all the surveyList
        restSurveyMockMvc
            .perform(get(ENTITY_API_URL + "?sort=id,desc"))
            .andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.APPLICATION_JSON_VALUE))
            .andExpect(jsonPath("$.[*].id").value(hasItem(survey.getId().intValue())))
            .andExpect(jsonPath("$.[*].surveyName").value(hasItem(DEFAULT_SURVEY_NAME)))
            .andExpect(jsonPath("$.[*].surveyDescription").value(hasItem(DEFAULT_SURVEY_DESCRIPTION)))
            .andExpect(jsonPath("$.[*].contactsDescription").value(hasItem(DEFAULT_CONTACTS_DESCRIPTION)))
            .andExpect(jsonPath("$.[*].friendlyURL").value(hasItem(DEFAULT_FRIENDLY_URL)))
            .andExpect(jsonPath("$.[*].photoURL").value(hasItem(DEFAULT_PHOTO_URL)))
            .andExpect(jsonPath("$.[*].logosURL").value(hasItem(DEFAULT_LOGOS_URL)))
            .andExpect(jsonPath("$.[*].formURL").value(hasItem(DEFAULT_FORM_URL)))
            .andExpect(jsonPath("$.[*].open").value(hasItem(DEFAULT_OPEN)))
            .andExpect(jsonPath("$.[*].language").value(hasItem(DEFAULT_LANGUAGE.toString())))
            .andExpect(jsonPath("$.[*].uniqueChallengers").value(hasItem(DEFAULT_UNIQUE_CHALLENGERS)))
            .andExpect(jsonPath("$.[*].external").value(hasItem(DEFAULT_EXTERNAL)));
    }

    @Test
    @Transactional
    void getSurvey() throws Exception {
        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);

        // Get the survey
        restSurveyMockMvc
            .perform(get(ENTITY_API_URL_ID, survey.getId()))
            .andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.APPLICATION_JSON_VALUE))
            .andExpect(jsonPath("$.id").value(survey.getId().intValue()))
            .andExpect(jsonPath("$.surveyName").value(DEFAULT_SURVEY_NAME))
            .andExpect(jsonPath("$.surveyDescription").value(DEFAULT_SURVEY_DESCRIPTION))
            .andExpect(jsonPath("$.contactsDescription").value(DEFAULT_CONTACTS_DESCRIPTION))
            .andExpect(jsonPath("$.friendlyURL").value(DEFAULT_FRIENDLY_URL))
            .andExpect(jsonPath("$.photoURL").value(DEFAULT_PHOTO_URL))
            .andExpect(jsonPath("$.logosURL").value(DEFAULT_LOGOS_URL))
            .andExpect(jsonPath("$.formURL").value(DEFAULT_FORM_URL))
            .andExpect(jsonPath("$.open").value(DEFAULT_OPEN))
            .andExpect(jsonPath("$.language").value(DEFAULT_LANGUAGE.toString()))
            .andExpect(jsonPath("$.uniqueChallengers").value(DEFAULT_UNIQUE_CHALLENGERS))
            .andExpect(jsonPath("$.external").value(DEFAULT_EXTERNAL))
            .andExpect(jsonPath("$.challengerPools.length()").value(1));
    }

    @Test
    @Transactional
    public void getSurveyByFriendlyUrl() throws Exception {
        // Initialize the database
        surveyRepository.saveAndFlush(survey);
        Survey surveyWithSameFriendlyUrl = createEntity();

        // Get the survey
        restSurveyMockMvc
            .perform(get("/api/surveys/friendly-url/{friendlyURL}", survey.getFriendlyURL()))
            .andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.APPLICATION_JSON_VALUE))
            .andExpect(jsonPath("$.id").value(survey.getId().intValue()))
            .andExpect(jsonPath("$.surveyName").value(DEFAULT_SURVEY_NAME.toString()))
            .andExpect(jsonPath("$.surveyDescription").value(DEFAULT_SURVEY_DESCRIPTION.toString()))
            .andExpect(jsonPath("$.contactsDescription").value(DEFAULT_CONTACTS_DESCRIPTION.toString()))
            .andExpect(jsonPath("$.friendlyURL").value(DEFAULT_FRIENDLY_URL.toString()))
            .andExpect(jsonPath("$.photoURL").value(DEFAULT_PHOTO_URL.toString()))
            .andExpect(jsonPath("$.logosURL").value(DEFAULT_LOGOS_URL.toString()))
            .andExpect(jsonPath("$.formURL").value(DEFAULT_FORM_URL.toString()))
            .andExpect(jsonPath("$.open").value(DEFAULT_OPEN.booleanValue()))
            .andExpect(jsonPath("$.challengerPools.length()").value(1));
    }

    @Test
    @Transactional
    void getNonExistingSurvey() throws Exception {
        // Get the survey
        restSurveyMockMvc.perform(get(ENTITY_API_URL_ID, Long.MAX_VALUE)).andExpect(status().isNotFound());
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void putExistingSurvey() throws Exception {
        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);

        long databaseSizeBeforeUpdate = getRepositoryCount();

        // Update the survey
        Survey updatedSurvey = surveyRepository.findById(survey.getId()).orElseThrow();
        // Disconnect from session so that the updates on updatedSurvey are not directly saved in db
        em.detach(updatedSurvey);
        updatedSurvey
            .surveyName(UPDATED_SURVEY_NAME)
            .surveyDescription(UPDATED_SURVEY_DESCRIPTION)
            .contactsDescription(UPDATED_CONTACTS_DESCRIPTION)
            .friendlyURL(UPDATED_FRIENDLY_URL)
            .photoURL(UPDATED_PHOTO_URL)
            .logosURL(UPDATED_LOGOS_URL)
            .formURL(UPDATED_FORM_URL)
            .open(UPDATED_OPEN)
            .language(UPDATED_LANGUAGE)
            .uniqueChallengers(UPDATED_UNIQUE_CHALLENGERS)
            .external(UPDATED_EXTERNAL);
        SurveyDTO surveyDTO = surveyMapper.toDto(updatedSurvey);

        restSurveyMockMvc
            .perform(
                put(ENTITY_API_URL_ID, surveyDTO.getId()).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isOk());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
        assertPersistedSurveyToMatchAllProperties(updatedSurvey);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void putNonExistingSurvey() throws Exception {
        long databaseSizeBeforeUpdate = getRepositoryCount();
        survey.setId(longCount.incrementAndGet());

        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        // If the entity doesn't have an ID, it will throw BadRequestAlertException
        restSurveyMockMvc
            .perform(
                put(ENTITY_API_URL_ID, surveyDTO.getId()).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isBadRequest());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void putWithIdMismatchSurvey() throws Exception {
        long databaseSizeBeforeUpdate = getRepositoryCount();
        survey.setId(longCount.incrementAndGet());

        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        // If url ID doesn't match entity ID, it will throw BadRequestAlertException
        restSurveyMockMvc
            .perform(
                put(ENTITY_API_URL_ID, longCount.incrementAndGet())
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isBadRequest());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
    }

    @Test
    @Transactional
    void putWithMissingIdPathParamSurvey() throws Exception {
        long databaseSizeBeforeUpdate = getRepositoryCount();
        survey.setId(longCount.incrementAndGet());

        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        // If url ID doesn't match entity ID, it will throw BadRequestAlertException
        restSurveyMockMvc
            .perform(put(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isMethodNotAllowed());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void partialUpdateSurveyWithPatch() throws Exception {
        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);

        long databaseSizeBeforeUpdate = getRepositoryCount();

        // Update the survey using partial update
        Survey partialUpdatedSurvey = new Survey();
        partialUpdatedSurvey.setId(survey.getId());

        partialUpdatedSurvey
            .surveyDescription(UPDATED_SURVEY_DESCRIPTION)
            .contactsDescription(UPDATED_CONTACTS_DESCRIPTION)
            .photoURL(UPDATED_PHOTO_URL)
            .open(UPDATED_OPEN)
            .language(UPDATED_LANGUAGE)
            .external(UPDATED_EXTERNAL);

        restSurveyMockMvc
            .perform(
                patch(ENTITY_API_URL_ID, partialUpdatedSurvey.getId())
                    .contentType("application/merge-patch+json")
                    .content(om.writeValueAsBytes(partialUpdatedSurvey))
            )
            .andExpect(status().isOk());

        // Validate the Survey in the database

        assertSameRepositoryCount(databaseSizeBeforeUpdate);
        assertSurveyUpdatableFieldsEquals(createUpdateProxyForBean(partialUpdatedSurvey, survey), getPersistedSurvey(survey));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void fullUpdateSurveyWithPatch() throws Exception {
        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);

        long databaseSizeBeforeUpdate = getRepositoryCount();

        // Update the survey using partial update
        Survey partialUpdatedSurvey = new Survey();
        partialUpdatedSurvey.setId(survey.getId());

        partialUpdatedSurvey
            .surveyName(UPDATED_SURVEY_NAME)
            .surveyDescription(UPDATED_SURVEY_DESCRIPTION)
            .contactsDescription(UPDATED_CONTACTS_DESCRIPTION)
            .friendlyURL(UPDATED_FRIENDLY_URL)
            .photoURL(UPDATED_PHOTO_URL)
            .logosURL(UPDATED_LOGOS_URL)
            .formURL(UPDATED_FORM_URL)
            .open(UPDATED_OPEN)
            .language(UPDATED_LANGUAGE)
            .uniqueChallengers(UPDATED_UNIQUE_CHALLENGERS)
            .external(UPDATED_EXTERNAL);

        restSurveyMockMvc
            .perform(
                patch(ENTITY_API_URL_ID, partialUpdatedSurvey.getId())
                    .contentType("application/merge-patch+json")
                    .content(om.writeValueAsBytes(partialUpdatedSurvey))
            )
            .andExpect(status().isOk());

        // Validate the Survey in the database

        assertSameRepositoryCount(databaseSizeBeforeUpdate);
        assertSurveyUpdatableFieldsEquals(partialUpdatedSurvey, getPersistedSurvey(partialUpdatedSurvey));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void patchNonExistingSurvey() throws Exception {
        long databaseSizeBeforeUpdate = getRepositoryCount();
        survey.setId(longCount.incrementAndGet());

        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        // If the entity doesn't have an ID, it will throw BadRequestAlertException
        restSurveyMockMvc
            .perform(
                patch(ENTITY_API_URL_ID, surveyDTO.getId())
                    .contentType("application/merge-patch+json")
                    .content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isBadRequest());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void patchWithIdMismatchSurvey() throws Exception {
        long databaseSizeBeforeUpdate = getRepositoryCount();
        survey.setId(longCount.incrementAndGet());

        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        // If url ID doesn't match entity ID, it will throw BadRequestAlertException
        restSurveyMockMvc
            .perform(
                patch(ENTITY_API_URL_ID, longCount.incrementAndGet())
                    .contentType("application/merge-patch+json")
                    .content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isBadRequest());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void patchWithMissingIdPathParamSurvey() throws Exception {
        long databaseSizeBeforeUpdate = getRepositoryCount();
        survey.setId(longCount.incrementAndGet());

        // Create the Survey
        SurveyDTO surveyDTO = surveyMapper.toDto(survey);

        // If url ID doesn't match entity ID, it will throw BadRequestAlertException
        restSurveyMockMvc
            .perform(patch(ENTITY_API_URL).contentType("application/merge-patch+json").content(om.writeValueAsBytes(surveyDTO)))
            .andExpect(status().isMethodNotAllowed());

        // Validate the Survey in the database
        assertSameRepositoryCount(databaseSizeBeforeUpdate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void deleteSurvey() throws Exception {
        Answer answer = AnswerResourceIT.createEntity();
        answer.setSurvey(survey);

        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);
        answerRepository.saveAndFlush(answer);

        long databaseSizeBeforeDelete = getRepositoryCount();
        long answersCount = answerRepository.count();

        // Delete the survey
        restSurveyMockMvc
            .perform(delete(ENTITY_API_URL_ID, survey.getId()).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isNoContent());

        // Validate the database contains one less item
        assertDecrementedRepositoryCount(databaseSizeBeforeDelete);
        // Validate the answer has been deleted
        assertDecrementedAnswerRepositoryCount(answersCount);
    }

    protected long getRepositoryCount() {
        return surveyRepository.count();
    }

    protected void assertIncrementedRepositoryCount(long countBefore) {
        assertThat(countBefore + 1).isEqualTo(getRepositoryCount());
    }

    protected void assertDecrementedRepositoryCount(long countBefore) {
        assertThat(countBefore - 1).isEqualTo(getRepositoryCount());
    }

    protected void assertDecrementedAnswerRepositoryCount(long countBefore) {
        assertThat(countBefore - 1).isEqualTo(answerRepository.count());
    }

    protected void assertSameRepositoryCount(long countBefore) {
        assertThat(countBefore).isEqualTo(getRepositoryCount());
    }

    protected Survey getPersistedSurvey(Survey survey) {
        return surveyRepository.findById(survey.getId()).orElseThrow();
    }

    protected void assertPersistedSurveyToMatchAllProperties(Survey expectedSurvey) {
        assertSurveyAllPropertiesEquals(expectedSurvey, getPersistedSurvey(expectedSurvey));
    }

    protected void assertPersistedSurveyToMatchUpdatableProperties(Survey expectedSurvey) {
        assertSurveyAllUpdatablePropertiesEquals(expectedSurvey, getPersistedSurvey(expectedSurvey));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithMultiplePools() throws Exception {
        // Create a survey with 3 pools
        Survey surveyWithPools = new Survey()
            .surveyName("Multi Pool Survey")
            .surveyDescription("Survey with multiple pools")
            .contactsDescription("Contact info")
            .friendlyURL("multi-pool-survey")
            .photoURL("https://example.com/photo.jpg")
            .logosURL("https://example.com/logo.jpg")
            .formURL("https://example.com/form")
            .open(true)
            .language(Language.EN)
            .uniqueChallengers(true)
            .external(false);

        ChallengerPool pool1 = new ChallengerPool()
            .poolOrder(1)
            .challengersURL("https://api.flickr.com/pool1")
            .numberOfMatches(10)
            .matchesDescription("First pool");
        surveyWithPools.addChallengerPool(pool1);

        ChallengerPool pool2 = new ChallengerPool()
            .poolOrder(2)
            .challengersURL("https://api.flickr.com/pool2")
            .numberOfMatches(15)
            .matchesDescription("Second pool");
        surveyWithPools.addChallengerPool(pool2);

        ChallengerPool pool3 = new ChallengerPool()
            .poolOrder(3)
            .challengersURL("https://api.flickr.com/pool3")
            .numberOfMatches(20)
            .matchesDescription("Third pool");
        surveyWithPools.addChallengerPool(pool3);

        long databaseSizeBeforeCreate = getRepositoryCount();

        // Create the Survey with multiple pools
        SurveyDTO surveyDTO = surveyMapper.toDto(surveyWithPools);
        var returnedSurveyDTO = om.readValue(
            restSurveyMockMvc
                .perform(post(ENTITY_API_URL).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.challengerPools.length()").value(3))
                .andReturn()
                .getResponse()
                .getContentAsString(),
            SurveyDTO.class
        );

        // Validate the Survey in the database
        assertIncrementedRepositoryCount(databaseSizeBeforeCreate);
        var returnedSurvey = surveyMapper.toEntity(returnedSurveyDTO);
        assertThat(returnedSurvey.getChallengerPools()).hasSize(3);

        insertedSurvey = returnedSurvey;
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void updateSurveyPools() throws Exception {
        // Initialize the database with a survey with one pool
        insertedSurvey = surveyRepository.saveAndFlush(survey);
        assertThat(getPersistedSurvey(survey).getChallengerPools()).hasSize(1);

        // Update the survey to add another pool
        Survey updatedSurvey = surveyRepository.findById(survey.getId()).orElseThrow();
        em.detach(updatedSurvey);

        ChallengerPool newPool = new ChallengerPool()
            .poolOrder(2)
            .challengersURL("https://api.flickr.com/pool2")
            .numberOfMatches(15)
            .matchesDescription("New pool");
        updatedSurvey.addChallengerPool(newPool);

        SurveyDTO surveyDTO = surveyMapper.toDto(updatedSurvey);

        restSurveyMockMvc
            .perform(
                put(ENTITY_API_URL_ID, surveyDTO.getId()).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.challengerPools.length()").value(2));

        // Validate the Survey has 2 pools now
        Survey persistedSurvey = getPersistedSurvey(updatedSurvey);
        assertThat(persistedSurvey.getChallengerPools()).hasSize(2);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void deleteSurveyCascadesDeletePools() throws Exception {
        // Create a survey with multiple pools
        ChallengerPool pool2 = new ChallengerPool()
            .poolOrder(2)
            .challengersURL("https://api.flickr.com/pool2")
            .numberOfMatches(15)
            .matchesDescription("Second pool");
        survey.addChallengerPool(pool2);

        // Initialize the database
        insertedSurvey = surveyRepository.saveAndFlush(survey);
        assertThat(getPersistedSurvey(survey).getChallengerPools()).hasSize(2);

        long databaseSizeBeforeDelete = getRepositoryCount();

        // Delete the survey
        restSurveyMockMvc
            .perform(delete(ENTITY_API_URL_ID, survey.getId()).accept(MediaType.APPLICATION_JSON))
            .andExpect(status().isNoContent());

        // Validate the survey and its pools have been deleted
        assertDecrementedRepositoryCount(databaseSizeBeforeDelete);

        // Verify the survey no longer exists
        assertThat(surveyRepository.findById(survey.getId())).isEmpty();
    }

    private static final String WEIGHTS_URL = "https://test-bucket.s3.fr-par.scw.cloud/survey-1/pool-1/weights.json";

    private SurveyDTO surveyWithWeightsURL(String weightsURL) {
        survey.getChallengerPools().forEach(pool -> pool.setWeightsURL(weightsURL));
        return surveyMapper.toDto(survey);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithValidWeightsFile() throws Exception {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 0.2, \"image002\": 0 }");
        long databaseSizeBeforeCreate = getRepositoryCount();

        var returnedSurveyDTO = om.readValue(
            restSurveyMockMvc
                .perform(
                    post(ENTITY_API_URL)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsBytes(surveyWithWeightsURL(" " + WEIGHTS_URL + " ")))
                )
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.challengerPools[0].weightsURL").value(WEIGHTS_URL))
                .andReturn()
                .getResponse()
                .getContentAsString(),
            SurveyDTO.class
        );

        assertIncrementedRepositoryCount(databaseSizeBeforeCreate);
        Survey persistedSurvey = getPersistedSurvey(surveyMapper.toEntity(returnedSurveyDTO));
        assertThat(persistedSurvey.getChallengerPools()).singleElement().extracting("weightsURL").isEqualTo(WEIGHTS_URL);
        insertedSurvey = persistedSurvey;
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithBlankWeightsURLStoresNoWeightsFile() throws Exception {
        var returnedSurveyDTO = om.readValue(
            restSurveyMockMvc
                .perform(
                    post(ENTITY_API_URL)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsBytes(surveyWithWeightsURL("  ")))
                )
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString(),
            SurveyDTO.class
        );

        verify(s3Service, never()).readTextFile(anyString(), anyInt());
        Survey persistedSurvey = getPersistedSurvey(surveyMapper.toEntity(returnedSurveyDTO));
        assertThat(persistedSurvey.getChallengerPools()).singleElement().extracting("weightsURL").isNull();
        insertedSurvey = persistedSurvey;
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithMissingWeightsFileIsAccepted() throws Exception {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(NoSuchKeyException.builder().statusCode(404).build());

        var returnedSurveyDTO = om.readValue(
            restSurveyMockMvc
                .perform(
                    post(ENTITY_API_URL)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsBytes(surveyWithWeightsURL(WEIGHTS_URL)))
                )
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.challengerPools[0].weightsURL").value(WEIGHTS_URL))
                .andReturn()
                .getResponse()
                .getContentAsString(),
            SurveyDTO.class
        );

        insertedSurvey = getPersistedSurvey(surveyMapper.toEntity(returnedSurveyDTO));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithInvalidWeightsFileIsRejected() throws Exception {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 0.2, \"image002\": \"high\" }");
        long databaseSizeBeforeCreate = getRepositoryCount();

        restSurveyMockMvc
            .perform(
                post(ENTITY_API_URL)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsBytes(surveyWithWeightsURL(WEIGHTS_URL)))
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("error.weightsfile.notanumber"))
            .andExpect(jsonPath("$.params.param0").value("1"))
            .andExpect(jsonPath("$.params.param1").value(WEIGHTS_URL))
            .andExpect(jsonPath("$.params.param2").value("image002"));

        assertSameRepositoryCount(databaseSizeBeforeCreate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithWeightsFileWithMissingCommaIsRejectedWithTheErrorLocation() throws Exception {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{\n  \"image001\": 1\n  \"image002\": 0\n}\n");

        restSurveyMockMvc
            .perform(
                post(ENTITY_API_URL)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsBytes(surveyWithWeightsURL(WEIGHTS_URL)))
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("error.weightsfile.notjson"))
            .andExpect(jsonPath("$.params.param0").value("1"))
            .andExpect(jsonPath("$.params.param1").value(WEIGHTS_URL))
            .andExpect(jsonPath("$.params.param3").value("3"))
            .andExpect(jsonPath("$.params.param4").value("3"));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithWeightsFileWithCommaAfterTheLastMediaIsAccepted() throws Exception {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{\n  \"image001\": 1,\n  \"image002\": 0,\n}\n");

        var returnedSurveyDTO = om.readValue(
            restSurveyMockMvc
                .perform(
                    post(ENTITY_API_URL)
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(om.writeValueAsBytes(surveyWithWeightsURL(WEIGHTS_URL)))
                )
                .andExpect(status().isCreated())
                .andReturn()
                .getResponse()
                .getContentAsString(),
            SurveyDTO.class
        );

        insertedSurvey = getPersistedSurvey(surveyMapper.toEntity(returnedSurveyDTO));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithWeightsFileWhichIsNotAnObjectIsRejected() throws Exception {
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("[\"image001\"]");

        restSurveyMockMvc
            .perform(
                post(ENTITY_API_URL)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsBytes(surveyWithWeightsURL(WEIGHTS_URL)))
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("error.weightsfile.notanobject"))
            .andExpect(jsonPath("$.params.param2").value(""));
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void createSurveyWithInvalidWeightsURLIsRejected() throws Exception {
        when(s3Service.readTextFile(eq("not-a-url"), anyInt())).thenThrow(new IllegalArgumentException("Invalid S3 URL"));
        long databaseSizeBeforeCreate = getRepositoryCount();

        restSurveyMockMvc
            .perform(
                post(ENTITY_API_URL)
                    .contentType(MediaType.APPLICATION_JSON)
                    .content(om.writeValueAsBytes(surveyWithWeightsURL("not-a-url")))
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("error.weightsfile.invalidurl"))
            .andExpect(jsonPath("$.params.param1").value("not-a-url"));

        assertSameRepositoryCount(databaseSizeBeforeCreate);
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void updateSurveyWithInvalidWeightsFileIsRejected() throws Exception {
        insertedSurvey = surveyRepository.saveAndFlush(survey);
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 1, \"image001\": 0 }");

        Survey updatedSurvey = surveyRepository.findById(survey.getId()).orElseThrow();
        em.detach(updatedSurvey);
        updatedSurvey.getChallengerPools().forEach(pool -> pool.setWeightsURL(WEIGHTS_URL));
        SurveyDTO surveyDTO = surveyMapper.toDto(updatedSurvey);

        restSurveyMockMvc
            .perform(
                put(ENTITY_API_URL_ID, surveyDTO.getId()).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isBadRequest())
            .andExpect(jsonPath("$.message").value("error.weightsfile.duplicatemediaid"))
            .andExpect(jsonPath("$.params.param2").value("image001"));

        assertThat(getPersistedSurvey(survey).getChallengerPools()).singleElement().extracting("weightsURL").isNull();
    }

    @Test
    @Transactional
    @WithMockUser(authorities = AuthoritiesConstants.ADMIN)
    void updateSurveyWithValidWeightsFile() throws Exception {
        insertedSurvey = surveyRepository.saveAndFlush(survey);
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 1 }");

        Survey updatedSurvey = surveyRepository.findById(survey.getId()).orElseThrow();
        em.detach(updatedSurvey);
        updatedSurvey.getChallengerPools().forEach(pool -> pool.setWeightsURL(WEIGHTS_URL));
        SurveyDTO surveyDTO = surveyMapper.toDto(updatedSurvey);

        restSurveyMockMvc
            .perform(
                put(ENTITY_API_URL_ID, surveyDTO.getId()).contentType(MediaType.APPLICATION_JSON).content(om.writeValueAsBytes(surveyDTO))
            )
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.challengerPools[0].weightsURL").value(WEIGHTS_URL));

        assertThat(getPersistedSurvey(survey).getChallengerPools()).singleElement().extracting("weightsURL").isEqualTo(WEIGHTS_URL);
    }

    private static final String POOL_WEIGHTS_API_URL = ENTITY_API_URL + "/{surveyId}/pools/{poolId}/weights";

    private Long insertSurveyWithWeightsURL(String weightsURL) {
        survey.getChallengerPools().forEach(pool -> pool.setWeightsURL(weightsURL));
        insertedSurvey = surveyRepository.saveAndFlush(survey);
        return survey.getChallengerPools().iterator().next().getId();
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeights() throws Exception {
        Long poolId = insertSurveyWithWeightsURL(WEIGHTS_URL);
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 0.2, \"image002\": 0, \"image003\": 3, }");

        restSurveyMockMvc
            .perform(get(POOL_WEIGHTS_API_URL, survey.getId(), poolId))
            .andExpect(status().isOk())
            .andExpect(content().contentType(MediaType.APPLICATION_JSON_VALUE))
            .andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(jsonPath("$.length()").value(3))
            .andExpect(jsonPath("$.image001").value(0.2))
            .andExpect(jsonPath("$.image002").value(0.0))
            .andExpect(jsonPath("$.image003").value(1.0));
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeightsReadsTheFileAtEachRequest() throws Exception {
        Long poolId = insertSurveyWithWeightsURL(WEIGHTS_URL);
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("{ \"image001\": 1 }", "{ \"image001\": 0 }");

        restSurveyMockMvc.perform(get(POOL_WEIGHTS_API_URL, survey.getId(), poolId)).andExpect(jsonPath("$.image001").value(1.0));
        restSurveyMockMvc.perform(get(POOL_WEIGHTS_API_URL, survey.getId(), poolId)).andExpect(jsonPath("$.image001").value(0.0));
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeightsWithoutWeightsFile() throws Exception {
        Long poolId = insertSurveyWithWeightsURL(null);

        restSurveyMockMvc
            .perform(get(POOL_WEIGHTS_API_URL, survey.getId(), poolId))
            .andExpect(status().isOk())
            .andExpect(header().string("Cache-Control", "no-store"))
            .andExpect(content().json("{}"));

        verify(s3Service, never()).readTextFile(anyString(), anyInt());
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeightsWithInvalidWeightsFile() throws Exception {
        Long poolId = insertSurveyWithWeightsURL(WEIGHTS_URL);
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenReturn("[\"image001\"]");

        restSurveyMockMvc
            .perform(get(POOL_WEIGHTS_API_URL, survey.getId(), poolId))
            .andExpect(status().isOk())
            .andExpect(content().json("{}"));
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeightsWithUnreadableWeightsFile() throws Exception {
        Long poolId = insertSurveyWithWeightsURL(WEIGHTS_URL);
        when(s3Service.readTextFile(eq(WEIGHTS_URL), anyInt())).thenThrow(NoSuchKeyException.builder().statusCode(404).build());

        restSurveyMockMvc
            .perform(get(POOL_WEIGHTS_API_URL, survey.getId(), poolId))
            .andExpect(status().isOk())
            .andExpect(content().json("{}"));
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeightsOfAPoolOfAnotherSurvey() throws Exception {
        Long poolId = insertSurveyWithWeightsURL(WEIGHTS_URL);

        restSurveyMockMvc.perform(get(POOL_WEIGHTS_API_URL, survey.getId() + 1, poolId)).andExpect(status().isNotFound());

        verify(s3Service, never()).readTextFile(anyString(), anyInt());
    }

    @Test
    @Transactional
    @WithUnauthenticatedMockUser
    void getPoolWeightsOfAnUnknownPool() throws Exception {
        insertSurveyWithWeightsURL(WEIGHTS_URL);

        restSurveyMockMvc.perform(get(POOL_WEIGHTS_API_URL, survey.getId(), Long.MAX_VALUE)).andExpect(status().isNotFound());
    }
}
