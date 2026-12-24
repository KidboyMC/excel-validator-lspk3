import { NUMERIC_MARK } from './reader.js'

const key = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')

function cellText(value) {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString().slice(0, 10)
  return String(value).replaceAll(NUMERIC_MARK, '').trim()
}

export function columnLetter(index) {
  let n = index + 1
  let out = ''
  while (n > 0) {
    out = String.fromCharCode(65 + ((n - 1) % 26)) + out
    n = Math.floor((n - 1) / 26)
  }
  return out
}

/** Cari baris header, lalu buang baris nomor "(0) (1) …" dan baris kosong. */
const COLUMN_NUMBER = /^(\(\d+\)|-\d+|0)$/
export function prepare(rawRows) {
  const headerIndex = rawRows.slice(0, 15).findIndex((r) => {
    const keys = r.map((c) => key(cellText(c)))
    return keys.includes('nama') && (keys.includes('email') || keys.includes('idpersonal'))
  })
  if (headerIndex < 0) {
    throw new Error('Baris judul tidak ditemukan. Pastikan ada kolom "nama" dan "email" atau "ID_Personal".')
  }

  const header = rawRows[headerIndex].map(cellText)
  const seen = {}
  const columns = header.map((title, index) => {
    const base = title || `Kolom ${columnLetter(index)}`
    seen[base] = (seen[base] || 0) + 1
    return { index, key: key(title), named: title !== '', letter: columnLetter(index), label: seen[base] > 1 ? `${base} (${seen[base]})` : base }
  })
  const noIndex = columns.find((c) => c.key === 'no')?.index

  const rows = []
  rawRows.slice(headerIndex + 1).forEach((raw, i) => {
    const cells = columns.map((c) => cellText(raw[c.index]))
    const filled = cells.filter((v, j) => v !== '' && j !== noIndex)
    if (filled.length === 0 || filled.every((v) => COLUMN_NUMBER.test(v))) return
    const numeric = columns.map((c) => typeof raw[c.index] === 'string' && raw[c.index].startsWith(NUMERIC_MARK))
    rows.push({ line: headerIndex + i + 2, cells, numeric })
  })

  return { columns, rows }
}

/** Default kolom wajib: dari "nama" sampai "AKUN APL". */
export function defaultRequired(columns) {
  const start = columns.findIndex((c) => c.key === 'nama')
  const end = columns.findIndex((c) => c.key === 'akunapl')
  return columns.filter((c, i) => c.named && c.key !== 'no' && (end < 0 || (i >= start && i <= end))).map((c) => c.index)
}

export const EDUCATION = ['SD', 'SMP', 'SMA/SMK', 'D1', 'D2', 'D3', 'D4/S1', 'S2', 'S3']
export const DEFAULT_RULES = { 1: 'SMA/SMK', 2: 'SMA/SMK', 3: 'SMA/SMK', 4: 'SMA/SMK', 5: 'SMA/SMK', 6: 'SMA/SMK', 7: 'D4/S1', 8: 'S2', 9: 'S2' }

/** Tingkat pendidikan dibaca dari awal teks, jadi "S1 Teknik Sipil" atau "D4/S1" tetap dikenali. */
const EDUCATION_PATTERNS = [
  ['SD', /^SD/], ['SMP', /^(SMP|SLTP|MTS)/], ['SMA/SMK', /^(SMA|SMK|SMU|SLTA|STM|MA)/],
  ['D4/S1', /^(D[ -]?(4|IV)|S[ -]?1)/], ['D3', /^D[ -]?(3|III)/], ['D2', /^D[ -]?(2|II)/], ['D1', /^D[ -]?(1|I)/],
  ['S2', /^S[ -]?2/], ['S3', /^S[ -]?3/],
]

export function educationRank(value) {
  const v = value.toUpperCase().replaceAll('.', '').trim()
  const found = EDUCATION_PATTERNS.find(([, pattern]) => {
    const match = v.match(pattern)
    return match && !/[A-Z0-9]/.test(v.charAt(match[0].length))
  })
  return found ? EDUCATION.indexOf(found[0]) : null
}

