package com.bugunluk.app

import android.app.AlarmManager
import android.app.Application
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Looper
import android.webkit.WebView
import org.json.JSONArray
import org.json.JSONObject
import org.junit.After
import org.junit.Assert.*
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.RuntimeEnvironment
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import java.io.ByteArrayInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.IOException
import java.io.OutputStream
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.ZoneId
import java.util.UUID
import java.util.concurrent.TimeUnit

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class UygulamaTest {
    private val ctx: Application get() = RuntimeEnvironment.getApplication()
    private lateinit var depo: Depo

    @Before fun kur() { Depo.sifirla(); ctx.deleteDatabase("bugunluk.db"); depo = Depo.al(ctx); depo.fotoKlasoru.listFiles()?.forEach { it.delete() } }
    @After fun bitir() = Depo.sifirla()

    private fun g(t: String, vararg ps: String) = JSONObject().put("m", 3).put("t", t).put("ps", JSONArray(ps.toList()))
    private fun foto(s: String) = UUID.randomUUID().toString().also { depo.foto(it)!!.writeText(s) }
    private fun temizle() { depo.writableDatabase.execSQL("DELETE FROM gun"); depo.writableDatabase.execSQL("DELETE FROM mektup"); depo.fotoKlasoru.listFiles()!!.forEach { it.delete() } }

    private class DuzKlasor(val k: File) : Yer {
        var bozul = false
        private fun f(alt: String?) = if (alt == null) k else File(k, alt)
        override fun adlar(alt: String?) = f(alt).listFiles()?.map { it.name }?.toSet() ?: emptySet()
        override fun yaz(alt: String?, ad: String, icerik: (OutputStream) -> Unit) { f(alt).mkdirs(); if (bozul) throw IOException("dolu"); File(f(alt), ad).outputStream().use(icerik) }
        override fun oku(alt: String?, ad: String) = File(f(alt), ad).takeIf { it.exists() }?.inputStream()
        override fun sil(alt: String?, ad: String) { File(f(alt), ad).delete() }
        override fun adDegistir(eski: String, yeni: String) { assertTrue(File(k, eski).renameTo(File(k, yeni))) }
    }
    private fun klasor() = DuzKlasor(File(ctx.cacheDir, UUID.randomUUID().toString()).apply { mkdirs() })

    @Test fun yazi_uygulama_kapaninca_kalir_bos_gun_silinir() {
        depo.gunYaz("2026-12-31", g("İğne \"iplik\" 😀\nsatır"))
        Depo.sifirla(); depo = Depo.al(ctx)
        assertEquals("İğne \"iplik\" 😀\nsatır", depo.gun("2026-12-31")!!.getString("t"))
        depo.gunYaz("2026-12-31", JSONObject().put("t", "  "))
        assertNull(depo.gun("2026-12-31"))
        assertFalse(depo.gunYaz("../x", g("a")))
    }

    @Test fun cok_uzun_yazi_bozulmadan_okunur() {
        val uzun = "ığüşöç😀 ".repeat(400_000)
        depo.gunYaz("2026-01-01", g(uzun))
        assertEquals(uzun, depo.gunler()["2026-01-01"]!!.first.getString("t"))
        assertEquals(uzun, depo.gun("2026-01-01")!!.getString("t"))
    }

    @Test fun sahipsiz_fotograf_temizlenir_kullanilan_kalir() {
        val a = foto("a"); val b = foto("b"); val yeni = foto("c")
        depo.fotoEkle("2026-01-01", listOf(a))
        listOf(a, b).forEach { depo.foto(it)!!.setLastModified(1000) }
        depo.sahipsizFotolariSil()
        assertTrue(depo.foto(a)!!.exists()); assertFalse(depo.foto(b)!!.exists()); assertTrue(depo.foto(yeni)!!.exists())
        assertNull(depo.foto("../../databases/bugunluk"))
    }

    @Test fun mektup_gunu_gelmeden_metni_verilmez() {
        val b = LocalDate.of(2026, 6, 1)
        assertFalse(depo.mektupEkle("2026-06-01", "x", b))
        assertTrue(depo.mektupEkle("2026-06-02", "gizli", b))
        assertFalse(depo.mektupListesi(b).toString().contains("gizli"))
        assertTrue(depo.mektupListesi(b.plusDays(1)).toString().contains("gizli"))
    }

    @Test fun pin_kurtarma_kodu_ve_bekleme() {
        var saat = 1_000_000L
        val k = Kilit(depo) { saat }
        assertNull(k.kur("12a4"))
        val kod = k.kur("1234")!!
        assertTrue(Regex("[A-Z2-9]{4} [A-Z2-9]{4} [A-Z2-9]{4}").matches(kod))
        assertFalse(listOf("pin", "kod").any { depo.ayar(it)!!.contains("1234") || depo.ayar(it)!!.contains(kod.replace(" ", "")) })
        assertTrue(k.pinDene("1234"))
        repeat(5) { assertFalse(k.pinDene("0000")) }
        assertEquals(30, k.bekle()); assertFalse(k.pinDene("1234"))
        saat += 30_000
        assertFalse(k.kodDene("AAAA AAAA AAAA")); assertEquals(60, k.bekle())
        saat += 60_000
        assertTrue(k.kodDene(kod.lowercase())); assertEquals(0, k.bekle())
        val yeni = k.yeniKod()
        assertFalse(k.kodDene(kod)); assertTrue(k.kodDene(yeni))
        k.kaldir(); assertFalse(k.acik)
    }

    @Test fun tek_dosya_yedek_geri_gelir() {
        val a = foto("resim")
        depo.gunYaz("2026-02-03", g("yazı", a)); depo.mektupEkle(LocalDate.now().plusDays(9).toString(), "mektup")
        Kilit(depo).kur("1234")
        val o = ByteArrayOutputStream(); Yedek(depo).zipYaz(o)
        assertFalse(Yedek(depo).veri().toString().contains(depo.ayar("pin")!!))
        temizle()
        assertEquals(Yedek.Sonuc(1, 0, 1), Yedek(depo).zipYukle { ByteArrayInputStream(o.toByteArray()) })
        assertEquals("yazı", depo.gun("2026-02-03")!!.getString("t")); assertEquals("resim", depo.foto(a)!!.readText())
        assertEquals("mektup", depo.mektuplar().single().metin)
        assertEquals(Yedek.Sonuc(0, 0, 0), Yedek(depo).zipYukle { ByteArrayInputStream(o.toByteArray()) })
    }

    @Test fun geri_yukleme_yeni_yaziyi_ezmez() {
        depo.gunYaz("2026-02-03", g("eski"), 100); depo.gunYaz("2026-02-04", g("yedekte yeni"), 500)
        val o = ByteArrayOutputStream(); Yedek(depo).zipYaz(o)
        depo.gunYaz("2026-02-03", g("telefonda yeni"), 200); depo.gunYaz("2026-02-04", g("telefonda eski"), 400); depo.gunYaz("2026-02-05", g("başka"), 1)
        assertEquals(Yedek.Sonuc(0, 1, 0), Yedek(depo).zipYukle { ByteArrayInputStream(o.toByteArray()) })
        assertEquals(listOf("telefonda yeni", "yedekte yeni", "başka"), depo.gunler().values.map { it.first.getString("t") })
    }

    @Test fun bozuk_veya_yabanci_dosya_hicbir_seyi_degistirmez() {
        depo.gunYaz("2026-02-03", g("dur"))
        for (b in listOf(ByteArray(0), "merhaba".toByteArray(), ByteArray(5000) { 7 })) {
            assertThrows(IOException::class.java) { Yedek(depo).zipYukle { ByteArrayInputStream(b) } }
        }
        val o = ByteArrayOutputStream(); Yedek(depo).zipYaz(o)
        assertThrows(Exception::class.java) { Yedek(depo).zipYukle { ByteArrayInputStream(o.toByteArray().copyOf(60)) } }
        assertEquals("dur", depo.gun("2026-02-03")!!.getString("t"))
    }

    @Test fun klasor_yedegi_son_7_gunu_tutar_ve_yarida_kalirsa_eskisi_durur() {
        val y = klasor(); val a = foto("resim")
        for (i in 1..9) { depo.gunYaz("2026-03-0$i", g("gün $i", a)); Yedek(depo).klasoreYaz(y, LocalDate.of(2026, 3, i)) }
        Yedek(depo).klasoreYaz(y, LocalDate.of(2026, 3, 9))
        assertEquals((3..9).map { "bugunluk-2026-03-0$it.json" }.toSet() + "fotograflar", y.adlar(null))
        y.bozul = true
        assertThrows(IOException::class.java) { Yedek(depo).klasoreYaz(y, LocalDate.of(2026, 3, 9)) }
        File(y.k, "bugunluk-2026-03-10.json.yeni").writeText("{yarım")
        temizle()
        assertEquals(9, Yedek(depo).klasordenYukle(y).yeni)
        assertEquals("resim", depo.foto(a)!!.readText())
        assertThrows(IOException::class.java) { Yedek(depo).klasordenYukle(klasor()) }
    }

    @Test fun aksam_saati() {
        val an = LocalDateTime.of(2026, 5, 5, 21, 30)
        assertEquals(an, Hatirlatici.sonrakiAksam(an.minusMinutes(1), "21:30"))
        assertEquals(an.plusDays(1), Hatirlatici.sonrakiAksam(an, "21:30"))
        assertEquals(LocalDateTime.of(2026, 5, 5, 21, 30), Hatirlatici.sonrakiAksam(an.minusHours(5), "bozuk"))
    }

    @Test fun hatirlatma_ve_mektup_bildirimi() {
        shadowOf(ctx).grantPermissions(android.Manifest.permission.POST_NOTIFICATIONS)
        val nm = shadowOf(ctx.getSystemService(NotificationManager::class.java)); val am = shadowOf(ctx.getSystemService(AlarmManager::class.java))
        depo.ayarYaz("hatirlat", "1"); depo.ayarYaz("hatirlatSaat", "20:15")
        depo.mektupEkle(LocalDate.now().plusDays(3).toString(), "GİZLİ METİN")
        Hatirlatici.planla(ctx)
        assertEquals(2, am.scheduledAlarms.size); assertEquals(0, nm.size())
        Hatirlatici().onReceive(ctx, Intent("com.bugunluk.app.AKSAM")); assertEquals(1, nm.size())
        nm.allNotifications.clear(); ctx.getSystemService(NotificationManager::class.java).cancelAll()
        depo.gunYaz(LocalDate.now().toString(), g("yazdım"))
        Hatirlatici().onReceive(ctx, Intent("com.bugunluk.app.AKSAM")); assertEquals("yazdıysa haber verme", 0, nm.size())
        val dort = LocalDate.now().plusDays(4).atStartOfDay(ZoneId.systemDefault()).toInstant().toEpochMilli()
        Hatirlatici.planla(ctx, dort); assertEquals(1, nm.size())
        assertFalse(nm.allNotifications.single().extras.toString().contains("GİZLİ"))
        ctx.getSystemService(NotificationManager::class.java).cancelAll()
        Hatirlatici.planla(ctx, dort); assertEquals("ikinci kez haber verme", 0, nm.size())
        depo.ayarYaz("hatirlat", null); Hatirlatici.planla(ctx); assertEquals(0, am.scheduledAlarms.size)
    }

    @Test fun internet_izni_yok() {
        val p = ctx.packageManager.getPackageInfo(ctx.packageName, PackageManager.GET_PERMISSIONS).requestedPermissions!!.toList()
        assertFalse(p.toString(), p.any { it.contains("INTERNET") || it.contains("STORAGE") || it.contains("MEDIA") })
    }

    private fun bekle() { MainActivity.IS.submit {}.get(20, TimeUnit.SECONDS); shadowOf(Looper.getMainLooper()).idle() }

    private fun ekranDene() {
        depo.gunYaz("2026-02-03", g("sır")); Kilit(depo).kur("1234")
        val c = Robolectric.buildActivity(MainActivity::class.java).setup(); bekle()
        val k = c.get().Kopru()
        assertTrue(JSONObject(k.baslangic()).getBoolean("kilitli")); assertEquals("kilitliyken yazı verme", "", k.veri())
        assertEquals("", k.pinKur("9999")); k.pinKaldir(); assertTrue(Kilit(depo).acik)
        assertFalse(JSONObject(k.pinDene("1111")).getBoolean("tamam"))
        assertTrue(JSONObject(k.pinDene("1234")).getBoolean("tamam")); assertTrue(k.veri().contains("sır"))
        k.renk("#fdf7e3", "#ffffff", false); k.renk("#1b180e", "#282416", true); bekle()
        c.pause().stop(); bekle(); assertEquals("arka plana geçince kilitlen", "", k.veri())
        c.start().resume(); bekle(); k.pinDene("1234"); k.pinKaldir(); bekle()
        c.pause().stop(); bekle(); assertTrue(k.veri().contains("sır"))
        c.destroy()
    }
    @Test @Config(sdk = [28]) fun ekran_android_9() = ekranDene()
    @Test @Config(sdk = [30]) fun ekran_android_11() = ekranDene()
    @Test @Config(sdk = [34]) fun ekran_android_14() = ekranDene()
    @Test @Config(sdk = [36]) fun ekran_android_16() = ekranDene()
}
