package com.bugunluk.app

import android.content.Context
import android.net.Uri
import android.provider.DocumentsContract
import android.provider.DocumentsContract.Document
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.io.IOException
import java.io.InputStream
import java.io.OutputStream
import java.time.LocalDate
import java.util.zip.ZipEntry
import java.util.zip.ZipInputStream
import java.util.zip.ZipOutputStream

/** Yedek klasörünün gerektirdiği işlemler. Gerçekte kullanıcının seçtiği klasör, testlerde düz bir klasör. */
interface Yer {
    fun adlar(alt: String?): Set<String>
    fun yaz(alt: String?, ad: String, icerik: (OutputStream) -> Unit)
    fun oku(alt: String?, ad: String): InputStream?
    fun sil(alt: String?, ad: String)
    fun adDegistir(eski: String, yeni: String)
}

class Yedek(private val depo: Depo) {

    fun veri(): JSONObject {
        val g = JSONObject()
        depo.gunler().forEach { (k, v) -> g.put(k, JSONObject(v.first.toString()).put("u", v.second)) }
        val m = JSONArray()
        depo.mektuplar().forEach { m.put(JSONObject().put("id", it.id).put("w", it.yazildi).put("o", it.acilis).put("t", it.metin).put("r", it.okundu)) }
        return JSONObject().put("uygulama", "bugunluk").put("surum", 1).put("gunler", g).put("mektuplar", m)
    }

    // --- tek dosya ---
    fun zipYaz(cikis: OutputStream) {
        ZipOutputStream(cikis.buffered()).use { z ->
            val v = veri()
            z.putNextEntry(ZipEntry(VERI)); z.write(v.toString().toByteArray()); z.closeEntry()
            z.setLevel(0) // fotoğraflar zaten sıkıştırılmış
            fotolar(v).forEach { id ->
                val f = depo.foto(id)
                if (f != null && f.exists()) { z.putNextEntry(ZipEntry("foto/$id.jpg")); f.inputStream().use { it.copyTo(z) }; z.closeEntry() }
            }
        }
    }

    fun zipYukle(ac: () -> InputStream): Sonuc {
        var v: JSONObject? = null
        ZipInputStream(ac().buffered()).use { z ->
            while (v == null) { val e = z.nextEntry ?: break; if (e.name == VERI) v = coz(oku(z, VERI_SINIR)) }
        }
        val gerekli = fotolar(v ?: throw IOException("Yedek dosyası değil")).toSet()
        ZipInputStream(ac().buffered()).use { z ->
            while (true) {
                val e = z.nextEntry ?: break
                val id = e.name.removePrefix("foto/").removeSuffix(".jpg")
                if (e.name == "foto/$id.jpg" && id in gerekli) fotoKoy(id, z)
            }
        }
        return birlestir(v!!)
    }

    // --- otomatik yedek klasörü ---
    fun klasoreYaz(y: Yer, bugun: LocalDate = LocalDate.now()) {
        val v = veri()
        val var_ = y.adlar(FOTO)
        fotolar(v).forEach { id ->
            val f = depo.foto(id)
            if ("$id.jpg" !in var_ && f != null && f.exists()) y.yaz(FOTO, "$id.jpg") { o -> f.inputStream().use { it.copyTo(o) } }
        }
        // Önce yeni dosya eksiksiz yazılır, eskisi ondan sonra değişir: yarıda kesilirse eski yedek durur.
        val ad = "bugunluk-$bugun.json"
        val gecici = "$ad.yeni"
        if (gecici in y.adlar(null)) y.sil(null, gecici)
        y.yaz(null, gecici) { it.write(v.toString().toByteArray()) }
        if (ad in y.adlar(null)) y.sil(null, ad)
        y.adDegistir(gecici, ad)
        y.adlar(null).filter { GUNLUK.matches(it) }.sortedDescending().drop(7).forEach { y.sil(null, it) }
    }

    fun klasordenYukle(y: Yer): Sonuc {
        val adlar = y.adlar(null)
        // ".yeni" yalnızca ad değişimi yarıda kaldıysa bulunur; bozuksa bir öncekine geçilir.
        val adaylar = adlar.filter { GUNLUK.matches(it.removeSuffix(".yeni")) }.sortedDescending()
        for (ad in adaylar) {
            val v = runCatching { y.oku(null, ad)!!.use { coz(oku(it, VERI_SINIR)) } }.getOrNull() ?: continue
            fotolar(v).forEach { id -> y.oku(FOTO, "$id.jpg")?.use { fotoKoy(id, it) } }
            return birlestir(v)
        }
        throw IOException("Bu klasörde yedek yok")
    }

    // --- ortak ---
    private fun coz(b: ByteArray): JSONObject = JSONObject(String(b)).also {
        if (it.optString("uygulama") != "bugunluk" || it.optJSONObject("gunler") == null) throw IOException("Yedek dosyası değil")
        if (it.optInt("surum") > 1) throw IOException("Bu yedek daha yeni bir sürümden")
    }

