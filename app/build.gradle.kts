import java.util.Properties

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// İmza bilgileri depoda tutulmaz: kökteki keystore.properties dosyasından okunur (.gitignore'da).
val imza = Properties().apply {
    rootProject.file("keystore.properties").takeIf { it.exists() }?.inputStream()?.use { load(it) }
}

android {
    namespace = "com.bugunluk.app"
    compileSdk = 36
    defaultConfig {
        applicationId = "com.bugunluk.app"
        minSdk = 28
        targetSdk = 36
        versionCode = 1
        versionName = "0.1.0"
        // Deneme sürümü: Plus, Ayarlar'daki düğmeyle ücretsiz açılır. Mağaza sürümünde false yapılmalı.
        buildConfigField("boolean", "DENEME", "true")
    }
    buildFeatures { buildConfig = true }
    signingConfigs {
        if (imza.containsKey("storeFile")) create("release") {
            storeFile = rootProject.file(imza.getProperty("storeFile"))
            storePassword = imza.getProperty("storePassword")
            keyAlias = imza.getProperty("keyAlias")
            keyPassword = imza.getProperty("keyPassword")
        }
    }
    buildTypes {
        release {
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
    testOptions { unitTests.isIncludeAndroidResources = true }
}

dependencies {
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.robolectric:robolectric:4.16")
}
