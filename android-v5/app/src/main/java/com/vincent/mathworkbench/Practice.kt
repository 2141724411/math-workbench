package com.vincent.mathworkbench

import android.webkit.*
import androidx.core.graphics.toColorInt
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

private class LessonView(context:android.content.Context):WebView(context) {
    @Volatile var localPage: OfflinePage? = null
}

@Composable fun MathPane(html:String,modifier:Modifier,zoom:Int=100,onUnavailable:(()->Unit)?=null){
    val palette=ui.p
    val fg=palette.fg
    val blue=palette.accent
    val tint=palette.tint
    val bg=palette.paper
    val edge=palette.edge
    val radius=when(ui.design){Design.Ink->"5px";Design.Sky->"12px";Design.Orbit->"18px"}
    val face=if(ui.ink)"serif" else "sans-serif"
    val font=(zoom*androidx.compose.ui.platform.LocalDensity.current.fontScale).toInt()
    val page=remember(html,palette){OfflinePage("""<!doctype html><html lang="zh"><head>
        <meta charset="UTF-8"><meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=5">
        <meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'self' 'unsafe-inline'; img-src 'self';font-src 'self'">
        <link rel="stylesheet" href="math/katex.min.css"><style>
        body{background:$bg;color:$fg;margin:14px 16px 32px;font:17px/1.8 $face;overflow-wrap:anywhere}
        p{margin:7px 0 14px}.katex{font-size:1.12em}.scroll,.katex-display{max-width:100%;overflow-x:auto;overflow-y:hidden;padding:6px 0}
        .katex-display>.katex{text-align:left}h3,.h,summary{color:$blue;font-size:1.04em;font-weight:bold}
        summary{padding:8px 0}.opt,.insight,.fml,.warn,details{background:$tint;border-radius:$radius;padding:10px 12px;margin:9px 0}
        .opt{padding:8px 12px;border:1px solid $edge}.insight,.warn{border-left:3px solid $blue}
        .opt p{margin:2px 0}a{color:$blue}img{border-radius:$radius}
        img{width:100%;height:auto}b{color:$blue}li{padding-bottom:10px}ol,ul{padding-left:1.5em}
        .tree{margin:10px 0;border-left:2px solid $blue;padding-left:10px}.tree p{opacity:.85}
        td{padding:8px;border:1px solid $edge}table{border-collapse:collapse}
        </style></head><body>$html</body></html>""")}
    var failedUrl by remember{mutableStateOf<String?>(null)}
    val unavailable by rememberUpdatedState(onUnavailable)
    if(failedUrl==page.url){
        Box(modifier,contentAlignment=Alignment.Center){
            Button(shape=ui.button,onClick={failedUrl=null}){Text("本地内容未能显示，点击重试")}
        }
        return
    }
    AndroidView(modifier=modifier, factory={ctx->
        val loader=WebViewAssetLoader.Builder().addPathHandler("/assets/",WebViewAssetLoader.AssetsPathHandler(ctx)).build()
        LessonView(ctx).apply{
            settings.apply{
                javaScriptEnabled=false;allowFileAccess=false;allowContentAccess=false
                builtInZoomControls=true;displayZoomControls=false;setSupportZoom(true)
            }
            webViewClient=object:WebViewClient(){
                // WebView calls the interceptor on a background thread. Never read
                // Compose state or View properties here.
                override fun shouldInterceptRequest(view:WebView,req:WebResourceRequest):WebResourceResponse {
                    val uri=req.url
                    val body=localPage?.open(uri.toString())
                    if(body!=null) return WebResourceResponse(
                        "text/html","UTF-8",200,"OK",mapOf("Cache-Control" to "no-store"),body
                    )
                    val asset=loader.shouldInterceptRequest(uri)
                    if(asset?.data!=null) return asset
                    return WebResourceResponse("text/plain","UTF-8",404,"Not Found",
                        emptyMap(), "Not Found".byteInputStream())
                }
                override fun onReceivedError(view:WebView,request:WebResourceRequest,error:WebResourceError){
                    if(request.isForMainFrame && request.url.toString()==localPage?.url){
                        failedUrl=request.url.toString()
                        unavailable?.invoke()
                    }
                }
                override fun onReceivedHttpError(view:WebView,request:WebResourceRequest,error:WebResourceResponse){
                    if(request.isForMainFrame && request.url.toString()==localPage?.url){
                        failedUrl=request.url.toString()
                        unavailable?.invoke()
                    }
                }
                override fun shouldOverrideUrlLoading(view:WebView,request:WebResourceRequest):Boolean {
                    val u=request.url
                    if(request.isForMainFrame && u.toString()==localPage?.url) return false
                    if(request.hasGesture() && u.scheme=="https" && u.host=="search.bilibili.com")
                        runCatching{ctx.startActivity(android.content.Intent(android.content.Intent.ACTION_VIEW,u))}
                    return true
                }
            }
        }
    },onRelease={it.localPage=null;it.destroy()},update={
        it.settings.textZoom=font
        if(it.localPage!==page){
            it.localPage=page
            it.setBackgroundColor(bg.toColorInt())
            it.loadUrl(page.url)
        }
    })
}
@Composable fun Practice(vm:Workbench){
    var simple by rememberSaveable{mutableStateOf(false)}
    val q=vm.bank[vm.order[vm.cursor]]
    val fav=q.id in vm.state.arr("fav").strings()
    val note=vm.state.getJSONObject("notes").s(q.id)
    key(q.id){
        val content=remember{JSONObject(vm.read("items/${q.index}.json"))}
        val tips=content.arr("tips").strings()
        var level by rememberSaveable{mutableIntStateOf(0)}
        var written by rememberSaveable{mutableStateOf("")}
        var guess by rememberSaveable{mutableIntStateOf(-1)}
        var judged by rememberSaveable{mutableStateOf<Boolean?>(null)}
        var reveal by rememberSaveable{mutableStateOf(false)}
        var edit by rememberSaveable{mutableStateOf(false)}
        var memo by rememberSaveable{mutableStateOf(note)}
        val canAct=!vm.busy
        fun args()=JSONObject().put("id",q.id)
        fun submit(p:JSONObject){
            vm.change("submitAnswer",p.put("mode",if(vm.review)"wrong" else "bank")){r->judged=r.getBoolean("ok");reveal=true}
        }
        Top(vm,"${types[q.type]}   ${vm.cursor+1} / ${vm.order.size}"){
            TextButton(onClick={simple=!simple}){Text(if(simple)"排版" else "简版")}
            IconButton(onClick={memo=note;edit=true}){Icon(Icons.Default.Edit,"笔记")}
            IconButton(onClick={vm.change("toggleFav",args())},enabled=canAct){
                Icon(if(fav)Icons.Default.Favorite else Icons.Default.FavoriteBorder,if(fav)"取消收藏" else "收藏",tint=if(fav)androidx.compose.ui.graphics.Color(0xffe84c88) else MaterialTheme.colorScheme.primary)
            }
        }
        Column(Modifier.fillMaxSize().padding(horizontal=ui.pad),verticalArrangement=Arrangement.spacedBy(8.dp)){
            Track((vm.cursor+1f)/vm.order.size)
            Row(Modifier.fillMaxWidth().heightIn(min=40.dp),verticalAlignment=Alignment.CenterVertically){
                Text("#${q.id}",color=ui.accent,fontWeight=FontWeight.Bold,fontSize=13.sp,modifier=Modifier.background(ui.tint,ui.small).padding(9.dp,4.dp))
                Text(q.kp.ifBlank{q.topic},fontSize=14.sp,color=ui.muted,modifier=Modifier.weight(1f).padding(horizontal=9.dp),maxLines=1,overflow=TextOverflow.Ellipsis)
                if(!reveal&&level<tips.size)TextButton(onClick={level++},contentPadding=PaddingValues(horizontal=5.dp)){
                    Text("提示 ${level+1}/${tips.size}",fontWeight=FontWeight.SemiBold)
                }
            }
            val msg=when(judged){true->"回答正确";false->"已加入错题本";null->""}
            val detail=if(reveal)content.s("solution") else tips.take(level).joinToString(""){"<p class='insight'>提示 · $it</p>"}
            Surface(shape=shape,border=BorderStroke(1.dp,ui.edge),modifier=Modifier.fillMaxWidth().weight(1f)){
                if(simple){
                    val text=content.getJSONObject("simple")
                    val extra=if(reveal)"\n\n"+text.s("solution") else
                        text.arr("tips").strings().take(level).joinToString(""){"\n\n提示 · $it"}
                    Text(text.s("stem")+extra,
                        Modifier.fillMaxSize().verticalScroll(rememberScrollState()).padding(18.dp),
                        fontSize=17.sp,lineHeight=29.sp)
                }else{
                    MathPane(content.s("stem")+detail,Modifier.fillMaxSize(),onUnavailable={simple=true})
                }
            }
            if(judged!=null){
                val response=if(guess>=0)"你选了 ${'A'+guess}" else if(written.isNotBlank())"你的答案 $written" else "自评"
                val status=if(judged==true)ui.good else ui.bad
                Text("$msg  ·  $response",modifier=Modifier.fillMaxWidth().background(status.copy(alpha=.10f),ui.button).padding(14.dp,12.dp),
                    fontWeight=FontWeight.Bold,color=status,maxLines=2,overflow=TextOverflow.Ellipsis)
            }else if(q.type=="choice"){
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                    repeat(q.count){i->OutlinedButton(shape=ui.button,border=BorderStroke(1.dp,ui.accent.copy(.35f)),
                        colors=ButtonDefaults.outlinedButtonColors(containerColor=ui.tint,contentColor=ui.accent),onClick={guess=i;submit(args().put("choice",i))},enabled=canAct,modifier=Modifier.weight(1f).heightIn(min=52.dp),contentPadding=PaddingValues(0.dp)){Text(('A'+i).toString(),fontWeight=FontWeight.Bold,fontSize=19.sp)}}
                }
            }else if(!reveal){
                if(q.type=="fill")OutlinedTextField(written,{written=it},shape=ui.button,label={Text("填写答案")},singleLine=true,modifier=Modifier.fillMaxWidth())
                Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                    OutlinedButton(shape=ui.button,onClick={reveal=true},modifier=Modifier.weight(1f)){Text("看解析并自评")}
                    if(q.type=="fill")Button(shape=ui.button,onClick={submit(args().put("text",written.trim()))},enabled=canAct&&written.isNotBlank(),modifier=Modifier.weight(1f)){Text("提交答案")}
                }
            }else Row(horizontalArrangement=Arrangement.spacedBy(8.dp)){
                OutlinedButton(shape=ui.button,onClick={submit(args().put("ok",false))},enabled=canAct,modifier=Modifier.weight(1f)){Text("还需练习")}
                Button(shape=ui.button,onClick={submit(args().put("ok",true))},enabled=canAct,modifier=Modifier.weight(1f)){Text("我答对了")}
            }
            Row(Modifier.fillMaxWidth().padding(bottom=6.dp),verticalAlignment=Alignment.CenterVertically){
                TextButton(onClick={vm.move(vm.cursor-1)},enabled=vm.cursor>0&&canAct){Text("上一题")}
                Spacer(Modifier.weight(1f))
                if(note.isNotBlank())TextButton(onClick={memo=note;edit=true}){Text("查看笔记")}
                val end=vm.cursor==vm.order.lastIndex
                Button(shape=ui.button,onClick={if(end)vm.back() else vm.move(vm.cursor+1)},enabled=canAct){Text(if(end)"结束练习" else "下一题")}
            }
        }
        if(edit)AlertDialog(onDismissRequest={edit=false},title={Text("第 ${q.id} 题笔记")},
            text={OutlinedTextField(memo,{memo=it},minLines=4,maxLines=8,placeholder={Text("记下思路和容易出错的地方")})},
            confirmButton={TextButton(onClick={vm.change("setNote",args().put("text",memo)){edit=false}},enabled=canAct){Text("保存")}},
            dismissButton={TextButton(onClick={edit=false}){Text("取消")}})
    }
}


