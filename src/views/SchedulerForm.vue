<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { QBanner, QBtn, QBtnToggle, QCard, QCardSection, QDialog, QInput, QSelect, QSeparator, QSpace } from 'quasar'
import { QCalendarDay, QCalendarMonth, QCalendarScheduler } from '@quasar/quasar-ui-qcalendar'
import { getApiBaseUrl } from '../config/api'
import { useAuth } from '../stores/auth'

const auth = useAuth()
const token = computed(() => auth.token.value ?? '')

const API_BASE = (getApiBaseUrl() ?? '').replace(/\/$/, '')
function buildApiUrl(path) {
  const normalized = path.startsWith('/') ? path : `/${path}`
  return API_BASE ? `${API_BASE}${normalized}` : normalized
}

const SCHEDULE_EVENTS_API_URL = buildApiUrl('/api/ScheduleEvents')
const LOCATIONS_API_URL = buildApiUrl('/api/Location')
const USERS_API_URL = buildApiUrl('/api/Users')

const calendarDate = ref(toIsoDate(new Date()))
const calendarView = ref('month')
const loadedMonth = ref('')
const monthEvents = ref([])
const loading = ref(false)
const errorMessage = ref('')

const locations = ref([])
const users = ref([])
const locationsLoading = ref(false)
const usersLoading = ref(false)
const locationsErrorMessage = ref('')
const usersErrorMessage = ref('')

const eventDialogOpen = ref(false)
const activeEvent = ref(null)
const deleteConfirmOpen = ref(false)
const deleting = ref(false)
const deleteErrorMessage = ref('')
const eventFormOpen = ref(false)
const eventFormMode = ref('create')
const savingEvent = ref(false)
const eventFormErrorMessage = ref('')
const eventForm = ref(createEmptyEventForm())
const isDraggingEvent = ref(false)
const dragSourceEvent = ref(null)
const eventUpdating = ref(false)
const isResizingEvent = ref(false)
const resizeSourceEvent = ref(null)
const resizeHandle = ref('bottom')
const resizeContainerRect = ref(null)
const resizePreview = ref(null)
const resizeStartMinutesInitial = ref(0)
const resizeEndMinutesInitial = ref(0)

const WEEKDAYS_MONDAY = [1, 2, 3, 4, 5, 6, 0]
const MIN_RESOURCE_HEIGHT = 70
const DEFAULT_EVENT_COLOR = '#1976D2'
const DAY_VIEW_INTERVAL_MINUTES = 30
const DAY_VIEW_INTERVAL_START = (9 * 60) / DAY_VIEW_INTERVAL_MINUTES
const DAY_VIEW_INTERVAL_COUNT = ((20 - 9) * 60) / DAY_VIEW_INTERVAL_MINUTES
const DEFAULT_NEW_EVENT_DURATION_MINUTES = 60
const EVENT_STATUS_OPTIONS = ['Вне офиса', 'Занят', 'Предварительно', 'Свободен']

const RU_MONTHS_GENITIVE = [
  'января',
  'февраля',
  'марта',
  'апреля',
  'мая',
  'июня',
  'июля',
  'августа',
  'сентября',
  'октября',
  'ноября',
  'декабря',
]

let fetchSequence = 0
let lastDragDropAt = 0

function toIsoDate(date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(dateString, days) {
  const value = typeof dateString === 'string' ? dateString.trim() : ''
  const base = value ? new Date(`${value}T00:00:00`) : new Date()
  if (Number.isFinite(days)) {
    base.setDate(base.getDate() + days)
  }
  return toIsoDate(base)
}

function addMonths(dateString, months) {
  const value = typeof dateString === 'string' ? dateString.trim() : ''
  const base = value ? new Date(`${value}T00:00:00`) : new Date()
  const monthStep = Number(months)
  if (!Number.isFinite(monthStep) || monthStep === 0) {
    return toIsoDate(base)
  }

  const year = base.getFullYear()
  const monthIndex = base.getMonth()
  const day = base.getDate()

  const target = new Date(year, monthIndex + monthStep, 1)
  const lastDayOfTargetMonth = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, lastDayOfTargetMonth))
  return toIsoDate(target)
}

function getMonthKey(dateString) {
  const value = typeof dateString === 'string' ? dateString.trim() : ''
  return value.length >= 7 ? value.slice(0, 7) : ''
}

function getMonthStartDate(dateString) {
  const monthKey = getMonthKey(dateString)
  return monthKey ? `${monthKey}-01` : ''
}

function parseTimeToMinutes(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  const match = /^(\d{2}):(\d{2})$/.exec(raw)
  if (!match) {
    return null
  }
  const hours = Number(match[1])
  const minutes = Number(match[2])
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) {
    return null
  }
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) {
    return null
  }
  return hours * 60 + minutes
}

function minutesToTime(minutes) {
  const value = Number(minutes)
  if (!Number.isFinite(value)) {
    return '00:00'
  }
  const total = Math.min(24 * 60 - 1, Math.max(0, Math.round(value)))
  const hours = String(Math.floor(total / 60)).padStart(2, '0')
  const mins = String(total % 60).padStart(2, '0')
  return `${hours}:${mins}`
}

function formatRussianDateTitle(dateString) {
  const value = typeof dateString === 'string' ? dateString.trim() : ''
  if (!value) {
    return ''
  }

  const base = new Date(`${value}T00:00:00`)
  if (Number.isNaN(base.getTime())) {
    return value
  }

  const monthName = RU_MONTHS_GENITIVE[base.getMonth()]
  if (!monthName) {
    return value
  }

  return `${base.getDate()} ${monthName} ${base.getFullYear()}`
}

function formatIsoDateTime(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) {
    return '-'
  }

  const [datePart, timePart] = raw.split('T')
  if (!datePart || !timePart) {
    return raw
  }

  const [year, month, day] = datePart.split('-')
  if (!year || !month || !day) {
    return raw
  }

  if (timePart.length < 5 || timePart[2] !== ':') {
    return raw
  }

  const hours = timePart.slice(0, 2)
  const minutes = timePart.slice(3, 5)
  return `${day.padStart(2, '0')}.${month.padStart(2, '0')}.${year} ${hours.padStart(2, '0')}:${minutes.padStart(2, '0')}`
}

function isoToDatetimeLocal(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) {
    return ''
  }
  if (raw.length >= 16 && raw[10] === 'T') {
    return raw.slice(0, 16)
  }
  return raw
}

function ensureIsoSeconds(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) {
    return ''
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}$/.test(raw)) {
    return raw
  }
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) {
    return `${raw}:00`
  }
  return raw
}

function createEmptyEventForm() {
  return {
    id: 0,
    masterId: null,
    locationId: null,
    start: '',
    end: '',
    subject: '',
    description: '',
    status: 'Свободен',
  }
}

function shouldIgnoreSlotClick() {
  return isDraggingEvent.value || isResizingEvent.value || Date.now() - lastDragDropAt < 250
}

function onSlotDragOver(event) {
  event?.preventDefault?.()
  if (event?.dataTransfer) {
    event.dataTransfer.dropEffect = 'move'
  }
}

