package expo.modules.remindme

import android.content.Context
import android.content.SharedPreferences
import org.json.JSONObject

data class Item(val id: String, val title: String, val due: Long?, val ticked: Boolean)
data class WidgetList(val id: String, val name: String, val light: Int, val dark: Int, val items: List<Item>)

/** What the widgets show. The app writes the lists; a widget only adds ticks, which the app applies when it opens. */
object WidgetStore {
  private fun prefs(ctx: Context): SharedPreferences = ctx.getSharedPreferences("remindme_widget", Context.MODE_PRIVATE)

  fun publish(ctx: Context, json: String) = prefs(ctx).edit().putString("lists", json).commit()

  fun ticks(ctx: Context): Set<String> = prefs(ctx).getStringSet("ticks", null)?.toSet() ?: emptySet()

  @Synchronized
  fun toggleTick(ctx: Context, id: String) {
    val now = ticks(ctx)
    prefs(ctx).edit().putStringSet("ticks", if (id in now) now - id else now + id).commit()
  }

  @Synchronized
  fun clearTicks(ctx: Context, ids: Collection<String>) {
    prefs(ctx).edit().putStringSet("ticks", ticks(ctx) - ids.toSet()).commit()
  }

  fun bind(ctx: Context, widget: Int, category: String) = prefs(ctx).edit().putString("widget$widget", category).commit()
  fun bound(ctx: Context, widget: Int): String? = prefs(ctx).getString("widget$widget", null)
  fun unbind(ctx: Context, widgets: IntArray) = prefs(ctx).edit().apply { widgets.forEach { remove("widget$it") } }.apply()

  fun setOpen(ctx: Context, category: String) = prefs(ctx).edit().putString("open", category).commit()
  fun takeOpen(ctx: Context): String? {
    val id = prefs(ctx).getString("open", null) ?: return null
    prefs(ctx).edit().remove("open").commit()
    return id
  }

  fun lists(ctx: Context): List<WidgetList> {
    val raw = prefs(ctx).getString("lists", null) ?: return emptyList()
    val ticked = ticks(ctx)
    return try {
      val arr = JSONObject(raw).getJSONArray("lists")
      (0 until arr.length()).map { i ->
        val o = arr.getJSONObject(i)
        val items = o.getJSONArray("items")
        WidgetList(
          o.getString("id"),
          o.getString("name"),
          android.graphics.Color.parseColor(o.getString("light")),
          android.graphics.Color.parseColor(o.getString("dark")),
          (0 until items.length()).map { k ->
            val it = items.getJSONObject(k)
            val id = it.getString("id")
            Item(id, it.getString("title"), if (it.isNull("due")) null else it.getLong("due"), id in ticked)
          }.sortedBy { it.ticked }, // ticked ones sink to the bottom
        )
      }
    } catch (e: Exception) {
      android.util.Log.w("RemindMe", "Unreadable widget lists", e)
      emptyList()
    }
  }

  fun listFor(ctx: Context, widget: Int): WidgetList? = bound(ctx, widget)?.let { id -> lists(ctx).find { it.id == id } }
}
