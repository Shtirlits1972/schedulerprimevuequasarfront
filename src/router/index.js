import { createRouter, createWebHistory } from 'vue-router'
import { useAuth } from '../stores/auth'

import LocationForm from '../views/LocationForm.vue'
import LoginForm from '../views/LoginForm.vue'
import RegisterForm from '../views/RegisterForm.vue'
import SchedulerForm from '../views/SchedulerForm.vue'
import UsersForm from '../views/UsersForm.vue'

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    { path: '/', redirect: { name: 'scheduler' } },
    { path: '/login', name: 'login', component: LoginForm },
    { path: '/register', name: 'register', component: RegisterForm },
    { path: '/scheduler', name: 'scheduler', component: SchedulerForm, meta: { showFormsMenu: true } },
    { path: '/locations', name: 'locations', component: LocationForm, meta: { showFormsMenu: true } },
    { path: '/users', name: 'users', component: UsersForm, meta: { showFormsMenu: true } },
    { path: '/:pathMatch(.*)*', redirect: { name: 'scheduler' } },
  ],
})

router.beforeEach(async (to) => {
  const auth = useAuth()
  if (!auth.initialized.value) {
    await auth.initialize()
  }
  auth.dropExpiredToken()

  const isAuth = auth.isAuthenticated.value
  if (!isAuth && to.name !== 'login' && to.name !== 'register') {
    return { name: 'login' }
  }

  if (isAuth && (to.name === 'login' || to.name === 'register')) {
    return { name: 'scheduler' }
  }

  return true
})

export default router