function onEventDragStart(event, domEvent) {
  if (isResizingEvent.value) {
    domEvent?.preventDefault?.()
    return
  }
  dragSourceEvent.value = event
  isDraggingEvent.value = true
  lastDragDropAt = 0

  if (domEvent?.dataTransfer) {
    domEvent.dataTransfer.effectAllowed = 'move'
    domEvent.dataTransfer.setData('text/plain', String(event?.id ?? ''))
  }
}

function onEventDragEnd() {
  dragSourceEvent.value = null
  isDraggingEvent.value = false
}

function getPreciseMinutesFromMouse(mouseEvent, rect) {
  const baseStartMinutes = DAY_VIEW_INTERVAL_START * DAY_VIEW_INTERVAL_MINUTES
  const rangeMinutes = DAY_VIEW_INTERVAL_COUNT * DAY_VIEW_INTERVAL_MINUTES
  const clientY = Number(mouseEvent?.clientY)

  if (!rect || rect.height <= 0 || !Number.isFinite(clientY)) {
    return baseStartMinutes
  }

  const offsetY = clientY - rect.top
  const ratio = Math.min(1, Math.max(0, offsetY / rect.height))
  const minutesFromStart = ratio * rangeMinutes
  return Math.round(baseStartMinutes + minutesFromStart)
}

function getSnappedMinutesFromMouse(mouseEvent) {
  const rect = mouseEvent?.currentTarget?.getBoundingClientRect?.()
  const baseStartMinutes = DAY_VIEW_INTERVAL_START * DAY_VIEW_INTERVAL_MINUTES
  const rangeMinutes = DAY_VIEW_INTERVAL_COUNT * DAY_VIEW_INTERVAL_MINUTES

  let snappedMinutes = baseStartMinutes
  if (rect && rect.height > 0 && Number.isFinite(mouseEvent?.clientY)) {
    const offsetY = mouseEvent.clientY - rect.top
    const ratio = Math.min(1, Math.max(0, offsetY / rect.height))
    const minutesFromStart = ratio * rangeMinutes
    const snapped = Math.floor(minutesFromStart / DAY_VIEW_INTERVAL_MINUTES) * DAY_VIEW_INTERVAL_MINUTES
    snappedMinutes = baseStartMinutes + snapped
  }

  return snappedMinutes
}

function clampMinutes(value, minMinutes, maxMinutes) {
  return Math.min(maxMinutes, Math.max(minMinutes, Math.round(Number(value) || 0)))
}

function resolveMasterName(masterId, fallback) {
  const id = Number(masterId)
  if (!Number.isFinite(id) || id <= 0) {
    return String(fallback?.masterName ?? '').trim()
  }

  const user = users.value.find((entry) => Number(entry?.id) === id)
  const usersName = String(user?.usersName ?? '').trim()
  if (usersName) {
    return usersName
  }

  const resource = resources.value.find((entry) => Number(entry?.id) === id)
  const label = String(resource?.label ?? '').trim()
  if (label && label !== `#${id}`) {
    return label
  }

  return String(fallback?.masterName ?? '').trim()
}

function buildIsoDateTime(date, time) {
  const datePart = typeof date === 'string' ? date.trim() : ''
  const timePart = typeof time === 'string' ? time.trim() : ''
  if (!datePart || !timePart) {
    return ''
  }
  return ensureIsoSeconds(`${datePart}T${timePart}`)
}

async function updateEventViaDrag({ targetDate, targetMasterId = null, targetStartMinutes = null } = {}) {
  if (eventUpdating.value) {
    return
  }

  const source = dragSourceEvent.value
  if (!source || typeof source !== 'object') {
    return
  }

  const eventId = Number(source.id)
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return
  }
  if (!token.value) {
    errorMessage.value = 'Нет токена авторизации. Выполните вход заново.'
    return
  }

  const nextDate =
    typeof targetDate === 'string' && targetDate.trim()
      ? targetDate.trim()
      : source.startDate

  const masterIdCandidate =
    targetMasterId === null || targetMasterId === undefined ? NaN : Number(targetMasterId)
  const nextMasterId = Number.isFinite(masterIdCandidate) && masterIdCandidate > 0
    ? masterIdCandidate
    : Number(source.masterId)
  if (!Number.isFinite(nextMasterId) || nextMasterId <= 0) {
    return
  }

  const durationMinutes = Number(source.durationMinutes) || 15
  const startMinutesCandidate =
    targetStartMinutes === null || targetStartMinutes === undefined ? NaN : Number(targetStartMinutes)
  const normalizedStartMinutes = Number.isFinite(startMinutesCandidate)
    ? Math.max(0, Math.round(startMinutesCandidate))
    : null
  const startTime = normalizedStartMinutes === null ? source.startTime : minutesToTime(normalizedStartMinutes)
  const endTime =
    normalizedStartMinutes === null
      ? source.endTime
      : minutesToTime(normalizedStartMinutes + Math.max(1, durationMinutes))

  const nextStartIso = buildIsoDateTime(nextDate, startTime)
  const nextEndIso = buildIsoDateTime(nextDate, endTime)
  if (!nextStartIso || !nextEndIso) {
    return
  }

  const sameMaster = Number(source.masterId) === nextMasterId
  const sameStart = ensureIsoSeconds(source.startIso) === nextStartIso
  const sameEnd = ensureIsoSeconds(source.endIso) === nextEndIso
  if (sameMaster && sameStart && sameEnd) {
    return
  }

  const masterName = sameMaster ? String(source.masterName ?? '') : resolveMasterName(nextMasterId, source)

  eventUpdating.value = true
  errorMessage.value = ''

  try {
    const headers = new Headers({
      Accept: '*/*',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.value}`,
    })

    const body = {
      id: eventId,
      masterId: nextMasterId,
      masterName,
      locationId: Number(source.locationId) || null,
      nameLocation: String(source.nameLocation ?? ''),
      start_event: nextStartIso,
      finish_event: nextEndIso,
      subject: String(source.subject ?? ''),
      description: String(source.description ?? ''),
      status: String(source.status ?? ''),
      color: normalizeEventColor(source.color),
    }

    const response = await fetch(SCHEDULE_EVENTS_API_URL, {
      method: 'PUT',
      credentials: 'include',
      headers,
      body: JSON.stringify(body),
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось обновить событие')
    }

    await loadMonthEvents(calendarDate.value, { force: true })
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Не удалось обновить событие'
  } finally {
    eventUpdating.value = false
  }
}

async function updateEventViaResize(event, startMinutes, endMinutes) {
  if (eventUpdating.value) {
    return
  }
  if (!event || typeof event !== 'object') {
    return
  }

  const eventId = Number(event.id)
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return
  }
  if (!token.value) {
    errorMessage.value = 'Нет токена авторизации. Выполните вход заново.'
    return
  }

  const baseStartMinutes = DAY_VIEW_INTERVAL_START * DAY_VIEW_INTERVAL_MINUTES
  const endLimitMinutes = (DAY_VIEW_INTERVAL_START + DAY_VIEW_INTERVAL_COUNT) * DAY_VIEW_INTERVAL_MINUTES
  const nextStartMinutes = clampMinutes(startMinutes, baseStartMinutes, endLimitMinutes - 1)
  const nextEndMinutes = clampMinutes(endMinutes, nextStartMinutes + 1, endLimitMinutes)

  const date = typeof event.startDate === 'string' && event.startDate.trim() ? event.startDate : calendarDate.value
  const startIso = ensureIsoSeconds(`${date}T${minutesToTime(nextStartMinutes)}`)
  const endIso = ensureIsoSeconds(`${date}T${minutesToTime(nextEndMinutes)}`)

  const sameStart = ensureIsoSeconds(event.startIso) === startIso
  const sameEnd = ensureIsoSeconds(event.endIso) === endIso
  if (sameStart && sameEnd) {
    return
  }

  eventUpdating.value = true
  errorMessage.value = ''

  try {
    const headers = new Headers({
      Accept: '*/*',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.value}`,
    })

    const body = {
      id: eventId,
      masterId: Number(event.masterId),
      masterName: String(event.masterName ?? ''),
      locationId: Number(event.locationId) || null,
      nameLocation: String(event.nameLocation ?? ''),
      start_event: startIso,
      finish_event: endIso,
      subject: String(event.subject ?? ''),
      description: String(event.description ?? ''),
      status: String(event.status ?? ''),
      color: normalizeEventColor(event.color),
    }

    const response = await fetch(SCHEDULE_EVENTS_API_URL, {
      method: 'PUT',
      credentials: 'include',
      headers,
      body: JSON.stringify(body),
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось обновить событие')
    }

    await loadMonthEvents(calendarDate.value, { force: true })
  } catch (error) {
    errorMessage.value =
      error instanceof Error ? error.message : 'Не удалось обновить событие'
  } finally {
    eventUpdating.value = false
  }
}

