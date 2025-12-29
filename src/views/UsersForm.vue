<script setup>
import { computed, onMounted, reactive, ref, watch } from 'vue'
import { FilterMatchMode, FilterOperator } from '@primevue/core/api'
import PrimeButton from 'primevue/button'
import PrimeColumn from 'primevue/column'
import PrimeConfirmDialog from 'primevue/confirmdialog'
import PrimeDataTable from 'primevue/datatable'
import PrimeDialog from 'primevue/dialog'
import PrimeInputNumber from 'primevue/inputnumber'
import PrimeInputText from 'primevue/inputtext'
import PrimeSelect from 'primevue/select'
import PrimeTag from 'primevue/tag'
import { useConfirm } from 'primevue/useconfirm'

import { getApiBaseUrl } from '../config/api'
import {
  BOOLEAN_FILTER_MATCH_MODES,
  NUMBER_FILTER_MATCH_MODES,
  TEXT_FILTER_MATCH_MODES,
} from '../scripts/filter'
import { useAuth } from '../stores/auth'

const auth = useAuth()
const confirm = useConfirm()
const token = computed(() => auth.token.value ?? '')

const API_BASE = (getApiBaseUrl() ?? '').replace(/\/$/, '')
function buildApiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return API_BASE ? `${API_BASE}${normalized}` : normalized
}

const USERS_API_URL = buildApiUrl('/api/Users')

const users = ref([])
const loading = ref(false)
const errorMessage = ref('')
const filters = ref(createFilters())
const selectedUser = ref(null)
const deletingUserId = ref(null)
const createDialogVisible = ref(false)
const editDialogVisible = ref(false)
const creatingUser = ref(false)
const updatingUser = ref(false)
const inlineUpdatingIds = ref(new Set())

const ROLE_OPTIONS = [
  { label: 'user', value: 'user' },
  { label: 'admin', value: 'admin' },
]

const APPROVED_SELECT_OPTIONS = [
  { label: 'Да', value: true },
  { label: 'Нет', value: false },
]

const approvedFilterOptions = [
  { label: 'Все', value: null },
  { label: 'Да', value: true },
  { label: 'Нет', value: false },
]

const STRING_EDITABLE_FIELDS = new Set(['email', 'password', 'usersName'])

const createForm = reactive({
  email: '',
  password: '',
  role: ROLE_OPTIONS[0]?.value ?? 'user',
  usersName: '',
  isAppruved: true,
})

const editForm = reactive({
  id: 0,
  email: '',
  password: '',
  role: ROLE_OPTIONS[0]?.value ?? 'user',
  usersName: '',
  isAppruved: true,
})

const TEXT_FILTER_OPTIONS = TEXT_FILTER_MATCH_MODES.map((option) => ({
  label: option.label,
  value: option.value,
}))

const NUMBER_FILTER_OPTIONS = NUMBER_FILTER_MATCH_MODES.map((option) => ({
  label: option.label,
  value: option.value,
}))

const BOOLEAN_FILTER_OPTIONS = BOOLEAN_FILTER_MATCH_MODES.map((option) => ({
  label: option.label,
  value: option.value,
}))

function createFilters() {
  return {
    id: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.EQUALS }],
    },
    email: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.CONTAINS }],
    },
    password: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.CONTAINS }],
    },
    role: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.EQUALS }],
    },
    usersName: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.CONTAINS }],
    },
    isAppruved: {
      operator: FilterOperator.AND,
      constraints: [{ value: null, matchMode: FilterMatchMode.EQUALS }],
    },
  }
}

function resetFilters() {
  filters.value = createFilters()
}

function resetCreateForm() {
  createForm.email = ''
  createForm.password = ''
  createForm.role = ROLE_OPTIONS[0]?.value ?? 'user'
  createForm.usersName = ''
  createForm.isAppruved = true
}

function resetEditForm() {
  editForm.id = 0
  editForm.email = ''
  editForm.password = ''
  editForm.role = ROLE_OPTIONS[0]?.value ?? 'user'
  editForm.usersName = ''
  editForm.isAppruved = true
}

function setInlineUpdating(userId, updating) {
  const next = new Set(inlineUpdatingIds.value)
  if (updating) {
    next.add(userId)
  } else {
    next.delete(userId)
  }
  inlineUpdatingIds.value = next
}

