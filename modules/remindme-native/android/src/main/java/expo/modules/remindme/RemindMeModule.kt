package expo.modules.remindme

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.net.Uri
import expo.modules.kotlin.Promise
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import java.io.File
import kotlin.concurrent.thread

class RemindMeModule : Module() {
  private val ctx: Context
    get() = appContext.reactContext?.applicationContext ?: throw Exceptions.ReactContextLost()
  private var saving: Pair<Uri, Promise>? = null

  override fun definition() = ModuleDefinition {
    Name("RemindMeNative")

    Function("publish") { json: String ->
      WidgetStore.publish(ctx, json)
      ListWidget.updateAll(ctx)
    }
    Function("ticks") { WidgetStore.ticks(ctx).toList() }
    Function("clearTicks") { ids: List<String> ->
      WidgetStore.clearTicks(ctx, ids)
      ListWidget.updateAll(ctx)
    }
    Function("takeOpen") { WidgetStore.takeOpen(ctx) }
    Function("canPin") { AppWidgetManager.getInstance(ctx).isRequestPinAppWidgetSupported }
    Function("pin") { category: String ->
      AppWidgetManager.getInstance(ctx).requestPinAppWidget(ComponentName(ctx, ListWidget::class.java), null, ListWidget.pinnedIntent(ctx, category))
    }

    AsyncFunction("saveFile") { uri: String, name: String, mime: String, promise: Promise ->
      val activity = appContext.currentActivity ?: throw Exceptions.MissingActivity()
      saving?.second?.resolve(false)
      saving = Uri.parse(uri) to promise
      try {
        activity.startActivityForResult(
          Intent(Intent.ACTION_CREATE_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE).setType(mime).putExtra(Intent.EXTRA_TITLE, name),
          SAVE_REQUEST,
        )
      } catch (e: Exception) {
        saving = null
        promise.reject(CodedException("ERR_SAVE", "No app can save files", e))
      }
    }

    OnActivityResult { _, result ->
      if (result.requestCode != SAVE_REQUEST) return@OnActivityResult
      val (from, promise) = saving ?: return@OnActivityResult
      saving = null
      val to = result.data?.data
      if (result.resultCode != Activity.RESULT_OK || to == null) return@OnActivityResult promise.resolve(false)
      thread {
        try {
          val source = File(from.path!!)
          val copied = ctx.contentResolver.openOutputStream(to, "wt")!!.use { out -> source.inputStream().use { it.copyTo(out) } }
          check(copied == source.length()) { "Only $copied of ${source.length()} bytes were written" }
          promise.resolve(true)
        } catch (e: Exception) {
          promise.reject(CodedException("ERR_SAVE", e.message ?: "Could not write the file", e))
        }
      }
    }
  }

  private companion object {
    const val SAVE_REQUEST = 7421
  }
}
