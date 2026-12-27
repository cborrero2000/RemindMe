package expo.modules.remindme

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.res.Configuration
import android.graphics.Paint
import android.net.Uri
import android.os.Build
import android.text.format.DateUtils
import android.view.View
import android.widget.RemoteViews
import android.widget.RemoteViewsService

/** A home screen widget showing one category. Tapping an item ticks it; tapping the name opens the list. */
class ListWidget : AppWidgetProvider() {
  override fun onReceive(ctx: Context, intent: Intent) {
    super.onReceive(ctx, intent)
    if (intent.action == Intent.ACTION_MY_PACKAGE_REPLACED) updateAll(ctx)
  }

  override fun onUpdate(ctx: Context, manager: AppWidgetManager, ids: IntArray) = update(ctx, ids)
  override fun onDeleted(ctx: Context, ids: IntArray) = WidgetStore.unbind(ctx, ids)

  companion object {
    const val EXTRA_ID = "remindme.id"
    const val EXTRA_CATEGORY = "remindme.category"
    const val EXTRA_TIMED = "remindme.timed"
    private const val MUTABLE = PendingIntent.FLAG_UPDATE_CURRENT
    private val mutable = if (Build.VERSION.SDK_INT >= 31) MUTABLE or PendingIntent.FLAG_MUTABLE else MUTABLE

    fun updateAll(ctx: Context) =
      update(ctx, AppWidgetManager.getInstance(ctx).getAppWidgetIds(ComponentName(ctx, ListWidget::class.java)))

    fun update(ctx: Context, ids: IntArray) {
      if (ids.isEmpty()) return
      val manager = AppWidgetManager.getInstance(ctx)
      ids.forEach { manager.updateAppWidget(it, views(ctx, it)) }
      @Suppress("DEPRECATION")
      manager.notifyAppWidgetViewDataChanged(ids, R.id.remindme_items)
    }

    /** Called with Android's "widget added" answer, so the new widget knows its category. */
    fun pinnedIntent(ctx: Context, category: String): PendingIntent =
      PendingIntent.getBroadcast(ctx, category.hashCode(), Intent(ctx, WidgetActions::class.java).putExtra(EXTRA_CATEGORY, category), mutable)

    private fun views(ctx: Context, widget: Int): RemoteViews {
      val v = RemoteViews(ctx.packageName, R.layout.remindme_widget)
      val list = WidgetStore.listFor(ctx, widget)
      val tap =
        if (list == null) Intent(ctx, WidgetConfigActivity::class.java).putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget)
        else Intent(ctx, OpenListActivity::class.java).putExtra(EXTRA_CATEGORY, list.id)
      tap.data = Uri.parse("remindme://widget/$widget") // makes each widget's intent unique
      tap.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
      val open = PendingIntent.getActivity(ctx, widget, tap, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
      v.setOnClickPendingIntent(R.id.remindme_header, open)
      v.setOnClickPendingIntent(R.id.remindme_empty, open)

      val left = list?.items?.count { !it.ticked } ?: 0
      v.setTextViewText(R.id.remindme_name, list?.name ?: ctx.getString(R.string.remindme_widget_label))
      v.setTextViewText(R.id.remindme_count, if (list == null) "" else left.toString())
      v.setTextViewText(R.id.remindme_empty, ctx.getString(if (list == null) R.string.remindme_widget_choose else R.string.remindme_widget_all_done))
      v.setViewVisibility(R.id.remindme_dot, if (list == null) View.GONE else View.VISIBLE)
      if (list != null) tint(ctx, v, R.id.remindme_dot, list)

      v.setRemoteAdapter(R.id.remindme_items, Intent(ctx, ListWidgetService::class.java).apply {
        putExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, widget)
        data = Uri.parse("remindme://items/$widget")
      })
      v.setEmptyView(R.id.remindme_items, R.id.remindme_empty)
      v.setPendingIntentTemplate(
        R.id.remindme_items,
        PendingIntent.getBroadcast(ctx, widget, Intent(ctx, WidgetActions::class.java).setData(Uri.parse("remindme://tap/$widget")), mutable),
      )
      return v
    }

    fun tint(ctx: Context, v: RemoteViews, view: Int, list: WidgetList) {
      if (Build.VERSION.SDK_INT >= 31) v.setColorInt(view, "setColorFilter", list.light, list.dark)
      else {
        val night = ctx.resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK == Configuration.UI_MODE_NIGHT_YES
        v.setInt(view, "setColorFilter", if (night) list.dark else list.light)
      }
    }
  }
}

class ListWidgetService : RemoteViewsService() {
  override fun onGetViewFactory(intent: Intent): RemoteViewsFactory =
    Rows(applicationContext, intent.getIntExtra(AppWidgetManager.EXTRA_APPWIDGET_ID, AppWidgetManager.INVALID_APPWIDGET_ID))

  private class Rows(val ctx: Context, val widget: Int) : RemoteViewsFactory {
    private var list: WidgetList? = null

    override fun onCreate() {}
    override fun onDestroy() {}
    override fun onDataSetChanged() {
      list = WidgetStore.listFor(ctx, widget)
    }

    override fun getCount() = list?.items?.size ?: 0
    override fun getLoadingView(): RemoteViews? = null
    override fun getViewTypeCount() = 1
    override fun getItemId(position: Int) = list?.items?.getOrNull(position)?.id?.hashCode()?.toLong() ?: position.toLong()
    override fun hasStableIds() = true

    override fun getViewAt(position: Int): RemoteViews {
      val v = RemoteViews(ctx.packageName, R.layout.remindme_widget_row)
      val l = list ?: return v
      val item = l.items.getOrNull(position) ?: return v
      v.setTextViewText(R.id.remindme_title, item.title)
      v.setInt(R.id.remindme_title, "setPaintFlags", Paint.ANTI_ALIAS_FLAG or (if (item.ticked) Paint.STRIKE_THRU_TEXT_FLAG else 0))
      v.setImageViewResource(
        R.id.remindme_check,
        if (item.due != null) R.drawable.remindme_clock else if (item.ticked) R.drawable.remindme_checked else R.drawable.remindme_unchecked,
      )
      v.setContentDescription(R.id.remindme_row, item.title + if (item.ticked) ", " + ctx.getString(R.string.remindme_widget_ticked) else "")
      v.setViewVisibility(R.id.remindme_due, if (item.due == null) View.GONE else View.VISIBLE)
      if (item.due != null) {
        val flags = DateUtils.FORMAT_SHOW_TIME or DateUtils.FORMAT_ABBREV_ALL or
          (if (DateUtils.isToday(item.due)) 0 else DateUtils.FORMAT_SHOW_DATE)
        v.setTextViewText(R.id.remindme_due, DateUtils.formatDateTime(ctx, item.due, flags))
      }
      v.setOnClickFillInIntent(
        R.id.remindme_row,
        Intent().putExtra(ListWidget.EXTRA_ID, item.id).putExtra(ListWidget.EXTRA_CATEGORY, l.id).putExtra(ListWidget.EXTRA_TIMED, item.due != null),
      )
      return v
    }
  }
}