function onDayEventResizeStart(event, handle, mouseEvent) {
  if (eventUpdating.value || savingEvent.value || deleting.value || loading.value) {
    return
  }
  if (mouseEvent?.button !== 0) {
    return
  }

  const container = mouseEvent?.currentTarget?.closest?.('.scheduler-day-layer')
  if (!container) {
    return
  }

  const rect = container.getBoundingClientRect()
  if (!rect || rect.height <= 0) {
    return
  }

  const baseStartMinutes = DAY_VIEW_INTERVAL_START * DAY_VIEW_INTERVAL_MINUTES
  const endLimitMinutes = (DAY_VIEW_INTERVAL_START + DAY_VIEW_INTERVAL_COUNT) * DAY_VIEW_INTERVAL_MINUTES
  const startMinutesRaw = Number(event?.viewStartMinutes ?? event?.startMinutes)
  const endMinutesRaw = Number(event?.viewEndMinutes ?? event?.endMinutes)
  if (!Number.isFinite(startMinutesRaw) || !Number.isFinite(endMinutesRaw)) {
    return
  }

  const eventId = Number(event?.id)
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return
  }

  const startMinutes = clampMinutes(startMinutesRaw, baseStartMinutes, endLimitMinutes - 1)
  const endMinutes = clampMinutes(endMinutesRaw, startMinutes + 1, endLimitMinutes)

  isResizingEvent.value = true
  resizeSourceEvent.value = event
  resizeHandle.value = handle === 'top' ? 'top' : 'bottom'
  resizeContainerRect.value = rect
  resizeStartMinutesInitial.value = startMinutes
  resizeEndMinutesInitial.value = endMinutes
  resizePreview.value = {
    eventId,
    startMinutes,
    endMinutes,
  }

  window.addEventListener('mousemove', onDayEventResizeMove)
  window.addEventListener('mouseup', onDayEventResizeEnd)
  window.addEventListener('blur', onDayEventResizeEnd)
}

function onDayEventResizeMove(mouseEvent) {
  if (!isResizingEvent.value || !resizeSourceEvent.value || !resizeContainerRect.value || !resizePreview.value) {
    return
  }

  const baseStartMinutes = DAY_VIEW_INTERVAL_START * DAY_VIEW_INTERVAL_MINUTES
  const endLimitMinutes = (DAY_VIEW_INTERVAL_START + DAY_VIEW_INTERVAL_COUNT) * DAY_VIEW_INTERVAL_MINUTES
  const minutes = getPreciseMinutesFromMouse(mouseEvent, resizeContainerRect.value)

  if (resizeHandle.value === 'top') {
    const nextStart = clampMinutes(minutes, baseStartMinutes, resizeEndMinutesInitial.value - 1)
    resizePreview.value.startMinutes = nextStart
    return
  }

  const nextEnd = clampMinutes(minutes, resizeStartMinutesInitial.value + 1, endLimitMinutes)
  resizePreview.value.endMinutes = nextEnd
}

function onDayEventResizeEnd() {
  if (!isResizingEvent.value) {
    return
  }

  window.removeEventListener('mousemove', onDayEventResizeMove)
  window.removeEventListener('mouseup', onDayEventResizeEnd)
  window.removeEventListener('blur', onDayEventResizeEnd)

  const event = resizeSourceEvent.value
  const preview = resizePreview.value
  const initialStart = resizeStartMinutesInitial.value
  const initialEnd = resizeEndMinutesInitial.value

  isResizingEvent.value = false
  resizeSourceEvent.value = null
  resizeContainerRect.value = null
  resizePreview.value = null

  lastDragDropAt = Date.now()

  if (!event || !preview) {
    return
  }

  const changed =
    Math.round(Number(preview.startMinutes)) !== Math.round(Number(initialStart)) ||
    Math.round(Number(preview.endMinutes)) !== Math.round(Number(initialEnd))
  if (!changed) {
    return
  }

  void updateEventViaResize(event, preview.startMinutes, preview.endMinutes)
}

async function onEventDropOnMonth(date, domEvent) {
  domEvent?.preventDefault?.()
  domEvent?.stopPropagation?.()
  lastDragDropAt = Date.now()
  await updateEventViaDrag({ targetDate: date })
}

async function onEventDropOnSchedulerCell(masterId, date, domEvent) {
  domEvent?.preventDefault?.()
  domEvent?.stopPropagation?.()
  lastDragDropAt = Date.now()
  await updateEventViaDrag({ targetDate: date, targetMasterId: masterId })
}

async function onEventDropOnDay(domEvent) {
  domEvent?.preventDefault?.()
  domEvent?.stopPropagation?.()
  lastDragDropAt = Date.now()
  const snappedMinutes = getSnappedMinutesFromMouse(domEvent)
  await updateEventViaDrag({ targetDate: calendarDate.value, targetStartMinutes: snappedMinutes })
}

function normalizeHexColor(value) {
  const raw = typeof value === 'string' ? value.trim() : ''
  if (!raw) {
    return ''
  }
  const hex = raw.startsWith('#') ? raw.slice(1) : raw
  if (/^[0-9a-fA-F]{3}$/.test(hex)) {
    const expanded = hex
      .split('')
      .map((char) => `${char}${char}`)
      .join('')
    return `#${expanded.toUpperCase()}`
  }
  if (/^[0-9a-fA-F]{6}$/.test(hex)) {
    return `#${hex.toUpperCase()}`
  }
  return ''
}

function getContrastingTextColor(color) {
  const normalized = normalizeHexColor(color).replace('#', '')
  if (normalized.length !== 6) {
    return '#ffffff'
  }

  const r = Number.parseInt(normalized.slice(0, 2), 16)
  const g = Number.parseInt(normalized.slice(2, 4), 16)
  const b = Number.parseInt(normalized.slice(4, 6), 16)
  if (!Number.isFinite(r) || !Number.isFinite(g) || !Number.isFinite(b)) {
    return '#ffffff'
  }

  const yiq = (r * 299 + g * 587 + b * 114) / 1000
  return yiq >= 140 ? '#000000' : '#ffffff'
}

