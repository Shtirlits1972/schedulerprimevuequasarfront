<script setup>
import { computed, onMounted, ref } from 'vue'
import { FilterMatchMode, FilterOperator } from '@primevue/core/api'
import PrimeButton from 'primevue/button'
import PrimeColumn from 'primevue/column'
import PrimeConfirmDialog from 'primevue/confirmdialog'
import PrimeDataTable from 'primevue/datatable'
import PrimeDialog from 'primevue/dialog'
import PrimeOverlayPanel from 'primevue/overlaypanel'
import PrimeInputNumber from 'primevue/inputnumber'
import PrimeInputText from 'primevue/inputtext'
import PrimeColorPicker from 'primevue/colorpicker'
import { useConfirm } from 'primevue/useconfirm'

import { getApiBaseUrl } from '../config/api'
import { NUMBER_FILTER_MATCH_MODES, TEXT_FILTER_MATCH_MODES } from '../scripts/filter'
import { useAuth } from '../stores/auth'

const confirm = useConfirm()
const auth = useAuth()
const token = computed(() => auth.token.value ?? '')

const API_BASE = (getApiBaseUrl() ?? '').replace(/\/$/, '')
function buildApiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return API_BASE ? `${API_BASE}${normalized}` : normalized
}

const LOCATION_API_URL = buildApiUrl('/api/Location')

const locations = ref([])
const selectedLocation = ref(null)
const loading = ref(false)
const deletingLocationId = ref(null)
const inlineUpdatingLocationId = ref(null)
const errorMessage = ref('')

const sortField = ref(null)
const sortOrder = ref(null)

const createDialogVisible = ref(false)
const newLocationName = ref('')
const newLocationColor = ref('#0F00EA')
const savingLocation = ref(false)
const createDialogError = ref('')
const createColorPanel = ref(null)

const editDialogVisible = ref(false)
const editingLocationId = ref(null)
const editLocationName = ref('')
const editLocationColor = ref('#0F00EA')
const updatingLocation = ref(false)
const editDialogError = ref('')
const editColorPanel = ref(null)

const NUMBER_FILTER_OPTIONS = NUMBER_FILTER_MATCH_MODES.map((option) => ({
  label: option.label,
  value: option.value,
}))

const TEXT_FILTER_OPTIONS = TEXT_FILTER_MATCH_MODES.map((option) => ({
  label: option.label,
  value: option.value,
}))

const filters = ref(createFilters())

function createFilters() {
  return {
    id: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.EQUALS }],
    },
    nameLocation: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.STARTS_WITH }],
    },
  }
}

const isBusy = computed(
  () =>
    loading.value ||
    deletingLocationId.value !== null ||
    inlineUpdatingLocationId.value !== null ||
    savingLocation.value ||
    updatingLocation.value,
)
const canEditSelected = computed(() => selectedLocation.value !== null && !isBusy.value)

function isLocation(value) {
  if (!value || typeof value !== 'object') {
    return false
  }
  const record = value
  return (
    typeof record.id === 'number' &&
    typeof record.nameLocation === 'string' &&
    typeof record.color === 'string'
  )
}

function buildRequestInit() {
  const headers = new Headers({
    Accept: 'application/json, text/plain, */*',
  })

  if (token.value) {
    headers.set('Authorization', `Bearer ${token.value}`)
  }

  return {
    method: 'GET',
    credentials: 'include',
    headers,
  }
}

function openCreateDialog() {
  createDialogError.value = ''
  newLocationName.value = ''
  newLocationColor.value = '#0F00EA'
  createDialogVisible.value = true
}

function cancelCreateDialog() {
  createDialogVisible.value = false
  createDialogError.value = ''
  newLocationName.value = ''
  newLocationColor.value = '#0F00EA'
}

function openEditDialog() {
  if (!selectedLocation.value) {
    return
  }

  editDialogError.value = ''
  editingLocationId.value = selectedLocation.value.id
  editLocationName.value = selectedLocation.value.nameLocation
  editLocationColor.value = selectedLocation.value.color
  editDialogVisible.value = true
}

