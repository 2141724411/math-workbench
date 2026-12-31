package com.vincent.mathworkbench

import androidx.compose.foundation.*
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.*
import androidx.compose.foundation.shape.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.*
import androidx.compose.material.icons.outlined.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.runtime.saveable.*
import androidx.compose.ui.*
import androidx.compose.ui.draw.*
import androidx.compose.ui.geometry.*
import androidx.compose.ui.graphics.*
import androidx.compose.ui.graphics.drawscope.*
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.*
import androidx.compose.ui.semantics.*
import androidx.compose.ui.text.font.*
import androidx.compose.ui.text.style.*
import androidx.compose.ui.unit.*
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.*
import androidx.activity.enableEdgeToEdge
import androidx.lifecycle.viewmodel.compose.viewModel

class LegacyActivity:ComponentActivity(){
    override fun onCreate(savedInstanceState:Bundle?){
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent { App(viewModel()) }
    }
}

val subjects=linkedMapOf("calculus" to "高等数学","linear" to "线性代数","probability" to "概率统计")
val types=mapOf("choice" to "选择","fill" to "填空","solve" to "解答","apply" to "应用")
val tabs=linkedMapOf("学习" to Icons.Outlined.Home,"题库" to Icons.Outlined.Edit,
    "资料" to Icons.AutoMirrored.Filled.List,"我的" to Icons.Outlined.Person)

@Composable fun App(vm:Workbench){
    WorkTheme(vm.appearance){
        val host=LocalActivity.current
        if(vm.error.isNotEmpty())AlertDialog(onDismissRequest={if(vm.ready)vm.error=""},title={Text("操作未完成")},text={Text(vm.error)},confirmButton={TextButton(onClick={if(vm.ready)vm.error="" else host?.finish()}){Text(if(vm.ready)"知道了" else "退出")}})
        if(!vm.ready){
            Surface(Modifier.fillMaxSize()){Column(horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
                Text("∫",color=ui.accent,fontSize=66.sp);Text("因为热爱 · 所以数学");Spacer(Modifier.height(22.dp));LinearProgressIndicator()
            }};return@WorkTheme
        }
        BackHandler(vm.history.isNotEmpty()){vm.back()}
        val screen=vm.active
        val saved=rememberSaveableStateHolder()
        Scaffold(modifier=Modifier.imePadding(),bottomBar={
            if(screen in tabs) BottomTabs(screen){vm.active=it}
        }){pad->
            Box(Modifier.padding(pad).fillMaxSize(),contentAlignment=Alignment.TopCenter){
                Column(Modifier.widthIn(max=780.dp).fillMaxSize()){
                    if(screen in tabs) Header(screen){vm.show("界面设置")}
                    key(screen){
                        when{
                            screen=="学习" -> saved.SaveableStateProvider(screen){Home(vm)}
                            screen=="界面设置" -> Settings(vm)
                            screen=="题库" ||screen in listOf("错题本","收藏夹","笔记") -> saved.SaveableStateProvider(screen) { Bank(vm,screen) }
                            screen=="我的" -> Profile(vm)
                            screen=="练习" -> Practice(vm)
                            screen=="资料" -> saved.SaveableStateProvider(screen) { Library(vm) }
                            screen=="原书" -> Book(vm)
                            screen=="资料文件" -> Files(vm)
                            screen.startsWith("read:") -> Reader(vm,screen.substringAfter(":").toInt())
                            else -> saved.SaveableStateProvider(screen) { Shelf(vm,screen) }
                        }
                    }
                }
            }
        }
    }
}

