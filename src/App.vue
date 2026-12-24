<script setup>
import { computed, ref, shallowRef, watch } from 'vue'
import { readFile } from './reader.js'
import { prepare, defaultRequired, validate, buildSummary, EDUCATION, DEFAULT_RULES } from './validator.js'

// Hanya pengaturan yang disimpan di browser, data peserta tidak pernah disimpan.
const STORAGE_KEY = 'validator-peserta:pengaturan'
function loadSettings() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEY)) ?? {}
  } catch {
    return {}
  }
}

const fileName = ref('')
const sheets = shallowRef([])
const sheetIndex = ref(0)
const required = ref([])
const saved = loadSettings()
const dashIsEmpty = ref(saved.dashIsEmpty ?? false)
const tab = ref('missing')
const rules = ref({ ...(saved.rules ?? DEFAULT_RULES) })
const needExperience = ref(saved.needExperience ?? true)
const error = ref('')
const loading = ref(false)
const dragging = ref(false)
const copyState = ref('')
const manualCopy = ref(false)

const parsed = computed(() => {
  const sheet = sheets.value[sheetIndex.value]
  if (!sheet) return null
  try {
    return { data: prepare(sheet.rows) }
  } catch (e) {
    return { error: e.message }
  }
})
const data = computed(() => parsed.value?.data ?? null)

const result = computed(() => (data.value ? validate(data.value, { required: required.value, dashIsEmpty: dashIsEmpty.value, rules: rules.value, needExperience: needExperience.value }) : null))
const summary = computed(() => (result.value ? buildSummary(result.value, fileName.value) : ''))
watch(summary, () => { copyState.value = ''; manualCopy.value = false })

const tabs = computed(() => [
  { id: 'missing', label: 'Data kosong', count: result.value?.missing.reduce((n, m) => n + m.fields.length, 0) ?? 0 },
  { id: 'duplicates', label: 'Duplikat', count: result.value?.duplicates.length ?? 0 },
  { id: 'qualification', label: 'Jenjang', count: result.value?.qualification.length ?? 0 },
  { id: 'invalid', label: 'Format & isi', count: result.value?.invalid.length ?? 0 },
])

// Setelah file atau sheet berganti, buka tab pertama yang punya temuan.
watch(data, (d) => {
  required.value = d ? defaultRequired(d.columns) : []
  tab.value = tabs.value.find((t) => t.count)?.id ?? 'missing'
})

watch([rules, dashIsEmpty, needExperience], () => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ rules: rules.value, dashIsEmpty: dashIsEmpty.value, needExperience: needExperience.value }))
  } catch {
    // Penyimpanan browser tidak tersedia; pengaturan berlaku selama halaman terbuka.
  }
}, { deep: true })

function resetSettings() {
  rules.value = { ...DEFAULT_RULES }
  needExperience.value = true
  dashIsEmpty.value = false
}

async function load(file) {
  if (!file) return
  error.value = ''
  loading.value = true
  sheets.value = []
  try {
    const list = await readFile(file)
    fileName.value = file.name
    // Pilih sheet pertama yang punya baris judul peserta.
    const found = list.findIndex((s) => { try { prepare(s.rows); return true } catch { return false } })
    sheetIndex.value = Math.max(found, 0)
    sheets.value = list
  } catch (e) {
    error.value = e.message || 'File tidak bisa dibaca.'
  } finally {
    loading.value = false
  }
}

function onPick(event) {
  load(event.target.files[0])
  event.target.value = ''
}
function onDrop(event) {
  dragging.value = false
  load(event.dataTransfer.files[0])
}
function reset() {
  sheets.value = []
  fileName.value = ''
  error.value = ''
}
async function copy() {
  try {
    await navigator.clipboard.writeText(summary.value)
    copyState.value = 'Tersalin'
    manualCopy.value = false
  } catch {
    manualCopy.value = true
    copyState.value = 'Salin manual dari kotak di bawah'
  }
}
</script>

