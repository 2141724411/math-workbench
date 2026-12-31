package com.vincent.mathworkbench

import android.app.Application
import androidx.core.content.edit
import android.util.AtomicFile
import androidx.compose.runtime.*
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.vincent.mathworkbench.core.NativeCore
import kotlinx.coroutines.*
import org.json.*
import java.io.File

fun JSONArray.objects() = List(length()) { getJSONObject(it) }
fun JSONArray.strings() = List(length()) { getString(it) }
fun JSONObject.s(key: String) = if(isNull(key)) "" else optString(key)
fun JSONObject.arr(key: String) = optJSONArray(key) ?: JSONArray()
data class Task(val index:Int,val id:String,val subject:String,val type:String,val topic:String,val kp:String,val preview:String,val count:Int)
data class Chapter(val index:Int,val name:String,val section:String,val subject:String,val kind:String,val id:String)

class Workbench internal constructor(app:Application,private val dispatch:(String)->String):AndroidViewModel(app) {
    constructor(app:Application):this(app,{NativeCore.dispatch(it)})
    val files=app.assets
    val prefs=app.getSharedPreferences("v5",0)
    val appearance=Preferences(prefs)
    private val disk=AtomicFile(File(app.filesDir,"progress-v4.json"))
    var ready by mutableStateOf(false)
    var error by mutableStateOf("")
    var state by mutableStateOf(JSONObject())
    var busy by mutableStateOf(false)
    var bank=listOf<Task>()
    var chapters=listOf<Chapter>()
    var pages=listOf<String>()
    var resources=listOf<JSONObject>()
    var subject by mutableStateOf(prefs.getString("subject","calculus")!!)
    var last by mutableIntStateOf(prefs.getInt("last",0))
    var order=listOf<Int>()
    var cursor by mutableIntStateOf(0)
    var review=false
    var active by mutableStateOf("学习")
    val history=mutableStateListOf<String>()
    fun show(target:String){history.add(active);active=target}
    fun back(){if(history.isNotEmpty())active=history.removeAt(history.lastIndex)}
    fun pick(id:String){subject=id;prefs.edit { putString("subject",id) }}
    fun practice(ids:List<Int>,start:Int=0,wrong:Boolean=false){
        if(ids.isEmpty())return
        order=ids;review=wrong;move(start);show("练习")
    }
    fun move(i:Int){
        cursor=i;last=order[i]
        prefs.edit { putInt("last",last) }
    }
    fun read(p:String)=files.open(p).bufferedReader().use{it.readText()}
    private fun call(m:String,params:JSONObject=JSONObject()):JSONObject {
        val req=JSONObject().put("method",m).put("params",params)
        val r=JSONObject(dispatch(req.toString()))
        check(r.getBoolean("ok")) { r.optJSONObject("error")?.optString("message")?:"内核调用失败" }
        return r.getJSONObject("data")
    }
    init {
        viewModelScope.launch {
            try {
                val initial=withContext(Dispatchers.IO){
                    val b=JSONObject(read("bank.json"))
                    bank=b.arr("bank").objects().mapIndexed{i,q->Task(i,q.s("id"),q.s("subject"),q.s("type"),q.s("topic"),q.s("kp"),q.s("preview"),q.optInt("count"))}
                    chapters=b.arr("chapters").objects().mapIndexed{i,c->Chapter(i,c.s("title"),c.s("section"),c.s("subject"),c.s("kind"),c.s("id"))}
                    pages=b.arr("pages").strings()
                    resources=b.arr("resources").objects().filter { it.s("url").startsWith("media/") && it.arr("pages").length()==0 }
                    check(call("setContent",JSONObject(read("init.json"))).getInt("count")==bank.size)
                    val stored=try{disk.readFully()}catch(e:java.io.FileNotFoundException){null}
                    if(stored!=null)call("importBackup",JSONObject().put("data",JSONObject(String(stored,Charsets.UTF_8))).put("mode","replace"))
                    call("getState")
                }
                state=initial;ready=true
            }catch(t:Throwable){error=t.message?:t.toString()}
        }
    }
    fun change(m:String,params:JSONObject,done:(JSONObject)->Unit={}){
        if(busy)return
        busy=true
        viewModelScope.launch {
            try{
                val old=state
                val pair=withContext(Dispatchers.IO){
                    try{
                        val out=call(m,params)
                        val next=call("getState")
                        val stream=disk.startWrite()
                        try{stream.write(next.toString().toByteArray());disk.finishWrite(stream)}
                        catch(t:Throwable){disk.failWrite(stream);throw t}
                        out to next
                    }catch(t:Throwable){
                        call("importBackup",JSONObject().put("data",old).put("mode","replace"))
                        throw t
                    }
                }
                state=pair.second;done(pair.first)
            }catch(t:Throwable){error=t.message?:"存储失败"}
            finally{busy=false}
        }
    }
    fun exportJson():String=call("exportBackup").toString()
    fun restore(data:JSONObject){
        val old=state
        val dir=getApplication<Application>().filesDir
        File(dir,"before-restore.json").writeText(old.toString())
        change("importBackup",JSONObject().put("data",data).put("mode","replace"))
    }
}