function cancelEditDialog() {
  editDialogVisible.value = false
  editDialogError.value = ''
  editingLocationId.value = null
  editLocationName.value = ''
  editLocationColor.value = '#0F00EA'
}

function editSelectedLocation() {
  openEditDialog()
}

function normalizeHexColor(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) {
    return '#000000'
  }
  return raw.startsWith('#') ? raw : `#${raw}`
}

function getColorPickerValue(color) {
  return normalizeHexColor(color).replace('#', '')
}

function setColorFromPicker(value, setter) {
  const normalized = typeof value === 'string' ? value.trim() : ''
  setter(normalized ? `#${normalized.toUpperCase()}` : '#000000')
}

const createColorPickerValue = computed({
  get: () => getColorPickerValue(newLocationColor.value),
  set: (value) => setColorFromPicker(value, (next) => (newLocationColor.value = next)),
})

const editColorPickerValue = computed({
  get: () => getColorPickerValue(editLocationColor.value),
  set: (value) => setColorFromPicker(value, (next) => (editLocationColor.value = next)),
})

function getContrastingTextColor(color) {
  const normalized = normalizeHexColor(color).replace('#', '')
  if (normalized.length !== 6) {
    return '#0f172a'
  }

  const r = Number.parseInt(normalized.slice(0, 2), 16)
  const g = Number.parseInt(normalized.slice(2, 4), 16)
  const b = Number.parseInt(normalized.slice(4, 6), 16)
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return '#0f172a'
  }

  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 140 ? '#0f172a' : '#ffffff'
}

const createColorButtonStyle = computed(() => ({
  backgroundColor: normalizeHexColor(newLocationColor.value),
  borderColor: 'rgba(15, 23, 42, 0.25)',
  color: getContrastingTextColor(newLocationColor.value),
}))

const editColorButtonStyle = computed(() => ({
  backgroundColor: normalizeHexColor(editLocationColor.value),
  borderColor: 'rgba(15, 23, 42, 0.25)',
  color: getContrastingTextColor(editLocationColor.value),
}))

function toggleCreateColorPicker(event) {
  createColorPanel.value?.toggle(event)
}

function toggleEditColorPicker(event) {
  editColorPanel.value?.toggle(event)
}

function requestDeleteSelectedLocation() {
  if (!selectedLocation.value) {
    return
  }

  const target = { ...selectedLocation.value }

  confirm.require({
    header: 'Удаление',
    message: `Хотите удалить "${target.nameLocation}"?`,
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Да',
    rejectLabel: 'Нет',
    acceptClass: 'p-button-danger',
    accept: () => deleteLocation(target),
  })
}

async function deleteLocation(location) {
  deletingLocationId.value = location.id
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(
      `${LOCATION_API_URL}/${encodeURIComponent(String(location.id))}`,
      buildDeleteRequestInit(),
    )

    if (!response.ok) {
      const details = (await response.text())?.trim()
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    locations.value = locations.value.filter((item) => item.id !== location.id)

    if (selectedLocation.value?.id === location.id) {
      selectedLocation.value = null
    }
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Не удалось удалить location'
  } finally {
    deletingLocationId.value = null
  }
}

function buildDeleteRequestInit() {
  const headers = new Headers({
    Accept: '*/*',
  })

  if (token.value) {
    headers.set('Authorization', `Bearer ${token.value}`)
  }

  return {
    method: 'DELETE',
    credentials: 'include',
    headers,
  }
}

function buildJsonRequestInit(method, body) {
  const headers = new Headers({
    Accept: 'application/json, text/plain, */*',
    'Content-Type': 'application/json',
  })

  if (token.value) {
    headers.set('Authorization', `Bearer ${token.value}`)
  }

  return {
    method,
    credentials: 'include',
    headers,
    body: JSON.stringify(body),
  }
}

