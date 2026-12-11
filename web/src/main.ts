import { createApp } from "vue";
import { createPinia } from "pinia";
import App from "./App.vue";

import "./style.css";

import router from "./aplicacao/rotas";
import { usarAutenticacaoStore } from "./aplicacao/armazenamentos/autenticacaoStore";

import PrimeVue from "primevue/config";
import Aura from "@primeuix/themes/aura";
import "primeicons/primeicons.css";

import ToastService from "primevue/toastservice";
import ConfirmationService from "primevue/confirmationservice";
import Tooltip from "primevue/tooltip";

import { LOCALE_PT_BR } from "./aplicacao/localePrimeVue";

const app = createApp(App);

const pinia = createPinia();
app.use(pinia);

usarAutenticacaoStore(pinia).carregarDoStorage();

app.use(router);

app.use(PrimeVue, {
  theme: {
    preset: Aura,
    options: {
      cssLayer: false,
      darkModeSelector: ".force-dark-never",
    },
  },
  pt: {
    global: {
      css: `
        :root {
          --p-primary-50:  #EDF5F0;
          --p-primary-100: #D4E8DB;
          --p-primary-200: #A3CFAE;
          --p-primary-300: #6DB37E;
          --p-primary-400: #3D8A55;
          --p-primary-500: #234F32;
          --p-primary-600: #1E4429;
          --p-primary-700: #1A3B25;
          --p-primary-800: #152E1D;
          --p-primary-900: #0F2115;
          --p-primary-color: #234F32;
          --p-primary-contrast-color: #FFFFFF;
          --p-text-color: #4D4D4D;
          --p-text-muted-color: #7A7A7A;
          --p-surface-border: #E2E2E2;
        }
      `,
    },
  },
  locale: LOCALE_PT_BR,
});

app.use(ToastService);
app.use(ConfirmationService);
app.directive("tooltip", Tooltip);

app.mount("#app");
