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
import android.content.SharedPreferences
import androidx.core.content.edit
import androidx.core.graphics.toColorInt
import androidx.core.view.WindowCompat
import androidx.activity.compose.LocalActivity

enum class Design(val label:String, val caption:String, val radius:Int) {
    Sky("晴空","曲面与坐标网格 · 分科进度条",22),
    Ink("青砚","纸张与远山 · 紧凑目录",10),
    Orbit("星轨","行星与轨迹 · 进度圆环",26)
}
enum class Mode(val label:String) { Auto("跟随系统"), Day("浅色"), Night("深色") }

class Preferences(private val prefs:SharedPreferences){
    var design by mutableStateOf(Design.entries.find{it.name==prefs.getString("ui.design",null)}?:Design.Sky)
        private set
    var mode by mutableStateOf(Mode.entries.find{it.name==prefs.getString("ui.mode",null)}?:Mode.Auto)
        private set
    fun set(d:Design=design,m:Mode=mode){
        prefs.edit { putString("ui.design",d.name);putString("ui.mode",m.name) }
        design=d;mode=m
    }
}

data class Paints(val canvas:String,val paper:String,val fg:String,val muted:String,val accent:String,
                  val tint:String,val onAccent:String,val edge:String,val heroStart:String,val heroEnd:String)
fun String.color()=Color(toColorInt())
fun Design.paints(dark:Boolean):Paints=when(this){
    Design.Sky -> if(dark)
        Paints("#0D1524","#142237","#E7F1FF","#A0B6CC","#88C6FF","#1D3654","#08284B","#283D58","#123D90","#0664A0")
    else
        Paints("#F3F7FC","#FFFFFF","#162A46","#596C84","#145ADA","#E9F2FF","#FFFFFF","#DDE7F5","#1247C9","#0879DC")
    Design.Ink -> if(dark)
        Paints("#121E1B","#1B2A26","#F3EFDB","#B2C4BA","#9CD3BA","#273C34","#102C21","#344A42","#193A33","#28594D")
    else
        Paints("#F6F3E9","#FFFEF8","#233832","#606E62","#166551","#E6EEE3","#FFFFFF","#E1DFCE","#15483F","#37786A")
    Design.Orbit -> if(dark)
        Paints("#111022","#1E1D36","#F4F1FF","#BBB6D9","#C3B3FF","#332D54","#281E47","#383555","#322263","#5D38A2")
    else
        Paints("#F5F3FC","#FFFFFF","#2A224A","#6A6184","#6442C7","#EEE9FF","#FFFFFF","#E8E2F6","#362168","#7452D4")
}

@Immutable data class Style(val design:Design,val dark:Boolean) {
    val p=design.paints(dark)
    val ink=design==Design.Ink
    val orbit=design==Design.Orbit
    val heading=if(ink) FontFamily.Serif else FontFamily.SansSerif
    val pad=if(ink)18.dp else 16.dp
    val card=RoundedCornerShape(0.dp)
    val small=RoundedCornerShape(0.dp)
    val button=RoundedCornerShape(0.dp)
    val edge=p.edge.color()
    val accent=p.accent.color()
    val tint=p.tint.color()
    val paper=p.paper.color()
    val muted=p.muted.color()
    val fg=p.fg.color()
    val good=if(dark)Color(0xFF77DDB8) else Color(0xFF087556)
    val bad=if(dark)Color(0xFFFFAA9B) else Color(0xFFAF3D31)
    val decoration=if(ink) Color(0xFFD46845) else if(orbit) Color(0xFFF790AD) else Color(0xFF00B1B3)
}
val LocalStyle=staticCompositionLocalOf{Style(Design.Sky,false)}
val ui:Style @Composable get()=LocalStyle.current
val shape @Composable get()=ui.card

@Composable fun WorkTheme(pref:Preferences,content:@Composable ()->Unit){
    val dark=when(pref.mode){Mode.Auto->isSystemInDarkTheme();Mode.Day->false;Mode.Night->true}
    val s=remember(pref.design,dark){Style(pref.design,dark)}
    val window=LocalActivity.current?.window
    val view=LocalView.current
    SideEffect{window?.let{
        val sys=WindowCompat.getInsetsController(it,view)
        sys.isAppearanceLightStatusBars=!dark
        sys.isAppearanceLightNavigationBars=!dark
    }}
    val palette=remember(s){
        (if(dark)darkColorScheme() else lightColorScheme()).copy(
            background=s.p.canvas.color(),onBackground=s.fg,surface=s.paper,onSurface=s.fg,
            surfaceVariant=s.tint,onSurfaceVariant=s.muted,primary=s.accent,onPrimary=s.p.onAccent.color(),
            primaryContainer=s.tint,onPrimaryContainer=s.accent,secondary=s.accent,onSecondary=s.p.onAccent.color(),
            secondaryContainer=s.tint,onSecondaryContainer=s.accent,outline=s.muted,outlineVariant=s.edge,
            error=s.bad,surfaceTint=s.accent,surfaceContainer=s.paper,surfaceContainerLow=s.paper,
            surfaceContainerHigh=s.paper,surfaceContainerHighest=s.tint,surfaceContainerLowest=s.paper
        )
    }
    CompositionLocalProvider(LocalStyle provides s){
        MaterialTheme(colorScheme=palette,shapes=Shapes(small=s.small,medium=s.small,large=s.card,extraLarge=s.card),content=content)
    }
}

