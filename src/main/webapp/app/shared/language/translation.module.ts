import { NgModule, inject } from '@angular/core';
import { TranslateService, provideMissingTranslationHandler, provideTranslateService } from '@ngx-translate/core';
import { provideTranslateHttpLoader } from '@ngx-translate/http-loader';
import { missingTranslationHandler } from 'app/config/translation.config';
import { StateStorageService } from 'app/core/auth/state-storage.service';

@NgModule({
  providers: [
    provideTranslateService({
      // Load the static translation files without the HTTP interceptors: they inject services that depend on
      // TranslateService (AccountService, AlertService...), which would create a circular dependency.
      loader: provideTranslateHttpLoader({ prefix: 'i18n/', suffix: `.json?_=${I18N_HASH}`, useHttpBackend: true }),
      missingTranslationHandler: provideMissingTranslationHandler(missingTranslationHandler),
      fallbackLang: 'en',
    }),
  ],
})
export class TranslationModule {
  private readonly translateService = inject(TranslateService);
  private readonly stateStorageService = inject(StateStorageService);

  constructor() {
    // if user have changed language and navigates away from the application and back to the application then use previously chosen language
    const langKey = this.stateStorageService.getLocale() ?? 'en';
    this.translateService.use(langKey);
  }
}
