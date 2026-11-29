// Master Aturan Pemberian Teguran & Surat Peringatan (Peraturan Perusahaan Pasal 39 & 40)

export const WARNING_LEVELS = [
  { key: 'TEGURAN', label: 'Teguran (Pasal 39)', defaultMonths: 3, badge: 'bg-sky-100 text-sky-800 border-sky-200' },
  { key: 'SP1',     label: 'Surat Peringatan 1 (SP-1)', defaultMonths: 6, badge: 'bg-amber-100 text-amber-800 border-amber-200' },
  { key: 'SP2',     label: 'Surat Peringatan 2 (SP-2)', defaultMonths: 6, badge: 'bg-orange-100 text-orange-800 border-orange-200' },
  { key: 'SP3',     label: 'Surat Peringatan 3 (SP-3)', defaultMonths: 6, badge: 'bg-red-100 text-red-800 border-red-200' },
  { key: 'SPPT',    label: 'SP Pertama & Terakhir (SPPT)', defaultMonths: 6, badge: 'bg-rose-900 text-white border-rose-950' },
]

export const AUTO_RULE_LABELS = {
  LATE_2X_MONTH:    'Auto: Terlambat ≥ 2x dalam sebulan',
  ABSENT_1D:        'Auto: Mangkir 1 hari kerja',
  ABSENT_2D_CONSEC: 'Auto: Mangkir 2 hari berturut-turut',
  ABSENT_3D_CONSEC: 'Auto: Mangkir 3 hari berturut-turut',
}

