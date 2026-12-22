package expo.modules.archivestorage

import android.content.ActivityNotFoundException
import android.content.Intent
import android.content.ContentResolver
import android.os.storage.StorageManager
import android.os.Bundle
import android.provider.MediaStore
import android.provider.BaseColumns
import android.webkit.MimeTypeMap
import androidx.core.content.FileProvider
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.os.StatFs
import android.provider.Settings
import java.io.File
import java.util.Locale
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition

class ArchiveStorageModule : Module() {
  private fun allowed(): Boolean =
    Build.VERSION.SDK_INT >= Build.VERSION_CODES.R &&
      Environment.isExternalStorageManager()

  private fun volumeRoots(): List<File> {
    val context = appContext.reactContext ?: throw IllegalStateException("Aplicativo indisponível.")
    val manager = context.getSystemService(StorageManager::class.java)
      ?: throw IllegalStateException("Gerenciador de armazenamento indisponível.")
    return manager.storageVolumes.filter {
      it.state == Environment.MEDIA_MOUNTED || it.state == Environment.MEDIA_MOUNTED_READ_ONLY
    }.mapNotNull { it.directory?.canonicalFile }
  }

  private fun checkedPath(uri: String, allowRoot: Boolean = true): File {
    require(Uri.parse(uri).scheme == "file") { "Endereço de arquivo inválido." }
    val file = File(Uri.parse(uri).path ?: "").canonicalFile
    if (!volumeRoots().any { root -> (allowRoot && file == root) || file.path.startsWith(root.path + File.separator) }) {
      throw SecurityException("Armazenamento desconectado ou pasta fora dos volumes compartilhados.")
    }
        require(
      file.path.split(File.separator).none {
        it.equals(".archive-trash", ignoreCase = true)
      }
    ) {
      "A lixeira deve ser acessada pelos Ajustes."
    }

    return file
  }

  override fun definition() = ModuleDefinition {
    Name("ArchiveStorage")
Function("getPickerRequest") {
    val activity = appContext.currentActivity
    val intent = activity?.intent

    if (intent == null || !intent.getBooleanExtra("archive_picker", false)) {
        null
    } else {
        mapOf(
          "type" to when (intent.type) {
              "audio/*" -> "audio"
              "video/*" -> "video"
              "image/*" -> "image"
              "application/pdf" -> "pdf"
              "text/plain" -> "txt"
              "application/msword" -> "doc"
              "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> "docx"
              "application/vnd.ms-excel" -> "xls"
              "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" -> "xlsx"
              "application/vnd.ms-powerpoint" -> "ppt"
              "application/vnd.openxmlformats-officedocument.presentationml.presentation" -> "pptx"
              else -> throw IllegalArgumentException("Tipo de arquivo incompatível.")
          },
            "multiple" to intent.getBooleanExtra(
                Intent.EXTRA_ALLOW_MULTIPLE, false
            )
        )
    }
}

AsyncFunction("finishPicker") { uris: List<String> ->
    val activity = appContext.currentActivity
        ?: throw IllegalStateException("Seletor indisponível.")

    val request = activity.intent

    check(request.getBooleanExtra("archive_picker", false)) {
        "Seletor externo não está ativo."
    }

    check(allowed()) {
        "Permissão de armazenamento necessária."
    }

    val multiple = request.getBooleanExtra(
        Intent.EXTRA_ALLOW_MULTIPLE, false
    )

    require(uris.isNotEmpty())
    require(multiple || uris.size == 1)

          val allowedExtensions = when (request.type) {
          "audio/*" -> setOf("mp3", "m4a", "aac", "wav", "ogg", "flac", "opus")
          "video/*" -> setOf("mp4", "mkv", "mov", "avi", "webm", "3gp", "m4v")
          "image/*" -> setOf("jpg", "jpeg", "png")
          "application/pdf" -> setOf("pdf")
          "text/plain" -> setOf("txt")
          "application/msword" -> setOf("doc")
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document" -> setOf("docx")
          "application/vnd.ms-excel" -> setOf("xls")
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" -> setOf("xlsx")
          "application/vnd.ms-powerpoint" -> setOf("ppt")
          "application/vnd.openxmlformats-officedocument.presentationml.presentation" -> setOf("pptx")
          else -> throw IllegalArgumentException("Tipo de arquivo incompatível.")
      }

val selectedUris = uris.distinct().map { uri ->
    val file = checkedPath(uri, false)

    require(file.isFile)

    val extension = file.extension.lowercase(Locale.ROOT)

    require(extension in allowedExtensions) {
        "Tipo de arquivo incompatível."
    }

        FileProvider.getUriForFile(
            activity,
            "${activity.packageName}.archive.files",
            file
        )
    }

    val result = Intent().apply {
        data = selectedUris.first()

        clipData = android.content.ClipData.newRawUri(
            "Archive",
            selectedUris.first()
        ).apply {
            selectedUris.drop(1).forEach { uri ->
                addItem(android.content.ClipData.Item(uri))
            }
        }

        addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
    }

    activity.runOnUiThread {
        activity.setResult(android.app.Activity.RESULT_OK, result)
        activity.finish()
    }
}

AsyncFunction("cancelPicker") {
    val activity = appContext.currentActivity

    if (activity != null && activity.intent.getBooleanExtra("archive_picker", false)) {
        activity.runOnUiThread {
            activity.setResult(android.app.Activity.RESULT_CANCELED)
            activity.finish()
        }
    }
}

    Function("hasAccess") {
      allowed()
    }

    Function("requestAccess") {
      val context = appContext.reactContext
        ?: throw IllegalStateException("Aplicativo indisponível.")
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.R) {
        throw IllegalStateException("Esta implementação requer Android 11 ou superior.")
      }
      if (!allowed()) {
        try {
          context.startActivity(
            Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION).apply {
              data = Uri.parse("package:${context.packageName}")
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
          )
        } catch (_: ActivityNotFoundException) {
          context.startActivity(
            Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION).apply {
              addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
          )
        }
      }
    }

