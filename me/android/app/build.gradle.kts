plugins {
    id("com.android.application")
}

val appKeystore: String? = System.getenv("APP_KEYSTORE")

android {
    namespace = "fr.medical.esthetic"
    compileSdk = 35

    defaultConfig {
        applicationId = "fr.medical.esthetic"
        minSdk = 26
        targetSdk = 34
        versionCode = (System.getenv("GITHUB_RUN_NUMBER") ?: "1").toInt()
        versionName = "1." + (System.getenv("GITHUB_RUN_NUMBER") ?: "0")
    }

    signingConfigs {
        if (appKeystore != null) {
            create("app") {
                storeFile = file(appKeystore)
                storePassword = System.getenv("APP_KEYSTORE_PASSWORD")
                keyAlias = "radaralerte"  // même clé que les autres applis du dépôt
                keyPassword = System.getenv("APP_KEYSTORE_PASSWORD")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = false
            // Clé fixe : chaque nouvelle version s'installe par-dessus l'ancienne sans perdre les données.
            signingConfig = if (appKeystore != null) signingConfigs.getByName("app")
            else signingConfigs.getByName("debug")
        }
    }

    sourceSets {
        // L'interface (me/site) est mise dans l'APK : l'appli marche hors connexion.
        getByName("main").assets.srcDirs("../../site")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}

dependencies {
    // Aligne les versions de Kotlin tirées par les bibliothèques (sinon classes en double)
    implementation(platform("org.jetbrains.kotlin:kotlin-bom:1.8.22"))
    // Lecture du texte des factures, directement sur le téléphone (rien n'est envoyé sur internet)
    implementation("com.google.mlkit:text-recognition:16.0.1")
    // Lecture du texte des relevés bancaires en PDF (sur le téléphone)
    implementation("com.tom-roush:pdfbox-android:2.0.27.0")
    // Partage des fichiers (photo, export) avec les autres applis
    implementation("androidx.core:core:1.13.1")
}
