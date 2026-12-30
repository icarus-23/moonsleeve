import java.util.Properties

plugins { id("com.android.application") }

// The signing key stays outside the project. Its folder is named by MOONSLEEVE_ANDROID_KEY, and holds moonsleeve.jks and key.properties.
val keyFolder = System.getenv("MOONSLEEVE_ANDROID_KEY")?.let { file(it) }
val keyInfo = Properties().apply { keyFolder?.resolve("key.properties")?.takeIf { it.exists() }?.inputStream()?.use { load(it) } }

android {
    namespace = "app.moonsleeve"
    compileSdk = 36
    buildToolsVersion = "36.1.0"
    defaultConfig { applicationId = "app.moonsleeve"; minSdk = 26; targetSdk = 36; versionCode = 1; versionName = "1.0.0" }
    buildFeatures { buildConfig = true }
    signingConfigs { if (keyInfo.isNotEmpty()) create("release") { storeFile = keyFolder!!.resolve("moonsleeve.jks"); storePassword = keyInfo.getProperty("password"); keyAlias = "moonsleeve"; keyPassword = keyInfo.getProperty("password") } }
    buildTypes {
        debug { applicationIdSuffix = ".test" }
        release { isMinifyEnabled = true; isShrinkResources = true; proguardFiles(getDefaultProguardFile("proguard-android-optimize.txt")); signingConfig = signingConfigs.findByName("release") }
    }
    compileOptions { sourceCompatibility = JavaVersion.VERSION_17; targetCompatibility = JavaVersion.VERSION_17 }
    dependenciesInfo { includeInApk = false; includeInBundle = false }
}
dependencies { testImplementation("junit:junit:4.13.2") }
