package com.bugunluk.app

import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.PBEKeySpec

/** PIN ve kurtarma kodu. İkisinin de kendisi değil, yalnızca geri çevrilemeyen özeti saklanır. */
class Kilit(private val depo: Depo, private val saat: () -> Long = System::currentTimeMillis) {

    val acik: Boolean get() = depo.ayar("pin") != null

    /** PIN'i kurar ve bir kez gösterilecek kurtarma kodunu döndürür. */
    fun kur(pin: String): String? {
        if (!PIN.matches(pin)) return null
        depo.ayarYaz("pin", ozet(pin))
        sayaciSifirla()
        return yeniKod()
    }

    fun yeniKod(): String {
        val r = SecureRandom()
        val kod = (1..12).map { HARF[r.nextInt(HARF.length)] }.joinToString("")
        depo.ayarYaz("kod", ozet(kod))
        return kod.chunked(4).joinToString(" ")
    }

    fun kaldir() {
        depo.ayarYaz("pin", null); depo.ayarYaz("kod", null); depo.ayarYaz("parmak", null)
        sayaciSifirla()
    }

    /** Beklenmesi gereken saniye; 0 ise denenebilir. */
    fun bekle(): Int = (((depo.ayar("kilitBitis")?.toLongOrNull() ?: 0) - saat()).coerceIn(0, EN_UZUN) / 1000.0).let { Math.ceil(it).toInt() }

    fun pinDene(pin: String) = dene(pin, "pin")
    fun kodDene(kod: String) = dene(kod.uppercase(java.util.Locale.ROOT).filter { it in HARF }, "kod")

    private fun dene(girilen: String, tur: String): Boolean {
        if (bekle() > 0) return false
        val kayit = depo.ayar(tur) ?: return false
        if (esit(girilen, kayit)) { sayaciSifirla(); return true }
        val n = (depo.ayar("yanlis")?.toIntOrNull() ?: 0) + 1
        depo.ayarYaz("yanlis", n.toString())
        if (n >= 5) depo.ayarYaz("kilitBitis", (saat() + minOf(30_000L shl minOf(n - 5, 10), EN_UZUN)).toString())
        return false
    }

    private fun sayaciSifirla() { depo.ayarYaz("yanlis", null); depo.ayarYaz("kilitBitis", null) }

    private fun ozet(s: String): String {
        val tuz = ByteArray(16).also { SecureRandom().nextBytes(it) }
        return b64(tuz) + ":" + b64(turet(s, tuz))
    }

    private fun esit(s: String, kayit: String): Boolean {
        val (tuz, oz) = kayit.split(":").map { Base64.decode(it, Base64.NO_WRAP) }
        return MessageDigest.isEqual(turet(s, tuz), oz)
    }

    private fun turet(s: String, tuz: ByteArray): ByteArray =
        SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256").generateSecret(PBEKeySpec(s.ifEmpty { " " }.toCharArray(), tuz, 60_000, 256)).encoded

    private fun b64(b: ByteArray) = Base64.encodeToString(b, Base64.NO_WRAP)

    companion object {
        private val PIN = Regex("[0-9]{4}")
        private const val HARF = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789" // 0/O ve 1/I karışmasın
        private const val EN_UZUN = 15 * 60_000L
    }
}
