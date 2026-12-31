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

@Composable fun Banner(primary:String,number:String,unit:String,detail:String,action:String,go:()->Unit){
    val s=ui
    Box(Modifier.fillMaxWidth().clip(s.card).background(Brush.linearGradient(listOf(s.p.heroStart.color(),s.p.heroStart.color())))){
        HeroArt(s,Modifier.matchParentSize().wrapContentWidth(Alignment.End).fillMaxWidth(.49f))
        Column(Modifier.fillMaxWidth().padding(horizontal=21.dp,vertical=18.dp)){
            Text(primary,color=Color.White.copy(.90f),fontSize=13.sp,lineHeight=18.sp,letterSpacing=1.sp)
            Row(verticalAlignment=Alignment.CenterVertically,modifier=Modifier.padding(top=3.dp,bottom=1.dp)){
                Text(number,fontSize=if(unit.isEmpty())22.sp else 37.sp,lineHeight=43.sp,color=Color.White,fontWeight=FontWeight.Bold,fontFamily=s.heading)
                if(unit.isNotEmpty()) Text(unit,Modifier.padding(start=6.dp,top=8.dp),fontSize=15.sp,color=Color.White.copy(.88f))
            }
            Text(detail,Modifier.fillMaxWidth(.63f),color=Color.White.copy(.90f),fontSize=13.sp,lineHeight=20.sp,maxLines=1,overflow=TextOverflow.Ellipsis)
            Spacer(Modifier.height(12.dp))
            Button(onClick=go,shape=s.button,contentPadding=PaddingValues(horizontal=18.dp),modifier=Modifier.heightIn(min=44.dp),
                colors=ButtonDefaults.buttonColors(containerColor=Color.White,contentColor=s.p.heroStart.color())){
                Text(action,fontWeight=FontWeight.Bold,fontSize=15.sp)
                Spacer(Modifier.width(10.dp))
                Icon(Icons.AutoMirrored.Filled.ArrowForward,null,Modifier.size(17.dp))
            }
        }
    }
}
data class Course(val id:String,val title:String,val icon:Int,val count:Int,val done:Int){
    val ratio get()=done.toFloat()/count.coerceAtLeast(1)
}
@Composable fun Home(vm:Workbench){
    val s=ui
    val last=vm.bank[vm.last]
    val records=vm.state.getJSONObject("records")
    val courses=remember(records){
        subjects.entries.mapIndexed{i,(key,name)->
            val items=vm.bank.filter{it.subject==key}
            Course(key,name,i,items.size,items.count{records.has(it.id)})
        }
    }
    val total=courses.sumOf{it.done}
    fun go(c:Course){vm.pick(c.id);vm.active="题库"}
    LazyColumn(Modifier.fillMaxSize(),contentPadding=PaddingValues(s.pad,0.dp,s.pad,22.dp),verticalArrangement=Arrangement.spacedBy(10.dp)){
        item{
            Banner(if(s.ink)"学习札记" else "累计练习","$total","/ ${vm.bank.size} 题",
                "${subjects[last.subject]} · ${last.kp.ifBlank{last.topic}}",
                if(total==0)"开始练习" else "继续练习"){
                vm.pick(last.subject)
                val ids=vm.bank.filter{it.subject==last.subject}.map{it.index}
                vm.practice(ids,ids.indexOf(last.index))
            }
        }
        if(s.orbit)item{Review(vm)}
        item{Heading(if(s.ink)"分科目录" else "分科练习")}
        if(s.orbit){
            item{
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                    for(c in courses) Surface(onClick={go(c)},modifier=Modifier.weight(1f),shape=s.card,color=s.paper,border=BorderStroke(1.dp,s.edge)){
                        Column(Modifier.padding(horizontal=3.dp,vertical=15.dp),horizontalAlignment=Alignment.CenterHorizontally,verticalArrangement=Arrangement.spacedBy(7.dp)){
                            Box(Modifier.size(57.dp),contentAlignment=Alignment.Center){
                                CircularProgressIndicator(progress={c.ratio},modifier=Modifier.fillMaxSize(),color=s.accent,trackColor=s.tint,strokeWidth=4.dp)
                                SubjectMark(c.icon,Modifier.size(42.dp))
                            }
                            Text(c.title,fontWeight=FontWeight.Bold,fontSize=14.sp,maxLines=1,overflow=TextOverflow.Ellipsis)
                            Text("${c.done} / ${c.count}",color=s.muted,fontSize=12.sp)
                        }
                    }
                }
            }
        }else if(s.ink){
            item{ Surface(shape=s.card,border=BorderStroke(1.dp,s.edge)){
                Column{courses.forEach{c->
                    if(c.icon>0)HorizontalDivider(Modifier.padding(horizontal=16.dp),color=s.edge)
                    Row(Modifier.fillMaxWidth().clickable{go(c)}.padding(16.dp,17.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(12.dp)){
                        Text("0${c.icon+1}",fontFamily=FontFamily.Serif,color=s.accent,fontStyle=FontStyle.Italic,fontSize=19.sp)
                        Text(c.title,Modifier.weight(1f),fontWeight=FontWeight.Bold,fontSize=17.sp,fontFamily=s.heading)
                        Text("${c.done} / ${c.count} 题",color=s.muted,fontSize=13.sp)
                        Chevron()
                    }
                }}
            }}
        }else{
            items(courses,key={it.id}){c->
                Surface(onClick={go(c)},shape=s.card,border=BorderStroke(1.dp,s.edge)){
                    Row(Modifier.fillMaxWidth().padding(horizontal=16.dp,vertical=15.dp),verticalAlignment=Alignment.CenterVertically,horizontalArrangement=Arrangement.spacedBy(13.dp)){
                        SubjectMark(c.icon,Modifier.size(44.dp))
                        Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(10.dp)){
                            Row(verticalAlignment=Alignment.CenterVertically){
                                Text(c.title,fontWeight=FontWeight.Bold,fontSize=16.sp,modifier=Modifier.weight(1f))
                                Text("${c.done} / ${c.count}",color=s.muted,fontSize=13.sp)
                            }
                            Track(c.ratio)
                        }
                        Chevron()
                    }
                }
            }
        }
        if(!s.orbit)item{Review(vm)}
        item{Entry("知识手册","三科知识点 · 130 节",icon=Icons.Outlined.Search){vm.show("手册")}}
    }
}
@Composable fun Track(fraction:Float){
    Box(Modifier.fillMaxWidth().height(5.dp).background(ui.edge,CircleShape)){
        if(fraction>0f)Box(Modifier.fillMaxWidth(fraction.coerceAtMost(1f)).height(5.dp).background(ui.accent,CircleShape))
    }
}
@Composable fun Review(vm:Workbench){
    Column(verticalArrangement=Arrangement.spacedBy(9.dp)){
        Heading("快速复习")
        Row(Modifier.fillMaxWidth(),horizontalArrangement=Arrangement.spacedBy(10.dp)){
            listOf(Triple("错题本",vm.state.arr("wrong").length(),Icons.Outlined.Refresh),
                Triple("收藏夹",vm.state.arr("fav").length(),Icons.Outlined.FavoriteBorder),
                Triple("笔记",vm.state.getJSONObject("notes").length(),Icons.Outlined.Edit)).forEach{(name,count,icon)->
                Surface(onClick={vm.show(name)},shape=ui.card,modifier=Modifier.weight(1f),color=ui.paper,border=BorderStroke(1.dp,ui.edge)){
                    Column(Modifier.padding(13.dp,12.dp),verticalArrangement=Arrangement.spacedBy(7.dp)){
                        Row(verticalAlignment=Alignment.CenterVertically){
                            Icon(icon,null,Modifier.size(20.dp),tint=ui.accent)
                            Text(count.toString(),Modifier.weight(1f),textAlign=TextAlign.End,fontWeight=FontWeight.Bold,fontSize=18.sp)
                        }
                        Text(name,fontSize=13.sp,color=ui.muted)
                    }
                }
            }
        }
    }
}