@Composable fun Header(screen:String,options:()->Unit){
    val home=screen=="学习"
    Row(Modifier.fillMaxWidth().padding(start=ui.pad+3.dp,end=10.dp,top=8.dp,bottom=12.dp),verticalAlignment=Alignment.CenterVertically){
        if(home) {
            Box(Modifier.size(41.dp).background(if(ui.ink)ui.decoration else ui.accent,ui.small),contentAlignment=Alignment.Center){
                Text("∫",fontSize=27.sp,fontFamily=FontFamily.Serif,color=if(ui.ink)Color.White else ui.p.onAccent.color())
            }
            Spacer(Modifier.width(11.dp))
        }
        Column(Modifier.weight(1f)){
            Text(when(screen){"学习"->"数学工作台";"题库"->"题库练习";"资料"->"学习资料";else->screen},
                color=ui.fg,fontSize=if(home)21.sp else 25.sp,fontWeight=FontWeight.Bold,fontFamily=ui.heading)
            if(home)Text("因为热爱 · 所以数学",color=ui.muted,fontSize=12.sp,lineHeight=17.sp,letterSpacing=1.sp)
        }
        IconButton(onClick=options){
            Box(Modifier.size(40.dp).background(ui.paper,CircleShape).border(1.dp,ui.edge,CircleShape),contentAlignment=Alignment.Center){
                Icon(Icons.Outlined.Settings,"界面设置",tint=ui.fg,modifier=Modifier.size(21.dp))
            }
        }
    }
}

@Composable fun BottomTabs(screen:String,onChange:(String)->Unit){
    val orbit=ui.orbit
    Surface(modifier=Modifier.fillMaxWidth().then(if(orbit)Modifier.navigationBarsPadding().padding(12.dp,6.dp) else Modifier),
        shape=if(orbit)CircleShape else RectangleShape,color=ui.paper,tonalElevation=0.dp,
        border=if(orbit)BorderStroke(1.dp,ui.edge) else null){
        Column{
            if(!orbit)HorizontalDivider(color=ui.edge)
            Row(Modifier.then(if(!orbit)Modifier.navigationBarsPadding() else Modifier).padding(8.dp,5.dp).fillMaxWidth(),horizontalArrangement=Arrangement.SpaceEvenly){
                tabs.forEach{(name,icon)->
                    val isOn=name==screen
                    val accent=if(isOn)ui.accent else ui.muted
                    Box(Modifier.weight(1f).clip(ui.button).clickable(role=Role.Tab){onChange(name)}
                        .semantics{selected=isOn}.heightIn(min=55.dp),contentAlignment=Alignment.Center){
                        Column(horizontalAlignment=Alignment.CenterHorizontally){
                            Box(Modifier.size(46.dp,28.dp).background(if(isOn&&!ui.ink)ui.tint else Color.Transparent,CircleShape),contentAlignment=Alignment.Center){
                                Icon(icon,null,tint=accent,modifier=Modifier.size(22.dp))
                            }
                            Text(name,color=accent,fontSize=12.sp,lineHeight=19.sp,fontWeight=if(isOn)FontWeight.Bold else FontWeight.Normal)
                            if(ui.ink)Box(Modifier.width(16.dp).height(2.dp).background(if(isOn)ui.decoration else Color.Transparent))
                        }
                    }
                }
            }
        }
    }
}

