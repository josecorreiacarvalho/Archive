package expo.modules.archivestorage

import android.content.Context
import android.media.MediaScannerConnection
import android.os.Environment
import android.os.storage.StorageManager
import java.io.File
import java.nio.file.Files
import java.util.UUID

object ArchiveTrash {

    private const val TRASH_NAME = ".archive-trash"

    private fun volumes(context: Context): List<File> {
        val manager = context.getSystemService(
            StorageManager::class.java
        ) ?: error("Armazenamento indisponível.")

        return manager.storageVolumes
            .filter {
                it.state == Environment.MEDIA_MOUNTED ||
                it.state == Environment.MEDIA_MOUNTED_READ_ONLY
            }
            .mapNotNull { it.directory?.canonicalFile }
            .distinct()
    }

    private fun inside(file: File, root: File): Boolean {
        return file == root ||
            file.path.startsWith(root.path + File.separator)
    }

    private fun trashDirectory(root: File): File {
        val directory = File(root, TRASH_NAME)

        check(!Files.isSymbolicLink(directory.toPath())) {
            "Local da lixeira inválido."
        }

        check(directory.canonicalFile == directory) {
            "Local da lixeira inválido."
        }

        return directory
    }

    private fun entries(context: Context): List<File> {
        return volumes(context).flatMap { root ->
            val trash = trashDirectory(root)

            if (!trash.exists()) {
                emptyList()
            } else {
                val children = trash.listFiles()
                    ?: error("Não foi possível acessar a lixeira.")

                children.filter {
                    it.isDirectory &&
                    !Files.isSymbolicLink(it.toPath()) &&
                    runCatching {
                        UUID.fromString(it.name)
                    }.isSuccess &&
                    File(it, "original.txt").isFile &&
                    File(it, "content").exists()
                }
            }
        }
    }

    private fun size(file: File): Long {
        if (Files.isSymbolicLink(file.toPath())) {
            return 0L
        }

        if (file.isFile) {
            return file.length()
        }

        val children = file.listFiles()
            ?: error("Não foi possível calcular o espaço ocupado.")

        return children.sumOf { size(it) }
    }

    private fun mediaPaths(file: File): List<String> {
        if (Files.isSymbolicLink(file.toPath())) {
            return emptyList()
        }

        if (file.isFile) {
            return listOf(file.absolutePath)
        }

        return file.listFiles()
            ?.flatMap { mediaPaths(it) }
            ?: emptyList()
    }

    private fun scan(
        context: Context,
        paths: List<String>
    ) {
        if (paths.isNotEmpty()) {
            runCatching {
                MediaScannerConnection.scanFile(
                    context,
                    paths.toTypedArray(),
                    null,
                    null
                )
            }
        }
    }

    private fun remove(file: File): Boolean {
        if (Files.isSymbolicLink(file.toPath())) {
            return file.delete()
        }

        if (file.isDirectory) {
            val children = file.listFiles()
                ?: return false

            for (child in children) {
                if (!remove(child)) {
                    return false
                }
            }
        }

        return file.delete()
    }

    @Synchronized
    fun move(context: Context, source: File) {
        val original = source.canonicalFile

        require(original.exists()) {
            "Arquivo ou pasta indisponível."
        }

        val root = volumes(context)
            .filter { original != it && inside(original, it) }
            .maxByOrNull { it.path.length }
            ?: error("Armazenamento indisponível.")

        val trash = trashDirectory(root)

        require(!inside(original, trash)) {
            "Este item já está na lixeira."
        }

        check(trash.isDirectory || trash.mkdir()) {
            "Não foi possível criar a lixeira."
        }

        val noMedia = File(trash, ".nomedia")

        if (!noMedia.exists()) {
            noMedia.createNewFile()
        }

        val entry = File(
            trash,
            UUID.randomUUID().toString()
        )

        check(entry.mkdir()) {
            "Não foi possível preparar a lixeira."
        }

        val content = File(entry, "content")
        val metadata = File(entry, "original.txt")

        try {
            val paths = mediaPaths(original)

            metadata.outputStream().use { output ->
                output.write(
                    original.absolutePath.toByteArray(
                        Charsets.UTF_8
                    )
                )
                output.fd.sync()
            }

            check(original.renameTo(content)) {
                "Não foi possível mover o item para a lixeira."
            }

            scan(context, paths)

        } catch (error: Exception) {
            if (!content.exists()) {
                metadata.delete()
                entry.delete()
            }

            throw error
        }
    }

    @Synchronized
    fun info(context: Context): Map<String, Any> {
        val items = entries(context)

        val total = items.sumOf {
            size(File(it, "content"))
        }

        return mapOf(
            "count" to items.size,
            "totalBytes" to total.toDouble()
        )
    }

    @Synchronized
    fun restore(context: Context): Map<String, Int> {
        var succeeded = 0
        var failed = 0

        for (entry in entries(context)) {
            try {
                val metadata = File(entry, "original.txt")
                val content = File(entry, "content")

                check(!Files.isSymbolicLink(metadata.toPath()))
                check(!Files.isSymbolicLink(content.toPath()))

                val root = entry.parentFile!!.parentFile!!
                    .canonicalFile

                val destination = File(
                    metadata.readText(Charsets.UTF_8)
                ).canonicalFile

                check(
                    destination != root &&
                    inside(destination, root) &&
                    !inside(destination, trashDirectory(root))
                ) {
                    "Destino original inválido."
                }

                val parent = destination.parentFile
                    ?: error("Pasta original indisponível.")

                check(
                    !Files.exists(
                        destination.toPath(),
                        java.nio.file.LinkOption.NOFOLLOW_LINKS
                    )
                ) {
                    "Já existe um item com esse nome."
                }

                check(parent.isDirectory || parent.mkdirs()) {
                    "Não foi possível recriar a pasta original."
                }

                Files.move(
                    content.toPath(),
                    destination.toPath()
                )

                metadata.delete()
                entry.delete()

                succeeded++

                runCatching {
                    scan(context, mediaPaths(destination))
                }

            } catch (_: Exception) {
                failed++
            }
        }

        return mapOf(
            "succeeded" to succeeded,
            "failed" to failed
        )
    }

    @Synchronized
    fun empty(context: Context): Map<String, Int> {
        var succeeded = 0
        var failed = 0

        for (entry in entries(context)) {
            try {
                val content = File(entry, "content")

                check(remove(content)) {
                    "Não foi possível excluir o item."
                }

                File(entry, "original.txt").delete()
                entry.delete()

                succeeded++

            } catch (_: Exception) {
                failed++
            }
        }

        return mapOf(
            "succeeded" to succeeded,
            "failed" to failed
        )
    }
}