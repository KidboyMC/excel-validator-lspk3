import Papa from 'papaparse'
import readXlsxFile from 'read-excel-file/universal-single-thread'

// Penanda untuk sel Excel yang tersimpan sebagai angka (rawan dibulatkan / kehilangan 0 di depan).
export const NUMERIC_MARK = '\u0001'

export function parseCsv(text) {
  return Papa.parse(text.replace(/^\uFEFF/, ''), { skipEmptyLines: false }).data
}

/** Mengembalikan daftar sheet: [{ name, rows }] */
export async function readFile(file) {
  const name = file.name.toLowerCase()
  if (name.endsWith('.csv')) return [{ name: 'CSV', rows: parseCsv(await file.text()) }]
  if (name.endsWith('.xlsx')) {
    const sheets = await readXlsxFile(file, { parseNumber: (s) => NUMERIC_MARK + s })
    return sheets.map((s) => ({ name: s.sheet, rows: s.data }))
  }
  throw new Error('Format belum didukung. Unggah file .xlsx atau .csv.')
}
