# Reader

Koyu tema odaklı, Apple tasarım diline uygun kişisel belge ve rapor okuma stüdyosu. `.md`, `.docx`, `.pdf`, `.xlsx`/`.xls`, `.csv` ve `.txt` dosyalarını uzantı ve içerikten otomatik algılar; standart, göz yormayan bir okuma deneyimi, kalıcı vurgulama/altını çizme, kişisel not defteri ve hızlı PIN kilidi sunar.

## Özellikler

- **Çoklu Format Desteği (Otomatik Algılama)**
  - **Markdown & Metin (`.md`, `.mdx`, `.txt`, `.json`):** GFM tabloları, otomatik içindekiler (TOC), kopyalanabilir kod blokları ve belge içi hızlı düzenleme modu.
  - **Word (`.docx`):** Semantik HTML dönüşümü ile aynı okuma tipografisi, içindekiler ve vurgulama desteği.
  - **PDF (`.pdf`):** Çift görünüm — *Akıllı Okuma* (metin çıkarımı + karanlık tema + vurgu/not) ve *Orijinal PDF* görünümü.
  - **Excel & CSV (`.xlsx`, `.xls`, `.csv`):** Çok sayfalı sekme yapısı, sütun sıralama, canlı arama/filtreleme ve CSV dışa aktarımı.
- **Akıllı Okuma, Vurgulama & Altını Çizme**
  - Herhangi bir pasajı seçtiğinde açılan yüzen araç çubuğu ile 5 farklı renkte **vurgu** veya **altı çizili** işaretleme ve pasaja bağlı not ekleme.
  - Tüm raporlardaki vurguları tek yerden filtreleyip ilgili satıra doğrudan atlama.
  - `Ctrl/Cmd + K` ile tüm belgeler, notlar ve vurgular arasında anlık arama; `Ctrl/Cmd + F` ile belge içi bulma; `F` ile Odak Modu.
- **Kişisel Not Defteri**
  - Bağımsız veya belgelere bağlı Markdown notlar, etiketleme, sabitleme, önizleme ve otomatik kayıt.
- **Kişisel Hesap & Hızlı PIN Girişi**
  - `scrypt` ile tuzlanmış PIN doğrulaması ve `HttpOnly` imzalı oturum çerezi. Ayarlardan profil adı ve PIN kodu güncellenebilir.
- **Koyu Tema Öncelikli Kişiselleştirme**
  - Obsidyen (varsayılan), OLED Siyah, Sıcak Sepya ve Açık okuma temaları; SF Sans, Editorial Serif ve Mono yazı tipleri; metin boyutu, satır aralığı ve sayfa genişliği ayarları Supabase Postgres üzerinde saklanır.

## Teknoloji Yığını

- **Framework:** Next.js 15 (App Router, React 19, TypeScript)
- **Stil & Hareket:** Tailwind CSS v4, Framer Motion, Lucide Icons, Sonner
- **Veritabanı:** Supabase Postgres (`postgres` sürücüsü, Row Level Security aktif)
- **Belge İşleme:** `react-markdown`, `remark-gfm`, `rehype-slug`, `mammoth`, `xlsx`, `pdf-parse`

## Kurulum

1. Bağımlılıkları yükleyin:
   ```bash
   npm install
   ```

2. `.env.example` dosyasını `.env.local` olarak kopyalayıp kendi Supabase Postgres bilgilerinizi girin:
   ```bash
   cp .env.example .env.local
   ```

3. Veritabanı şemasını ve kişisel hesabı oluşturun:
   ```bash
   npm run db:setup
   ```

4. *(İsteğe bağlı)* Yerel `Trend/` ve `Models/` klasörlerinizdeki raporları hesabınıza aktarın:
   ```bash
   npm run db:import
   ```

5. Geliştirme sunucusunu başlatın:
   ```bash
   npm run dev
   ```

## Ortam Değişkenleri

| Değişken | Açıklama |
| --- | --- |
| `DATABASE_URL` | Supabase Postgres bağlantı adresi (Vercel için Supavisor Transaction Pooler `:6543` önerilir) |
| `SESSION_SECRET` | İmzalı oturum çerezleri için en az 32 karakterlik rastgele anahtar |
| `READER_DEFAULT_PIN` | İlk kurulumda oluşturulacak kişisel PIN kodu (varsayılan: `2026`) |

## Proje Yapısı

```text
src/
├── app/
│   ├── api/            # PIN auth, account, documents, highlights, notes route handlers
│   ├── globals.css     # Dark-mode-first Apple tasarım token'ları ve tipografi
│   ├── layout.tsx      # Fontlar, color-scheme ve toast sağlayıcı
│   └── page.tsx        # Sunucu tarafı oturum kontrolü ve Reader giriş noktası
├── components/         # PinLockScreen, ReaderApp, DocumentRenderer, NotebookView, HighlightsView...
└── lib/                # Postgres istemcisi, PIN/cookie auth, çoklu format parser ve DOM vurgu motoru
scripts/
├── setup-db.mjs        # İdempotent şema kurulumu ve RLS yapılandırması
└── import-reports.mjs  # Yerel rapor klasörlerini veritabanına aktaran betik
```

## Komutlar

- `npm run dev` — Geliştirme sunucusunu başlatır
- `npm run typecheck` — TypeScript tip kontrolü
- `npm run lint` — ESLint kontrolü
- `npm run build` — Üretim derlemesi
- `npm run db:setup` — Veritabanı şemasını kurar/günceller
- `npm run db:import` — Yerel raporları veritabanına aktarır
