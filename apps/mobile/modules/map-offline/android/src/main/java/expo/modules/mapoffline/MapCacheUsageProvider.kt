package expo.modules.mapoffline

import android.content.ContentProvider
import android.content.ContentValues
import android.database.Cursor
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteException
import android.net.Uri
import android.os.Bundle
import java.io.File

// Sizes of the tiles in the map's database. It runs in a separate process on purpose: MapLibre carries its own copy of SQLite, and two copies opening
// one file inside one process cancel each other's file locks, which can corrupt the cache and the downloaded areas.
class MapCacheUsageProvider : ContentProvider() {
	override fun onCreate() = true

	override fun call(method: String, arg: String?, extras: Bundle?): Bundle {
		val templates = ArrayList<String>()
		val saved = ArrayList<Boolean>()
		val bytes = ArrayList<Long>()
		val file = File(requireNotNull(context).filesDir, DATABASE)

		try {
			if (file.exists()) {
				// The error handler does nothing: the default one deletes a database it takes for corrupt.
				SQLiteDatabase.openDatabase(file.path, null, SQLiteDatabase.OPEN_READONLY or SQLiteDatabase.NO_LOCALIZED_COLLATORS) {}.use { database ->
					database.rawQuery(QUERY, null).use { cursor ->
						while (cursor.moveToNext()) {
							templates.add(cursor.getString(0))
							saved.add(cursor.getInt(1) != 0)
							bytes.add(cursor.getLong(2))
						}
					}
				}
			}
		} catch (error: SQLiteException) {
			// Not every exception survives the trip between processes, so the message travels as data.
			return Bundle().apply { putString(ERROR, error.message ?: "The map database cannot be read.") }
		}

		return Bundle().apply {
			putStringArray(TEMPLATES, templates.toTypedArray())
			putBooleanArray(SAVED, saved.toBooleanArray())
			putLongArray(BYTES, bytes.toLongArray())
		}
	}

	override fun query(uri: Uri, projection: Array<out String>?, selection: String?, selectionArgs: Array<out String>?, sortOrder: String?): Cursor? = null

	override fun getType(uri: Uri): String? = null

	override fun insert(uri: Uri, values: ContentValues?): Uri? = null

	override fun delete(uri: Uri, selection: String?, selectionArgs: Array<out String>?) = 0

	override fun update(uri: Uri, values: ContentValues?, selection: String?, selectionArgs: Array<out String>?) = 0

	companion object {
		const val AUTHORITY_SUFFIX = ".mapcache"
		const val METHOD_USAGE = "usage"
		const val TEMPLATES = "templates"
		const val SAVED = "saved"
		const val BYTES = "bytes"
		const val ERROR = "error"

		// MapLibre's default database, in the app's files directory.
		private const val DATABASE = "mbgl-offline.db"
		private const val QUERY = """
			SELECT url_template, EXISTS (SELECT 1 FROM region_tiles WHERE tile_id = tiles.id) AS saved, TOTAL(LENGTH(data))
			FROM tiles
			GROUP BY url_template, saved
		"""
	}
}
