# Validator Peserta TUK

Aplikasi web untuk memeriksa lembar data peserta uji kompetensi (`.xlsx` atau `.csv`) sebelum dikirim ke bagian administrasi atau koordinator TUK. File diproses sepenuhnya di browser, tanpa server.

![Tampilan hasil pemeriksaan data dummy](docs/preview.png)

## Fitur

- Unggah file dengan memilih atau menarik file ke halaman.
- Daftar data kosong, duplikat, format yang salah, dan syarat jenjang yang belum terpenuhi, lengkap dengan nomor baris.
- Kolom wajib dan syarat pendidikan per jenjang bisa diubah dari halaman.
- Tombol **Salin Ringkasan** untuk dikirim lewat WhatsApp atau email.
- Mode terang dan gelap mengikuti pengaturan perangkat.

## Aturan pemeriksaan

### Data kosong

Secara bawaan, semua kolom dari `nama` sampai `AKUN APL` wajib terisi.

### Duplikat

`nama`, `email`, `ID_Personal`, `Email Portal / Yopmail`, `AKun ESimpan`, `ID IZIN`, dan `ID E-SIMPAN`.

### Format dan isi

| Kolom | Aturan |
|---|---|
| `email`, `Email Portal / Yopmail` | Format email valid |
| `no_hp` | Diawali `08` atau `62`, panjang 10–13 digit (`62` dihitung sebagai `0`) |
| `ID_Personal` | NIK 16 digit |
| `AKun ESimpan` | Sama dengan `ID_Personal` di baris yang sama |
| `ID_Personal`, `AKun ESimpan` | Bukan notasi ilmiah atau angka Excel yang sudah dibulatkan |
| `HASIL VVA` | `MEMENUHI` |

### Syarat jenjang

| Jenjang | Pendidikan minimal | Wajib `ID E-SIMPAN` (pengalaman konstruksi) |
|---|---|---|
| 1–6 | SMA/SMK | Ya |
| 7 | D4/S1 | Tidak |
| 8–9 | S2 | Tidak |

## Format file

- Baris judul berada di 15 baris pertama, berisi kolom `nama` dan salah satu dari `email` atau `ID_Personal`.
- Baris kosong dan baris nomor kolom `(0) (1) …` diabaikan.
- Untuk `.xlsx`, sheet pertama yang punya baris judul dipilih otomatis. Format `.xls` belum didukung.

> **Perhatian:** Excel hanya menyimpan 15 digit angka, jadi NIK 16 digit bisa berubah. Unduh `.xlsx` langsung dari Google Sheets, atau impor CSV lewat **Data → From Text/CSV** dengan pilihan **Do not detect data types**.

## Menjalankan proyek

Butuh Node.js 22.18 ke atas atau 24.12 ke atas (disarankan 24 LTS).

```bash
npm install
npm run dev      # mode pengembangan
npm test         # uji aturan validasi
npm run build    # hasil satu file: dist/index.html
```

## Teknologi

Vue 3, Tailwind CSS 4, Vite, [Papa Parse](https://www.papaparse.com/), dan [read-excel-file](https://www.npmjs.com/package/read-excel-file).

## Struktur

```
src/
  reader.js      membaca .csv dan .xlsx
  validator.js   semua aturan pemeriksaan dan penyusunan ringkasan
  App.vue        tampilan
  main.js        titik masuk aplikasi
  style.css      Tailwind dan warna tema
```

## Privasi

- Data peserta tidak diunggah dan tidak disimpan. Yang disimpan di browser hanya pengaturan syarat.
- Di ringkasan, nilai `ID_Personal` dan `AKun ESimpan` disamarkan. Nama dan email tetap tampil, jadi kirim hanya ke pihak yang berkepentingan.