const DUPLICATE_RULES = [
  { key: 'nama', label: 'Nama', normalize: (v) => v.toUpperCase().replace(/[.,]+$/, '').replace(/\s+/g, ' ') },
  { key: 'email', label: 'Email', normalize: (v) => v.toLowerCase() },
  { key: 'idpersonal', label: 'ID_Personal', normalize: (v) => v.replace(/[\s'.-]/g, '') },
  { key: 'emailportalyopmail', label: 'Akun portal', normalize: (v) => v.toLowerCase() },
  { key: 'akunesimpan', label: 'AKun ESimpan', normalize: (v) => v.replace(/[\s'.-]/g, '').toUpperCase() },
  { key: 'idizin', label: 'ID IZIN', normalize: (v) => v.toUpperCase().replace(/\s/g, '') },
  { key: 'idesimpan', label: 'ID E-SIMPAN', normalize: (v) => v.replace(/\s/g, '') },
]

const EMAIL = /^[^\s@,;]+@[^\s@,;.]+(\.[^\s@,;.]+)+$/

export function checkPhone(value) {
  const digits = value.replace(/[\s().-]/g, '').replace(/^\+/, '')
  if (!/^\d+$/.test(digits)) return 'berisi karakter selain angka'
  if (/^(08|62)/.test(digits)) {
    const length = digits.replace(/^620?/, '0').length
    return length >= 10 && length <= 13 ? null : `panjangnya ${length} digit, seharusnya 10-13`
  }
  return digits.startsWith('8') ? 'tidak diawali 08/62 (angka 0 di depan mungkin hilang)' : 'tidak diawali 08/62'
}

export const mask = (v) => (v.length > 8 ? v.slice(0, 4) + '•'.repeat(v.length - 8) + v.slice(-4) : '•'.repeat(v.length))

// Kolom yang nilainya disamarkan di ringkasan karena berisi NIK.
const SENSITIVE = ['idpersonal', 'akunesimpan']
const SCIENTIFIC = /^\d+([.,]\d+)?e\+?\d+$/i

export function validate({ columns, rows }, { required, dashIsEmpty = false, rules = DEFAULT_RULES, needExperience = true }) {
  const col = (k) => columns.find((c) => c.key === k)
  const nameCol = col('nama')
  const who = (row) => row.cells[nameCol.index] || '(tanpa nama)'
  const isEmpty = (v) => v === '' || (dashIsEmpty && v === '-')

  const duplicates = []
  const notes = []
  for (const rule of DUPLICATE_RULES) {
    const column = col(rule.key)
    if (!column) {
      notes.push(`Kolom ${rule.label} tidak ada, jadi duplikatnya tidak diperiksa.`)
      continue
    }
    const groups = new Map()
    for (const row of rows) {
      const value = row.cells[column.index]
      if (value === '' || value === '-') continue
      const k = rule.normalize(value)
      if (!groups.has(k)) groups.set(k, [])
      groups.get(k).push({ line: row.line, name: who(row), value })
    }
    for (const items of groups.values()) {
      if (items.length > 1) duplicates.push({ field: rule.label, sensitive: SENSITIVE.includes(rule.key), value: items[0].value, items })
    }
  }

  const missing = []
  const invalid = []
  const emailCols = columns.filter((c) => c.key === 'email' || c.key === 'emailportalyopmail')
  const phoneCol = col('nohp')
  const vvaCol = col('hasilvva')
  const nikCol = col('idpersonal')
  const esimpanCol = col('akunesimpan')
  if (esimpanCol && !nikCol) notes.push('Kolom ID_Personal tidak ada, jadi AKun ESimpan tidak dicocokkan dengan NIK.')
  const idCols = columns.filter((c) => ['idpersonal', 'akunesimpan'].includes(c.key))

  for (const row of rows) {
    const empty = columns.filter((c) => required.includes(c.index) && isEmpty(row.cells[c.index]))
    if (empty.length) {
      missing.push({ line: row.line, name: who(row), fields: empty.map((c) => ({ label: c.label, cell: c.letter + row.line })) })
    }
    const add = (column, problem) =>
      invalid.push({ line: row.line, name: who(row), field: column.label, sensitive: SENSITIVE.includes(column.key), cell: column.letter + row.line, value: row.cells[column.index], problem })
    for (const c of emailCols) {
      const v = row.cells[c.index]
      if (v && v !== '-' && !EMAIL.test(v)) add(c, 'format email tidak valid')
    }
    if (phoneCol) {
      const v = row.cells[phoneCol.index]
      const problem = v && v !== '-' ? checkPhone(v) : null
      if (problem) add(phoneCol, problem)
    }
    for (const c of idCols) {
      const value = row.cells[c.index]
      if (value === '' || value === '-') continue
      if (SCIENTIFIC.test(value)) {
        add(c, 'berbentuk notasi ilmiah, digit asli sudah hilang. Ketik ulang dengan format Teks')
      } else if (row.numeric[c.index] && value.length > 15) {
        add(c, 'tersimpan sebagai angka di Excel, digit akhir bisa berubah. Ubah format kolom ke Teks')
      } else if (c.key === 'idpersonal' && !/^\d{16}$/.test(value.replace(/[\s'.-]/g, ''))) {
        add(c, 'bukan NIK 16 digit')
      } else if (c.key === 'akunesimpan' && nikCol) {
        // Akun E-SIMPAN harus memakai NIK pemohon. NIK yang rusak sudah dilaporkan di kolomnya sendiri.
        const digits = (v) => v.replace(/[\s'.-]/g, '')
        const nik = digits(row.cells[nikCol.index])
        if (/^\d{16}$/.test(nik) && digits(value) !== nik) add(c, `tidak sama dengan NIK pemohon di ${nikCol.letter}${row.line}`)
      }
    }
    if (vvaCol) {
      const value = row.cells[vvaCol.index]
      if (value && value !== '-' && value.toUpperCase().replace(/\s+/g, ' ') !== 'MEMENUHI') add(vvaCol, 'hasil selain MEMENUHI')
    }
  }

  const qualification = []
  const eduCol = col('pendidikan')
  const levelCol = col('jenjang')
  const jobCol = col('jabatankerja')
  const expCol = col('idesimpan')
  if (!levelCol) notes.push('Kolom JENJANG tidak ada, jadi syarat jenjang tidak diperiksa.')
  if (levelCol && !eduCol) notes.push('Kolom PENDIDIKAN tidak ada, jadi syarat pendidikan tidak diperiksa.')
  if (levelCol && needExperience && !expCol) notes.push('Kolom ID E-SIMPAN tidak ada, jadi pengalaman konstruksi tidak diperiksa.')
  if (levelCol) {
    for (const row of rows) {
      const level = row.cells[levelCol.index].match(/\d+/)?.[0]
      if (!level) continue
      const add = (column, problem, requirement) =>
        qualification.push({
          line: row.line, name: who(row), job: jobCol ? row.cells[jobCol.index] : '',
          level, problem, requirement, cell: column.letter + row.line, value: row.cells[column.index],
        })

      const minimum = rules[level]
      if (minimum && eduCol) {
        const education = row.cells[eduCol.index]
        const rank = educationRank(education)
        if (rank === null || rank < EDUCATION.indexOf(minimum)) {
          const problem = !education ? 'pendidikan kosong' : rank === null ? 'pendidikan tidak dikenali' : 'pendidikan di bawah syarat'
          add(eduCol, problem, `minimal ${minimum}`)
        }
      }
      // Di bawah jenjang 7 wajib punya pengalaman konstruksi, dibuktikan dengan ID E-SIMPAN.
      if (needExperience && expCol && Number(level) < 7 && ['', '-'].includes(row.cells[expCol.index])) {
        add(expCol, 'belum ada bukti pengalaman konstruksi', 'wajib punya ID E-SIMPAN')
      }
    }
  }

  const lines = new Set([
    ...qualification.map((q) => q.line),
    ...missing.map((m) => m.line),
    ...invalid.map((m) => m.line),
    ...duplicates.flatMap((d) => d.items.map((i) => i.line)),
  ])

  return { total: rows.length, problemRows: lines.size, missing, duplicates, invalid, qualification, notes }
}

export function buildSummary(result, fileName) {
  const out = [`*Ringkasan validasi peserta*`, `File: ${fileName}`, `Diperiksa: ${result.total} peserta, perlu dicek: ${result.problemRows}`]
  if (result.duplicates.length) {
    out.push('', '*Data duplikat*')
    for (const d of result.duplicates) {
      const value = d.sensitive ? mask(d.value) : d.value
      out.push(`- ${d.field} "${value}": ${d.items.map((i) => `baris ${i.line} (${i.name})`).join(', ')}`)
    }
  }
  if (result.missing.length) {
    out.push('', '*Data wajib yang kosong*')
    for (const m of result.missing) out.push(`- Baris ${m.line}, ${m.name}: ${m.fields.map((f) => f.label).join(', ')}`)
  }
  if (result.invalid.length) {
    out.push('', '*Format atau isi perlu diperbaiki*')
    for (const x of result.invalid) out.push(`- Baris ${x.line}, ${x.name}: ${x.field} "${x.sensitive ? mask(x.value) : x.value}" ${x.problem}`)
  }
  if (result.qualification.length) {
    out.push('', '*Syarat jenjang belum terpenuhi*')
    for (const q of result.qualification) {
      out.push(`- Baris ${q.line}, ${q.name}: ${q.job} jenjang ${q.level}, ${q.requirement} (${q.problem}, tercatat: ${q.value || 'kosong'})`)
    }
  }
  if (!result.problemRows) out.push('', 'Tidak ada duplikat, data kosong, format yang salah, atau syarat jenjang yang kurang.')
  return out.join('\n')
}