async function parseResponsePayload(response) {
  const contentType = response.headers.get('Content-Type') ?? ''
  if (contentType.includes('application/json')) {
    return await response.json()
  }

  const text = (await response.text())?.trim()
  if (!text) {
    return null
  }

  try {
    return JSON.parse(text)
  } catch {
    return text
  }
}

async function saveNewLocation() {
  const trimmedName = newLocationName.value.trim()
  if (!trimmedName) {
    createDialogError.value = 'Название не может быть пустым.'
    return
  }

  savingLocation.value = true
  createDialogError.value = ''
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(
      LOCATION_API_URL,
      buildJsonRequestInit('POST', {
        id: 0,
        nameLocation: trimmedName,
        color: normalizeHexColor(newLocationColor.value),
      }),
    )

    if (!response.ok) {
      const details = (await response.text())?.trim()
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    const payload = await parseResponsePayload(response)
    if (!isLocation(payload)) {
      throw new Error('Некорректный ответ сервера при добавлении location')
    }

    locations.value = [payload, ...locations.value]
    selectedLocation.value = payload
    cancelCreateDialog()
  } catch (error) {
    createDialogError.value = error instanceof Error ? error.message : 'Не удалось добавить location'
  } finally {
    savingLocation.value = false
  }
}

async function saveEditedLocation() {
  const id = editingLocationId.value
  const trimmedName = editLocationName.value.trim()

  if (id === null) {
    editDialogError.value = 'Не выбрана запись для редактирования.'
    return
  }

  if (!trimmedName) {
    editDialogError.value = 'Название не может быть пустым.'
    return
  }

  updatingLocation.value = true
  editDialogError.value = ''
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(
      LOCATION_API_URL,
      buildJsonRequestInit('PUT', {
        id,
        nameLocation: trimmedName,
        color: normalizeHexColor(editLocationColor.value),
      }),
    )

    if (!response.ok) {
      const details = (await response.text())?.trim()
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    const updated = {
      id,
      nameLocation: trimmedName,
      color: normalizeHexColor(editLocationColor.value),
    }

    const index = locations.value.findIndex((item) => item.id === id)
    if (index >= 0) {
      locations.value.splice(index, 1, updated)
    } else {
      locations.value = [updated, ...locations.value]
    }

    selectedLocation.value = updated
    cancelEditDialog()
  } catch (error) {
    editDialogError.value = error instanceof Error ? error.message : 'Не удалось обновить location'
  } finally {
    updatingLocation.value = false
  }
}

async function fetchLocations() {
  loading.value = true
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(LOCATION_API_URL, buildRequestInit())
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const contentType = response.headers.get('Content-Type') ?? ''
    const payload = contentType.includes('application/json')
      ? await response.json()
      : JSON.parse(await response.text())

    if (!Array.isArray(payload)) {
      throw new Error('Некорректный формат ответа сервера')
    }

    locations.value = payload.filter(isLocation).map((item) => ({
      id: item.id,
      nameLocation: item.nameLocation,
      color: item.color,
    }))
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Не удалось загрузить locations'
    locations.value = []
  } finally {
    loading.value = false
  }
}

async function refreshLocations() {
  await fetchLocations()
}

function resetFiltersAndSorting() {
  filters.value = createFilters()
  sortField.value = null
  sortOrder.value = null
}

function isValidHexColor(value) {
  return /^#[0-9a-f]{6}$/i.test(normalizeHexColor(value))
}

function upsertLocationRecord(updated) {
  const index = locations.value.findIndex((item) => item.id === updated.id)
  if (index >= 0) {
    locations.value.splice(index, 1, updated)
  } else {
    locations.value = [updated, ...locations.value]
  }

  if (selectedLocation.value?.id === updated.id) {
    selectedLocation.value = updated
  }
}

