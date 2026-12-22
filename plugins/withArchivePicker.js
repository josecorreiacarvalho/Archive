const { withDangerousMod } = require("@expo/config-plugins");
const fs = require("fs");
const path = require("path");

module.exports = function withArchivePicker(config) {
  const pacote = config.android?.package;
  const scheme = Array.isArray(config.scheme)
    ? config.scheme[0]
    : config.scheme || "archive";

  if (!pacote) {
    throw new Error("Pacote Android não configurado.");
  }

  return withDangerousMod(config, [
    "android",
    async (config) => {
      const pasta = path.join(
        config.modRequest.platformProjectRoot,
        "app/src/main/java",
        ...pacote.split("."),
      );

      const mainActivity = path.join(pasta, "MainActivity.kt");

      if (!fs.existsSync(mainActivity)) {
        throw new Error(
          `MainActivity não encontrada: ${mainActivity}`,
        );
      }

      let codigo = fs.readFileSync(mainActivity, "utf8");

      if (!codigo.includes("open class MainActivity")) {
        if (!codigo.includes("class MainActivity :")) {
          throw new Error("MainActivity incompatível.");
        }

        codigo = codigo.replace(
          "class MainActivity :",
          "open class MainActivity :",
        );
      }

      fs.writeFileSync(mainActivity, codigo);

      const pickerActivity = path.join(
        pasta,
        "ArchivePickerActivity.kt",
      );

      fs.writeFileSync(
        pickerActivity,
        `package ${pacote}

import android.app.Activity
import android.content.Intent
import android.net.Uri
import android.os.Bundle

class ArchivePickerActivity : MainActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {

        setResult(Activity.RESULT_CANCELED)

        if (
            intent.action != "com.jcorreiacarvalho.archive.PICK_FILES" ||
            intent.type !in listOf(
                "audio/*",
                "video/*",
                "image/*",
                "application/pdf",
                "text/plain",
                "application/msword",
                "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
                "application/vnd.ms-excel",
                "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
                "application/vnd.ms-powerpoint",
                "application/vnd.openxmlformats-officedocument.presentationml.presentation"
            )
        ) {
            super.onCreate(savedInstanceState)
            finish()
            return
        }

        val tipo = intent.type

        intent.putExtra("archive_picker", true)
        intent.action = Intent.ACTION_VIEW

        intent.setDataAndType(
            Uri.parse("${scheme}:///picker"),
            tipo
        )

        super.onCreate(savedInstanceState)
    }

    override fun invokeDefaultOnBackPressed() {
        setResult(Activity.RESULT_CANCELED)
        finish()
    }
}
`,
      );

      console.log("[ArchivePicker] Pacote:", pacote);
      console.log("[ArchivePicker] Scheme:", scheme);
      console.log("[ArchivePicker] Configurado com sucesso.");

      return config;
    },
  ]);
};