import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { provideAnimationsAsync } from '@angular/platform-browser/animations/async';

import { initializeApp, provideFirebaseApp } from '@angular/fire/app';
import { getFirestore, provideFirestore } from '@angular/fire/firestore';

const firebaseConfig = {
  apiKey: "AIzaSyCU5l3lINOY6iN5GkDEFMjUXiR7i2Gt4io",
  authDomain: "pos-angular-app.firebaseapp.com",
  projectId: "pos-angular-app",
  storageBucket: "pos-angular-app.firebasestorage.app",
  messagingSenderId: "502827087503",
  appId: "1:502827087503:web:d02f685b0f8166134722fa",
  measurementId: "G-SHEE0MZQC1"
};

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(routes),
    provideAnimationsAsync(),
    provideFirebaseApp(() => initializeApp(firebaseConfig)),
    provideFirestore(() => getFirestore())
  ]
};