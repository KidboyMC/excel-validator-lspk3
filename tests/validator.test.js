import test from 'node:test'
import assert from 'node:assert/strict'
import { parseCsv } from '../src/reader.js'
import { prepare, defaultRequired, validate, checkPhone, buildSummary, educationRank, EDUCATION } from '../src/validator.js'

// Data rekaan, bukan data peserta asli.
const csv = `No,nama,ID_Personal,email,no_hp,AKUN APL,KET
(0),(1),(2),(3),(4),(5),(6)
,,,,,,
1,Budi,1111111111111111,budi@contoh.id,081200000001,"USER: a
PASS: a",
2,budi ,2222222222222222,BUDI@contoh.id,81200000002,,
3,Sari,1111111111111111,sari@contoh,+62 812-0000-0003,ok,
`

test('duplikat, kosong, dan format', () => {
  const data = prepare(parseCsv(csv))
  const r = validate(data, { required: defaultRequired(data.columns) })
  assert.equal(r.total, 3)
  assert.deepEqual(r.duplicates.map((d) => d.field), ['Nama', 'Email', 'ID_Personal'])
  assert.deepEqual(r.missing.map((m) => [m.line, m.fields.map((f) => f.cell)]), [[5, ['F5']]])
  assert.deepEqual(r.invalid.map((x) => x.cell), ['E5', 'D6'])
})

test('awalan nomor HP', () => {
  assert.equal(checkPhone('6281200000000'), null)
  assert.match(checkPhone('02112345'), /08\/62/)
  assert.match(checkPhone('0812abc'), /karakter/)
})

test('syarat pendidikan per jenjang', () => {
  const text = `nama,email,PENDIDIKAN,JENJANG
A,a@x.id,D-IV, Jenjang 7
B,b@x.id,D3,Jenjang 7
C,c@x.id,S1, Jenjang 8
D,d@x.id,S2,Jenjang 9
E,e@x.id,SMA, Jenjang 3
F,f@x.id,,Jenjang 8`
  const r = validate(prepare(parseCsv(text)), { required: [] })
  assert.deepEqual(r.qualification.map((q) => q.name), ['B', 'C', 'F'])
})

test('jenjang di bawah 7: minimal SMA dan wajib ID E-SIMPAN', () => {
  const text = `nama,email,PENDIDIKAN,JENJANG,ID E-SIMPAN
A,a@x.id,SMU,Jenjang 3,1-1
B,b@x.id,SMP,Jenjang 3,1-2
C,c@x.id,SMK,Jenjang 6,-
D,d@x.id,S1,Jenjang 7,`
  const r = validate(prepare(parseCsv(text)), { required: [] })
  assert.deepEqual(r.qualification.map((q) => q.cell), ['C3', 'E4'])
})

test('notasi ilmiah, NIK, HASIL VVA, duplikat ID, dan masking', () => {
  const text = `nama,email,ID_Personal,AKun ESimpan,ID IZIN,ID E-SIMPAN,HASIL VVA
A,a@x.id,"3,17501E+15",3174000000000001,I-1,1-1,MEMENUHI
B,b@x.id,317400000000000,SKA-1179882,I-1,1-1,TIDAK MEMENUHI
C,c@x.id,3174000000000003,3.17501E+15,I-3,-,memenuhi`
  const r = validate(prepare(parseCsv(text)), { required: [] })
  assert.deepEqual(r.invalid.map((x) => x.cell), ['C2', 'C3', 'G3', 'D4'])
  assert.deepEqual(r.duplicates.map((d) => d.field), ['ID IZIN', 'ID E-SIMPAN'])
  const summary = buildSummary(r, 'x.csv')
  assert.ok(!summary.includes('3.17501E+15'))
  assert.ok(!summary.includes('317400000000000'))
})

test('panjang nomor HP dan teks pendidikan bebas', () => {
  assert.match(checkPhone('08123'), /digit/)
  assert.match(checkPhone('0812345678901234'), /digit/)
  assert.equal(checkPhone('+62 812-3456-7890'), null)
  const rank = (v) => EDUCATION[educationRank(v)]
  assert.deepEqual(['S1 Teknik Sipil', 'SMK Bangunan', 'D4/S1', 'D-IV', 'D-III', 'S.2'].map(rank), ['D4/S1', 'SMA/SMK', 'D4/S1', 'D4/S1', 'D3', 'S2'])
  assert.equal(educationRank('Sarjana'), null)
})

test('duplikat akun portal dan ESimpan, ESimpan harus sama dengan NIK', () => {
  const text = `nama,email,ID_Personal,AKun ESimpan,Email Portal / Yopmail
A,a@x.id,3174000000000001,3174000000000001,p@yopmail.com
B,b@x.id,3174000000000002,3174000000000001,P@yopmail.com
C,c@x.id,3174000000000003,SKA-1179882,c@yopmail.com
D,d@x.id,3174000000000004,,d@yopmail.com`
  const r = validate(prepare(parseCsv(text)), { required: [] })
  assert.deepEqual(r.duplicates.map((d) => d.field), ['Akun portal', 'AKun ESimpan'])
  assert.deepEqual(r.invalid.map((x) => x.cell), ['D3', 'D4'])
  assert.ok(!buildSummary(r, 'x.csv').includes('3174000000000001'))
})

test('baris nomor kolom hasil konversi Excel diabaikan', () => {
  const text = `No,nama,ID_Personal,email,no_hp
0,(1),-2,(3),-4
1,Budi,3174000000000001,budi@contoh.id,081200000001`
  const data = prepare(parseCsv(text))
  assert.deepEqual(data.rows.map((r) => r.line), [3])
})