async function handleCellEditComplete(event) {
  const field = event?.field
  if (field !== 'nameLocation' && field !== 'color') {
    return
  }

  const id = event?.data?.id
  if (!Number.isFinite(id)) {
    return
  }

  const current = locations.value.find((item) => item.id === id) ?? event.data
  if (!current) {
    return
  }

  const originalName = typeof current.nameLocation === 'string' ? current.nameLocation.trim() : ''
  const originalColor = normalizeHexColor(current.color)

  const proposedName =
    field === 'nameLocation'
      ? typeof event.newValue === 'string'
        ? event.newValue.trim()
        : ''
      : originalName

  const proposedColor = field === 'color' ? normalizeHexColor(event.newValue) : originalColor

  if (!proposedName) {
    errorMessage.value = 'Название не может быть пустым.'
    if (event?.data) {
      event.data.nameLocation = originalName
    }
    return
  }

  if (!isValidHexColor(proposedColor)) {
    errorMessage.value = 'Некорректный цвет.'
    if (event?.data) {
      event.data.color = originalColor
    }
    return
  }

  const normalizedOriginalColor = normalizeHexColor(originalColor).toUpperCase()
  const normalizedProposedColor = normalizeHexColor(proposedColor).toUpperCase()

  if (proposedName === originalName && normalizedProposedColor === normalizedOriginalColor) {
    return
  }

  inlineUpdatingLocationId.value = id
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const updated = {
      id,
      nameLocation: proposedName,
      color: normalizedProposedColor,
    }

    const response = await fetch(LOCATION_API_URL, buildJsonRequestInit('PUT', updated))
    if (!response.ok) {
      const details = (await response.text())?.trim()
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    upsertLocationRecord(updated)
  } catch (error) {
    errorMessage.value = error instanceof Error ? error.message : 'Не удалось обновить location'

    const restored = {
      id,
      nameLocation: originalName,
      color: normalizedOriginalColor,
    }

    upsertLocationRecord(restored)
  } finally {
    inlineUpdatingLocationId.value = null
  }
}

function startCellEdit(event) {
  if (isBusy.value) {
    return
  }

  const cell = event?.currentTarget?.closest?.('td')
  if (cell && typeof cell.click === 'function') {
    cell.click()
  }
}

onMounted(() => {
  fetchLocations()
})
</script>

