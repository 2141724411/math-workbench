package com.vincent.mathworkbench

import android.graphics.Bitmap
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.createEmptyComposeRule
import java.io.File
import org.json.JSONObject
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.Robolectric
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import org.robolectric.annotation.GraphicsMode

@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34], qualifiers="zh-rCN-w390dp-h844dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class AppearanceTest:AppearanceScenario(){
    @Test fun renders()=renderAll("")
}
@RunWith(RobolectricTestRunner::class)
@Config(sdk=[34], qualifiers="zh-rCN-w320dp-h640dp-xhdpi")
@GraphicsMode(GraphicsMode.Mode.NATIVE)
class CompactAppearanceTest:AppearanceScenario(){
    @Test fun compact()=renderAll("compact-")
}
abstract class AppearanceScenario {
    @get:Rule val rule=createEmptyComposeRule()
    protected fun renderAll(prefix:String) {
        val host=Robolectric.buildActivity(ComponentActivity::class.java).setup()
        val activity=host.get()
        val bank=JSONObject(activity.assets.open("bank.json").bufferedReader().use{it.readText()}).arr("bank").objects()
        val records=JSONObject()
        bank.filterIndexed{i,_->i%4==0}.forEach{records.put(it.s("id"),JSONObject().put("ok",true))}
        val state=JSONObject("""{"notes":{"4":"复习极限"},"fav":["4","8","9"],"wrong":["4","7"]}""").put("records",records)
        val vm=Workbench(activity.application){req->
            val data=if(JSONObject(req).s("method")=="setContent")JSONObject().put("count",bank.size) else state
            JSONObject().put("ok",true).put("data",data).toString()
        }
        rule.waitUntil(12000){org.robolectric.Shadows.shadowOf(android.os.Looper.getMainLooper()).idle();vm.ready||vm.error.isNotEmpty()}
        check(vm.ready){vm.error}
        activity.setContent{App(vm)}
        rule.waitForIdle()
        fun capture(name:String){
            rule.waitForIdle()
            val view=activity.window.decorView
            val bitmap=Bitmap.createBitmap(view.width,view.height,Bitmap.Config.ARGB_8888)
            rule.runOnIdle{view.draw(android.graphics.Canvas(bitmap))}
            File("build/previews").mkdirs()
            File("build/previews/$prefix$name.png").outputStream().use{check(bitmap.compress(Bitmap.CompressFormat.PNG,100,it))}
        }
        val window=activity.window.decorView
        val sheet=Bitmap.createBitmap(window.width/2*3+24,window.height/2,Bitmap.Config.ARGB_8888)
        val canvas=android.graphics.Canvas(sheet)
        for(d in Design.entries){
            val mode=if(d==Design.Orbit)Mode.Night else Mode.Day
            rule.runOnIdle{vm.appearance.set(d,mode)}
            capture(d.name)
            rule.runOnIdle{
                canvas.save()
                canvas.translate(d.ordinal*(window.width/2f+12f),0f)
                canvas.scale(.5f,.5f)
                window.draw(canvas)
                canvas.restore()
            }
        }
        File("build/previews/${prefix}Themes.png").outputStream().use{check(sheet.compress(Bitmap.CompressFormat.PNG,100,it))}
        check(previewText(vm.bank[3].preview).contains("(x²-1)/(x-1)"))
        rule.onNodeWithContentDescription("界面设置").performClick()
        rule.onNodeWithText("浅色").performClick()
        rule.onNodeWithText("青砚").performScrollTo().performClick()
        rule.runOnIdle{
            val saved=Preferences(vm.prefs)
            check(saved.mode==Mode.Day && saved.design==Design.Ink)
            check(vm.state.toString()==state.toString())
        }
        capture("Settings")
        rule.onNode(hasScrollToIndexAction()).performScrollToNode(hasText("恢复默认外观"))
        rule.onNodeWithText("恢复默认外观").performClick()
        rule.runOnIdle{
            check(vm.appearance.mode==Mode.Auto && vm.appearance.design==Design.Sky)
            vm.back()
        }
        for(tab in listOf("题库","资料","我的")){
            rule.runOnIdle{vm.active=tab}
            capture(tab)
        }
        rule.onNodeWithText("界面设置").performClick()
        rule.onNodeWithText("明暗模式").assertIsDisplayed()
        rule.runOnIdle{vm.back();vm.practice(listOf(3,4))}
        rule.onNodeWithText("简版").performClick()
        rule.onNodeWithText("提示 1/2").performClick()
        rule.onNodeWithText("提示 2/2").assertIsDisplayed()
        rule.onNodeWithText("下一题").performClick()
        rule.onNodeWithText("填写答案").assertIsDisplayed()
        rule.onNodeWithText("上一题").performClick()
        rule.onNodeWithText("D").assertIsDisplayed()
        rule.runOnIdle{vm.back()}
        rule.waitForIdle()
        host.pause().stop().destroy()
    }
}













