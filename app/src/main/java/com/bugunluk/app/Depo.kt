package com.bugunluk.app

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import org.json.JSONArray
import org.json.JSONObject
import java.io.File
import java.time.LocalDate
import java.util.UUID

/** Günlüğün tamamı burada: günler, mektuplar ve ayarlar telefonun içindeki SQLite dosyasında durur. */
class Depo private constructor(private val ctx: Context) : SQLiteOpenHelper(ctx, "bugunluk.db", null, 1) {

    val fotoKlasoru: File get() = File(ctx.filesDir, "foto").apply { mkdirs() }

    override fun onConfigure(db: SQLiteDatabase) {
        db.enableWriteAheadLogging()
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL("CREATE TABLE gun(k TEXT PRIMARY KEY, v TEXT NOT NULL, u INTEGER NOT NULL)")
        db.execSQL("CREATE TABLE mektup(id TEXT PRIMARY KEY, w TEXT NOT NULL, o TEXT NOT NULL, t TEXT NOT NULL, r INTEGER NOT NULL DEFAULT 0, b INTEGER NOT NULL DEFAULT 0)")
        db.execSQL("CREATE TABLE ayar(k TEXT PRIMARY KEY, v TEXT NOT NULL)")
    }

    override fun onUpgrade(db: SQLiteDatabase, eski: Int, yeni: Int) = Unit

    // --- ayarlar ---
    fun ayar(k: String): String? =
        readableDatabase.rawQuery("SELECT v FROM ayar WHERE k=?", arrayOf(k)).use { if (it.moveToFirst()) it.getString(0) else null }

    fun ayarYaz(k: String, v: String?) {
        if (v == null) writableDatabase.delete("ayar", "k=?", arrayOf(k))
        else writableDatabase.insertWithOnConflict("ayar", null, ContentValues().apply { put("k", k); put("v", v) }, SQLiteDatabase.CONFLICT_REPLACE)
    }

    // --- günler ---
    /** Boş bir gün kaydedilmez, varsa silinir. */
    fun gunYaz(k: String, v: JSONObject, zaman: Long = System.currentTimeMillis()): Boolean {
        if (!tarihMi(k)) return false
        val g = gunTemizle(v)
        if (bosMu(g)) gunSil(k)
        else writableDatabase.insertWithOnConflict("gun", null,
            ContentValues().apply { put("k", k); put("v", g.toString()); put("u", zaman) }, SQLiteDatabase.CONFLICT_REPLACE)
        ayarYaz("kirli", "1")
        return true
    }

    fun gunSil(k: String) {
        writableDatabase.delete("gun", "k=?", arrayOf(k))
        ayarYaz("kirli", "1")
    }

    fun gun(k: String): JSONObject? {
        val n = readableDatabase.rawQuery("SELECT length(v) FROM gun WHERE k=?", arrayOf(k)).use { if (it.moveToFirst()) it.getInt(0) else return null }
        return JSONObject(metinOku("gun", "v", "k", k, n))
    }

    /** Her satır: k -> (içerik, son değişiklik zamanı) */
    fun gunler(): LinkedHashMap<String, Pair<JSONObject, Long>> {
        val m = LinkedHashMap<String, Pair<JSONObject, Long>>()
        // Çok uzun yazılarda CursorWindow sınırına takılmamak için önce anahtarlar, sonra parça parça içerik okunur.
        readableDatabase.rawQuery("SELECT k,length(v),u FROM gun ORDER BY k", null).use { c ->
            while (c.moveToNext()) m[c.getString(0)] = JSONObject(metinOku("gun", "v", "k", c.getString(0), c.getInt(1))) to c.getLong(2)
        }
        return m
    }

    private fun metinOku(tablo: String, sutun: String, anahtar: String, deger: String, uzunluk: Int): String {
        val s = StringBuilder(uzunluk)
        var i = 1
        do {
            readableDatabase.rawQuery("SELECT substr($sutun,$i,$PARCA) FROM $tablo WHERE $anahtar=?", arrayOf(deger)).use { if (it.moveToFirst()) s.append(it.getString(0)) }
            i += PARCA
        } while (i <= uzunluk)
        return s.toString()
    }

    fun fotoEkle(k: String, idler: List<String>) {
        // Okuyup yazarken araya yeni yazılan metin girip kaybolmasın.
        val db = writableDatabase
        db.beginTransaction()
        try {
            val g = gun(k) ?: JSONObject()
            val ps = g.optJSONArray("ps") ?: JSONArray()
            idler.forEach { ps.put(it) }
            gunYaz(k, g.put("ps", ps))
            db.setTransactionSuccessful()
        } finally { db.endTransaction() }
    }