<template>
  <section class="locations">
    <header class="locations__header">
      <h1 class="locations__title">LocationForm</h1>
    </header>

    <PrimeDataTable
      v-model:filters="filters"
      v-model:selection="selectedLocation"
      v-model:sortField="sortField"
      v-model:sortOrder="sortOrder"
      :value="locations"
      dataKey="id"
      selectionMode="single"
      stripedRows
      paginator
      :rows="10"
      :rowsPerPageOptions="[10, 25, 50]"
      :loading="loading"
      filterDisplay="menu"
      editMode="cell"
      @cell-edit-complete="handleCellEditComplete"
      class="locations__table"
    >
      <template #header>
        <div class="locations__toolbar">
          <PrimeButton
            label="Добавить"
            icon="pi pi-plus"
            class="locations__toolbar-btn"
            :disabled="isBusy"
            @click="openCreateDialog"
          />
          <PrimeButton
            label="Редактировать"
            icon="pi pi-pencil"
            class="locations__toolbar-btn"
            :disabled="!canEditSelected"
            @click="editSelectedLocation"
          />
          <PrimeButton
            label="Удалить"
            icon="pi pi-trash"
            severity="danger"
            class="locations__toolbar-btn"
            :disabled="!canEditSelected"
            :loading="!!deletingLocationId"
            @click="requestDeleteSelectedLocation"
          />
          <PrimeButton
            label="Обновить"
            icon="pi pi-refresh"
            severity="secondary"
            class="locations__toolbar-btn"
            :disabled="isBusy"
            @click="refreshLocations"
          />
          <PrimeButton
            label="Сброс фильтров"
            icon="pi pi-filter-slash"
            severity="secondary"
            class="locations__toolbar-btn"
            :disabled="isBusy"
            @click="resetFiltersAndSorting"
          />
        </div>
      </template>

      <template #empty>Locations не найдены.</template>
      <template #loading>Загрузка locations...</template>

      <PrimeColumn
        field="id"
        header="ID"
        sortable
        filter
        filterField="id"
        dataType="numeric"
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="NUMBER_FILTER_OPTIONS"
        style="width: 6rem"
      >
        <template #filter="{ filterModel }">
          <PrimeInputNumber
            v-model="filterModel.value"
            class="w-full"
            placeholder="Введите ID"
            @keydown.enter.prevent
          />
        </template>
      </PrimeColumn>

      <PrimeColumn
        field="nameLocation"
        header="Название"
        sortable
        filter
        filterField="nameLocation"
        dataType="text"
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="TEXT_FILTER_OPTIONS"
      >
        <template #body="{ data }">
          <div
            class="locations__cell-trigger"
            @click.stop="selectedLocation = data"
            @dblclick.stop="startCellEdit"
          >
            {{ data.nameLocation }}
          </div>
        </template>

        <template #filter="{ filterModel }">
          <PrimeInputText
            v-model="filterModel.value"
            class="w-full"
            placeholder="Название"
            @keydown.enter.prevent
          />
        </template>

        <template #editor="{ data, field }">
          <PrimeInputText v-model="data[field]" class="w-full" autofocus />
        </template>
      </PrimeColumn>

      <PrimeColumn field="color" header="Цвет">
        <template #body="{ data }">
          <div
            class="locations__cell-trigger"
            @click.stop="selectedLocation = data"
            @dblclick.stop="startCellEdit"
          >
            <div class="locations__color-cell">
              <span class="locations__color-chip" :style="{ backgroundColor: data.color }" />
              <span class="locations__color-value">{{ data.color }}</span>
            </div>
          </div>
        </template>

        <template #editor="{ data, field }">
          <div class="locations__cell-editor locations__cell-editor--color">
            <input class="locations__cell-key-capture" autofocus />
            <PrimeColorPicker
              :modelValue="getColorPickerValue(data[field])"
              inline
              format="hex"
              @update:modelValue="(value) => setColorFromPicker(value, (next) => (data[field] = next))"
            />
          </div>
        </template>
      </PrimeColumn>
    </PrimeDataTable>

    <p v-if="!loading && errorMessage" class="locations__error">
      {{ errorMessage }}
    </p>

    <PrimeDialog
      v-model:visible="createDialogVisible"
      header="Добавить location"
      modal
      :style="{ width: '26rem' }"
      :closable="!savingLocation"
      class="locations__dialog"
      @hide="cancelCreateDialog"
    >
      <form class="locations__form" @submit.prevent="saveNewLocation">
        <label for="location-name-new" class="locations__label">Название</label>
        <PrimeInputText
          id="location-name-new"
          v-model.trim="newLocationName"
          :disabled="savingLocation"
          autofocus
          required
        />

        <label class="locations__label">Цвет</label>
        <div class="locations__color-editor">
          <PrimeButton
            type="button"
            class="locations__color-button"
            icon="pi pi-chevron-down"
            iconPos="right"
            :style="createColorButtonStyle"
            :disabled="savingLocation"
            @click="toggleCreateColorPicker"
          >
            {{ normalizeHexColor(newLocationColor) }}
          </PrimeButton>

          <PrimeOverlayPanel ref="createColorPanel">
            <PrimeColorPicker v-model="createColorPickerValue" inline format="hex" />
          </PrimeOverlayPanel>
        </div>

        <p v-if="createDialogError" class="locations__dialog-error">
          {{ createDialogError }}
        </p>

        <div class="locations__dialog-actions">
          <PrimeButton
            type="button"
            label="Отмена"
            icon="pi pi-times"
            text
            severity="secondary"
            :disabled="savingLocation"
            @click="cancelCreateDialog"
          />
          <PrimeButton
            type="submit"
            label="Сохранить"
            icon="pi pi-check"
            :loading="savingLocation"
          />
        </div>
      </form>
    </PrimeDialog>

    <PrimeDialog
      v-model:visible="editDialogVisible"
      header="Редактировать location"
      modal
      :style="{ width: '26rem' }"
      :closable="!updatingLocation"
      class="locations__dialog"
      @hide="cancelEditDialog"
    >
      <form class="locations__form" @submit.prevent="saveEditedLocation">
        <label for="location-name-edit" class="locations__label">Название</label>
        <PrimeInputText
          id="location-name-edit"
          v-model.trim="editLocationName"
          :disabled="updatingLocation"
          autofocus
          required
        />

        <label class="locations__label">Цвет</label>
        <div class="locations__color-editor">
          <PrimeButton
            type="button"
            class="locations__color-button"
            icon="pi pi-chevron-down"
            iconPos="right"
            :style="editColorButtonStyle"
            :disabled="updatingLocation"
            @click="toggleEditColorPicker"
          >
            {{ normalizeHexColor(editLocationColor) }}
          </PrimeButton>

          <PrimeOverlayPanel ref="editColorPanel">
            <PrimeColorPicker v-model="editColorPickerValue" inline format="hex" />
          </PrimeOverlayPanel>
        </div>

        <p v-if="editDialogError" class="locations__dialog-error">
          {{ editDialogError }}
        </p>

        <div class="locations__dialog-actions">
          <PrimeButton
            type="button"
            label="Отмена"
            icon="pi pi-times"
            text
            severity="secondary"
            :disabled="updatingLocation"
            @click="cancelEditDialog"
          />
          <PrimeButton
            type="submit"
            label="Сохранить"
            icon="pi pi-check"
            :loading="updatingLocation"
          />
        </div>
      </form>
    </PrimeDialog>

    <PrimeConfirmDialog />
  </section>
