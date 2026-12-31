import com.vincent.mathworkbench.OfflinePage;
import com.google.gson.*;
import java.io.*;
import java.nio.file.*;
import java.net.URI;
import java.util.*;
import java.util.zip.*;
import static java.nio.charset.StandardCharsets.UTF_8;

// Run with tools/check-offline.ps1. This exercises compiled Kotlin on the host, not Android.
class CheckOffline {
    static ZipFile zip;
    static int total;
    static final Set<String> visited = new HashSet<>();
    static String get(String asset) throws Exception {
        try(var stream = zip.getInputStream(zip.getEntry("assets/"+asset))) {
            return new String(stream.readAllBytes(),UTF_8);
        }
    }
    static void require(boolean good,String msg){if(!good)throw new AssertionError(msg);}
    static void verify(String content)throws Exception{
        require(!content.isBlank(),"empty content");
        var page = new OfflinePage(content);
        var url = page.getUrl();
        var base=URI.create(url);
        require(visited.add(url) && url.startsWith("https://appassets.androidplatform.net/assets/lesson-"),url);
        require(base.resolve("math/katex.min.css").getPath().equals("/assets/math/katex.min.css"),"css");
        require(page.open("data:text/html;charset=utf-8;base64,")==null && page.open(url+"x")==null,"unexpected path");
        for(int n=0;n<2;n++){
            try(var response=page.open(url)){
                require(response!=null && content.equals(new String(response.readAllBytes(),UTF_8)),url);
            }
        }
        total++;
    }
    public static void main(String[] args)throws Exception{
        try(ZipFile file=new ZipFile(args[0])){
            zip=file;
            var data=JsonParser.parseString(get("bank.json")).getAsJsonObject();
            var bank=data.getAsJsonArray("bank");
            require(bank.size()==711,"bank");
            int tips=0;
            for(int i=0;i<bank.size();i++){
                var item=JsonParser.parseString(get("items/"+i+".json")).getAsJsonObject();
                var simple=item.getAsJsonObject("simple");
                var stem=item.get("stem").getAsString();
                String plain=simple.get("stem").getAsString();
                require(!plain.isBlank() && !simple.get("solution").getAsString().isBlank(),"text "+i);
                for(int j=0;j<bank.get(i).getAsJsonObject().get("count").getAsInt();j++)
                    require(plain.contains("\n\n"+(char)('A'+j)+".  "),"choice "+i);
                require(simple.getAsJsonArray("tips").size()==item.getAsJsonArray("tips").size(),"tips");
                verify(stem);
                String hinted=stem;
                for(var hint:item.getAsJsonArray("tips")){
                    hinted+="<p class='insight'>提示 · "+hint.getAsString()+"</p>";
                    verify(hinted); tips++;
                }
                verify(stem+item.get("solution").getAsString());
            }
            int chapters=data.getAsJsonArray("chapters").size();
            for(int i=0;i<chapters;i++)verify(get("reading/"+i+".txt"));
            for(var img:data.getAsJsonArray("pages")){
                require(zip.getEntry("assets/"+img.getAsString())!=null,"missing image");
                verify("<img src=\""+img.getAsString()+"\">");
            }
            System.out.printf("PASS: %d questions + %d hint states + %d solutions + %d readings + %d book pages = %d documents. Native fallback checked for every question.%n",bank.size(),tips,bank.size(),chapters,data.getAsJsonArray("pages").size(),total);
        }
    }
}
