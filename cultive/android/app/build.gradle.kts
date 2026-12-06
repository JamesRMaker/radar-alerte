plugins {
    id("com.android.application")
}

val appKeystore: String? = System.getenv("APP_KEYSTORE")

android {
    namespace = "fr.cultive"
    compileSdk = 35

    defaultConfig {
        applicationId = "fr.cultive"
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
            // Clé fixe : chaque nouvelle version s'installe par-dessus l'ancienne sans perdre
            // le jardin ni les statistiques.
            signingConfig = if (appKeystore != null) signingConfigs.getByName("app")
            else signingConfigs.getByName("debug")
        }
    }

    sourceSets {
        // L'interface (cultive/site) est mise dans l'APK : l'appli marche hors connexion.
        getByName("main").assets.srcDirs("../../site")
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
}
