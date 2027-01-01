package com.bugunluk.app

import android.Manifest
import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.os.Build
import java.time.Instant
import java.time.LocalDate
import java.time.LocalDateTime
import java.time.LocalTime
import java.time.ZoneId

/** Akşam hatırlatması ve günü gelen mektuplar. Bildirimde günlükten tek satır bile gösterilmez. */
class Hatirlatici : BroadcastReceiver() {

    override fun onReceive(ctx: Context, i: Intent) {
        if (i.action == AKSAM && Depo.al(ctx).ayar("hatirlat") == "1" && Depo.al(ctx).gun(LocalDate.now().toString()) == null)
            goster(ctx, 1, "Bugünün sayfası seni bekliyor", "Bir dakikan var mı?")
        planla(ctx)
    }

    companion object {
        private const val AKSAM = "com.bugunluk.app.AKSAM"
        private const val MEKTUP = "com.bugunluk.app.MEKTUP"
        private const val KANAL = "hatirlatma"
        private val MEKTUP_SAATI = LocalTime.of(9, 0)

        fun planla(ctx: Context, simdi: Long = System.currentTimeMillis()) {
            val depo = Depo.al(ctx)
            val an = LocalDateTime.ofInstant(Instant.ofEpochMilli(simdi), ZoneId.systemDefault())
            kur(ctx, AKSAM, if (depo.ayar("hatirlat") == "1") sonrakiAksam(an, depo.ayar("hatirlatSaat")) else null)

            val bekleyen = depo.mektuplar().filter { !it.okundu && !it.bildirildi }
            val (gelen, gelecek) = bekleyen.partition { LocalDate.parse(it.acilis).atTime(MEKTUP_SAATI) <= an }
            if (gelen.isNotEmpty() && goster(ctx, 2, "Geçmişten mektubun var", "Kendine yazdığın mektubun günü geldi."))
                gelen.forEach { depo.mektupIsaretle(it.id, "b") }
            kur(ctx, MEKTUP, gelecek.minOfOrNull { LocalDate.parse(it.acilis) }?.atTime(MEKTUP_SAATI))
        }

        fun sonrakiAksam(an: LocalDateTime, saat: String?): LocalDateTime {
            val s = runCatching { LocalTime.parse(saat ?: "21:30") }.getOrDefault(LocalTime.of(21, 30))
            val b = an.toLocalDate().atTime(s)
            return if (b > an) b else b.plusDays(1)
        }

        private fun kur(ctx: Context, eylem: String, zaman: LocalDateTime?) {
            val am = ctx.getSystemService(AlarmManager::class.java)
            val p = PendingIntent.getBroadcast(ctx, 0, Intent(ctx, Hatirlatici::class.java).setAction(eylem), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            if (zaman == null) am.cancel(p)
            else am.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, zaman.atZone(ZoneId.systemDefault()).toInstant().toEpochMilli(), p)
        }

        fun izinVar(ctx: Context) = ctx.getSystemService(NotificationManager::class.java).areNotificationsEnabled() &&
            (Build.VERSION.SDK_INT < 33 || ctx.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) == PackageManager.PERMISSION_GRANTED)

        private fun goster(ctx: Context, no: Int, baslik: String, metin: String): Boolean {
            if (!izinVar(ctx)) return false
            val nm = ctx.getSystemService(NotificationManager::class.java)
            nm.createNotificationChannel(NotificationChannel(KANAL, "Hatırlatmalar", NotificationManager.IMPORTANCE_DEFAULT))
            val ac = PendingIntent.getActivity(ctx, 0, Intent(ctx, MainActivity::class.java).addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP), PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
            nm.notify(no, Notification.Builder(ctx, KANAL).setSmallIcon(R.drawable.ic_bildirim).setColor(0xFF8A6400.toInt())
                .setContentTitle(baslik).setContentText(metin).setContentIntent(ac).setAutoCancel(true).build())
            return true
        }
    }
}
