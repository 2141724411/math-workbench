package com.vincent.mathworkbench

import android.content.Intent
import android.webkit.*
import androidx.core.content.edit
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.ui.*
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.*
import androidx.compose.ui.viewinterop.AndroidView
import androidx.webkit.WebViewAssetLoader
import kotlinx.coroutines.*
import org.json.JSONObject

@Composable fun Library(vm:Workbench){
    val groups=mapOf("课堂" to "自学课堂","手册" to "知识手册","公式" to "公式速查","考点" to "考点梳理","推导" to "分步推导","闪卡" to "闪卡自测","套卷" to "套卷解析","原卷" to "真题原卷","导图" to "讲义导图","精卡" to "讲义精卡")
    val symbols=listOf("ƒ","∫","Σ","π","⇒","x²","A","B","⊕","Δ")
    val page=vm.prefs.getInt("page",0)
    LazyColumn(contentPadding=PaddingValues(ui.pad,0.dp,ui.pad,22.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        item{Banner("原书阅读   /   上册","高数不挂科","","第 ${page+1} 页  ·  共 ${vm.pages.size} 页",if(page==0)"开始阅读" else "继续阅读"){vm.show("原书")}}
        item{Heading("资料分类")}
        groups.entries.chunked(2).forEachIndexed{row,pair->
            item{
                Row(horizontalArrangement=Arrangement.spacedBy(10.dp)){
                    pair.forEachIndexed{col,(kind,name)->
                        Surface(onClick={vm.show(kind)},modifier=Modifier.weight(1f),shape=ui.card,border=BorderStroke(1.dp,ui.edge)){
                            Column(Modifier.padding(14.dp),verticalArrangement=Arrangement.spacedBy(4.dp)){
                                Row(verticalAlignment=Alignment.CenterVertically){
                                    Text(symbols[2*row+col],color=ui.accent,fontSize=21.sp,fontWeight=FontWeight.Bold,
                                        fontFamily=androidx.compose.ui.text.font.FontFamily.Serif,modifier=Modifier.weight(1f))
                                    Text("${vm.chapters.count{it.kind==kind}} 项",fontSize=12.sp,color=ui.muted)
                                }
                                Text(name,fontFamily=ui.heading,fontWeight=FontWeight.SemiBold,fontSize=16.sp)
                                Text(if(kind in listOf("导图","精卡","原卷","推导"))"高等数学" else "按科目查阅",color=ui.muted,fontSize=13.sp)
                            }
                        }
                    }
                }
            }
        }
        item{Entry("资料文件","导出原始试卷与参考资料"){vm.show("资料文件")}}
    }
}
@Composable fun Shelf(vm:Workbench,kind:String){
    Top(vm,kind)
    val fixed=kind in listOf("导图","精卡","原卷","推导")
    if(!fixed)Subjects(vm)
    var query by rememberSaveable{mutableStateOf("")}
    Search(query,"搜索标题或章节"){query=it}
    val list=vm.chapters.filter{it.kind==kind&&it.subject==if(fixed)"calculus" else vm.subject}.filter{(it.name+it.section).contains(query.trim(),true)}
    val resume=vm.prefs.getInt("read-$kind",-1)
    if(list.isEmpty())Text("当前分类暂无匹配结果",Modifier.padding(20.dp))
    key(query,vm.subject){LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
        items(list,key={it.index}){c->Entry(c.name,c.section,when{
            kind=="课堂" && c.id in vm.state.arr("studyDone").strings() -> "已学"
            kind=="闪卡" && vm.state.optJSONObject("fc")?.has(c.id)==true -> "Lv." + vm.state.getJSONObject("fc").getJSONObject(c.id).optInt("lvl")
            c.index==resume -> "上次"
            else -> "›"
        }){vm.show("read:${c.index}")}}
    }}
}
@Composable fun Reader(vm:Workbench,index:Int){
    val c=vm.chapters[index]
    val group=vm.chapters.filter{it.kind==c.kind && it.subject==c.subject}
    val pos=group.indexOf(c)
    var zoom by rememberSaveable{mutableIntStateOf(vm.prefs.getInt("zoom",100))}
    var open by rememberSaveable{mutableStateOf(c.kind!="闪卡")}
    LaunchedEffect(index){vm.prefs.edit { putInt("read-${c.kind}",index) }}
    Top(vm,c.kind+"   "+(pos+1)+" / "+group.size){
        fun font(v:Int){zoom=v;vm.prefs.edit { putInt("zoom",v) }}
        TextButton(onClick={font(zoom-10)},enabled=zoom>80){Text("A−")}
        TextButton(onClick={font(zoom+10)},enabled=zoom<160){Text("A+")}
    }
    Column(Modifier.fillMaxSize().padding(horizontal=14.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        Text(c.name,fontFamily=ui.heading,lineHeight=27.sp,fontWeight=FontWeight.Bold,fontSize=19.sp,maxLines=4,overflow=TextOverflow.Ellipsis)
        Surface(Modifier.weight(1f).fillMaxWidth(),shape=shape){
            if(open) MathPane(remember(index){vm.read("reading/$index.txt")},Modifier.fillMaxSize(),zoom)
            else Box(contentAlignment=Alignment.Center){Button(shape=ui.button,onClick={open=true}){Text("翻开闪卡")}}
        }
        if(open && c.kind=="闪卡"){
            Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(8.dp)){
                listOf(0 to "忘了",1 to "模糊",3 to "记得").forEach{(grade,txt)->
                    FilledTonalButton(onClick={
                        vm.change("gradeCard",JSONObject().put("id",c.id).put("grade",grade)){
                            if(vm.active=="read:$index"){
                                if(pos==group.lastIndex)vm.back() else vm.active="read:${group[pos+1].index}"
                            }
                        }
                    },enabled=!vm.busy,modifier=Modifier.weight(1f),contentPadding=PaddingValues(0.dp)){Text(txt)}
                }
            }
        }
        Row(Modifier.fillMaxWidth().padding(bottom=8.dp),horizontalArrangement=Arrangement.SpaceBetween){
            TextButton(onClick={vm.active="read:${group[pos-1].index}"},enabled=pos>0){Text("上一项")}
            if(c.kind=="课堂") TextButton(onClick={vm.change("toggleStudyDone",JSONObject().put("id",c.id))},enabled=!vm.busy){
                Text(if(c.id in vm.state.arr("studyDone").strings())"✓ 已学完" else "标为学完")
            }
            Button(shape=ui.button,onClick={if(pos==group.lastIndex)vm.back() else vm.active="read:${group[pos+1].index}"}){Text(if(pos==group.lastIndex)"返回目录" else "下一项")}
        }
    }
}
@Composable fun ColumnScope.Book(vm:Workbench){
    var page by rememberSaveable{mutableIntStateOf(vm.prefs.getInt("page",0))}
    var at by remember{mutableFloatStateOf(page.toFloat())}
    fun turn(i:Int){page=i;at=i.toFloat();vm.prefs.edit { putInt("page",i) }}
    Top(vm,"高数不挂科（上）")
    Box(Modifier.weight(1f).fillMaxWidth()){
        key(page){MathPane("""<img src="${vm.pages[page]}" alt="第 ${page+1} 页">""",Modifier.fillMaxSize())}
    }
    Column(Modifier.padding(horizontal=20.dp)){
        Slider(value=at,onValueChange={at=it},onValueChangeFinished={turn((at+0.5f).toInt())},steps=vm.pages.size-2,valueRange=0f..vm.pages.lastIndex.toFloat())
        Row(Modifier.fillMaxWidth().padding(bottom=6.dp),horizontalArrangement=Arrangement.SpaceBetween,verticalAlignment=Alignment.CenterVertically){
            TextButton({turn(page-1)},enabled=page>0){Text("上一页")}
            Text("${(at+0.5f).toInt()+1} / ${vm.pages.size}")
            TextButton({turn(page+1)},enabled=page<vm.pages.lastIndex){Text("下一页")}
        }
    }
}
@Composable fun Files(vm:Workbench){
    Top(vm,"保存资料到手机")
    val ctx=LocalContext.current
    val scope=rememberCoroutineScope()
    var selected by rememberSaveable{mutableStateOf("")}
    val save=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/octet-stream")){uri->
        if(uri!=null)scope.launch{
            val result=runCatching{withContext(Dispatchers.IO){
                vm.files.open(selected).use{input->checkNotNull(ctx.contentResolver.openOutputStream(uri)).use{input.copyTo(it)}}
            }}
            result.onFailure{vm.error="保存失败 · ${it.message}"}.onSuccess{android.widget.Toast.makeText(ctx,"已保存",android.widget.Toast.LENGTH_SHORT).show()}
        }
    }
    LazyColumn(contentPadding=PaddingValues(16.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
        items(vm.resources){r->Entry(r.s("title"),r.s("kind")+" · "+r.s("url").substringAfterLast('.').uppercase(),"保存"){
            selected=r.s("url");save.launch(r.s("originalName").substringAfterLast('/').substringAfterLast('\\').ifBlank{selected.substringAfterLast('/')})
        }}
    }
}
@Composable fun Profile(vm:Workbench){
    val ctx=LocalContext.current
    val scope=rememberCoroutineScope()
    var incoming by remember{mutableStateOf<JSONObject?>(null)}
    val backup=rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")){uri->
        if(uri!=null)scope.launch{
            runCatching{
                val text=vm.exportJson()
                withContext(Dispatchers.IO){checkNotNull(ctx.contentResolver.openOutputStream(uri)).bufferedWriter().use{it.write(text)}}
            }.onFailure{vm.error="导出失败 · ${it.message}"}.onSuccess{android.widget.Toast.makeText(ctx,"已导出备份",android.widget.Toast.LENGTH_SHORT).show()}
        }
    }
    val load=rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()){uri->
        if(uri!=null)scope.launch{
            runCatching{withContext(Dispatchers.IO){
                val out=java.io.ByteArrayOutputStream()
                checkNotNull(ctx.contentResolver.openInputStream(uri)).use{stream->
                    val buf=ByteArray(8192)
                    while(true){val n=stream.read(buf);if(n<0)break;require(out.size()+n<=12582912);out.write(buf,0,n)}
                }
                val file=JSONObject(out.toString("UTF-8"))
                val s=file.getJSONObject("state")
                require(file.s("format")=="math-workbench-backup"&&file.getInt("version")==4&&s.getInt("schemaVersion")==4)
                s.getJSONObject("records");s.getJSONObject("notes");s.getJSONArray("fav");s.getJSONArray("wrong")
                file
            }}.onFailure{vm.error="无效的 V4 本地备份，未修改学习数据"}.onSuccess{incoming=it}
        }
    }
    val records=vm.state.getJSONObject("records")
    LazyColumn(contentPadding=PaddingValues(ui.pad,0.dp,ui.pad,22.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        item{Entry("界面设置","${ui.design.label} · ${vm.appearance.mode.label}",icon=Icons.Default.Settings){vm.show("界面设置")}}
        item{Heading("学习概览")}
        item{
            Surface(shape=ui.card,border=BorderStroke(1.dp,ui.edge)){
                Row(Modifier.fillMaxWidth().padding(vertical=17.dp)){
                    listOf("练习题目" to records.length(),"学完课堂" to vm.state.arr("studyDone").length(),
                        "复习闪卡" to (vm.state.optJSONObject("fc")?.length()?:0)).forEach{(label,count)->
                        Column(Modifier.weight(1f),horizontalAlignment=Alignment.CenterHorizontally){
                            Text(count.toString(),color=ui.accent,fontSize=25.sp,fontWeight=FontWeight.Bold)
                            Text(label,fontSize=13.sp,color=ui.muted)
                        }
                    }
                }
            }
        }
        item{Entry("自学课堂","查看学习进度，继续下一节",icon=Icons.Default.PlayArrow){vm.show("课堂")}}
        item{Review(vm)}
        item{Heading("本地数据")}
        item{Entry("去内置版合并学习记录","网页版（内置完整版）看不到这里的记录。跳转后打开「版本与数据」菜单，选择「合并 Preview 3 学习记录」。",icon=Icons.Default.Refresh){
            ctx.startActivity(Intent(ctx,MainActivity::class.java).putExtra("openLocal",true).addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        }}
        item{Entry("导出学习备份","保存到你选择的位置，卸载前请先导出",icon=Icons.Default.Share){if(!vm.busy)backup.launch("数学工作台-学习备份.json")}}
        item{Entry("从文件恢复","读取 V4 格式 JSON，确认后替换当前进度",icon=Icons.Default.Refresh){if(!vm.busy)load.launch(arrayOf("*/*"))}}
        item{Text("数学工作台  ${BuildConfig.VERSION_NAME} · 安卓预览版\n学习进度仅保存在本机，未连接云同步。\n公式排版由 KaTeX 0.19.1 提供。",fontSize=13.sp,lineHeight=21.sp,color=MaterialTheme.colorScheme.onSurfaceVariant)}
    }
    incoming?.let{data->
        AlertDialog(onDismissRequest={incoming=null},title={Text("替换当前学习进度？")},text={Text("备份中有 ${data.getJSONObject("state").getJSONObject("records").length()} 道答题记录。将覆盖本机错题、收藏和笔记。建议先导出本地备份。")},
        confirmButton={TextButton(onClick={runCatching{vm.restore(data)}.onFailure{vm.error="未能保存原有状态，恢复已中止"};incoming=null},enabled=!vm.busy){Text("确认替换")}},
        dismissButton={TextButton(onClick={incoming=null}){Text("取消")}})
    }
}