function normalizeEventColor(rawColor) {
  return normalizeHexColor(rawColor) || DEFAULT_EVENT_COLOR
}

function toNormalizedEvents(list) {
  if (!Array.isArray(list)) {
    return []
  }

  return list
    .map((raw) => {
      if (!raw || typeof raw !== 'object') {
        return null
      }

      const startIso = typeof raw.start_event === 'string' ? raw.start_event : ''
      const endIso = typeof raw.finish_event === 'string' ? raw.finish_event : ''
      const startDate = startIso.slice(0, 10)
      const startTime = startIso.slice(11, 16)
      const endTime = endIso.slice(11, 16)

      const startMinutes = parseTimeToMinutes(startTime)
      const endMinutes = parseTimeToMinutes(endTime)
      if (startMinutes === null || endMinutes === null) {
        return null
      }

      let durationMinutes = endMinutes - startMinutes
      if (durationMinutes <= 0) {
        durationMinutes = 15
      }

      const masterId = Number(raw.masterId)
      if (!Number.isFinite(masterId)) {
        return null
      }

      const color = normalizeEventColor(raw.color)
      return {
        id: Number(raw.id) || `${masterId}-${startIso}`,
        masterId,
        masterName: String(raw.masterName ?? ''),
        locationId: Number(raw.locationId) || null,
        nameLocation: String(raw.nameLocation ?? ''),
        startIso,
        endIso,
        startDate,
        startTime,
        endTime,
        startMinutes,
        endMinutes,
        durationMinutes,
        subject: String(raw.subject ?? ''),
        description: String(raw.description ?? ''),
        status: String(raw.status ?? ''),
        color,
        textColor: getContrastingTextColor(color),
      }
    })
    .filter(Boolean)
}