    AsyncFunction("listDirectory") { uri: String ->
      if (!allowed()) throw SecurityException("Autorize o armazenamento.")
      val directory = checkedPath(uri)
      val entries = directory.listFiles()
        ?: throw IllegalStateException("Esta pasta não pode ser acessada pelo Archive.")
      entries.filter { !it.name.startsWith(".") }.map { entry ->
        mapOf("uri" to Uri.fromFile(entry).toString(), "name" to entry.name, "folder" to entry.isDirectory)
      }
    }

    AsyncFunction("findFilesPage") { extensions: List<String>, offset: Int, limit: Int ->
      if (!allowed()) throw SecurityException("Autorize o armazenamento.")
      val context = appContext.reactContext ?: throw IllegalStateException("Aplicativo indisponível.")
      val pageSize = limit.coerceIn(1, 200)
      val start = offset.coerceAtLeast(0)
      val names = extensions.map { it.lowercase(Locale.ROOT) }.filter { it.matches(Regex("[a-z0-9]+")) }
      require(names.isNotEmpty()) { "Categoria inválida." }
      val display = MediaStore.MediaColumns.DISPLAY_NAME
      val selection = names.joinToString(" OR ", "(", ")") { "LOWER($display) LIKE ?" } +
        " AND ${MediaStore.MediaColumns.IS_PENDING} = 0 AND ${MediaStore.MediaColumns.IS_TRASHED} = 0"
      val args = Bundle().apply {
        putString(ContentResolver.QUERY_ARG_SQL_SELECTION, selection)
        putStringArray(ContentResolver.QUERY_ARG_SQL_SELECTION_ARGS, names.map { "%." + it }.toTypedArray())
        putStringArray(ContentResolver.QUERY_ARG_SORT_COLUMNS, arrayOf(MediaStore.MediaColumns.DATE_MODIFIED, BaseColumns._ID))
        putInt(ContentResolver.QUERY_ARG_SORT_DIRECTION, ContentResolver.QUERY_SORT_DIRECTION_DESCENDING)
        putInt(ContentResolver.QUERY_ARG_LIMIT, pageSize + 1)
        putInt(ContentResolver.QUERY_ARG_OFFSET, start)
      }
      val result = mutableListOf<Map<String, Any>>()
      var hasMore = false
      @Suppress("DEPRECATION")
      val dataColumn = MediaStore.MediaColumns.DATA
      val projection = arrayOf(dataColumn, display, MediaStore.MediaColumns.DATE_MODIFIED, BaseColumns._ID)
      context.contentResolver.query(MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY), projection, args, null)?.use { cursor ->
        val pathIndex = cursor.getColumnIndexOrThrow(dataColumn)
        val nameIndex = cursor.getColumnIndexOrThrow(display)
        var count = 0
        while (cursor.moveToNext()) {
          if (count >= pageSize) { hasMore = true; break }
          count++
          val path = cursor.getString(pathIndex) ?: continue
          val file = File(path)
          if (
    !file.isFile ||
    file.name.startsWith(".") ||
    file.path.split(File.separator).any {
        it.equals(".archive-trash", ignoreCase = true)
    }
) continue
          result.add(mapOf("uri" to Uri.fromFile(file).toString(), "name" to (cursor.getString(nameIndex) ?: file.name), "folder" to false))
        }
      } ?: throw IllegalStateException("Não foi possível consultar o índice de mídia do Android.")
      mapOf("items" to result, "hasMore" to hasMore, "nextOffset" to start + pageSize)
    }

    AsyncFunction("createDirectory") { uri: String, name: String ->
      if (!allowed()) throw SecurityException("Autorize o armazenamento.")
      require(name.isNotBlank() && name == name.trim() && name != "." && name != ".." &&
        name.none { it.code < 32 || it in "\\/<>:\"|?*" }) { "Nome de pasta inválido." }
      val parent = checkedPath(uri)
      require(parent.isDirectory) { "A pasta de destino não existe." }
      val child = File(parent, name)
      check(!child.exists()) { "Já existe um arquivo ou pasta com esse nome." }
      check(child.mkdir()) { "Não foi possível criar a pasta neste local." }
      Uri.fromFile(child).toString()
    }

    AsyncFunction("transferFile") { uri: String, destinationUri: String, move: Boolean ->
      check(allowed()) { "Autorize o armazenamento." }
      val source = checkedPath(uri, false)
      val parent = checkedPath(destinationUri)
      require(source.isFile) { "Arquivo original indisponível." }
      require(parent.isDirectory && parent.canWrite()) { "Destino indisponível ou somente leitura." }
      val destination = File(parent, source.name)
      check(parent.listFiles()?.none { it.name.equals(source.name, ignoreCase = true) } == true) {
        "Já existe um arquivo com esse nome ou não foi possível consultar a pasta."
      }
      check(destination.createNewFile()) { "Não foi possível criar o arquivo de destino." }
      try {
        val expected = source.length()
        val modified = source.lastModified()
        val copied = source.inputStream().use { input ->
          java.io.FileOutputStream(destination).use { output ->
            val count = input.copyTo(output, 1024 * 1024)
            output.fd.sync()
            count
          }
        }
        check(copied == expected && destination.length() == expected &&
          source.length() == expected && source.lastModified() == modified) {
          "O arquivo original mudou ou a cópia ficou incompleta."
        }
      } catch (error: Exception) {
        destination.delete()
        throw error
      }
      val removed = move && source.delete()
      val context = appContext.reactContext
      if (context != null) {
        try {
          android.media.MediaScannerConnection.scanFile(
            context, arrayOf(source.absolutePath, destination.absolutePath), null, null
          )
        } catch (_: Exception) { }
      }
      mapOf("moved" to removed)
    }

    AsyncFunction("extractZip") { uri: String, destinationUri: String?, newFolder: Boolean ->
      check(allowed()) { "Autorize o armazenamento." }
      val source = checkedPath(uri, false)
      require(source.isFile && source.extension.equals("zip", true)) { "ZIP inválido." }
      val parent = if (destinationUri == null) source.parentFile!! else checkedPath(destinationUri)
      require(parent.isDirectory && parent.canWrite()) { "Destino indisponível ou somente leitura." }
      val created = mutableListOf<File>()
      val extracted = mutableListOf<String>()
      try {
        val root = if (newFolder) {
          val folder = File(parent, source.nameWithoutExtension)
          require(folder.name.isNotBlank() && folder.name != "." && folder.name != "..")
          check(folder.mkdir()) { "Já existe uma pasta com esse nome ou não foi possível criá-la." }
          created.add(folder)
          folder.canonicalFile
        } else parent.canonicalFile
        fun ensureDirectory(dir: File) {
          if (dir == root) return
          check(dir.path.startsWith(root.path + File.separator)) { "Caminho ZIP inválido." }
          ensureDirectory(dir.parentFile!!)
          check(!java.nio.file.Files.isSymbolicLink(dir.toPath())) { "Link não permitido." }
          if (!dir.exists()) {
            check(dir.mkdir()) { "Não foi possível criar a pasta." }
            created.add(dir)
          }
          check(dir.isDirectory) { "Conflito de nomes no destino." }
        }
        var total = 0L
        var count = 0
        java.util.zip.ZipFile(source).use { zip ->
          val entries = zip.entries()
          while (entries.hasMoreElements()) {
            val entry = entries.nextElement()
            check(++count <= 20000) { "ZIP contém entradas demais." }
            val name = entry.name.trimEnd('/')
            require(name.isNotEmpty() && !name.startsWith('/') && !name.contains('\\') &&
              name.split('/').all { it.isNotEmpty() && it != "." && it != ".." && !it.contains(':') && it.none { c -> c.code < 32 } }) { "Caminho ZIP inválido." }
            val target = File(root, name)
            check(target.canonicalPath.startsWith(root.path + File.separator)) { "Caminho ZIP inválido." }
            if (entry.isDirectory) ensureDirectory(target) else {
              ensureDirectory(target.parentFile!!)
              check(!java.nio.file.Files.isSymbolicLink(target.toPath()) && target.createNewFile()) { "Já existe: $name" }
              created.add(target)
              zip.getInputStream(entry).use { input ->
                target.outputStream().use { output ->
                  val buffer = ByteArray(65536)
                  while (true) {
                    val n = input.read(buffer)
                    if (n < 0) break
                    total += n
                    check(total <= 8L * 1024 * 1024 * 1024) { "Limite de extração de 8 GB excedido." }
                    output.write(buffer, 0, n)
                  }
                }
              }
              extracted.add(target.absolutePath)
            }
          }
        }
        val context = appContext.reactContext
        if (context != null && extracted.isNotEmpty()) {
          android.media.MediaScannerConnection.scanFile(context, extracted.toTypedArray(), null, null)
        }
        Uri.fromFile(root).toString()
      } catch (error: Exception) {
        created.asReversed().forEach { it.delete() }
        throw error
      }
    }

    AsyncFunction("openFile") { uri: String ->
      if (!allowed()) throw SecurityException("Autorize o armazenamento.")
      val context = appContext.reactContext ?: throw IllegalStateException("Aplicativo indisponível.")
      val file = checkedPath(uri, false)
      require(file.isFile) { "Arquivo indisponível." }
      val contentUri = FileProvider.getUriForFile(context, "${context.packageName}.archive.files", file)
      val extension = file.extension.lowercase(Locale.ROOT)
      val isApk = extension == "apk"
      if (isApk && !context.packageManager.canRequestPackageInstalls()) {
        context.startActivity(Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES).apply {
          data = Uri.parse("package:${context.packageName}")
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
        })
        "install_permission_required"
      } else {
        val mime = if (isApk) "application/vnd.android.package-archive" else
          MimeTypeMap.getSingleton().getMimeTypeFromExtension(extension) ?: "application/octet-stream"
        try {
          context.startActivity(Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(contentUri, mime)
            clipData = android.content.ClipData.newRawUri(file.name, contentUri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
          })
        } catch (_: ActivityNotFoundException) {
          throw IllegalStateException(if (isApk) "O instalador de aplicativos não está disponível neste aparelho." else "Nenhum aplicativo compatível com este formato foi encontrado.")
        }
        "opened"
      }
    }

    AsyncFunction("getVolumes") {
      if (!allowed()) throw SecurityException("Autorize o armazenamento.")
      val context = appContext.reactContext ?: throw IllegalStateException("Aplicativo indisponível.")
      val manager = context.getSystemService(StorageManager::class.java)
      ?: throw IllegalStateException("Gerenciador de armazenamento indisponível.")
      manager.storageVolumes.filter {
        it.state == Environment.MEDIA_MOUNTED || it.state == Environment.MEDIA_MOUNTED_READ_ONLY
      }.mapNotNull { volume ->
        volume.directory?.let { directory ->
          mapOf("uri" to Uri.fromFile(directory.canonicalFile).toString(),
            "name" to if (volume.isPrimary) "Armazenamento interno" else volume.getDescription(context),
            "removable" to volume.isRemovable,
            "readOnly" to (volume.state == Environment.MEDIA_MOUNTED_READ_ONLY))
        }
      }
    }

    AsyncFunction("deleteEmptyDirectory") { uri: String ->
      if (!allowed()) throw SecurityException("Autorize o armazenamento.")
      val directory = checkedPath(uri, false)
      require(directory.isDirectory) { "Pasta indisponível." }
      val children = directory.listFiles() ?: throw IllegalStateException("Não foi possível acessar a pasta.")
      check(children.isEmpty()) { "Esta pasta não está vazia. Remova ou mova o conteúdo antes de excluí-la." }
      // File.delete is non-recursive and fails if another app adds a file meanwhile.
      check(directory.delete()) { "Não foi possível excluir a pasta. Ela pode conter arquivos ou estar protegida." }
    }

    AsyncFunction("deleteDirectory") { uri: String ->
  if (!allowed()) {
    throw SecurityException("Autorize o armazenamento.")
  }

  val directory = checkedPath(uri, false)

  require(directory.isDirectory) {
    "Pasta indisponível."
  }

  fun removeEntry(entry: File) {
    if (java.nio.file.Files.isSymbolicLink(entry.toPath())) {
      check(entry.delete()) {
        "Não foi possível excluir: ${entry.name}"
      }
      return
    }

    val safeEntry = checkedPath(
      Uri.fromFile(entry).toString(), false
    )

    check(
      safeEntry == directory ||
      safeEntry.path.startsWith(directory.path + File.separator)
    ) {
      "Arquivo fora da pasta selecionada."
    }

    if (safeEntry.isDirectory) {
      val children = safeEntry.listFiles()
        ?: throw IllegalStateException(
          "Não foi possível acessar: ${safeEntry.name}"
        )

      children.forEach { removeEntry(it) }
    }

    check(safeEntry.delete()) {
      "Não foi possível excluir: ${safeEntry.name}"
    }
  }

  removeEntry(directory)
}

    AsyncFunction("moveToTrash") { uri: String ->
      check(allowed()) { "Autorize o armazenamento." }

      val context = appContext.reactContext
        ?: error("Aplicativo indisponível.")

      val source = checkedPath(uri, false)

      ArchiveTrash.move(context, source)
    }

    AsyncFunction("getTrashInfo") {
      check(allowed()) { "Autorize o armazenamento." }
      val context = appContext.reactContext
        ?: error("Aplicativo indisponível.")

      ArchiveTrash.info(context)
    }

    AsyncFunction("restoreTrash") {
      check(allowed()) { "Autorize o armazenamento." }

      val context = appContext.reactContext
        ?: error("Aplicativo indisponível.")

      ArchiveTrash.restore(context)
    }

    AsyncFunction("emptyTrash") {
      check(allowed()) { "Autorize o armazenamento." }
      val context = appContext.reactContext
        ?: error("Aplicativo indisponível.")

      ArchiveTrash.empty(context)
    }

    AsyncFunction("getStorageInfo") {
      if (!allowed()) {
        throw SecurityException("Autorize o acesso a todos os arquivos nas configurações do Android.")
      }
      @Suppress("DEPRECATION")
      val root = Environment.getExternalStorageDirectory()
      @Suppress("DEPRECATION")
      val downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
      val stats = StatFs(root.absolutePath)
      mapOf(
        "rootUri" to Uri.fromFile(root).toString(),
        "downloadsUri" to Uri.fromFile(downloads).toString(),
        "totalBytes" to stats.totalBytes.toDouble(),
        "freeBytes" to stats.availableBytes.toDouble()
      )
    }
  }
}