function isInlineUpdating(userId) {
  if (typeof userId !== 'number') {
    return false
  }
  return inlineUpdatingIds.value.has(userId)
}

function isEditableField(field) {
  return field !== 'id'
}

function isStringField(field) {
  return STRING_EDITABLE_FIELDS.has(field)
}

function isRoleField(field) {
  return field === 'role'
}

function isBooleanField(field) {
  return field === 'isAppruved'
}

function setFieldValue(target, field, value) {
  if (!target || typeof target !== 'object') {
    return
  }

  if (isStringField(field)) {
    target[field] = String(value)
    return
  }

  if (isRoleField(field)) {
    target.role = String(value)
    return
  }

  if (isBooleanField(field)) {
    target.isAppruved = Boolean(value)
  }
}

function normalizeBoolean(value) {
  if (typeof value === 'boolean') {
    return value
  }
  if (typeof value === 'string') {
    return value.trim().toLowerCase() === 'true'
  }
  if (typeof value === 'number') {
    return value !== 0
  }
  return false
}

function normalizeRole(value) {
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase()
    if (normalized === 'user' || normalized === 'admin') {
      return normalized
    }
  }
  return ROLE_OPTIONS[0]?.value ?? 'user'
}

function sanitizeNonEmptyString(value) {
  return typeof value === 'string' ? value.trim() : ''
}

function parseUser(record) {
  if (!record || typeof record !== 'object') {
    return null
  }

  const candidate = record
  const rawId = candidate.id ?? candidate.Id
  const id = typeof rawId === 'number' ? rawId : Number.parseInt(String(rawId ?? ''), 10)
  if (!Number.isFinite(id)) {
    return null
  }

  return {
    id,
    email: typeof candidate.email === 'string' ? candidate.email : candidate.Email ?? '',
    password: typeof candidate.password === 'string' ? candidate.password : candidate.Password ?? '',
    role: typeof candidate.role === 'string' ? candidate.role : candidate.Role ?? '',
    usersName: typeof candidate.usersName === 'string' ? candidate.usersName : candidate.UsersName ?? '',
    isAppruved: normalizeBoolean(candidate.isAppruved ?? candidate.IsAppruved),
  }
}

const roleFilterOptions = computed(() => {
  const uniqueRoles = new Map()
  users.value.forEach((user) => {
    if (user.role && !uniqueRoles.has(user.role)) {
      uniqueRoles.set(user.role, user.role)
    }
  })

  const options = [{ label: 'Все', value: null }]
  uniqueRoles.forEach((label, value) => {
    options.push({ label, value })
  })
  return options
})

const isCreateFormValid = computed(
  () =>
    createForm.email.trim().length > 0 &&
    createForm.password.trim().length > 0 &&
    createForm.usersName.trim().length > 0,
)

const isEditFormValid = computed(
  () =>
    editForm.email.trim().length > 0 &&
    editForm.password.trim().length > 0 &&
    editForm.usersName.trim().length > 0,
)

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

function resolvePayloadMessage(payload) {
  if (!payload) {
    return ''
  }
  if (typeof payload === 'string') {
    return payload
  }
  if (typeof payload === 'object' && payload.message) {
    return String(payload.message)
  }
  try {
    return JSON.stringify(payload)
  } catch {
    return ''
  }
}

function resolveErrorMessage(error, fallback) {
  if (error instanceof Error) {
    return error.message
  }
  if (typeof error === 'string') {
    return error
  }
  return fallback
}

function buildHeaders({ accept, contentType } = {}) {
  const headers = new Headers()
  headers.set('Accept', accept ?? 'application/json')
  if (contentType) {
    headers.set('Content-Type', contentType)
  }

  if (token.value) {
    headers.set('Authorization', `Bearer ${token.value}`)
  }

  return headers
}

