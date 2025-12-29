import 'quasar/src/css/index.sass'
import '@quasar/extras/material-icons/material-icons.css'
import '@quasar/quasar-ui-qcalendar/index.css'

import './assets/main.css'

import { createApp } from 'vue'
import App from './App.vue'
import router from './router'
import { Quasar } from 'quasar'
import quasarLang from 'quasar/lang/ru'
import quasarIconSet from 'quasar/icon-set/material-icons'
import QCalendar from '@quasar/quasar-ui-qcalendar'
import PrimeVue from 'primevue/config'
import Aura from '@primevue/themes/aura'
import ConfirmationService from 'primevue/confirmationservice'
import 'primeicons/primeicons.css'

const app = createApp(App)

app.use(router)
app.use(Quasar, {
  lang: quasarLang,
  iconSet: quasarIconSet,
})
app.use(QCalendar)
app.use(PrimeVue, {
  theme: {
    preset: Aura,
  },
})
app.use(ConfirmationService)

app.mount('#app')