    /** Hiçbir günde geçmeyen fotoğraf dosyalarını temizler. */
    fun sahipsizFotolariSil() {
        val kullanilan = gunler().values.flatMap { (g, _) -> g.optJSONArray("ps").liste() }.toSet()
        val sinir = System.currentTimeMillis() - 60 * 60 * 1000
        fotoKlasoru.listFiles()?.forEach { if (it.nameWithoutExtension !in kullanilan && it.lastModified() < sinir) it.delete() }
    }

    fun foto(id: String): File? = if (FOTO.matches(id)) File(fotoKlasoru, "$id.jpg") else null

    // --- mektuplar ---
    fun mektupEkle(acilis: String, metin: String, bugun: LocalDate = LocalDate.now()): Boolean {
        if (!tarihMi(acilis) || LocalDate.parse(acilis) <= bugun || metin.isBlank()) return false
        mektupKoy(Mektup(UUID.randomUUID().toString(), bugun.toString(), acilis, metin, false, false))
        ayarYaz("kirli", "1")
        return true
    }

    fun mektupKoy(m: Mektup) {
        writableDatabase.insertWithOnConflict("mektup", null, ContentValues().apply {
            put("id", m.id); put("w", m.yazildi); put("o", m.acilis); put("t", m.metin)
            put("r", if (m.okundu) 1 else 0); put("b", if (m.bildirildi) 1 else 0)
        }, SQLiteDatabase.CONFLICT_REPLACE)
    }

    fun mektuplar(): List<Mektup> = readableDatabase.rawQuery("SELECT id,w,o,length(t),r,b FROM mektup ORDER BY o,w", null).use { c ->
        buildList {
            while (c.moveToNext()) add(Mektup(c.getString(0), c.getString(1), c.getString(2),
                metinOku("mektup", "t", "id", c.getString(0), c.getInt(3)), c.getInt(4) == 1, c.getInt(5) == 1))
        }
    }

    fun mektupIsaretle(id: String, sutun: String) {
        require(sutun == "r" || sutun == "b")
        writableDatabase.execSQL("UPDATE mektup SET $sutun=1 WHERE id=?", arrayOf(id))
        if (sutun == "r") ayarYaz("kirli", "1")
    }

    fun mektupSil(id: String) {
        writableDatabase.delete("mektup", "id=?", arrayOf(id))
        ayarYaz("kirli", "1")
    }

    /** Ekrana giden liste: günü gelmemiş mektubun metni hiç verilmez. */
    fun mektupListesi(bugun: LocalDate = LocalDate.now()): JSONArray = JSONArray().also { a ->
        mektuplar().forEach { m ->
            val j = JSONObject().put("id", m.id).put("w", m.yazildi).put("o", m.acilis).put("r", m.okundu)
            if (LocalDate.parse(m.acilis) <= bugun) j.put("t", m.metin)
            a.put(j)
        }
    }

    companion object {
        private const val PARCA = 200_000
        val FOTO = Regex("[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}")

        @Volatile private var tek: Depo? = null
        fun al(ctx: Context): Depo = tek ?: synchronized(this) { tek ?: Depo(ctx.applicationContext).also { tek = it } }

        /** Yalnızca testler için. */
        fun sifirla() { tek?.close(); tek = null }

        fun tarihMi(k: String) = k.length == 10 && runCatching { LocalDate.parse(k) }.isSuccess

        fun bosMu(g: JSONObject) = g.optInt("m", -1) < 0 && g.optString("a").isBlank() && g.optString("t").isBlank() && g.optJSONArray("ps").liste().isEmpty()

        /** Yalnızca bildiğimiz alanları, beklenen türde geçirir (yedekten gelen veri de buradan geçer). */
        fun gunTemizle(v: JSONObject) = JSONObject().apply {
            put("m", v.optInt("m", -1).let { if (it in 0..4) it else -1 })
            put("a", v.optString("a")); put("t", v.optString("t")); put("q", v.optString("q"))
            put("s", v.optBoolean("s", false))
            put("ps", JSONArray(v.optJSONArray("ps").liste().filter { FOTO.matches(it) }.distinct().take(50)))
        }
    }
}

data class Mektup(val id: String, val yazildi: String, val acilis: String, val metin: String, val okundu: Boolean, val bildirildi: Boolean)

fun JSONArray?.liste(): List<String> = if (this == null) emptyList() else (0 until length()).map { optString(it) }