async function fetchUsers() {
  if (loading.value) {
    return
  }

  loading.value = true
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(USERS_API_URL, {
      method: 'GET',
      credentials: 'include',
      headers: buildHeaders({ accept: 'application/json' }),
    })

    if (!response.ok) {
      const details = resolvePayloadMessage(await parseResponsePayload(response))
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    const payload = await parseResponsePayload(response)
    if (!Array.isArray(payload)) {
      throw new Error('Некорректный формат ответа сервера')
    }

    users.value = payload.map(parseUser).filter((item) => item !== null)
    inlineUpdatingIds.value = new Set()

    if (selectedUser.value && !users.value.some((user) => user.id === selectedUser.value?.id)) {
      selectedUser.value = null
    }
  } catch (error) {
    users.value = []
    errorMessage.value = resolveErrorMessage(error, 'Не удалось загрузить пользователей')
    console.error('Failed to load users', error)
  } finally {
    loading.value = false
  }
}

function handleRefreshClick() {
  fetchUsers().catch(() => {
    /* error already handled */
  })
}

function handleResetFiltersClick() {
  resetFilters()
}

function requestDeleteSelectedUser() {
  if (!selectedUser.value || deletingUserId.value !== null) {
    return
  }

  const target = { ...selectedUser.value }

  confirm.require({
    header: 'Удаление пользователя',
    message: 'Хотите удалить выбранного пользователя?',
    icon: 'pi pi-exclamation-triangle',
    acceptLabel: 'Удалить',
    rejectLabel: 'Отмена',
    acceptClass: 'p-button-danger',
    accept: () => deleteUser(target),
  })
}

async function deleteUser(user) {
  deletingUserId.value = user.id
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(`${USERS_API_URL}/${encodeURIComponent(String(user.id))}`, {
      method: 'DELETE',
      credentials: 'include',
      headers: buildHeaders({ accept: '*/*' }),
    })

    if (!response.ok) {
      const details = resolvePayloadMessage(await parseResponsePayload(response))
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    users.value = users.value.filter((item) => item.id !== user.id)
    if (selectedUser.value?.id === user.id) {
      selectedUser.value = null
    }
  } catch (error) {
    errorMessage.value = resolveErrorMessage(error, 'Не удалось удалить пользователя')
    console.error('Failed to delete user', error)
  } finally {
    deletingUserId.value = null
  }
}

function openCreateDialog() {
  if (creatingUser.value) {
    return
  }
  resetCreateForm()
  errorMessage.value = ''
  createDialogVisible.value = true
}

async function submitCreateUser() {
  if (creatingUser.value) {
    return
  }

  const payload = {
    email: createForm.email.trim(),
    password: createForm.password.trim(),
    role: createForm.role,
    usersName: createForm.usersName.trim(),
    isAppruved: createForm.isAppruved,
  }

  if (!payload.email || !payload.password || !payload.usersName) {
    errorMessage.value = 'Заполните Email, Имя и Пароль'
    return
  }

  creatingUser.value = true
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    const response = await fetch(USERS_API_URL, {
      method: 'POST',
      credentials: 'include',
      headers: buildHeaders({ accept: 'application/json', contentType: 'application/json' }),
      body: JSON.stringify(payload),
    })

    if (!response.ok) {
      const details = resolvePayloadMessage(await parseResponsePayload(response))
      throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
    }

    const responsePayload = await parseResponsePayload(response)
    const createdId =
      responsePayload && typeof responsePayload === 'object'
        ? Number.parseInt(String(responsePayload.id ?? responsePayload.Id ?? ''), 10)
        : null
    const createdEmail =
      responsePayload && typeof responsePayload === 'object' && typeof responsePayload.email === 'string'
        ? responsePayload.email
        : payload.email

    await fetchUsers()

    const matchingUser =
      (Number.isFinite(createdId) ? users.value.find((user) => user.id === createdId) : null) ??
      users.value.find((user) => user.email === createdEmail)

    selectedUser.value = matchingUser ?? null
    createDialogVisible.value = false
  } catch (error) {
    errorMessage.value = resolveErrorMessage(error, 'Не удалось добавить пользователя')
    console.error('Failed to create user', error)
  } finally {
    creatingUser.value = false
  }
}

function handleCreateDialogHide() {
  if (!creatingUser.value) {
    resetCreateForm()
  }
}

function openEditDialog() {
  if (!selectedUser.value || updatingUser.value) {
    return
  }

  const source = selectedUser.value
  editForm.id = source.id
  editForm.email = source.email
  editForm.password = source.password
  editForm.role = normalizeRole(source.role)
  editForm.usersName = source.usersName
  editForm.isAppruved = source.isAppruved
  errorMessage.value = ''
  editDialogVisible.value = true
}