@Composable fun Settings(vm:Workbench){
    val pref=vm.appearance
    Top(vm,"界面设置")
    LazyColumn(modifier=Modifier.fillMaxSize(),contentPadding=PaddingValues(18.dp,4.dp,18.dp,24.dp),
        verticalArrangement=Arrangement.spacedBy(12.dp)){
        item { Heading("明暗模式")
            Surface(shape=ui.small,color=ui.paper){
                Row(Modifier.padding(4.dp).fillMaxWidth()){
                    Mode.entries.forEach{mode->
                        ToggleLabel(mode.label,pref.mode==mode,Modifier.weight(1f)){pref.set(m=mode)}
                    }
                }
            }
        }
        item{Heading("界面风格")}
        items(Design.entries.toList(),key={it.name}){design->
            val selected=design==pref.design
            val local=Style(design,ui.dark)
            Surface(onClick={pref.set(d=design)},modifier=Modifier.fillMaxWidth().semantics{this.selected=selected},
                shape=RoundedCornerShape(0.dp),color=ui.paper,
                border=BorderStroke(if(selected)2.dp else 1.dp,if(selected)local.accent else ui.edge)){
                Row(Modifier.padding(12.dp),verticalAlignment=Alignment.CenterVertically){
                    MiniHome(local)
                    Spacer(Modifier.width(16.dp))
                    Column(Modifier.weight(1f),verticalArrangement=Arrangement.spacedBy(7.dp)){
                        Row(verticalAlignment=Alignment.CenterVertically){
                            Text(design.label,fontWeight=FontWeight.Bold,fontFamily=local.heading,fontSize=19.sp,modifier=Modifier.weight(1f))
                            RadioButton(selected,onClick=null,colors=RadioButtonDefaults.colors(selectedColor=local.accent))
                        }
                        Text(design.caption,fontSize=13.sp,lineHeight=19.sp,color=ui.muted)
                        Row(horizontalArrangement=Arrangement.spacedBy(5.dp)){
                            listOf(local.p.heroStart.color(),local.p.heroStart.color(),local.decoration,local.tint).forEach{
                                Box(Modifier.size(15.dp).background(it,CircleShape).border(0.5.dp,ui.edge,CircleShape))
                            }
                        }
                    }
                }
            }
        }
        item{Box(Modifier.fillMaxWidth(),contentAlignment=Alignment.Center){TextButton(onClick={pref.set(Design.Sky,Mode.Auto)}){Text("恢复默认外观")}}}
    }
}
@Composable fun ToggleLabel(title:String,active:Boolean,modifier:Modifier=Modifier,pressed:()->Unit){
    Surface(onClick=pressed,shape=ui.small,color=if(active)ui.accent else Color.Transparent,
        contentColor=if(active)ui.p.onAccent.color() else ui.muted,modifier=modifier.semantics{selected=active}){
        Box(Modifier.heightIn(min=42.dp).padding(horizontal=3.dp),contentAlignment=Alignment.Center){
            Text(title,fontSize=14.sp,fontWeight=if(active)FontWeight.Bold else FontWeight.Medium, maxLines=1,overflow=TextOverflow.Ellipsis)
        }
    }
}
@Composable private fun MiniHome(s:Style){
    Column(Modifier.width(96.dp).clip(RoundedCornerShape(0.dp)).background(s.p.canvas.color()).padding(7.dp),
        verticalArrangement=Arrangement.spacedBy(5.dp)){
        Box(Modifier.fillMaxWidth(.48f).height(4.dp).background(s.fg,CircleShape))
        Box(Modifier.fillMaxWidth().height(44.dp).clip(RoundedCornerShape(0.dp))
            .background(Brush.linearGradient(listOf(s.p.heroStart.color(),s.p.heroStart.color())))){
            HeroArt(s,Modifier.align(Alignment.CenterEnd).fillMaxHeight().fillMaxWidth(.60f))
            Column(Modifier.padding(start=7.dp,top=9.dp),verticalArrangement=Arrangement.spacedBy(6.dp)){
                Box(Modifier.width(24.dp).height(4.dp).background(Color.White,CircleShape))
                Box(Modifier.width(16.dp).height(6.dp).background(Color.White.copy(.8f),s.button))
            }
        }
        if(s.orbit) Row(horizontalArrangement=Arrangement.spacedBy(3.dp)){
            repeat(3){Box(Modifier.weight(1f).height(32.dp).background(s.paper,RoundedCornerShape(0.dp)),contentAlignment=Alignment.Center){
                Box(Modifier.size(14.dp).border(2.dp,s.accent,CircleShape))
            }}
        } else repeat(3){Row(Modifier.fillMaxWidth().height(if(s.ink)8.dp else 11.dp)
            .background(if(s.ink)Color.Transparent else s.paper,CircleShape),verticalAlignment=Alignment.CenterVertically){
            Box(Modifier.size(7.dp).background(s.accent,CircleShape))
            Box(Modifier.padding(start=5.dp).width(40.dp).height(2.dp).background(s.muted.copy(.45f)))
        }}
    }
}