@Composable fun Heading(label:String){
    Row(Modifier.padding(vertical=6.dp),verticalAlignment=Alignment.CenterVertically){
        if(ui.ink)Box(Modifier.padding(end=8.dp).size(4.dp,18.dp).background(ui.decoration))
        Text(label,fontSize=18.sp,fontWeight=FontWeight.Bold,fontFamily=ui.heading,color=ui.fg)
    }
}
@Composable fun Top(vm:Workbench,title:String,extra:@Composable RowScope.()->Unit={}){
    Row(Modifier.fillMaxWidth().padding(end=6.dp,top=2.dp,bottom=4.dp),verticalAlignment=Alignment.CenterVertically){
        IconButton(onClick={vm.back()}){Icon(Icons.AutoMirrored.Filled.ArrowBack,"返回")}
        Text(title,Modifier.weight(1f),fontSize=17.sp,maxLines=1,overflow=TextOverflow.Ellipsis,
            fontFamily=ui.heading,fontWeight=FontWeight.Bold)
        extra()
    }
}
@Composable fun Entry(title:String,desc:String,mark:String="›",icon:ImageVector?=null,click:()->Unit){
    Surface(onClick=click,shape=ui.card,color=ui.paper,border=BorderStroke(1.dp,ui.edge),modifier=Modifier.fillMaxWidth()){
        Row(Modifier.padding(horizontal=15.dp,vertical=if(ui.ink)11.dp else 15.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
            if(icon!=null)Box(Modifier.size(40.dp).background(ui.tint,ui.small),contentAlignment=Alignment.Center){
                Icon(icon,null,Modifier.size(21.dp),tint=ui.accent)
            }
            Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(4.dp)){
                Text(title,fontSize=16.sp,lineHeight=23.sp,fontFamily=ui.heading,fontWeight=FontWeight.SemiBold,maxLines=2,overflow=TextOverflow.Ellipsis)
                if(desc.isNotBlank())Text(desc,fontSize=13.sp,lineHeight=19.sp,color=ui.muted,maxLines=2,overflow=TextOverflow.Ellipsis)
            }
            if(mark=="›")Chevron() else Text(mark,color=ui.accent,fontSize=14.sp)
        }
    }
}
@Composable fun Chevron(){ Icon(Icons.AutoMirrored.Filled.KeyboardArrowRight,null,Modifier.size(20.dp),tint=ui.muted) }
@Composable fun Subjects(vm:Workbench){
    Surface(shape=ui.small,color=ui.paper,modifier=Modifier.padding(horizontal=ui.pad).fillMaxWidth(),border=BorderStroke(1.dp,ui.edge)){
        Row(Modifier.padding(4.dp)){
            subjects.forEach{(s,n)->ToggleLabel(n,vm.subject==s,Modifier.weight(1f)){vm.pick(s)}}
        }
    }
}
@Composable fun Bank(vm:Workbench,route:String){
    val normal=route=="题库"
    if(normal)Subjects(vm) else Top(vm,route)
    var search by rememberSaveable{mutableStateOf("")}
    var kind by rememberSaveable{mutableStateOf("")}
    val list=remember(search,kind,vm.subject,vm.state){
        val ids=when(route){"错题本"->vm.state.arr("wrong").strings().toSet();"收藏夹"->vm.state.arr("fav").strings().toSet();else->null}
        vm.bank.filter{q->
            (if(normal)q.subject==vm.subject else ids?.contains(q.id)?:vm.state.getJSONObject("notes").has(q.id)) &&
            (kind==""||kind==q.type) && listOf(q.id,q.preview,q.topic,q.kp,vm.state.getJSONObject("notes").s(q.id)).any{it.contains(search.trim(),true)}
        }
    }
    Search(search,"搜题干、题号、知识点或笔记"){search=it}
    Row(Modifier.padding(horizontal=ui.pad),verticalAlignment=Alignment.CenterVertically){
        (mapOf("" to "全部")+types).forEach{(k,n)->
            val active=kind==k
            Column(Modifier.weight(1f).clip(ui.small).clickable{kind=k}.semantics{selected=active}.heightIn(min=46.dp),
                horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.Center){
                Text(n,color=if(active)ui.accent else ui.muted,fontWeight=if(active)FontWeight.Bold else FontWeight.Normal,fontSize=15.sp)
                Spacer(Modifier.height(4.dp))
                Box(Modifier.size(20.dp,3.dp).background(if(active)ui.accent else Color.Transparent,CircleShape))
            }
        }
    }
    if(list.isEmpty()){Box(Modifier.fillMaxSize(),contentAlignment=Alignment.Center){Text(if(normal)"试试其他关键词或题型" else "暂无匹配的题目")};return}
    val ids=list.map{it.index}
    Row(Modifier.fillMaxWidth().padding(horizontal=18.dp),verticalAlignment=Alignment.CenterVertically){
        Text("共 ${list.size} 题",Modifier.weight(1f),color=ui.muted,fontSize=14.sp)
        TextButton(onClick={vm.practice(ids.shuffled(),wrong=route=="错题本")}){Text("随机练习")}
    }
    val scroll=key(vm.subject,kind,search){rememberLazyListState()}
    LazyColumn(state=scroll,contentPadding=PaddingValues(16.dp,6.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
        itemsIndexed(list,key={_,v->v.id}){i,q->
            val note=vm.state.getJSONObject("notes").s(q.id)
            val desc=if(note.isNotBlank())note else remember(q.preview){previewText(q.preview)}
            val r=vm.state.getJSONObject("records").optJSONObject(q.id)
            Surface(onClick={vm.practice(ids,i,route=="错题本")},modifier=Modifier.fillMaxWidth(),shape=ui.card,border=BorderStroke(1.dp,ui.edge)){
                Column(Modifier.padding(horizontal=16.dp,vertical=if(ui.ink)10.dp else 14.dp),verticalArrangement=Arrangement.spacedBy(8.dp)){
                    Row(verticalAlignment=Alignment.CenterVertically){
                        Text(types[q.type].orEmpty(),Modifier.background(ui.tint,ui.small).padding(9.dp,3.dp),color=ui.accent,fontSize=12.sp,fontWeight=FontWeight.Bold)
                        Text(q.kp.ifBlank{q.topic},Modifier.weight(1f).padding(horizontal=9.dp),fontFamily=ui.heading,fontWeight=FontWeight.SemiBold,maxLines=1,overflow=TextOverflow.Ellipsis)
                        Text("#${q.id}",color=ui.muted,fontSize=12.sp)
                    }
                    Row(verticalAlignment=Alignment.CenterVertically){
                        Text(desc,Modifier.weight(1f).padding(end=8.dp),color=ui.muted,fontSize=14.sp,lineHeight=21.sp,maxLines=2,overflow=TextOverflow.Ellipsis)
                        if(r==null)Chevron() else {
                            val ok=r.optBoolean("ok")
                            Text(if(ok)"已答对" else "重练",color=if(ok)ui.good else ui.bad,fontSize=13.sp)
                        }
                    }
                }
            }
        }
    }
}
@Composable fun Search(value:String,hint:String,onChange:(String)->Unit){
    OutlinedTextField(value,onChange,Modifier.fillMaxWidth().padding(horizontal=ui.pad,vertical=8.dp),
        placeholder={Text(hint,fontSize=14.sp,maxLines=1,overflow=TextOverflow.Ellipsis)},
        leadingIcon={Icon(Icons.Outlined.Search,null)},
        trailingIcon=if(value.isEmpty())null else {{IconButton(onClick={onChange("")}){Icon(Icons.Outlined.Close,"清空搜索")}}},
        singleLine=true,shape=ui.button,colors=OutlinedTextFieldDefaults.colors(unfocusedBorderColor=ui.edge,
        unfocusedContainerColor=ui.paper,focusedContainerColor=ui.paper))
}



// Plain text for list rows only. Keep unknown TeX intact rather than losing operators.
private val symbols=mapOf(
    "to" to "→", "infty" to "∞", "cdot" to "·", "int" to "∫", "oint" to "∮", "ne" to "≠",
    "Delta" to "Δ", "xi" to "ξ", "le" to "≤", "pi" to "π", "qquad" to "  ", "cdots" to "⋯",
    "ge" to "≥", "varphi" to "φ", "times" to "×", "partial" to "∂", "sigma" to "σ",
    "Omega" to "Ω", "sum" to "∑", "mu" to "μ", "Sigma" to "Σ", "lambda" to "λ", "mid" to "∣",
    "alpha" to "α", "beta" to "β", "cup" to "∪", "sim" to "∼", "theta" to "θ", "approx" to "≈",
    "displaystyle" to "", "ldots" to "…", "Phi" to "Φ"
)
private val functions=setOf("lim","ln","sin","cos","tan","arctan","arcsin","arccos","sec","csc","cot","det","min","max")
private val command=Regex("""\\([a-zA-Z]+)""")
private val power=Regex("""\^\{([0-9xni])\}""")
private val root=Regex("""\\sqrt\{([^{}]+)\}""")
private val fraction=Regex("""\\frac\{([^{}]+)\}\{([^{}]+)\}""")
private val limit=Regex("""lim_\{([^{}]+)\}""")
private val atom=Regex("""[a-zA-Z0-9π∞]+""")
internal fun previewText(source:String):String {
    fun group(t:String)=if(atom.matches(t))t else "($t)"
    var line=command.replace(source){
        val name=it.groupValues[1]
        symbols[name] ?: if(name in functions)name else it.value
    }
    line=power.replace(line){"⁰¹²³⁴⁵⁶⁷⁸⁹ˣⁿⁱ"["0123456789xni".indexOf(it.groupValues[1])].toString()}
    line=limit.replace(line){"lim(${it.groupValues[1].trim()})"}
    line=root.replace(line){"√(${it.groupValues[1]})"}
    return fraction.replace(line){"${group(it.groupValues[1])}/${group(it.groupValues[2])}"}
}