<template>
  <main class="mx-auto max-w-4xl px-4 py-8 space-y-5">
    <header>
      <h1 class="text-2xl font-bold tracking-tight">Validator Peserta TUK</h1>
      <p class="mt-1 text-sm text-muted">Cek duplikat, data kosong, format, dan syarat jenjang sebelum data dikirim. File diproses di browser ini dan tidak diunggah ke server.</p>
    </header>

    <label
      class="block rounded-lg border-2 border-dashed bg-card p-6 text-center focus-within:border-accent"
      :class="dragging ? 'border-accent' : 'border-line'"
      @dragover.prevent="dragging = true"
      @dragleave="dragging = false"
      @drop.prevent="onDrop"
    >
      <span class="font-semibold text-accent">{{ loading ? 'Membaca file…' : 'Pilih file .xlsx atau .csv' }}</span>
      <span class="block text-sm text-muted">{{ fileName || 'atau tarik file ke sini' }}</span>
      <input type="file" accept=".xlsx,.csv" class="sr-only" @change="onPick" />
    </label>

    <p v-if="error || parsed?.error" role="alert" class="rounded-lg bg-bad-bg p-3 text-sm text-bad">{{ error || parsed.error }}</p>

    <label v-if="sheets.length > 1" class="flex items-center gap-2 text-sm">
      Sheet
      <select v-model.number="sheetIndex" class="rounded border border-line bg-card px-2 py-1">
        <option v-for="(s, i) in sheets" :key="s.name" :value="i">{{ s.name }}</option>
      </select>
    </label>

    <template v-if="result">
      <section class="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-line bg-card p-4">
        <p>
          <strong class="text-2xl tabular-nums">{{ result.problemRows }}</strong>
          <span class="text-muted"> dari {{ result.total }} peserta perlu dicek</span>
        </p>
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-sm text-muted" aria-live="polite">{{ copyState }}</span>
          <button class="rounded-md bg-accent px-4 py-2 text-sm font-semibold text-on-accent" @click="copy">Salin Ringkasan</button>
          <button class="rounded-md border border-line px-3 py-2 text-sm" @click="reset">Hapus file</button>
        </div>
      </section>

      <textarea v-if="manualCopy" readonly :value="summary" rows="10" class="w-full rounded-lg border border-line bg-card p-3 text-sm" @focus="$event.target.select()"></textarea>

      <p v-for="note in result.notes" :key="note" class="rounded-lg bg-warn-bg p-3 text-sm text-warn">{{ note }}</p>

      <details class="rounded-lg border border-line bg-card p-4">
        <summary class="text-sm font-semibold">Kolom wajib ({{ required.length }} dipilih)</summary>
        <div class="mt-3 grid gap-x-4 gap-y-1 text-sm sm:grid-cols-2 md:grid-cols-3">
          <label v-for="c in data.columns.filter((c) => c.key !== 'no')" :key="c.index" class="flex items-center gap-2">
            <input v-model="required" type="checkbox" :value="c.index" class="accent-accent" />
            {{ c.label }}
          </label>
        </div>
        <label class="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm">
          <input v-model="dashIsEmpty" type="checkbox" class="accent-accent" />
          Anggap tanda "-" sebagai kosong
        </label>
      </details>

      <details class="rounded-lg border border-line bg-card p-4">
        <summary class="text-sm font-semibold">Syarat per jenjang</summary>
        <div class="mt-3 grid gap-2 text-sm sm:grid-cols-3">
          <label v-for="level in 9" :key="level" class="flex items-center justify-between gap-2">
            Jenjang {{ level }}
            <select v-model="rules[level]" class="rounded border border-line bg-card px-2 py-1">
              <option :value="undefined">tanpa syarat</option>
              <option v-for="e in EDUCATION" :key="e" :value="e">min. {{ e }}</option>
            </select>
          </label>
        </div>
        <label class="mt-3 flex items-center gap-2 border-t border-line pt-3 text-sm">
          <input v-model="needExperience" type="checkbox" class="accent-accent" />
          Jenjang di bawah 7 wajib punya pengalaman konstruksi (ID E-SIMPAN; tanda "-" dihitung belum punya)
        </label>
        <button class="mt-3 rounded-md border border-line px-3 py-1.5 text-sm" @click="resetSettings">Kembalikan pengaturan bawaan</button>
      </details>

      <nav class="flex flex-wrap gap-2">
        <button
          v-for="t in tabs" :key="t.id" :aria-pressed="tab === t.id"
          class="rounded-md border px-3 py-1.5 text-sm"
          :class="tab === t.id ? 'border-accent bg-accent text-on-accent' : 'border-line bg-card'"
          @click="tab = t.id"
        >{{ t.label }} <span class="tabular-nums font-semibold">{{ t.count }}</span></button>
      </nav>

      <section v-if="tab === 'missing'" class="divide-y divide-line rounded-lg border border-line bg-card">
        <p v-if="!result.missing.length" class="p-4 text-sm text-muted">Semua kolom wajib sudah terisi.</p>
        <div v-for="m in result.missing" :key="m.line" class="p-4">
          <p class="text-sm font-semibold">Baris {{ m.line }} · {{ m.name }}</p>
          <ul class="mt-2 flex flex-wrap gap-1.5">
            <li v-for="f in m.fields" :key="f.cell" class="rounded bg-warn-bg px-2 py-0.5 text-xs text-warn">{{ f.label }} <span class="font-mono">{{ f.cell }}</span></li>
          </ul>
        </div>
      </section>

      <section v-else-if="tab === 'duplicates'" class="divide-y divide-line rounded-lg border border-line bg-card">
        <p v-if="!result.duplicates.length" class="p-4 text-sm text-muted">Tidak ada nama, email, ID_Personal, akun portal, AKun ESimpan, ID IZIN, atau ID E-SIMPAN yang ganda.</p>
        <div v-for="d in result.duplicates" :key="d.field + d.value" class="p-4 text-sm">
          <p class="font-semibold break-all">{{ d.field }} ganda: <span class="text-bad">{{ d.value }}</span></p>
          <p v-for="i in d.items" :key="i.line" class="text-muted">Baris {{ i.line }} · {{ i.name }}</p>
        </div>
      </section>

      <section v-else-if="tab === 'qualification'" class="divide-y divide-line rounded-lg border border-line bg-card">
        <p v-if="!result.qualification.length" class="p-4 text-sm text-muted">Semua peserta memenuhi syarat jenjangnya.</p>
        <div v-for="q in result.qualification" :key="q.cell" class="p-4 text-sm">
          <p class="font-semibold">Baris {{ q.line }} · {{ q.name }}</p>
          <p>{{ q.job }} · jenjang {{ q.level }} · {{ q.requirement }}</p>
          <p class="text-bad">{{ q.problem }} <span class="font-mono">{{ q.cell }}: {{ q.value || '(kosong)' }}</span></p>
        </div>
      </section>

      <section v-else class="divide-y divide-line rounded-lg border border-line bg-card">
        <p v-if="!result.invalid.length" class="p-4 text-sm text-muted">Email, nomor HP, NIK, dan hasil VVA sudah sesuai.</p>
        <div v-for="x in result.invalid" :key="x.cell" class="p-4 text-sm">
          <p class="font-semibold">Baris {{ x.line }} · {{ x.name }}</p>
          <p class="break-all">{{ x.field }} <span class="font-mono text-muted">{{ x.cell }}</span>: <span class="font-mono text-bad">{{ x.value }}</span></p>
          <p class="text-muted">{{ x.problem }}</p>
        </div>
      </section>
    </template>
  </main>
</template>