async function loadMonthEvents(dateString, { force = false } = {}) {
  const monthKey = getMonthKey(dateString)
  if (!monthKey) {
    return
  }
  if (!force && loadedMonth.value === monthKey) {
    return
  }

  const requestId = (fetchSequence += 1)
  loading.value = true
  errorMessage.value = ''

  try {
    const monthStart = getMonthStartDate(dateString)
    const url = `${SCHEDULE_EVENTS_API_URL}?dateTime=${encodeURIComponent(monthStart)}`

    const headers = new Headers({
      Accept: 'application/json, text/plain, */*',
    })

    if (token.value) {
      headers.set('Authorization', `Bearer ${token.value}`)
    }

    const response = await fetch(url, {
      method: 'GET',
      credentials: 'include',
      headers,
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось получить события')
    }

    const data = text ? JSON.parse(text) : []
    if (requestId !== fetchSequence) {
      return
    }

    monthEvents.value = toNormalizedEvents(data)
    loadedMonth.value = monthKey
  } catch (error) {
    if (requestId !== fetchSequence) {
      return
    }
    monthEvents.value = []
    loadedMonth.value = ''
    errorMessage.value =
      error instanceof Error ? error.message : 'Не удалось получить события'
  } finally {
    if (requestId === fetchSequence) {
      loading.value = false
    }
  }
}

async function loadLocations() {
  locationsLoading.value = true
  locationsErrorMessage.value = ''

  try {
    const headers = new Headers({
      Accept: 'application/json, text/plain, */*',
    })

    const response = await fetch(LOCATIONS_API_URL, {
      method: 'GET',
      credentials: 'include',
      headers,
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось получить локации')
    }

    const data = text ? JSON.parse(text) : []
    locations.value = Array.isArray(data) ? data : []
  } catch (error) {
    locations.value = []
    locationsErrorMessage.value =
      error instanceof Error ? error.message : 'Не удалось получить локации'
  } finally {
    locationsLoading.value = false
  }
}

async function loadUsers() {
  usersLoading.value = true
  usersErrorMessage.value = ''

  try {
    const headers = new Headers({
      Accept: 'application/json, text/plain, */*',
    })

    const response = await fetch(USERS_API_URL, {
      method: 'GET',
      credentials: 'include',
      headers,
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось получить пользователей')
    }

    const data = text ? JSON.parse(text) : []
    users.value = Array.isArray(data) ? data : []
  } catch (error) {
    users.value = []
    usersErrorMessage.value =
      error instanceof Error ? error.message : 'Не удалось получить пользователей'
  } finally {
    usersLoading.value = false
  }
}

const VIEW_OPTIONS = [
  { label: 'Месяц', value: 'month' },
  { label: 'Неделя', value: 'week' },
  { label: 'День', value: 'day' },
]

const calendarCellWidth = computed(() => {
  switch (calendarView.value) {
    case 'month':
      return 90
    case 'week':
      return 160
    default:
      return 220
  }
})

const resources = computed(() => {
  const map = new Map()
  for (const event of monthEvents.value) {
    const label = (event.masterName || `#${event.masterId}`).trim()
    if (!map.has(event.masterId)) {
      map.set(event.masterId, { id: event.masterId, label })
    }
  }

  return [...map.values()].sort((a, b) =>
    a.label.localeCompare(b.label, 'ru', { sensitivity: 'base' }),
  )
})

const calendarResources = computed(() => resources.value)

const dayTitle = computed(() => formatRussianDateTitle(calendarDate.value))

const eventsByDate = computed(() => {
  const map = new Map()

  for (const event of monthEvents.value) {
    const list = map.get(event.startDate) ?? []
    list.push(event)
    map.set(event.startDate, list)
  }

  for (const list of map.values()) {
    list.sort(
      (a, b) =>
        a.startMinutes - b.startMinutes ||
        a.endMinutes - b.endMinutes ||
        String(a.subject).localeCompare(String(b.subject), 'ru', { sensitivity: 'base' }),
    )
  }

  return map
})

const eventsByResourceAndDate = computed(() => {
  const map = new Map()

  for (const event of monthEvents.value) {
    let byDate = map.get(event.masterId)
    if (!byDate) {
      byDate = new Map()
      map.set(event.masterId, byDate)
    }

    const dateKey = event.startDate
    const list = byDate.get(dateKey) ?? []
    list.push(event)
    byDate.set(dateKey, list)
  }

  for (const byDate of map.values()) {
    for (const list of byDate.values()) {
      list.sort(
        (a, b) =>
          a.startMinutes - b.startMinutes ||
          a.endMinutes - b.endMinutes ||
          String(a.subject).localeCompare(String(b.subject), 'ru', { sensitivity: 'base' }),
      )
    }
  }

  return map
})

function getEventsForCell(masterId, date) {
  return eventsByResourceAndDate.value.get(masterId)?.get(date) ?? []
}

function getEventsForDate(date) {
  return eventsByDate.value.get(date) ?? []
}

function showDayIntervalLabel(timestamp) {
  return timestamp?.minute === 0
}

function layoutDayEvents(events) {
  if (!Array.isArray(events) || events.length === 0) {
    return []
  }

  const startLimit = 9 * 60
  const endLimit = 20 * 60

  const clipped = events
    .filter((event) => event.endMinutes > startLimit && event.startMinutes < endLimit)
    .map((event) => {
      const viewStartMinutes = Math.max(startLimit, event.startMinutes)
      const viewEndMinutes = Math.min(endLimit, event.endMinutes)
      return {
        ...event,
        viewStartMinutes,
        viewEndMinutes,
        viewStartTime: minutesToTime(viewStartMinutes),
        viewDurationMinutes: Math.max(1, viewEndMinutes - viewStartMinutes),
      }
    })
    .sort((a, b) => a.viewStartMinutes - b.viewStartMinutes || a.viewEndMinutes - b.viewEndMinutes)

  const positioned = []
  let cluster = []
  let clusterEnd = -1
  let clusterMax = 0
  let active = []

  const finalizeCluster = () => {
    if (cluster.length === 0) {
      return
    }
    const laneCount = Math.max(1, clusterMax)
    positioned.push(...cluster.map((event) => ({ ...event, laneCount })))
    cluster = []
    clusterEnd = -1
    clusterMax = 0
    active = []
  }

  for (const event of clipped) {
    if (cluster.length > 0 && event.viewStartMinutes >= clusterEnd) {
      finalizeCluster()
    }

    active = active.filter((entry) => entry.endMinutes > event.viewStartMinutes)
    const used = new Set(active.map((entry) => entry.lane))
    let lane = 0
    while (used.has(lane)) {
      lane += 1
    }

    active.push({ lane, endMinutes: event.viewEndMinutes })
    cluster.push({ ...event, lane })

    clusterEnd = Math.max(clusterEnd, event.viewEndMinutes)
    clusterMax = Math.max(clusterMax, active.length, lane + 1)
  }

  finalizeCluster()
  return positioned
}

const dayEventsSingleColumn = computed(() =>
  layoutDayEvents(getEventsForDate(calendarDate.value)),
)

function getDayEventsForColumn() {
  return dayEventsSingleColumn.value
}

function dayEventStyle(event, scope) {
  const preview = resizePreview.value && Number(resizePreview.value?.eventId) === Number(event?.id) ? resizePreview.value : null
  const startTime = preview ? minutesToTime(preview.startMinutes) : event.viewStartTime
  const durationMinutes = preview
    ? Math.max(1, Number(preview.endMinutes) - Number(preview.startMinutes))
    : event.viewDurationMinutes
  const top = scope?.timeStartPos?.(startTime) ?? 0
  const height = scope?.timeDurationHeight?.(durationMinutes) ?? 0

  const laneCount = Number(event.laneCount) || 1
  const lane = Number(event.lane) || 0
  const laneWidth = 100 / Math.max(1, laneCount)
  const leftPercent = laneWidth * lane

  return {
    top: `${Math.max(0, Math.round(Number(top) || 0))}px`,
    height: `${Math.max(18, Math.round(Number(height) || 0))}px`,
    left: `calc(${leftPercent}% + 2px)`,
    width: `calc(${laneWidth}% - 4px)`,
    backgroundColor: event.color,
    color: event.textColor,
  }
}

function openEvent(event) {
  activeEvent.value = event
  eventDialogOpen.value = true
}

function editActiveEvent() {
  const eventId = Number(activeEvent.value?.id)
  if (!Number.isFinite(eventId) || eventId <= 0) {
    return
  }
  eventFormMode.value = 'edit'
  eventFormErrorMessage.value = ''
  eventForm.value = {
    id: eventId,
    masterId: Number(activeEvent.value?.masterId) || null,
    locationId: Number(activeEvent.value?.locationId) || null,
    start: isoToDatetimeLocal(activeEvent.value?.startIso),
    end: isoToDatetimeLocal(activeEvent.value?.endIso),
    subject: String(activeEvent.value?.subject ?? ''),
    description: String(activeEvent.value?.description ?? ''),
    status: String(activeEvent.value?.status ?? 'Свободен') || 'Свободен',
  }
  eventDialogOpen.value = false
  eventFormOpen.value = true
}

function deleteActiveEvent() {
  deleteErrorMessage.value = ''
  deleteConfirmOpen.value = true
}

async function confirmDeleteActiveEvent() {
  const eventId = Number(activeEvent.value?.id)
  if (!Number.isFinite(eventId) || eventId <= 0) {
    deleteErrorMessage.value = 'Не удалось определить ID события для удаления.'
    return
  }
  if (!token.value) {
    deleteErrorMessage.value = 'Нет токена авторизации. Выполните вход заново.'
    return
  }

  deleting.value = true
  deleteErrorMessage.value = ''

  try {
    const url = `${SCHEDULE_EVENTS_API_URL}/${encodeURIComponent(String(eventId))}`
    const headers = new Headers({
      Accept: '*/*',
      Authorization: `Bearer ${token.value}`,
    })

    const response = await fetch(url, {
      method: 'DELETE',
      credentials: 'include',
      headers,
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось удалить событие')
    }

    monthEvents.value = monthEvents.value.filter((event) => Number(event.id) !== eventId)
    deleteConfirmOpen.value = false
    eventDialogOpen.value = false
    activeEvent.value = null
  } catch (error) {
    deleteErrorMessage.value =
      error instanceof Error ? error.message : 'Не удалось удалить событие'
  } finally {
    deleting.value = false
  }
}

function openCreateEventForm({ date, masterId = null, startMinutes = null } = {}) {
  const dateString = typeof date === 'string' && date.trim() ? date.trim() : calendarDate.value
  const normalizedMasterId = Number(masterId)
  const masterValue =
    Number.isFinite(normalizedMasterId) && normalizedMasterId > 0
      ? normalizedMasterId
      : null
  const startBaseMinutes = DAY_VIEW_INTERVAL_START * DAY_VIEW_INTERVAL_MINUTES
  const startValue = Number.isFinite(startMinutes) ? Math.max(0, Math.round(startMinutes)) : startBaseMinutes
  const startTime = minutesToTime(startValue)
  const endTime = minutesToTime(startValue + DEFAULT_NEW_EVENT_DURATION_MINUTES)

  eventFormMode.value = 'create'
  eventFormErrorMessage.value = ''
  eventForm.value = {
    ...createEmptyEventForm(),
    masterId: masterValue,
    start: `${dateString}T${startTime}`,
    end: `${dateString}T${endTime}`,
  }
  eventFormOpen.value = true
}

function openCreateEventFromMonth(date) {
  if (shouldIgnoreSlotClick()) {
    return
  }
  openCreateEventForm({ date })
}

function openCreateEventFromSchedulerCell(masterId, date) {
  if (shouldIgnoreSlotClick()) {
    return
  }
  openCreateEventForm({ date, masterId })
}

function openCreateEventFromDay(mouseEvent) {
  if (shouldIgnoreSlotClick()) {
    return
  }

  const snappedMinutes = getSnappedMinutesFromMouse(mouseEvent)
  openCreateEventForm({ date: calendarDate.value, startMinutes: snappedMinutes })
}

async function saveEventForm() {
  if (savingEvent.value) {
    return
  }

  eventFormErrorMessage.value = ''
  const payloadId = eventFormMode.value === 'edit' ? Number(eventForm.value?.id) : 0
  const masterId = Number(eventForm.value?.masterId)
  const locationId = Number(eventForm.value?.locationId)
  const startIso = ensureIsoSeconds(eventForm.value?.start)
  const endIso = ensureIsoSeconds(eventForm.value?.end)
  const status = String(eventForm.value?.status ?? '').trim()

  if (!token.value) {
    eventFormErrorMessage.value = 'Нет токена авторизации. Выполните вход заново.'
    return
  }
  if (eventFormMode.value === 'edit' && (!Number.isFinite(payloadId) || payloadId <= 0)) {
    eventFormErrorMessage.value = 'Не удалось определить ID события для редактирования.'
    return
  }
  if (!Number.isFinite(masterId) || masterId <= 0) {
    eventFormErrorMessage.value = 'Выберите мастера.'
    return
  }
  if (!Number.isFinite(locationId) || locationId <= 0) {
    eventFormErrorMessage.value = 'Выберите локацию.'
    return
  }
  if (!startIso || !endIso) {
    eventFormErrorMessage.value = 'Укажите начало и окончание.'
    return
  }
  const startDate = new Date(startIso)
  const endDate = new Date(endIso)
  if (Number.isNaN(startDate.getTime()) || Number.isNaN(endDate.getTime())) {
    eventFormErrorMessage.value = 'Некорректная дата/время.'
    return
  }
  if (endDate.getTime() <= startDate.getTime()) {
    eventFormErrorMessage.value = 'Окончание должно быть позже начала.'
    return
  }
  if (!status) {
    eventFormErrorMessage.value = 'Выберите статус.'
    return
  }

  const user = users.value.find((entry) => Number(entry?.id) === masterId)
  const location = locations.value.find((entry) => Number(entry?.id) === locationId)
  const masterName = String(user?.usersName ?? '').trim()
  const nameLocation = String(location?.nameLocation ?? '').trim()
  const color = normalizeEventColor(location?.color)

  if (!masterName) {
    eventFormErrorMessage.value = 'Не удалось определить имя мастера.'
    return
  }
  if (!nameLocation) {
    eventFormErrorMessage.value = 'Не удалось определить название локации.'
    return
  }

  const body = {
    id: eventFormMode.value === 'edit' ? payloadId : 0,
    masterId,
    masterName,
    locationId,
    nameLocation,
    start_event: startIso,
    finish_event: endIso,
    subject: String(eventForm.value?.subject ?? ''),
    description: String(eventForm.value?.description ?? ''),
    status,
    color,
  }

  savingEvent.value = true

  try {
    const headers = new Headers({
      Accept: 'application/json, text/plain, */*',
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token.value}`,
    })

    const response = await fetch(SCHEDULE_EVENTS_API_URL, {
      method: eventFormMode.value === 'edit' ? 'PUT' : 'POST',
      credentials: 'include',
      headers,
      body: JSON.stringify(body),
    })

    const text = await response.text()
    if (!response.ok) {
      throw new Error(text || response.statusText || 'Не удалось сохранить событие')
    }

    eventFormOpen.value = false
    await loadMonthEvents(calendarDate.value, { force: true })
  } catch (error) {
    eventFormErrorMessage.value =
      error instanceof Error ? error.message : 'Не удалось сохранить событие'
  } finally {
    savingEvent.value = false
  }
}

function goToday() {
  calendarDate.value = toIsoDate(new Date())
}

function prevPeriod() {
  if (calendarView.value === 'month') {
    calendarDate.value = addMonths(calendarDate.value, -1)
    return
  }
  if (calendarView.value === 'week') {
    calendarDate.value = addDays(calendarDate.value, -7)
    return
  }
  calendarDate.value = addDays(calendarDate.value, -1)
}

function nextPeriod() {
  if (calendarView.value === 'month') {
    calendarDate.value = addMonths(calendarDate.value, 1)
    return
  }
  if (calendarView.value === 'week') {
    calendarDate.value = addDays(calendarDate.value, 7)
    return
  }
  calendarDate.value = addDays(calendarDate.value, 1)
}

function reload() {
  void loadMonthEvents(calendarDate.value, { force: true })
}

watch(
  () => calendarDate.value,
  (value) => {
    void loadMonthEvents(value)
  },
  { immediate: true },
)

watch(
  () => token.value,
  (value, oldValue) => {
    if (value && value !== oldValue) {
      void loadMonthEvents(calendarDate.value, { force: true })
    }
  },
)

onMounted(() => {
  void loadLocations()
  void loadUsers()
})

onBeforeUnmount(() => {
  window.removeEventListener('mousemove', onDayEventResizeMove)
  window.removeEventListener('mouseup', onDayEventResizeEnd)
  window.removeEventListener('blur', onDayEventResizeEnd)
})
</script>

<template>
  <section class="scheduler-page">
    <header class="scheduler-page__header">
      <div class="scheduler-page__controls">
        <QBtn dense flat icon="chevron_left" :disable="loading" @click="prevPeriod" />
        <QBtn dense flat icon="today" :disable="loading" @click="goToday" />
        <QBtn dense flat icon="chevron_right" :disable="loading" @click="nextPeriod" />

        <QInput
          v-model="calendarDate"
          dense
          outlined
          type="date"
          :disable="loading"
          class="scheduler-page__date"
        />

        <QBtnToggle
          v-model="calendarView"
          dense
          unelevated
          toggle-color="primary"
          color="white"
          text-color="primary"
          :options="VIEW_OPTIONS"
          :disable="loading"
          class="scheduler-page__view"
        />

        <QSpace />

        <QBtn
          dense
          outline
          icon="refresh"
          :loading="loading"
          :disable="!token"
          @click="reload"
        >
          <span class="q-ml-sm">Обновить</span>
        </QBtn>
      </div>

      <QBanner v-if="errorMessage" dense class="scheduler-page__error bg-red-1 text-red-9">
        {{ errorMessage }}
      </QBanner>

      <QBanner v-else-if="!token" dense class="scheduler-page__error bg-amber-1 text-amber-10">
        Нет токена авторизации. Выполните вход заново.
      </QBanner>
    </header>

    <QSeparator class="q-mb-md" />

    <div class="scheduler-page__calendar-wrapper">
      <QCalendarMonth
        v-if="calendarView === 'month'"
        v-model="calendarDate"
        locale="ru-RU"
        :weekdays="WEEKDAYS_MONDAY"
        bordered
        animated
        hoverable
        focusable
        :day-min-height="110"
      >
        <template #day="{ scope }">
          <div
            class="scheduler-month-cell"
            @click="openCreateEventFromMonth(scope.timestamp.date)"
            @dragover="onSlotDragOver"
            @drop="onEventDropOnMonth(scope.timestamp.date, $event)"
          >
            <div
              v-for="event in getEventsForDate(scope.timestamp.date).slice(0, 3)"
              :key="event.id"
              class="scheduler-event scheduler-event--compact"
              :style="{ backgroundColor: event.color, color: event.textColor }"
              @click.stop="openEvent(event)"
              draggable="true"
              @dragstart="onEventDragStart(event, $event)"
              @dragend="onEventDragEnd"
            >
              <div class="scheduler-event__title">
                {{ event.subject || '(без темы)' }}
              </div>
              <div class="scheduler-event__meta">
                {{ event.startTime }}–{{ event.endTime }}
                <span v-if="event.masterName"> • {{ event.masterName }}</span>
              </div>
            </div>

            <div v-if="getEventsForDate(scope.timestamp.date).length > 3" class="scheduler-month-more">
              +{{ getEventsForDate(scope.timestamp.date).length - 3 }}
            </div>
          </div>
        </template>
      </QCalendarMonth>

      <div v-else-if="calendarView === 'day'" class="scheduler-day-wrapper">
        <div class="scheduler-day-title">{{ dayTitle }}</div>

        <QCalendarDay
          v-model="calendarDate"
          class="scheduler-day-calendar"
          locale="ru-RU"
          :weekdays="WEEKDAYS_MONDAY"
          view="day"
          bordered
          animated
          hoverable
          focusable
          no-header
          hour24-format
          :show-interval-label="showDayIntervalLabel"
          :interval-minutes="DAY_VIEW_INTERVAL_MINUTES"
          :interval-start="DAY_VIEW_INTERVAL_START"
          :interval-count="DAY_VIEW_INTERVAL_COUNT"
          :column-count="1"
          :cell-width="calendarCellWidth"
        >
          <template #day-body="{ scope }">
            <div
              class="scheduler-day-layer"
              @click="openCreateEventFromDay($event)"
              @dragover="onSlotDragOver"
              @drop="onEventDropOnDay($event)"
            >
              <div
                v-for="event in getDayEventsForColumn()"
                :key="event.id"
                class="scheduler-event scheduler-day-event"
                :class="{
                  'scheduler-day-event--resizing':
                    resizePreview && Number(resizePreview.eventId) === Number(event.id),
                }"
                :style="dayEventStyle(event, scope)"
                @click.stop="openEvent(event)"
                draggable="true"
                @dragstart="onEventDragStart(event, $event)"
                @dragend="onEventDragEnd"
              >
                <div
                  class="scheduler-day-event__resize scheduler-day-event__resize--top"
                  @mousedown.stop.prevent="onDayEventResizeStart(event, 'top', $event)"
                  @click.stop
                ></div>
                <div
                  class="scheduler-day-event__resize scheduler-day-event__resize--bottom"
                  @mousedown.stop.prevent="onDayEventResizeStart(event, 'bottom', $event)"
                  @click.stop
                ></div>
                <div class="scheduler-event__title">
                  {{ event.subject || '(без темы)' }}
                </div>
                <div class="scheduler-event__meta">
                  <template
                    v-if="resizePreview && Number(resizePreview.eventId) === Number(event.id)"
                  >
                    {{ minutesToTime(resizePreview.startMinutes) }}–{{
                      minutesToTime(resizePreview.endMinutes)
                    }}
                  </template>
                  <template v-else>{{ event.startTime }}–{{ event.endTime }}</template>
                  <span v-if="event.masterName"> • {{ event.masterName }}</span>
                  <span v-if="event.nameLocation"> • {{ event.nameLocation }}</span>
                </div>
              </div>
            </div>
          </template>
        </QCalendarDay>
      </div>

      <QCalendarScheduler
        v-else
        v-model="calendarDate"
        :model-resources="calendarResources"
        locale="ru-RU"
        :weekdays="WEEKDAYS_MONDAY"
        :view="calendarView"
        bordered
        animated
        hoverable
        focusable
        :cell-width="calendarCellWidth"
        :resource-min-height="MIN_RESOURCE_HEIGHT"
      >
        <template #day="{ scope }">
          <div
            class="scheduler-cell"
            @click="openCreateEventFromSchedulerCell(scope.resource.id, scope.timestamp.date)"
            @dragover="onSlotDragOver"
            @drop="onEventDropOnSchedulerCell(scope.resource.id, scope.timestamp.date, $event)"
          >
            <div
              v-for="event in getEventsForCell(scope.resource.id, scope.timestamp.date)"
              :key="event.id"
              class="scheduler-event"
              :style="{ backgroundColor: event.color, color: event.textColor }"
              @click.stop="openEvent(event)"
              draggable="true"
              @dragstart="onEventDragStart(event, $event)"
              @dragend="onEventDragEnd"
            >
              <div class="scheduler-event__title">
                {{ event.subject || '(без темы)' }}
              </div>
              <div class="scheduler-event__meta">
                {{ event.startTime }}–{{ event.endTime }}
                <span v-if="event.nameLocation"> • {{ event.nameLocation }}</span>
              </div>
            </div>
          </div>
        </template>
      </QCalendarScheduler>
    </div>

    <QDialog v-model="eventDialogOpen">
      <QCard class="scheduler-dialog">
        <QCardSection class="scheduler-dialog__header row items-center">
          <div class="text-h6">{{ activeEvent?.subject || '(без темы)' }}</div>
          <QSpace />
          <QBtn icon="edit" flat round dense color="white" @click="editActiveEvent" />
          <QBtn icon="delete" flat round dense color="white" @click="deleteActiveEvent" />
          <QBtn v-close-popup icon="close" flat round dense color="white" />
        </QCardSection>

        <QCardSection>
          <div class="scheduler-dialog__row">
            <span class="scheduler-dialog__label">Мастер:</span>
            <span>{{ activeEvent?.masterName || '—' }}</span>
          </div>
          <div class="scheduler-dialog__row">
            <span class="scheduler-dialog__label">Локация:</span>
            <span>{{ activeEvent?.nameLocation || '-' }}</span>
          </div>
          <div class="scheduler-dialog__row">
            <span class="scheduler-dialog__label">Начало:</span>
            <span>{{ formatIsoDateTime(activeEvent?.startIso) }}</span>
          </div>
          <div class="scheduler-dialog__row">
            <span class="scheduler-dialog__label">Окончание:</span>
            <span>{{ formatIsoDateTime(activeEvent?.endIso) }}</span>
          </div>
          <div class="scheduler-dialog__row">
            <span class="scheduler-dialog__label">Статус:</span>
            <span>{{ activeEvent?.status || '-' }}</span>
          </div>
          <div v-if="activeEvent?.description" class="q-mt-sm">
            <div class="scheduler-dialog__label">Описание:</div>
            <div class="scheduler-dialog__description">{{ activeEvent.description }}</div>
          </div>
        </QCardSection>

        <QSeparator />

        <QCardSection class="row justify-end">
          <QBtn label="OK" color="primary" unelevated v-close-popup />
        </QCardSection>
      </QCard>
    </QDialog>

    <QDialog v-model="deleteConfirmOpen" persistent>
      <QCard style="min-width: 320px">
        <QCardSection class="text-h6">Хотите удалить?</QCardSection>

        <QCardSection v-if="deleteErrorMessage" class="text-negative q-pt-none">
          {{ deleteErrorMessage }}
        </QCardSection>

        <QSeparator />

        <QCardSection class="row justify-end q-gutter-sm">
          <QBtn flat label="Нет" :disable="deleting" v-close-popup />
          <QBtn
            label="Да"
            color="negative"
            unelevated
            :loading="deleting"
            @click="confirmDeleteActiveEvent"
          />
        </QCardSection>
      </QCard>
    </QDialog>

    <QDialog v-model="eventFormOpen" persistent>
      <QCard class="scheduler-dialog scheduler-form-dialog">
        <QCardSection class="scheduler-dialog__header row items-center">
          <div class="text-h6">
            {{ eventFormMode === 'edit' ? 'Редактирование события' : 'Новое событие' }}
          </div>
          <QSpace />
          <QBtn v-close-popup icon="close" flat round dense color="white" :disable="savingEvent" />
        </QCardSection>

        <QCardSection>
          <QBanner v-if="usersErrorMessage" dense class="bg-amber-1 text-amber-10 q-mb-md">
            {{ usersErrorMessage }}
          </QBanner>

          <QBanner v-if="locationsErrorMessage" dense class="bg-amber-1 text-amber-10 q-mb-md">
            {{ locationsErrorMessage }}
          </QBanner>

          <QBanner v-if="eventFormErrorMessage" dense class="bg-red-1 text-red-9 q-mb-md">
            {{ eventFormErrorMessage }}
          </QBanner>

          <div class="scheduler-form">
            <div class="scheduler-form__row">
              <div class="scheduler-form__label">Тема:</div>
              <div class="scheduler-form__control">
                <QInput v-model="eventForm.subject" dense outlined />
              </div>
            </div>

            <div class="scheduler-form__row">
              <div class="scheduler-form__label">Мастер:</div>
              <div class="scheduler-form__control">
                <QSelect
                  v-model="eventForm.masterId"
                  dense
                  outlined
                  clearable
                  :options="users"
                  option-label="usersName"
                  option-value="id"
                  emit-value
                  map-options
                  :loading="usersLoading"
                />
              </div>
            </div>

            <div class="scheduler-form__row">
              <div class="scheduler-form__label">Локация:</div>
              <div class="scheduler-form__control">
                <QSelect
                  v-model="eventForm.locationId"
                  dense
                  outlined
                  clearable
                  :options="locations"
                  option-label="nameLocation"
                  option-value="id"
                  emit-value
                  map-options
                  :loading="locationsLoading"
                />
              </div>
            </div>

            <div class="scheduler-form__row">
              <div class="scheduler-form__label">Начало:</div>
              <div class="scheduler-form__control">
                <QInput v-model="eventForm.start" dense outlined type="datetime-local" />
              </div>
            </div>

            <div class="scheduler-form__row">
              <div class="scheduler-form__label">Окончание:</div>
              <div class="scheduler-form__control">
                <QInput v-model="eventForm.end" dense outlined type="datetime-local" />
              </div>
            </div>

            <div class="scheduler-form__row">
              <div class="scheduler-form__label">Статус:</div>
              <div class="scheduler-form__control">
                <QSelect v-model="eventForm.status" dense outlined :options="EVENT_STATUS_OPTIONS" />
              </div>
            </div>

            <div class="scheduler-form__row scheduler-form__row--multiline">
              <div class="scheduler-form__label">Описание:</div>
              <div class="scheduler-form__control">
                <QInput v-model="eventForm.description" dense outlined type="textarea" autogrow />
              </div>
            </div>
          </div>
        </QCardSection>

        <QSeparator />

        <QCardSection class="row justify-end q-gutter-sm">
          <QBtn flat label="Отмена" :disable="savingEvent" v-close-popup />
          <QBtn label="Сохранить" color="primary" unelevated :loading="savingEvent" @click="saveEventForm" />
        </QCardSection>
      </QCard>
    </QDialog>
  </section>
</template>

<style scoped>
.scheduler-page__header {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.scheduler-page__controls {
  display: flex;
  align-items: center;
  gap: 8px;
  flex-wrap: wrap;
}

.scheduler-page__date {
  width: 180px;
}

.scheduler-page__view {
  margin-left: 4px;
}

.scheduler-page__error {
  border-radius: 12px;
}

.scheduler-page__calendar-wrapper {
  height: 75vh;
  border-radius: 16px;
  overflow: hidden;
  background: #ffffff;
  box-shadow: 0 10px 24px rgba(15, 23, 42, 0.08);
}

.scheduler-month-cell {
  display: flex;
  flex-direction: column;
  gap: 4px;
  padding: 6px;
  height: 100%;
  overflow: hidden;
  cursor: pointer;
}

.scheduler-month-more {
  font-size: 11px;
  font-weight: 700;
  color: rgba(15, 23, 42, 0.7);
}

.scheduler-day-wrapper {
  height: 100%;
  display: flex;
  flex-direction: column;
  min-height: 0;
}

.scheduler-day-title {
  flex: none;
  padding: 12px 14px 6px;
  font-weight: 800;
  font-size: 16px;
  text-transform: lowercase;
}

.scheduler-day-calendar {
  flex: 1 1 auto;
  min-height: 0;
}

.scheduler-day-layer {
  position: absolute;
  inset: 0;
  z-index: 3;
  cursor: pointer;
  pointer-events: auto;
}

.scheduler-day-event {
  position: absolute;
  pointer-events: auto;
  user-select: none;
}

.scheduler-day-event__resize {
  position: absolute;
  left: 0;
  right: 0;
  height: 10px;
  cursor: ns-resize;
  z-index: 4;
}

.scheduler-day-event__resize--top {
  top: -2px;
}

.scheduler-day-event__resize--bottom {
  bottom: -2px;
}

.scheduler-day-event__resize::after {
  content: '';
  position: absolute;
  left: 50%;
  top: 50%;
  transform: translate(-50%, -50%);
  width: 34px;
  height: 2px;
  border-radius: 999px;
  background: rgba(15, 23, 42, 0.65);
  opacity: 0;
  transition: opacity 0.12s ease;
}

.scheduler-day-event:hover .scheduler-day-event__resize::after,
.scheduler-day-event--resizing .scheduler-day-event__resize::after {
  opacity: 1;
}

.scheduler-cell {
  display: flex;
  flex-direction: column;
  gap: 6px;
  padding: 6px;
  height: 100%;
  overflow: auto;
  cursor: pointer;
}

.scheduler-event {
  border-radius: 8px;
  padding: 4px 8px;
  line-height: 1.1;
  box-shadow: 0 6px 14px rgba(15, 23, 42, 0.2);
  border: 1px solid rgba(15, 23, 42, 0.15);
  cursor: pointer;
  overflow: hidden;
}

.scheduler-event--compact {
  padding: 3px 6px;
  box-shadow: 0 4px 10px rgba(15, 23, 42, 0.18);
}

.scheduler-event--compact .scheduler-event__title {
  font-size: 11px;
}

.scheduler-event--compact .scheduler-event__meta {
  font-size: 10px;
}

.scheduler-event__title {
  font-weight: 700;
  font-size: 12px;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.scheduler-event__meta {
  font-size: 11px;
  opacity: 0.9;
  white-space: nowrap;
  overflow: hidden;
  text-overflow: ellipsis;
}

.scheduler-dialog {
  width: min(720px, 92vw);
  border-radius: 16px;
  overflow: hidden;
}

.scheduler-dialog__header {
  background: var(--q-primary);
  color: #ffffff;
}

.scheduler-dialog__row {
  display: flex;
  gap: 8px;
  margin-bottom: 6px;
}

.scheduler-dialog__label {
  font-weight: 700;
  color: rgba(15, 23, 42, 0.75);
  min-width: 90px;
}

.scheduler-dialog__description {
  white-space: pre-wrap;
}

.scheduler-form__row {
  display: grid;
  grid-template-columns: 120px minmax(0, 1fr);
  gap: 12px;
  align-items: center;
  margin-bottom: 10px;
}

.scheduler-form__row--multiline {
  align-items: start;
}

.scheduler-form__label {
  font-weight: 700;
  color: rgba(15, 23, 42, 0.75);
  line-height: 1.2;
}

.scheduler-form__row--multiline .scheduler-form__label {
  padding-top: 6px;
}

.scheduler-form__control :deep(.q-field) {
  width: 100%;
}
</style>
