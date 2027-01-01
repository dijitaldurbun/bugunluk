# Bugünlük

Android için sade, özel bir günlük uygulaması. Hesap yok, reklam yok, internet izni yok: yazılar telefondan çıkmaz.

**Durum:** deneme sürümü (0.1.0). Henüz Google Play'de değil.

## Neler var

- Günün sorusu, serbest yazı, ruh hâli, fotoğraf, yıldızlı günler
- Akış, takvim, arama, geçen yıl bugün, rastgele bir anı
- Gelecekteki bana: seçilen güne kadar kilitli mektuplar
- PIN, parmak izi ve kurtarma kodu
- Akşam hatırlatması
- Tek dosyaya yedek, seçilen klasöre otomatik yedek, geri yükleme
- 6 tema rengi, açık ve koyu görünüm
- **Plus:** günde 10 fotoğraf, PDF günlük, yılın özeti, 2 yazı tipi, 3 ek tema. Deneme sürümünde Ayarlar'dan ücretsiz açılır.

## Nasıl çalışır

| Yer | Ne yapar |
| --- | --- |
| `app/src/main/assets/` | Ekranlar (`app.js`, `app.css`) ve günün soruları (`sorular.js`) |
| `MainActivity.kt` | Ekranı açar; kilit, fotoğraf, yedek ve yazdırma ile ekran arasındaki köprü |
| `Depo.kt` | Günler, mektuplar ve ayarlar (telefondaki SQLite dosyası) |
| `Kilit.kt` | PIN ve kurtarma kodu (yalnızca özetleri saklanır) |
| `Yedek.kt` | Yedek alma ve geri yükleme |
| `Hatirlatici.kt` | Akşam hatırlatması ve mektup bildirimi |

Bilinmesi gerekenler:

- PIN uygulamayı kilitler, telefondaki veriyi ayrıca şifrelemez. Verileri Android'in kendi uygulama alanı ve telefonun şifrelemesi korur.
- Yedek dosyası şifresizdir.
- Android 9 ve üstünde çalışır.

## Derleme

JDK 17 veya üstü ve Android SDK 36 gerekir.

```
./gradlew :app:testDebugUnitTest   # Android tarafının denemeleri
node web-test/ekran.test.js        # Ekran denemeleri (Playwright gerekir)
./gradlew :app:assembleRelease     # APK
```

İmzalı APK için köke `keystore.properties` koy (`storeFile`, `storePassword`, `keyAlias`, `keyPassword`). Bu dosya ve anahtar depoya **konmaz**.

Mağaza sürümünden önce `app/build.gradle.kts` içindeki `DENEME` değeri `false` yapılmalı ve Plus, Google Play ödemesine bağlanmalı.

## Lisanslar

Baloo 2, Young Serif ve Caveat yazı tipleri SIL Open Font License 1.1 ile dağıtılır, metinleri `app/src/main/assets/lisanslar/` klasöründedir.