    /** Telefondaki hiçbir yazı kaybolmaz: aynı gün iki yerde de varsa son değiştirilen kalır. */
    private fun birlestir(v: JSONObject): Sonuc {
        var yeni = 0; var guncel = 0; var mektup = 0
        val db = depo.writableDatabase
        db.beginTransaction()
        try {
            val eski = depo.gunler()
            val eskiM = depo.mektuplar().map { it.id }.toSet()
            val g = v.getJSONObject("gunler")
            g.keys().forEach { k ->
                val x = g.optJSONObject(k) ?: return@forEach
                if (!Depo.tarihMi(k)) return@forEach
                val u = x.optLong("u")
                val t = Depo.gunTemizle(x)
                t.put("ps", JSONArray(t.optJSONArray("ps").liste().filter { depo.foto(it)?.exists() == true }))
                if (Depo.bosMu(t)) return@forEach
                val e = eski[k]
                if (e == null) yeni++ else if (u > e.second) guncel++ else return@forEach
                depo.gunYaz(k, t, u)
            }
            val m = v.optJSONArray("mektuplar") ?: JSONArray()
            for (i in 0 until m.length()) {
                val x = m.optJSONObject(i) ?: continue
                val id = x.optString("id")
                if (id in eskiM || !Depo.FOTO.matches(id) || !Depo.tarihMi(x.optString("o")) || !Depo.tarihMi(x.optString("w")) || x.optString("t").isBlank()) continue
                depo.mektupKoy(Mektup(id, x.optString("w"), x.optString("o"), x.optString("t"), x.optBoolean("r"), x.optBoolean("r")))
                mektup++
            }
            db.setTransactionSuccessful()
        } finally { db.endTransaction() }
        return Sonuc(yeni, guncel, mektup)
    }

    private fun fotolar(v: JSONObject): List<String> = v.getJSONObject("gunler").let { g ->
        g.keys().asSequence().flatMap { g.optJSONObject(it)?.optJSONArray("ps").liste() }.filter { Depo.FOTO.matches(it) }.distinct().toList()
    }

    private fun fotoKoy(id: String, giris: InputStream) {
        val f = depo.foto(id) ?: return
        if (f.exists()) return
        val g = File(f.path + ".gecici")
        try { g.writeBytes(oku(giris, FOTO_SINIR)); if (!g.renameTo(f)) throw IOException("Fotoğraf kaydedilemedi") } finally { g.delete() }
    }

    private fun oku(g: InputStream, sinir: Int): ByteArray {
        val o = java.io.ByteArrayOutputStream(); val b = ByteArray(64 * 1024)
        while (true) { val n = g.read(b); if (n < 0) break; o.write(b, 0, n); if (o.size() > sinir) throw IOException("Dosya çok büyük") }
        return o.toByteArray()
    }

    data class Sonuc(val yeni: Int, val guncel: Int, val mektup: Int)

    companion object {
        private const val VERI = "veri.json"
        private const val FOTO = "fotograflar"
        private const val VERI_SINIR = 200 * 1024 * 1024
        private const val FOTO_SINIR = 30 * 1024 * 1024
        private val GUNLUK = Regex("bugunluk-\\d{4}-\\d{2}-\\d{2}\\.json")
    }
}

/** Kullanıcının seçtiği klasör (depolama izni istemeden, Android'in dosya seçicisiyle). */
class SecilenKlasor(ctx: Context, private val agac: Uri) : Yer {
    private val cr = ctx.contentResolver
    private val kok = DocumentsContract.getTreeDocumentId(agac)

    private fun cocuklar(ust: String): Map<String, String> {
        val u = DocumentsContract.buildChildDocumentsUriUsingTree(agac, ust)
        return (cr.query(u, arrayOf(Document.COLUMN_DISPLAY_NAME, Document.COLUMN_DOCUMENT_ID), null, null, null) ?: throw IOException("Klasöre ulaşılamıyor")).use { c ->
            buildMap { while (c.moveToNext()) put(c.getString(0), c.getString(1)) }
        }
    }

    private fun uri(id: String): Uri = DocumentsContract.buildDocumentUriUsingTree(agac, id)
    private fun ust(alt: String?, olustur: Boolean): String? = if (alt == null) kok else cocuklar(kok)[alt] ?: if (!olustur) null else
        DocumentsContract.getDocumentId(DocumentsContract.createDocument(cr, uri(kok), Document.MIME_TYPE_DIR, alt) ?: throw IOException("Klasör açılamadı"))

    override fun adlar(alt: String?) = ust(alt, false)?.let { cocuklar(it).keys } ?: emptySet()

    override fun yaz(alt: String?, ad: String, icerik: (OutputStream) -> Unit) {
        val tur = if (ad.endsWith(".jpg")) "image/jpeg" else "application/octet-stream"
        val d = DocumentsContract.createDocument(cr, uri(ust(alt, true)!!), tur, ad) ?: throw IOException("Dosya açılamadı")
        try { (cr.openOutputStream(d) ?: throw IOException("Dosya açılamadı")).use(icerik) }
        catch (e: Exception) { runCatching { DocumentsContract.deleteDocument(cr, d) }; throw e }
    }

    override fun oku(alt: String?, ad: String) = ust(alt, false)?.let { cocuklar(it)[ad] }?.let { cr.openInputStream(uri(it)) }
    override fun sil(alt: String?, ad: String) { ust(alt, false)?.let { cocuklar(it)[ad] }?.let { DocumentsContract.deleteDocument(cr, uri(it)) } }
    override fun adDegistir(eski: String, yeni: String) { cocuklar(kok)[eski]?.let { DocumentsContract.renameDocument(cr, uri(it), yeni) } }
}