</template>

<style scoped>
.locations {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  --data-table-header-button-width: 12rem;
  --data-table-header-button-height: 2.5rem;
}

.locations__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.locations__title {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 700;
  color: #0f172a;
}

.locations__table {
  min-height: 320px;
}

.locations__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: flex-start;
  width: 100%;
}

.locations__toolbar-btn {
  flex: 0 0 var(--data-table-header-button-width, 12rem);
  height: var(--data-table-header-button-height, 2.5rem);
  justify-content: center;
}

.locations__dialog {
  max-width: 100%;
}

.locations__form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.locations__label {
  font-weight: 600;
  color: #0f172a;
}

.locations__dialog-actions {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.locations__dialog-error {
  margin: 0;
  padding: 0.65rem 0.75rem;
  border-radius: 10px;
  background: rgba(254, 226, 226, 0.6);
  color: #991b1b;
  border: 1px solid rgba(185, 28, 28, 0.3);
}

.locations__color-editor {
  display: flex;
}

.locations__color-button {
  width: 100%;
  justify-content: space-between;
  border-width: 1px;
}

.locations__error {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(15, 23, 42, 0.12);
  color: #b91c1c;
  border-color: rgba(185, 28, 28, 0.3);
  background: rgba(254, 226, 226, 0.6);
}

.locations__color-cell {
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
}

.locations__color-chip {
  width: 14px;
  height: 14px;
  border-radius: 4px;
  border: 1px solid rgba(15, 23, 42, 0.25);
}

.locations__color-value {
  font-family: ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, 'Liberation Mono',
    'Courier New', monospace;
  font-size: 0.95rem;
}

.locations__cell-trigger {
  width: 100%;
}

.locations__cell-editor {
  position: relative;
  display: inline-flex;
  align-items: center;
  gap: 0.75rem;
}

.locations__cell-key-capture {
  position: absolute;
  inset: 0;
  width: 1px;
  height: 1px;
  opacity: 0;
  pointer-events: none;
}

.locations__cell-editor--color {
  padding-block: 0.25rem;
}

.w-full {
  width: 100%;
}
</style>