async function persistUserUpdate(user) {
  const response = await fetch(`${USERS_API_URL}/${encodeURIComponent(String(user.id))}`, {
    method: 'PUT',
    credentials: 'include',
    headers: buildHeaders({ accept: '*/*', contentType: 'application/json' }),
    body: JSON.stringify(user),
  })

  if (!response.ok) {
    const details = resolvePayloadMessage(await parseResponsePayload(response))
    throw new Error(details ? `HTTP ${response.status}: ${details}` : `HTTP ${response.status}`)
  }
}

async function submitEditUser() {
  if (updatingUser.value || !selectedUser.value) {
    return
  }

  const payload = {
    id: editForm.id,
    email: editForm.email.trim(),
    password: editForm.password.trim(),
    role: editForm.role,
    usersName: editForm.usersName.trim(),
    isAppruved: editForm.isAppruved,
  }

  if (!payload.email || !payload.password || !payload.usersName) {
    errorMessage.value = 'Заполните Email, Имя и Пароль'
    return
  }

  updatingUser.value = true
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    await persistUserUpdate(payload)
    await fetchUsers()

    const updatedUser =
      users.value.find((user) => user.id === payload.id) ?? users.value.find((user) => user.email === payload.email)

    selectedUser.value = updatedUser ?? null
    editDialogVisible.value = false
  } catch (error) {
    errorMessage.value = resolveErrorMessage(error, 'Не удалось обновить пользователя')
    console.error('Failed to update user', error)
  } finally {
    updatingUser.value = false
  }
}

function handleEditDialogHide() {
  if (!updatingUser.value) {
    resetEditForm()
  }
}

async function handleCellEditComplete(event) {
  const row = event?.data
  if (!row || typeof row.id !== 'number') {
    return
  }

  const candidateField = event.field
  if (!isEditableField(candidateField)) {
    return
  }

  const field = candidateField
  let sanitizedValue
  let previousNormalized

  if (isRoleField(field)) {
    const previousRole = row[field]
    const normalizedRole = normalizeRole(event.newValue)
    if (!ROLE_OPTIONS.some((option) => option.value === normalizedRole)) {
      setFieldValue(row, field, normalizeRole(previousRole))
      errorMessage.value = 'Выберите корректную роль'
      return
    }
    sanitizedValue = normalizedRole
    previousNormalized = normalizeRole(previousRole)
  } else if (isBooleanField(field)) {
    const previousBoolean = row[field]
    sanitizedValue = normalizeBoolean(event.newValue)
    previousNormalized = normalizeBoolean(previousBoolean)
  } else if (isStringField(field)) {
    const previousStringValue = row[field]
    const normalizedString = sanitizeNonEmptyString(event.newValue)
    const previousString = sanitizeNonEmptyString(previousStringValue)
    if (!normalizedString) {
      setFieldValue(row, field, previousString)
      errorMessage.value = 'Поле не может быть пустым'
      return
    }
    sanitizedValue = normalizedString
    previousNormalized = previousString
  } else {
    return
  }

  if (sanitizedValue === previousNormalized) {
    setFieldValue(row, field, previousNormalized)
    return
  }

  const updatedUser = {
    ...row,
    [field]: sanitizedValue,
  }

  setFieldValue(row, field, sanitizedValue)
  setInlineUpdating(row.id, true)
  errorMessage.value = ''

  try {
    auth.dropExpiredToken()

    await persistUserUpdate(updatedUser)
    const currentIndex = users.value.findIndex(({ id }) => id === row.id)
    if (currentIndex !== -1) {
      users.value.splice(currentIndex, 1, { ...updatedUser })
      const currentUser = users.value[currentIndex]
      if (selectedUser.value?.id === row.id) {
        selectedUser.value = currentUser ?? null
      }
    }
  } catch (error) {
    setFieldValue(row, field, previousNormalized)
    errorMessage.value = resolveErrorMessage(error, 'Не удалось сохранить изменения')
    console.error('Failed to update user via cell edit', error)
  } finally {
    setInlineUpdating(row.id, false)
  }
}

