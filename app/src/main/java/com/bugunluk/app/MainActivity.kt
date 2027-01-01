package com.bugunluk.app

import android.Manifest
import android.app.Activity
import android.app.NotificationManager
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.pm.ActivityInfo
import android.content.pm.PackageManager
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.ImageDecoder
import android.hardware.biometrics.BiometricManager
import android.hardware.biometrics.BiometricPrompt
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.CancellationSignal
import android.os.SystemClock
import android.print.PrintAttributes
import android.print.PrintManager
import android.provider.MediaStore
import android.provider.Settings
import android.view.View
import android.view.ViewGroup
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.LinearLayout
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayInputStream
import java.io.File
import java.time.LocalDate
import java.util.UUID
import java.util.concurrent.ExecutorService
import java.util.concurrent.Executors

/**
 * Ekranlar assets/ içindeki sayfada çizilir; kayıt, kilit, fotoğraf, yedek ve bildirim burada yapılır.
 * Sayfa yalnızca uygulamanın kendi dosyalarını görebilir, internete çıkamaz.
 */
class MainActivity : Activity() {
    private lateinit var depo: Depo
    private lateinit var kilit: Kilit
    private lateinit var web: WebView
    private lateinit var ust: View
    private lateinit var alt: View

    @Volatile private var acildi = false
    /** Fotoğraf seçici, yazdırma gibi bizim açtığımız ekranlardan dönünce PIN sorulmaz (en çok 5 dakika). */
    private var disarida = 0L
    private var bekleyenGun: String? = null
    private var bekleyenAdet = 0
    private var yazdiran: WebView? = null

    override fun onCreate(b: Bundle?) {
        super.onCreate(b)
        if (Build.VERSION.SDK_INT < 35 && resources.configuration.smallestScreenWidthDp < 600) requestedOrientation = ActivityInfo.SCREEN_ORIENTATION_PORTRAIT
        bekleyenGun = b?.getString("gun"); bekleyenAdet = b?.getInt("adet") ?: 0
        depo = Depo.al(this); kilit = Kilit(depo); acildi = !kilit.acik
        arayuzKur()
        gizlilik()
        if (Build.VERSION.SDK_INT >= 33) onBackInvokedDispatcher.registerOnBackInvokedCallback(0) { geri() }
        IS.execute { depo.sahipsizFotolariSil(); Hatirlatici.planla(this) }
        web.loadUrl("$KOK/index.html")
    }

