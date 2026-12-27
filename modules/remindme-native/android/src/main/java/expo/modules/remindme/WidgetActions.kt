package expo.modules.remindme

import android.app.Activity
import android.app.AlertDialog
import android.appwidget.AppWidgetManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.os.Bundle

internal fun openList(ctx: Context, category: String) {
  WidgetStore.setOpen(ctx, category)
  ctx.packageManager.getLaunchIntentForPackage(ctx.packageName)?.let { ctx.startActivity(it.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
}

class WidgetActions : BroadcastReceiver() {
  override fun onReceive(ctx: Context, intent: Intent) {
    val category = intent.getStringExtra(ListWidget.EXTRA_CATEGORY) ?: return
    val item = intent.getStringExtra(ListWidget.EXTRA_ID)
    if (item == null) { // the launcher added a widget for this category
      val widget = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
      if (widget != AppWidgetManager.INVALID_APPWIDGET_ID) WidgetStore.bind(ctx, widget, category)
    } else if (intent.getBooleanExtra(ListWidget.EXTRA_TIMED, false)) {
      // Only the app can move on a repeat and stop its alarm, so a reminder with a time is ticked there.
      return openList(ctx, category)
    } else WidgetStore.toggleTick(ctx, item)
    ListWidget.updateAll(ctx)
  }
}

/** Invisible step that remembers which list to show and starts the app. */
class OpenListActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    intent.getStringExtra(ListWidget.EXTRA_CATEGORY)?.let { openList(this, it) }
    finish()
  }
}

/** Asks which category a widget shows. */
class WidgetConfigActivity : Activity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    val widget = intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID)
    val result = Intent().putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget)
    setResult(RESULT_CANCELED, result) // backing out does not leave an empty widget behind
    if (widget == AppWidgetManager.INVALID_APPWIDGET_ID) return finish()
    val lists = WidgetStore.lists(this)
    val night = resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
    val dialog = AlertDialog.Builder(this, if (night) android.R.style.Theme_DeviceDefault_Dialog_Alert else android.R.style.Theme_DeviceDefault_Light_Dialog_Alert)
      .setTitle(R.string.remindme_widget_which)
      .setNegativeButton(android.R.string.cancel, null)
      .setOnDismissListener { finish() }
    if (lists.isEmpty()) dialog.setMessage(R.string.remindme_widget_open_first)
    else dialog.setItems(lists.map { it.name }.toTypedArray()) { _, i ->
      WidgetStore.bind(this, widget, lists[i].id)
      ListWidget.update(this, intArrayOf(widget))
      setResult(RESULT_OK, result)
    }
    dialog.show()
  }
}