onMounted(() => {
  if (auth.token.value) {
    fetchUsers().catch(() => {
      /* error already handled */
    })
  }
})

watch(
  () => auth.token.value,
  (nextToken, previousToken) => {
    if (nextToken && nextToken !== previousToken) {
      fetchUsers().catch(() => {
        /* error already handled */
      })
    }

    if (!nextToken) {
      users.value = []
      selectedUser.value = null
      resetFilters()
      createDialogVisible.value = false
      editDialogVisible.value = false
      resetCreateForm()
      resetEditForm()
      inlineUpdatingIds.value = new Set()
      errorMessage.value = ''
    }
  },
)

watch(users, (current) => {
  const selected = selectedUser.value
  if (!selected) {
    return
  }
  const matched = current.find((user) => user.id === selected.id)
  if (!matched) {
    selectedUser.value = null
    return
  }
  if (matched !== selected) {
    selectedUser.value = matched
  }
})
</script>

<template>
  <section class="users">
    <header class="users__header">
      <div>
        <h1 class="users__title">UsersForm</h1>
        <p class="users__subtitle">Список зарегистрированных пользователей</p>
      </div>
    </header>

    <PrimeDataTable
      v-model:filters="filters"
      v-model:selection="selectedUser"
      :value="users"
      :loading="loading"
      dataKey="id"
      selectionMode="single"
      :metaKeySelection="false"
      filterDisplay="menu"
      editMode="cell"
      sortMode="multiple"
      stripedRows
      showGridlines
      responsiveLayout="scroll"
      tableStyle="min-width: 60rem"
      size="small"
      paginator
      :rows="10"
      :rowsPerPageOptions="[5, 10, 20, 50]"
      class="users__table"
      @cell-edit-complete="handleCellEditComplete"
    >
      <template #header>
        <div class="users__toolbar">
          <PrimeButton
            label="Добавить"
            icon="pi pi-plus"
            severity="success"
            class="users__toolbar-btn"
            :disabled="loading || creatingUser"
            @click="openCreateDialog"
          />
          <PrimeButton
            label="Удалить"
            icon="pi pi-trash"
            severity="danger"
            class="users__toolbar-btn"
            :disabled="!selectedUser || deletingUserId !== null"
            :loading="deletingUserId !== null"
            @click="requestDeleteSelectedUser"
          />
          <PrimeButton
            label="Редактировать"
            icon="pi pi-pencil"
            severity="info"
            class="users__toolbar-btn"
            :disabled="!selectedUser || updatingUser || loading"
            @click="openEditDialog"
          />
          <PrimeButton
            label="Обновить"
            icon="pi pi-refresh"
            class="users__toolbar-btn"
            :loading="loading"
            @click="handleRefreshClick"
          />
          <PrimeButton
            label="Сбросить фильтры"
            icon="pi pi-filter-slash"
            severity="secondary"
            class="users__toolbar-btn"
            :disabled="loading"
            @click="handleResetFiltersClick"
          />
        </div>
      </template>

      <template #empty>Пользователи не найдены.</template>
      <template #loading>Загрузка пользователей...</template>

      <PrimeColumn
        field="id"
        header="ID"
        sortable
        filter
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
            mode="decimal"
            :useGrouping="false"
            :minFractionDigits="0"
            inputClass="w-full"
            placeholder="ID"
            @keydown.enter.prevent
          />
        </template>
      </PrimeColumn>

      <PrimeColumn
        field="email"
        header="Email"
        sortable
        filter
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="TEXT_FILTER_OPTIONS"
      >
        <template #filter="{ filterModel }">
          <PrimeInputText
            v-model.trim="filterModel.value"
            class="w-full"
            placeholder="Email"
            @keydown.enter.prevent
          />
        </template>
        <template #editor="{ data, field }">
          <PrimeInputText
            v-model.trim="data[field]"
            class="w-full"
            :disabled="isInlineUpdating(data?.id)"
            autofocus
          />
        </template>
      </PrimeColumn>

      <PrimeColumn
        field="password"
        header="Password"
        sortable
        filter
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="TEXT_FILTER_OPTIONS"
      >
        <template #filter="{ filterModel }">
          <PrimeInputText
            v-model.trim="filterModel.value"
            class="w-full"
            placeholder="Пароль"
            @keydown.enter.prevent
          />
        </template>
        <template #editor="{ data, field }">
          <PrimeInputText
            v-model.trim="data[field]"
            class="w-full"
            :disabled="isInlineUpdating(data?.id)"
            autofocus
          />
        </template>
      </PrimeColumn>

      <PrimeColumn
        field="role"
        header="Role"
        sortable
        filter
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="BOOLEAN_FILTER_OPTIONS"
        style="width: 10rem"
      >
        <template #filter="{ filterModel }">
          <PrimeSelect
            v-model="filterModel.value"
            :options="roleFilterOptions"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            placeholder="Выберите роль"
          />
        </template>
        <template #body="{ data }">
          {{ data.role || '-' }}
        </template>
        <template #editor="{ data, field }">
          <PrimeSelect
            v-model="data[field]"
            :options="ROLE_OPTIONS"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            :disabled="isInlineUpdating(data?.id)"
            autofocus
          />
        </template>
      </PrimeColumn>

      <PrimeColumn
        field="usersName"
        header="Name"
        sortable
        filter
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="TEXT_FILTER_OPTIONS"
      >
        <template #filter="{ filterModel }">
          <PrimeInputText
            v-model.trim="filterModel.value"
            class="w-full"
            placeholder="Имя"
            @keydown.enter.prevent
          />
        </template>
        <template #editor="{ data, field }">
          <PrimeInputText
            v-model.trim="data[field]"
            class="w-full"
            :disabled="isInlineUpdating(data?.id)"
            autofocus
          />
        </template>
      </PrimeColumn>

      <PrimeColumn
        field="isAppruved"
        header="Approved"
        sortable
        filter
        dataType="boolean"
        showFilterMenu
        showClearButton
        showApplyButton
        :filterMatchModeOptions="BOOLEAN_FILTER_OPTIONS"
        style="width: 9rem"
      >
        <template #body="{ data }">
          <PrimeTag :value="data.isAppruved ? 'Да' : 'Нет'" :severity="data.isAppruved ? 'success' : 'danger'" />
        </template>
        <template #filter="{ filterModel }">
          <PrimeSelect
            v-model="filterModel.value"
            :options="approvedFilterOptions"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            placeholder="Статус"
          />
        </template>
        <template #editor="{ data, field }">
          <PrimeSelect
            v-model="data[field]"
            :options="APPROVED_SELECT_OPTIONS"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            :disabled="isInlineUpdating(data?.id)"
            autofocus
          />
        </template>
      </PrimeColumn>
    </PrimeDataTable>

    <p v-if="!loading && errorMessage" class="users__message users__message--error">
      {{ errorMessage }}
    </p>

    <PrimeConfirmDialog />

    <PrimeDialog
      v-model:visible="createDialogVisible"
      header="Добавление пользователя"
      modal
      :style="{ width: '28rem' }"
      :closable="!creatingUser"
      class="users__dialog"
      @hide="handleCreateDialogHide"
    >
      <form class="users__form" @submit.prevent="submitCreateUser">
        <div class="users__form-field">
          <label class="users__label" for="create-user-email">Email</label>
          <PrimeInputText
            id="create-user-email"
            v-model.trim="createForm.email"
            type="email"
            :disabled="creatingUser"
            placeholder="email@example.com"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="create-user-name">Имя</label>
          <PrimeInputText
            id="create-user-name"
            v-model.trim="createForm.usersName"
            :disabled="creatingUser"
            placeholder="Имя пользователя"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="create-user-password">Пароль</label>
          <PrimeInputText
            id="create-user-password"
            v-model.trim="createForm.password"
            type="password"
            :disabled="creatingUser"
            placeholder="Пароль"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="create-user-role">Роль</label>
          <PrimeSelect
            id="create-user-role"
            v-model="createForm.role"
            :options="ROLE_OPTIONS"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            :disabled="creatingUser"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="create-user-approved">Статус</label>
          <PrimeSelect
            id="create-user-approved"
            v-model="createForm.isAppruved"
            :options="APPROVED_SELECT_OPTIONS"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            :disabled="creatingUser"
          />
        </div>

        <div class="users__dialog-footer">
          <PrimeButton
            type="button"
            label="Отмена"
            icon="pi pi-times"
            text
            severity="secondary"
            :disabled="creatingUser"
            @click="createDialogVisible = false"
          />
          <PrimeButton
            type="submit"
            label="Добавить"
            icon="pi pi-check"
            :disabled="creatingUser || !isCreateFormValid"
            :loading="creatingUser"
          />
        </div>
      </form>
    </PrimeDialog>

    <PrimeDialog
      v-model:visible="editDialogVisible"
      header="Редактирование пользователя"
      modal
      :style="{ width: '28rem' }"
      :closable="!updatingUser"
      class="users__dialog"
      @hide="handleEditDialogHide"
    >
      <form class="users__form" @submit.prevent="submitEditUser">
        <div class="users__form-field">
          <label class="users__label" for="edit-user-email">Email</label>
          <PrimeInputText
            id="edit-user-email"
            v-model.trim="editForm.email"
            type="email"
            :disabled="updatingUser"
            placeholder="email@example.com"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="edit-user-name">Имя</label>
          <PrimeInputText
            id="edit-user-name"
            v-model.trim="editForm.usersName"
            :disabled="updatingUser"
            placeholder="Имя пользователя"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="edit-user-password">Пароль</label>
          <PrimeInputText
            id="edit-user-password"
            v-model.trim="editForm.password"
            type="text"
            :disabled="updatingUser"
            placeholder="Пароль"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="edit-user-role">Роль</label>
          <PrimeSelect
            id="edit-user-role"
            v-model="editForm.role"
            :options="ROLE_OPTIONS"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            :disabled="updatingUser"
          />
        </div>

        <div class="users__form-field">
          <label class="users__label" for="edit-user-approved">Статус</label>
          <PrimeSelect
            id="edit-user-approved"
            v-model="editForm.isAppruved"
            :options="APPROVED_SELECT_OPTIONS"
            optionLabel="label"
            optionValue="value"
            class="w-full"
            :disabled="updatingUser"
          />
        </div>

        <div class="users__dialog-footer">
          <PrimeButton
            type="button"
            label="Отмена"
            icon="pi pi-times"
            text
            severity="secondary"
            :disabled="updatingUser"
            @click="editDialogVisible = false"
          />
          <PrimeButton
            type="submit"
            label="Сохранить"
            icon="pi pi-check"
            :disabled="updatingUser || !isEditFormValid"
            :loading="updatingUser"
          />
        </div>
      </form>
    </PrimeDialog>
  </section>