    private fun arayuzKur() {
        web = WebView(this); ust = View(this); alt = View(this)
        web.ayarla()
        web.addJavascriptInterface(Kopru(), "Yerel")
        web.setBackgroundColor(getColor(R.color.zemin))
        val kok = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            addView(ust, ViewGroup.LayoutParams.MATCH_PARENT, 0)
            addView(web, LinearLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, 0, 1f))
            addView(alt, ViewGroup.LayoutParams.MATCH_PARENT, 0)
        }
        if (Build.VERSION.SDK_INT >= 30) {
            window.setDecorFitsSystemWindows(false)
            kok.setOnApplyWindowInsetsListener { v, i ->
                val s = i.getInsets(WindowInsets.Type.systemBars() or WindowInsets.Type.displayCutout())
                val k = i.getInsets(WindowInsets.Type.ime())
                v.setPadding(s.left, 0, s.right, 0)
                yukseklik(ust, s.top); yukseklik(alt, maxOf(s.bottom, k.bottom))
                WindowInsets.CONSUMED
            }
        }
        setContentView(kok)
    }

    private fun yukseklik(v: View, h: Int) { if (v.layoutParams.height != h) { v.layoutParams.height = h; v.requestLayout() } }

    @Suppress("SetJavaScriptEnabled")
    private fun WebView.ayarla() {
        settings.javaScriptEnabled = true
        settings.allowFileAccess = false
        settings.allowContentAccess = false
        settings.textZoom = settings.textZoom.coerceAtMost(130)
        overScrollMode = View.OVER_SCROLL_NEVER
        isVerticalScrollBarEnabled = false
        webViewClient = Sayfa()
    }

    private open inner class Sayfa : WebViewClient() {
        override fun shouldOverrideUrlLoading(v: WebView, r: WebResourceRequest) = true
        override fun shouldInterceptRequest(v: WebView, r: WebResourceRequest) = kaynak(r.url)
        override fun onRenderProcessGone(v: WebView, d: RenderProcessGoneDetail): Boolean { recreate(); return true }
    }

    private fun kaynak(u: Uri): WebResourceResponse {
        val yol = u.path.orEmpty().removePrefix("/")
        if (u.scheme == "https" && u.host == HOST) runCatching {
            if (yol.startsWith("p/")) depo.foto(yol.removePrefix("p/").removeSuffix(".jpg"))?.takeIf { it.exists() }?.let { return WebResourceResponse("image/jpeg", null, it.inputStream()) }
            else {
                val tur = when (yol.substringAfterLast('.')) { "html" -> "text/html"; "js" -> "text/javascript"; "css" -> "text/css"; "woff2" -> "font/woff2"; else -> null }
                if (tur != null) return WebResourceResponse(tur, if (tur.startsWith("text")) "utf-8" else null, assets.open(yol))
            }
        }
        return WebResourceResponse("text/plain", "utf-8", 404, "Yok", emptyMap(), ByteArrayInputStream(ByteArray(0)))
    }

    // --- yaşam döngüsü ---
    override fun onStart() {
        super.onStart()
        if (disarida != 0L && SystemClock.elapsedRealtime() - disarida > 5 * 60_000) kilitle()
        disarida = 0
        bildir("don", JSONObject().put("koyu", koyuMu()).put("izin", Hatirlatici.izinVar(this)))
    }

    override fun onResume() {
        super.onResume()
        disarida = 0
    }

    override fun onStop() {
        super.onStop()
        if (disarida == 0L) kilitle()
        IS.execute { otomatikYedek() }
    }

    override fun onDestroy() {
        super.onDestroy()
        yazdiran?.destroy(); web.destroy()
    }

    override fun onSaveInstanceState(b: Bundle) {
        super.onSaveInstanceState(b)
        b.putString("gun", bekleyenGun); b.putInt("adet", bekleyenAdet)
    }

    override fun onConfigurationChanged(c: Configuration) {
        super.onConfigurationChanged(c)
        bildir("koyu", JSONObject().put("koyu", koyuMu()))
    }

    @Deprecated("API 33 öncesi için")
    override fun onBackPressed() = geri()

    private fun geri() = web.evaluateJavascript("window.geri?window.geri():false") { if (it != "true") moveTaskToBack(true) }

    private fun kilitle() {
        if (!kilit.acik || !acildi) return
        acildi = false
        bildir("kilitlen", JSONObject())
    }

    private fun koyuMu() = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES

    /** Kilit açıkken son uygulamalar ekranında günlük görünmesin. */
    private fun gizlilik() {
        if (Build.VERSION.SDK_INT >= 33) setRecentsScreenshotEnabled(!kilit.acik)
        else if (kilit.acik) window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        else window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
    }

    private fun bildir(olay: String, v: JSONObject) = runOnUiThread {
        // U+2028/2029 JSON'da serbest ama eski betik motorlarında satır sonu sayılır.
        if (!isDestroyed) web.evaluateJavascript("window.yerelden&&window.yerelden('$olay',${v.toString().replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")})", null)
    }

    private fun mesaj(s: String) = bildir("mesaj", JSONObject().put("s", s))

    // --- yedek ---
    private fun otomatikYedek() {
        if (depo.ayar("otoYedek") != "1" || depo.ayar("kirli") != "1") return
        val k = depo.ayar("yedekKlasor") ?: return
        depo.ayarYaz("kirli", null)
        try {
            Yedek(depo).klasoreYaz(SecilenKlasor(this, Uri.parse(k)))
            depo.ayarYaz("sonYedek", LocalDate.now().toString()); depo.ayarYaz("yedekHata", null)
        } catch (e: Exception) {
            depo.ayarYaz("kirli", "1"); depo.ayarYaz("yedekHata", "1")
        }
        bildir("yedek", yedekDurumu())
    }

    private fun yedekDurumu() = JSONObject().put("oto", depo.ayar("otoYedek") == "1").put("son", depo.ayar("sonYedek") ?: "").put("hata", depo.ayar("yedekHata") == "1")

    private fun yukle(is_: () -> Yedek.Sonuc) = IS.execute {
        try {
            val s = is_()
            Hatirlatici.planla(this)
            bildir("yuklendi", JSONObject().put("yeni", s.yeni).put("guncel", s.guncel).put("mektup", s.mektup))
        } catch (e: Exception) {
            mesaj("Geri yüklenemedi: " + (e.message?.takeIf { e is java.io.IOException } ?: "dosya okunamadı"))
        }
    }

    // --- dışarıdaki ekranlar ---
    private fun cik(i: Intent, kod: Int) {
        disarida = SystemClock.elapsedRealtime()
        try { @Suppress("DEPRECATION") startActivityForResult(i, kod) }
        catch (e: ActivityNotFoundException) { disarida = 0; mesaj("Telefonunda bunu açacak uygulama bulunamadı") }
    }

    private fun fotoSec(k: String, adet: Int) {
        bekleyenGun = k; bekleyenAdet = adet
        val i = if (Build.VERSION.SDK_INT >= 33) Intent(MediaStore.ACTION_PICK_IMAGES).setType("image/*").apply { if (adet > 1) putExtra(MediaStore.EXTRA_PICK_IMAGES_MAX, adet) }
        else Intent(Intent.ACTION_GET_CONTENT).setType("image/*").addCategory(Intent.CATEGORY_OPENABLE).putExtra(Intent.EXTRA_ALLOW_MULTIPLE, adet > 1)
        cik(i, FOTO)
    }

    @Deprecated("Ek kitaplık kullanmamak için")
    override fun onActivityResult(kod: Int, sonuc: Int, d: Intent?) {
        val u = d?.data
        if (sonuc != RESULT_OK || d == null) { if (kod == KLASOR) bildir("yedek", yedekDurumu()); return }
        when (kod) {
            FOTO -> {
                val k = bekleyenGun ?: return
                val l = d.clipData?.let { c -> (0 until c.itemCount).mapNotNull { c.getItemAt(it).uri } } ?: listOfNotNull(u)
                val adet = bekleyenAdet
                IS.execute { fotoAl(k, l.take(adet)) ; if (l.size > adet) mesaj("Yalnızca ilk $adet fotoğraf eklendi") }
            }
            ZIP_YAZ -> if (u != null) IS.execute {
                try {
                    (contentResolver.openOutputStream(u, "wt") ?: throw java.io.IOException()).use { Yedek(depo).zipYaz(it) }
                    depo.ayarYaz("sonYedek", LocalDate.now().toString())
                    bildir("yedek", yedekDurumu()); mesaj("Yedek kaydedildi")
                } catch (e: Exception) { mesaj("Yedek kaydedilemedi, telefonda yer var mı bak") }
            }
            ZIP_OKU -> if (u != null) yukle { Yedek(depo).zipYukle { contentResolver.openInputStream(u) ?: throw java.io.IOException("Dosya açılamadı") } }
            KLASOR_OKU -> if (u != null) yukle { Yedek(depo).klasordenYukle(SecilenKlasor(this, u)) }
            KLASOR -> if (u != null) {
                val b = Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION
                contentResolver.takePersistableUriPermission(u, b)
                IS.execute {
                    depo.ayarYaz("yedekKlasor", u.toString()); depo.ayarYaz("otoYedek", "1"); depo.ayarYaz("kirli", "1")
                    otomatikYedek()
                    mesaj(if (depo.ayar("yedekHata") == "1") "Bu klasöre yazılamadı, başka bir klasör dene" else "Otomatik yedek açıldı")
                }
            }
        }
    }

    private fun fotoAl(k: String, l: List<Uri>) {
        val idler = l.mapNotNull { u ->
            val id = UUID.randomUUID().toString()
            val son = depo.foto(id)!!; val g = File(son.path + ".gecici")
            try {
                val bmp = ImageDecoder.decodeBitmap(ImageDecoder.createSource(contentResolver, u)) { dec, bilgi, _ ->
                    dec.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
                    val en = maxOf(bilgi.size.width, bilgi.size.height)
                    if (en > 1600) dec.setTargetSize((bilgi.size.width * 1600L / en).toInt().coerceAtLeast(1), (bilgi.size.height * 1600L / en).toInt().coerceAtLeast(1))
                }
                g.outputStream().use { bmp.compress(Bitmap.CompressFormat.JPEG, 85, it) }
                bmp.recycle()
                if (g.renameTo(son)) id else null
            } catch (e: Exception) { null } catch (e: OutOfMemoryError) { null } finally { g.delete() }
        }
        if (idler.isNotEmpty()) { depo.fotoEkle(k, idler); bildir("foto", JSONObject().put("k", k).put("l", JSONArray(idler))) }
        if (idler.size < l.size) mesaj("Bazı fotoğraflar açılamadı")
    }

    private fun yazdir(ad: String, html: String) {
        yazdiran?.destroy()
        yazdiran = WebView(this).apply {
            settings.allowFileAccess = false; settings.allowContentAccess = false
            webViewClient = object : Sayfa() {
                private var bitti = false
                override fun onPageFinished(v: WebView, url: String) {
                    if (bitti) return
                    bitti = true
                    disarida = SystemClock.elapsedRealtime()
                    (getSystemService(Context.PRINT_SERVICE) as PrintManager).print(ad, v.createPrintDocumentAdapter(ad), PrintAttributes.Builder().setMediaSize(PrintAttributes.MediaSize.ISO_A5).build())
                }
            }
            loadDataWithBaseURL("$KOK/", html, "text/html", "utf-8", null)
        }
    }

    private fun parmakVar(): Boolean = when {
        Build.VERSION.SDK_INT >= 30 -> getSystemService(BiometricManager::class.java).canAuthenticate(BiometricManager.Authenticators.BIOMETRIC_WEAK) == BiometricManager.BIOMETRIC_SUCCESS
        Build.VERSION.SDK_INT == 29 -> @Suppress("DEPRECATION") (getSystemService(BiometricManager::class.java).canAuthenticate() == BiometricManager.BIOMETRIC_SUCCESS)
        else -> packageManager.hasSystemFeature(PackageManager.FEATURE_FINGERPRINT)
    }

    private fun parmakSor() {
        val p = BiometricPrompt.Builder(this).setTitle("Bugünlük").setSubtitle("Günlüğünü aç").setNegativeButton("PIN gir", mainExecutor) { _, _ -> }
        if (Build.VERSION.SDK_INT >= 30) p.setAllowedAuthenticators(BiometricManager.Authenticators.BIOMETRIC_WEAK)
        p.build().authenticate(CancellationSignal(), mainExecutor, object : BiometricPrompt.AuthenticationCallback() {
            override fun onAuthenticationSucceeded(r: BiometricPrompt.AuthenticationResult) { acildi = true; bildir("acildi", JSONObject()) }
        })
    }

    private fun izinIste() {
        if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED)
            requestPermissions(arrayOf(Manifest.permission.POST_NOTIFICATIONS), 1)
        else if (!getSystemService(NotificationManager::class.java).areNotificationsEnabled()) bildirimAyari()
    }

    private fun bildirimAyari() = cik(Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS).putExtra(Settings.EXTRA_APP_PACKAGE, packageName), AYAR)

    override fun onRequestPermissionsResult(kod: Int, izinler: Array<out String>, sonuc: IntArray) {
        val izin = Hatirlatici.izinVar(this)
        bildir("izin", JSONObject().put("var", izin))
        if (izin || Build.VERSION.SDK_INT < 33) return
        // Android bir daha sormuyorsa izin yalnızca telefonun ayarlarından açılabilir.
        if (depo.ayar("izinSoruldu") == "1" && !shouldShowRequestPermissionRationale(Manifest.permission.POST_NOTIFICATIONS)) bildirimAyari()
        depo.ayarYaz("izinSoruldu", "1")
    }

    /** Sayfanın çağırabildiği işlemler. Kilit açılmadan hiçbir yazı verilmez. */
    inner class Kopru {
        @JavascriptInterface fun baslangic(): String = JSONObject()
            .put("kilitli", !acildi).put("pin", kilit.acik).put("parmak", depo.ayar("parmak") == "1").put("parmakVar", parmakVar())
            .put("koyu", koyuMu()).put("deneme", BuildConfig.DENEME).put("surum", BuildConfig.VERSION_NAME)
            .put("arayuz", JSONObject(depo.ayar("arayuz") ?: "{}")).toString()

        @JavascriptInterface fun veri(): String {
            if (!acildi) return ""
            val g = JSONObject(); depo.gunler().forEach { (k, v) -> g.put(k, v.first) }
            return JSONObject().put("gunler", g).put("mektuplar", depo.mektupListesi()).put("hatirlat", depo.ayar("hatirlat") == "1")
                .put("saat", depo.ayar("hatirlatSaat") ?: "21:30").put("izin", Hatirlatici.izinVar(this@MainActivity)).put("yedek", yedekDurumu()).toString()
        }

        @JavascriptInterface fun gunYaz(k: String, v: String) { depo.gunYaz(k, JSONObject(v)) }
        @JavascriptInterface fun gunSil(k: String) = depo.gunSil(k)
        @JavascriptInterface fun arayuzYaz(v: String) = depo.ayarYaz("arayuz", JSONObject(v).toString())
        @JavascriptInterface fun fotoSec(k: String, adet: Int) { if (Depo.tarihMi(k) && adet > 0) runOnUiThread { this@MainActivity.fotoSec(k, adet) } }

        @JavascriptInterface fun mektupEkle(acilis: String, metin: String): String {
            val tamam = depo.mektupEkle(acilis, metin)
            if (tamam) IS.execute { Hatirlatici.planla(this@MainActivity) }
            return JSONObject().put("tamam", tamam).put("l", depo.mektupListesi()).toString()
        }
        @JavascriptInterface fun mektupOkundu(id: String) { depo.mektupIsaretle(id, "r"); getSystemService(NotificationManager::class.java).cancel(2) }
        @JavascriptInterface fun mektupSil(id: String) { depo.mektupSil(id); IS.execute { Hatirlatici.planla(this@MainActivity) } }

        @JavascriptInterface fun pinDene(pin: String): String = sonuc(kilit.pinDene(pin))
        /** Doğru kod PIN'i kaldırır; kullanıcı isterse yenisini kurar. */
        @JavascriptInterface fun kodDene(kod: String): String {
            val t = kilit.kodDene(kod)
            if (t) { kilit.kaldir(); runOnUiThread { gizlilik() } }
            return sonuc(t)
        }
        private fun sonuc(t: Boolean): String { if (t) acildi = true; return JSONObject().put("tamam", t).put("bekle", kilit.bekle()).toString() }
        @JavascriptInterface fun pinKur(pin: String): String { val k = if (acildi) kilit.kur(pin) else null; runOnUiThread { gizlilik() }; return k ?: "" }
        @JavascriptInterface fun pinKaldir() { if (acildi) { kilit.kaldir(); runOnUiThread { gizlilik() } } }
        @JavascriptInterface fun yeniKod(): String = if (acildi && kilit.acik) kilit.yeniKod() else ""
        @JavascriptInterface fun parmakAyar(acik: Boolean) { if (acildi) depo.ayarYaz("parmak", if (acik) "1" else null) }
        @JavascriptInterface fun parmakSor() = runOnUiThread { if (!acildi && parmakVar()) this@MainActivity.parmakSor() }

        @JavascriptInterface fun hatirlat(acik: Boolean, saat: String) {
            depo.ayarYaz("hatirlat", if (acik) "1" else null); depo.ayarYaz("hatirlatSaat", saat)
            IS.execute { Hatirlatici.planla(this@MainActivity) }
        }
        @JavascriptInterface fun izinIste() = runOnUiThread { this@MainActivity.izinIste() }

        @JavascriptInterface fun yedekAl() = runOnUiThread {
            cik(Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("application/zip").putExtra(Intent.EXTRA_TITLE, "bugunluk-${LocalDate.now()}.zip"), ZIP_YAZ)
        }
        @JavascriptInterface fun yedekYukle(klasor: Boolean) = runOnUiThread {
            if (klasor) cik(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE), KLASOR_OKU)
            else cik(Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType("*/*"), ZIP_OKU)
        }
        @JavascriptInterface fun otoYedek(acik: Boolean) = runOnUiThread {
            if (acik) cik(Intent(Intent.ACTION_OPEN_DOCUMENT_TREE).addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_GRANT_WRITE_URI_PERMISSION or Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION), KLASOR)
            else IS.execute { depo.ayarYaz("otoYedek", null); depo.ayarYaz("yedekHata", null) }
        }
        @JavascriptInterface fun pdf(ad: String, html: String) = runOnUiThread { yazdir(ad, html) }

        @JavascriptInterface fun renk(zemin: String, kart: String, koyu: Boolean) = runOnUiThread {
            val z = Color.parseColor(zemin); val k = Color.parseColor(kart)
            web.setBackgroundColor(z); ust.setBackgroundColor(z); alt.setBackgroundColor(k); window.decorView.setBackgroundColor(z)
            if (Build.VERSION.SDK_INT >= 30) {
                val m = WindowInsetsController.APPEARANCE_LIGHT_STATUS_BARS or WindowInsetsController.APPEARANCE_LIGHT_NAVIGATION_BARS
                window.insetsController?.setSystemBarsAppearance(if (koyu) 0 else m, m)
            } else @Suppress("DEPRECATION") {
                window.decorView.systemUiVisibility = if (koyu) 0 else View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR or View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR
            }
            @Suppress("DEPRECATION") if (Build.VERSION.SDK_INT < 35) { window.statusBarColor = z; window.navigationBarColor = k }
        }
    }

    companion object {
        private const val HOST = "bugunluk.local"
        private const val KOK = "https://$HOST"
        private const val FOTO = 10; private const val ZIP_YAZ = 11; private const val ZIP_OKU = 12
        private const val KLASOR = 13; private const val KLASOR_OKU = 14; private const val AYAR = 15
        /** Uzun işler (yedek, fotoğraf, bildirim). Yazılar burada beklemez, yazıldığı anda kaydedilir. */
        val IS: ExecutorService = Executors.newSingleThreadExecutor()
    }
}
