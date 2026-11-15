import { isDevMode } from '@angular/core';
import { bootstrapApplication } from '@angular/platform-browser';
import { appConfig } from './app/app.config';
import { AppComponent } from './app/app.component';
import { assertThemeSet } from './app/core/theme';

if (isDevMode()) assertThemeSet();

bootstrapApplication(AppComponent, appConfig).catch((err) => console.error(err));