export const DEFAULT_WARNING_RULES = [
  // ── Pasal 39: Teguran (Masa berlaku 3 bulan) ───────────────────────────────
  {
    code: 'P39-2A', level: 'TEGURAN', pasal: 'Pasal 39 Ayat 2a', validityMonths: 3, autoRuleKey: 'LATE_2X_MONTH',
    title: 'Terlambat masuk kerja 2 kali dalam sebulan tanpa alasan',
    description: 'Terlambat masuk kerja 2 (dua) kali dalam sebulan tanpa alasan (diberikan oleh Kepala Divisi / Kepala Departemen, masa berlaku 3 bulan).',
  },
  {
    code: 'P39-2B', level: 'TEGURAN', pasal: 'Pasal 39 Ayat 2b', validityMonths: 3, autoRuleKey: null,
    title: 'Meninggalkan tempat kerja untuk keperluan pribadi tanpa izin',
    description: 'Meninggalkan tempat kerjanya ke tempat lain masih dalam lingkungan Perusahaan untuk keperluan yang tidak ada hubungan dengan Pekerjaannya, tanpa seizin Pimpinan Kerjanya.',
  },
  {
    code: 'P39-2C', level: 'TEGURAN', pasal: 'Pasal 39 Ayat 2c', validityMonths: 3, autoRuleKey: null,
    title: 'Menggunakan jam kerja untuk keperluan pribadi',
    description: 'Menggunakan jam kerja untuk keperluan pribadi atau tidak menggunakan waktu kerja sesuai ketentuan Perusahaan.',
  },

  // ── Pasal 40 Ayat 1: Surat Peringatan Pertama (SP-1) (42 poin, 6 bulan) ───
  { code: 'P40-1-01', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (1)', validityMonths: 6, autoRuleKey: null, title: 'Mengulangi pelanggaran setelah Teguran tertulis', description: 'Masih melakukan pelanggaran yang berulang dikaitkan dengan Teguran tertulis yang tidak diindahkan.' },
  { code: 'P40-1-02', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (2)', validityMonths: 6, autoRuleKey: null, title: 'Menggunakan telepon seluler di area/pekerjaan terlarang', description: 'Menggunakan telepon seluler oleh Pekerja pada Pekerjaan-pekerjaan tertentu yang dilarang atau di area yang tidak diperbolehkan pada saat bertugas.' },
  { code: 'P40-1-03', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (3)', validityMonths: 6, autoRuleKey: null, title: 'Mengubah jadwal kerja tanpa seizin atasan', description: 'Mengubah jadwal kerja tanpa seizin atasan.' },
  { code: 'P40-1-04', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (4)', validityMonths: 6, autoRuleKey: null, title: 'Menggunakan hari libur pengganti/cuti tanpa persetujuan atasan', description: 'Menggunakan hari libur pengganti/cuti tanpa mendapatkan persetujuan dari atasan langsung.' },
  { code: 'P40-1-05', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (5)', validityMonths: 6, autoRuleKey: null, title: 'Tidur pada saat jam kerja', description: 'Tidur pada saat jam kerja.' },
  { code: 'P40-1-06', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (6)', validityMonths: 6, autoRuleKey: null, title: 'Merokok di luar area yang ditentukan', description: 'Merokok di area kerja/lingkungan Perusahaan (bukan di tempat yang telah ditentukan Perusahaan).' },
  { code: 'P40-1-07', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (7)', validityMonths: 6, autoRuleKey: null, title: 'Mengerjakan pekerjaan di luar kepentingan Perusahaan saat jam kerja', description: 'Mengerjakan Pekerjaan atau tugas yang tidak berhubungan dengan kepentingan Perusahaan pada saat jam kerja.' },
  { code: 'P40-1-08', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (8)', validityMonths: 6, autoRuleKey: null, title: 'Memaksakan kehendak / menerima hadiah Supplier/Customer tanpa izin', description: 'Memaksakan kehendak kepada rekan kerja tidak sesuai norma kesusilaan, atau menerima hadiah dari Supplier/Customer tanpa persetujuan Perusahaan (atau tidak melapor ke HR dalam 2x24 jam).' },
  { code: 'P40-1-09', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (9)', validityMonths: 6, autoRuleKey: null, title: 'Tidak mencapai prestasi kerja setelah mendapat teguran', description: 'Pekerja tidak mencapai suatu prestasi kerja yang telah ditetapkan oleh Atasan/Pimpinan Perusahaan, dan sudah pernah mendapat teguran dari Atasan.' },
  { code: 'P40-1-10', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (10)', validityMonths: 6, autoRuleKey: null, title: 'Meninggalkan tempat/peralatan kerja dalam keadaan kotor', description: 'Meninggalkan tempat, peralatan kerja dan/atau lingkungan kerja dalam keadaan kotor dan berantakan setelah melakukan Pekerjaan.' },
  { code: 'P40-1-11', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (11)', validityMonths: 6, autoRuleKey: null, title: 'Menolak perintah kerja lembur tanpa alasan yang diterima', description: 'Menolak perintah kerja lembur tanpa alasan yang dapat diterima oleh atasan.' },
  { code: 'P40-1-12', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (12)', validityMonths: 6, autoRuleKey: null, title: 'Menyalahgunakan kartu tanda pengenal untuk citra negatif', description: 'Menyalahgunakan kartu tanda pengenal untuk kegiatan yang dapat menimbulkan citra negatif bagi Perusahaan.' },
  { code: 'P40-1-13', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (13)', validityMonths: 6, autoRuleKey: 'ABSENT_1D', title: 'Mangkir selama 1 (satu) hari kerja', description: 'Mangkir / tidak bekerja tanpa alasan yang dapat dipertanggungjawabkan selama 1 (satu) hari kerja.' },
  { code: 'P40-1-14', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (14)', validityMonths: 6, autoRuleKey: null, title: 'Cuti haid tanpa menyertakan surat keterangan dokter', description: 'Tidak menyertakan surat keterangan dari dokter bagi Pekerja yang mengambil cuti haid.' },
  { code: 'P40-1-15', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (15)', validityMonths: 6, autoRuleKey: null, title: 'Kelalaian yang menyebabkan hilang/rusaknya barang Perusahaan', description: 'Terjadinya kelalaian yang menyebabkan hilang/rusaknya barang milik Perusahaan tetapi tidak bertujuan untuk keuntungan diri sendiri dan bersedia memberikan ganti kerugian.' },
  { code: 'P40-1-16', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (16)', validityMonths: 6, autoRuleKey: null, title: 'Pengumpulan dana dari Pekerja lain tanpa persetujuan HRD', description: 'Mengadakan pengumpulan dana dari Pekerja lainnya untuk alasan apapun tanpa persetujuan dari HRD.' },
  { code: 'P40-1-17', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (17)', validityMonths: 6, autoRuleKey: null, title: 'Pulang kerja lebih awal tanpa izin Atasan', description: 'Pulang kerja lebih awal (dalam kurun waktu kerja) tanpa mendapatkan ijin dari Atasan/Pimpinan Perusahaan.' },
  { code: 'P40-1-18', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (18)', validityMonths: 6, autoRuleKey: null, title: 'Bersikap tidak sopan terhadap rekan kerja atau tamu', description: 'Bersikap tidak sopan terhadap rekan kerja atau tamu Perusahaan.' },
  { code: 'P40-1-19', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (19)', validityMonths: 6, autoRuleKey: null, title: 'Menolak perintah medical check up tanpa alasan mendasar', description: 'Menolak perintah untuk medical check up dalam rangka pemeriksaan/pengobatan yang diminta oleh Perusahaan tanpa alasan yang mendasar dan dapat diterima oleh atasan.' },
  { code: 'P40-1-20', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (20)', validityMonths: 6, autoRuleKey: null, title: 'Tidak melaksanakan tugas / SOP / perintah kerja layak', description: 'Tidak melaksanakan tugas / SOP / perintah kerja yang layak dari Atasan/Pimpinan Perusahaan yang sesuai dengan kebutuhan Perusahaan.' },
  { code: 'P40-1-21', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (21)', validityMonths: 6, autoRuleKey: null, title: 'Atasan tidak bersedia memberikan sanksi SP ke bawahan', description: 'Tidak bersedia menjalankan pemberian sanksi berupa Surat Peringatan kepada bawahannya yang sudah terbukti melakukan pelanggaran dan sudah diingatkan sebanyak 2 (dua) kali oleh bagian SDM.' },
  { code: 'P40-1-22', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (22)', validityMonths: 6, autoRuleKey: null, title: 'Pelanggaran prosedur keuangan/akuntansi (kerugian)', description: 'Melakukan pelanggaran prosedur keuangan/prosedur akuntansi Perusahaan yang sudah ditetapkan oleh Direksi/Pimpinan Perusahaan yang membuat Perusahaan mengalami kerugian.' },
  { code: 'P40-1-23', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (23)', validityMonths: 6, autoRuleKey: null, title: 'Menempel, mencabut, atau mencoret pengumuman Manajemen', description: 'Setiap Pekerja dilarang untuk menempel, mencabut, mencoret isi pengumuman dari Manajemen tanpa persetujuan wewenang dari bagian Perusahaan.' },
  { code: 'P40-1-24', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (24)', validityMonths: 6, autoRuleKey: null, title: 'Tidak mematuhi Pengumuman Direksi / Pimpinan Perusahaan', description: 'Tidak mematuhi setiap Pengumuman yang dikeluarkan oleh Direksi/Pimpinan Perusahaan baik lisan, General Briefing, email, maupun Papan Pengumuman.' },
  { code: 'P40-1-25', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (25)', validityMonths: 6, autoRuleKey: null, title: 'Pelanggaran ringan lainnya saat SP-1 masih berlaku', description: 'Melakukan pelanggaran ringan lainnya atau yang setara pada saat peringatan pertama (SP1) masih berlaku.' },
  { code: 'P40-1-26', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (26)', validityMonths: 6, autoRuleKey: 'ABSENT_2D_CONSEC', title: 'Mangkir 2 (dua) hari kerja berturut-turut', description: 'Mangkir/tidak bekerja tanpa alasan yang tidak dapat dipertanggungjawabkan selama 2 (dua) hari kerja berturut-turut.' },
  { code: 'P40-1-27', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (27)', validityMonths: 6, autoRuleKey: null, title: 'Tidak melaksanakan mutasi, rotasi, atau promosi', description: 'Pekerja tidak melaksanakan mutasi, rotasi/promosi hingga tanggal yang ditetapkan tanpa penjelasan yang dapat diterima oleh Perusahaan.' },
  { code: 'P40-1-28', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (28)', validityMonths: 6, autoRuleKey: null, title: 'Menyalahgunakan identitas Perusahaan (termasuk Pinjol)', description: 'Pekerja dilarang keras menggunakan nama, alamat, identitas atau atribut Perusahaan untuk keperluan pribadi, termasuk pengajuan Pinjaman Online (Pinjol) atau Fasilitas Keuangan lainnya.' },
  { code: 'P40-1-29', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (29)', validityMonths: 6, autoRuleKey: null, title: 'Aktivitas organisasi/partai politik yang mengganggu kerja', description: 'Melakukan kegiatan/aktivitas di lingkungan Perusahaan yang bertujuan untuk mendukung organisasi/partai politik yang mengganggu aktivitas lingkungan kerja.' },
  { code: 'P40-1-30', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (30)', validityMonths: 6, autoRuleKey: null, title: 'Menggunakan fasilitas Perusahaan untuk kepentingan pribadi', description: 'Menggunakan fasilitas Perusahaan untuk kepentingan pribadi / organisasi di luar kepentingan Perusahaan tanpa ada persetujuan tertulis dari atasan.' },
  { code: 'P40-1-31', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (31)', validityMonths: 6, autoRuleKey: null, title: 'Mengikutsertakan keluarga dalam penyelesaian masalah hubungan kerja', description: 'Setiap Pekerja dilarang mengikutsertakan suami/istri dan atau keluarga lainnya dalam upaya penyelesaian masalah hubungan kerja.' },
  { code: 'P40-1-32', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (32)', validityMonths: 6, autoRuleKey: null, title: 'Mengikutsertakan pihak eksternal dalam masalah internal', description: 'Mengikutsertakan suami/istri, keluarga lainnya/pihak eksternal dalam upaya penyelesaian internal Perusahaan masalah hubungan kerja.' },
  { code: 'P40-1-33', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (33)', validityMonths: 6, autoRuleKey: null, title: 'Menolak perintah atasan yang bersifat wajar/layak', description: 'Menolak perintah atasan, yang bersifat wajar / layak dalam lingkup Pekerjaan.' },
  { code: 'P40-1-34', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (34)', validityMonths: 6, autoRuleKey: null, title: 'Main hakim sendiri (pemukulan/pertikaian antar Pekerja)', description: 'Segala bentuk "main hakim" sendiri seperti pemukulan maupun pertikaian yang dilakukan oleh Pekerja terhadap sesama Pekerja.' },
  { code: 'P40-1-35', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (35)', validityMonths: 6, autoRuleKey: null, title: 'Bekerja di Perusahaan lain / konflik kepentingan', description: 'Menerima Pekerjaan dari Perusahaan lain dan mengikatkan diri dalam hubungan kerja dengan pihak lain yang berakibat konflik kepentingan maupun terganggunya pelaksanaan kerja.' },
  { code: 'P40-1-36', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (36)', validityMonths: 6, autoRuleKey: null, title: 'Menolak kebijakan keamanan Perusahaan', description: 'Menolak untuk mengikuti atau mematuhi kebijakan yang berkenaan dengan keamanan Perusahaan.' },
  { code: 'P40-1-37', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (37)', validityMonths: 6, autoRuleKey: null, title: 'Pinjam-meminjam uang/barang dengan pihak luar terkait bisnis', description: 'Meminjam dan atau meminjamkan uang atau barang ke pihak luar (yang berkaitan dengan bisnis Perusahaan) untuk kepentingan pribadi yang bisa menimbulkan konflik dalam Perusahaan.' },
  { code: 'P40-1-38', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (38)', validityMonths: 6, autoRuleKey: null, title: 'Menyebarluaskan informasi Slip Gaji / Komponen Penghasilan', description: 'Memberitahukan, menunjukkan atau menyebarluaskan informasi terkait Slip Gaji atau Komponen Penghasilannya kepada karyawan lain.' },
  { code: 'P40-1-39', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (39)', validityMonths: 6, autoRuleKey: null, title: 'Pertemuan/transaksi terkait Perusahaan tanpa diketahui Atasan', description: 'Melakukan pertemuan ataupun transaksi yang berkaitan dengan Perusahaan di rumah atau di tempat lain, yang dapat menimbulkan kerugian bagi Perusahaan tanpa diketahui Atasan.' },
  { code: 'P40-1-40', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (40)', validityMonths: 6, autoRuleKey: null, title: 'Menerima komisi / voucher / tiket / fasilitas dari pihak berkepentingan', description: 'Pekerja tidak diperkenankan menerima komisi atau bentuk penghargaan lain (Voucher, Tiket Pesawat/Kereta/Bus, Hotel) dari pelanggan/pemasok/kontraktor/aparat/pers tanpa diserahkan ke Perusahaan.' },
  { code: 'P40-1-41', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (41)', validityMonths: 6, autoRuleKey: null, title: 'Transaksi kepentingan Perusahaan di luar kantor tanpa izin Atasan', description: 'Pekerja tidak boleh melakukan pertemuan ataupun transaksi yang berkaitan dengan kepentingan Perusahaan di rumah atau tempat lain tanpa diketahui Atasan/Pimpinan Perusahaan.' },
  { code: 'P40-1-42', level: 'SP1', pasal: 'Pasal 40 Ayat 1 (42)', validityMonths: 6, autoRuleKey: null, title: 'Pelanggaran prosedur keuangan/akuntansi (kerugian berat)', description: 'Melakukan pelanggaran prosedur keuangan / prosedur akuntansi Perusahaan yang ditetapkan Direksi yang membuat Perusahaan mengalami kerugian berat.' },

  // ── Pasal 40 Ayat 2 & 3: Eskalasi SP-2 & SP-3 ─────────────────────────────
  {
    code: 'P40-2-01', level: 'SP2', pasal: 'Pasal 40 Ayat 2', validityMonths: 6, autoRuleKey: null,
    title: 'Pelanggaran ringan lainnya / setara saat SP-1 masih berlaku',
    description: 'Melakukan pelanggaran ringan lainnya atau yang setara pada saat Surat Peringatan Pertama (SP-1) masih berlaku.',
  },
  {
    code: 'P40-3-01', level: 'SP3', pasal: 'Pasal 40 Ayat 3', validityMonths: 6, autoRuleKey: null,
    title: 'Pelanggaran lainnya / setara saat SP-2 masih berlaku',
    description: 'Melakukan pelanggaran yang lain atau yang setara pada saat Surat Peringatan Kedua (SP-2) masih berlaku.',
  },

  // ── Pasal 40 Ayat 4: Surat Peringatan Pertama dan Terakhir (12 poin) ──────
  { code: 'P40-4-01', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (1)', validityMonths: 6, autoRuleKey: null, title: 'Memberikan keterangan ke wartawan / pers tanpa izin', description: 'Memberikan keterangan / komentar / masalah di Perusahaan kepada wartawan / pers tanpa ijin dan kewenangan dari Pimpinan Perusahaan / SDM yang merugikan Perusahaan.' },
  { code: 'P40-4-02', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (2)', validityMonths: 6, autoRuleKey: null, title: 'Pemalsuan tanda tangan, surat resmi, & penyalahgunaan identitas', description: 'Melakukan pemalsuan tanda tangan, merekayasa atau memalsukan isi surat resmi, serta menggunakan nama, logo, atau identitas Perusahaan untuk kepentingan pribadi.' },
  { code: 'P40-4-03', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (3)', validityMonths: 6, autoRuleKey: 'ABSENT_3D_CONSEC', title: 'Mangkir 3 (tiga) hari kerja berturut-turut', description: 'Mangkir/tidak bekerja tanpa alasan yang tidak dapat dipertanggungjawabkan selama 3 (tiga) hari kerja berturut-turut.' },
  { code: 'P40-4-04', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (4)', validityMonths: 6, autoRuleKey: null, title: 'Usaha sejenis oleh Pekerja/keluarga inti tanpa persetujuan', description: 'Pekerja atau keluarga intinya (suami/istri/anak) melakukan kegiatan atau usaha yang sejenis dengan bisnis Perusahaan tanpa melaporkan dan mendapat persetujuan Pimpinan.' },
  { code: 'P40-4-05', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (5)', validityMonths: 6, autoRuleKey: null, title: 'Keluarga Pekerja menjadi Pemasok/Rekanan tanpa izin tertulis', description: 'Pekerja dan Keluarga Pekerja menjadi Pemasok / Rekanan Perusahaan, kecuali mendapatkan persetujuan tertulis dari Pimpinan Perusahaan.' },
  { code: 'P40-4-06', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (6)', validityMonths: 6, autoRuleKey: null, title: 'Tidak menjaga barang Perusahaan hingga berakibat kerusakan', description: 'Tidak menunjukkan rasa tanggung jawab atas perawatan dan pengamanan barang milik Perusahaan yang dipercayakan kepadanya, sehingga berakibat kerusakan pada barang tersebut.' },
  { code: 'P40-4-07', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (7)', validityMonths: 6, autoRuleKey: null, title: 'Tidak melaporkan transaksi yang tidak legal', description: 'Tidak melaporkan kepada atasannya bilamana mengetahui atau dapat diduga mengetahui adanya transaksi yang tidak legal.' },
  { code: 'P40-4-08', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (8)', validityMonths: 6, autoRuleKey: null, title: 'Tidak segera melaporkan kehilangan / kerusakan / bahaya keselamatan', description: 'Tidak segera melaporkan kejadian kehilangan dan/atau segala bentuk perbuatan yang berpotensi merugikan Perusahaan, kerusakan barang, membahayakan keselamatan Pekerja.' },
  { code: 'P40-4-09', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (9)', validityMonths: 6, autoRuleKey: null, title: 'Menggunakan password Pekerja lain tanpa izin', description: 'Menggunakan sandi (password) Pekerja yang bukan miliknya tanpa sepengetahuan/persetujuan pemilik password dan atasan yang berpotensi menimbulkan kerugian/bocornya rahasia Perusahaan.' },
  { code: 'P40-4-10', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (10)', validityMonths: 6, autoRuleKey: null, title: 'Tidak menjalankan prosedur pelaporan penyimpangan data/transaksi', description: 'Tidak menjalankan prosedur pelaporan atas kejadian/penyimpangan data, transaksi yang dapat diduga berpotensi menimbulkan kerugian Perusahaan.' },
  { code: 'P40-4-11', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (11)', validityMonths: 6, autoRuleKey: null, title: 'Sengaja menyalahgunakan ID Card ke Pihak Luar', description: 'Dengan sengaja menyalahgunakan Tanda Pengenal (ID Card) milik Pekerja yang diberikan kepada Pihak Luar (diluar keluarga inti) yang merugikan Perusahaan.' },
  { code: 'P40-4-12', level: 'SPPT', pasal: 'Pasal 40 Ayat 4 (12)', validityMonths: 6, autoRuleKey: null, title: 'Main hakim sendiri hingga menyebabkan tindakan hukum', description: 'Segala bentuk "main hakim" sendiri seperti pemukulan maupun pertikaian yang dilakukan oleh Pekerja terhadap sesama Pekerja hingga menyebabkan adanya tindakan hukum.' },
]