</template>

<style scoped>
.users {
  display: flex;
  flex-direction: column;
  gap: 1.5rem;
  --data-table-header-button-width: 12rem;
  --data-table-header-button-height: 2.5rem;
}

.users__header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 1rem;
}

.users__title {
  margin: 0;
  font-size: 1.75rem;
  font-weight: 700;
  color: #0f172a;
}

.users__subtitle {
  margin: 0.35rem 0 0;
  color: rgba(15, 23, 42, 0.72);
}

.users__table {
  min-height: 24rem;
}

.users__toolbar {
  display: flex;
  flex-wrap: wrap;
  gap: 0.75rem;
  justify-content: flex-start;
  width: 100%;
}

.users__toolbar-btn {
  flex: 0 0 var(--data-table-header-button-width, 12rem);
  height: var(--data-table-header-button-height, 2.5rem);
  justify-content: center;
}

.users__message {
  margin: 0;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  border: 1px solid rgba(15, 23, 42, 0.12);
  color: #0f172a;
  border-color: rgba(148, 163, 184, 0.35);
  background: rgba(226, 232, 240, 0.5);
}

.users__message--error {
  border-color: rgba(185, 28, 28, 0.3);
  background: rgba(254, 226, 226, 0.6);
  color: #b91c1c;
}

.users__dialog {
  max-width: 100%;
}

.users__form {
  display: flex;
  flex-direction: column;
  gap: 1rem;
}

.users__form-field {
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
}

.users__label {
  font-weight: 600;
  color: #0f172a;
}

.users__dialog-footer {
  display: flex;
  justify-content: flex-end;
  gap: 0.75rem;
}

.w-full {
  width: 100%;
}
</style>
