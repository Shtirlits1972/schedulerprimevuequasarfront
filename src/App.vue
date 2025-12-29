<script setup>
import { computed } from 'vue'
import { useRoute } from 'vue-router'
import FormsMenu from './components/FormsMenu.vue'

const route = useRoute()
const showFormsMenu = computed(() => route.meta.showFormsMenu === true)
</script>

<template>
  <div class="layout">
    <FormsMenu v-if="showFormsMenu" />

    <main class="layout__main">
    <RouterView />
    </main>
  </div>
</template>

<style scoped>
.layout {
  min-height: 100vh;
  background: linear-gradient(135deg, #f8fafc 0%, #eef2f7 100%);
  color: #0f172a;
  font-family: 'Inter', system-ui, -apple-system, 'Segoe UI', sans-serif;
}

.layout__main {
  padding: 2rem 1.5rem;
}
</style>
