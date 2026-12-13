// Run from repo root with swift docs/play-store/screens/rewind/render.swift
import AppKit
import CoreText
import ImageIO
let base="docs/play-store/screens/", out=base+"rewind/", raw=base+"raw-1.5/"
typealias D=CGFloat
func url(_ p:String)->URL {URL(fileURLWithPath:p)}
func load(_ p:String)->CGImage {CGImageSourceCreateImageAtIndex(CGImageSourceCreateWithURL(url(p) as CFURL,nil)!,0,nil)!}
func color(_ h:Int,_ a:D=1)->CGColor {CGColor(srgbRed:D(h>>16)/255,green:D((h>>8)&255)/255,blue:D(h&255)/255,alpha:a)}
func canvas(_ w:Int,_ h:Int)->CGContext {
 let c=CGContext(data:nil,width:w,height:h,bitsPerComponent:8,bytesPerRow:w*4,space:CGColorSpace(name:CGColorSpace.sRGB)!,bitmapInfo:CGImageAlphaInfo.noneSkipLast.rawValue)!
 c.translateBy(x:0,y:D(h));c.scaleBy(x:1,y:-1); c.interpolationQuality = .high;return c
}
let c=canvas(8640,1920)
func save(_ im:CGImage,_ name:String){
 let d=CGImageDestinationCreateWithURL(url(out+name+".png") as CFURL,"public.png" as CFString,1,nil)!
 CGImageDestinationAddImage(d,im,nil);precondition(CGImageDestinationFinalize(d))
}
let fonts=["cormorant-garamond/700Bold/CormorantGaramond_700Bold","cormorant-garamond/700Bold_Italic/CormorantGaramond_700Bold_Italic","caveat/700Bold/Caveat_700Bold"].map {CGFont(CGDataProvider(url:url("node_modules/@expo-google-fonts/"+$0+".ttf") as CFURL)!)!}
func label(_ str:String,_ style:Int,_ size:D,_ x:D,_ y:D,_ maxW:D,_ ink:Int){
 let f=CTFontCreateWithGraphicsFont(fonts[style],size,nil,nil)
 let line=CTLineCreateWithAttributedString(NSAttributedString(string:str,attributes:[.font:f,.foregroundColor:color(ink)]))
 let b=CTLineGetBoundsWithOptions(line,.useGlyphPathBounds)
 let k=min(1,maxW/b.width)
 c.saveGState();c.translateBy(x:x,y:y);c.scaleBy(x:k,y:-k);c.textMatrix = .identity
 c.textPosition=CGPoint(x:-b.minX,y: -b.maxY);CTLineDraw(line,c);c.restoreGState()
}
func local(_ x:D,_ y:D,_ deg:D,_ body:()->Void){c.saveGState();c.translateBy(x:x,y:y);c.rotate(by:deg * .pi/180);body();c.restoreGState()}
func rect(_ x:D,_ y:D,_ w:D,_ h:D,_ r:D,_ ink:Int,_ a:D=1){
 c.setFillColor(color(ink,a));c.addPath(CGPath(roundedRect:CGRect(x:x,y:y,width:w,height:h),cornerWidth:r,cornerHeight:r,transform:nil));c.fillPath()
}
func shadow(_ v:D){c.setShadow(offset:CGSize(width:v*0.3,height: -v),blur:v*1.6,color:color(0x130c08,0.53))}
func draw(_ img:CGImage,_ x:D,_ y:D,_ w:D){
 let h=w*D(img.height)/D(img.width)
 local(x,y+h,0){c.scaleBy(x:1,y:-1);c.draw(img,in:CGRect(x:0,y:0,width:w,height:h))}
}
let cream=0xfff1d1, navy=0x192b47, red=0xbc3927, gold=0xffc563, green=0x173f37
let bg=[red,0xffedcc,navy,green,0xffedcc,navy,green,red]
let titles=[("A letter from","last year"),("Save a","moment"),("Replay your","voice"),("A diary","every year"),("Flip through","memories"),("Your year","in gold"),("Monthly","keepsakes"),("Make it","yours")]
let screens=[1,2,3,4,5,7,6,8]
for i in 0..<8 {
 let x=D(i*1080)
 rect(x,0,1080,1920,0,bg[i])
 local(x,0,0){
 c.clip(to:CGRect(x:0,y:0,width:1080,height:1920))
 let grad=CGGradient(colorsSpace:nil,colors:[color(0xffc678,0.14),color(0xffc678,0),color(0x1e0809,0.16)] as CFArray,locations:[0,0.53,1])!
 c.drawLinearGradient(grad,start:CGPoint(x:0,y:0),end:CGPoint(x:1080,y:1920),options:[])
 for j in stride(from:20,to:1920,by:32){for k in stride(from:12,to:1080,by:32){rect(D(k),D(j),3,3,1.5,i==1 || i==4 ? navy : cream,0.14)}}
 }
}
// A single continuous band, like the printed stripes on a cassette sleeve.
for (j,ink) in [0x8b2820,0xe75934,0xffa23e,0xffd580,0xfff1d1].enumerated(){
 c.beginPath()
 for ix in stride(from:0,through:8640,by:4){
 let x=D(ix),y=1050+390*cos(x * .pi/1080+0.45)+D(j)*53
 if ix==0 {c.move(to:CGPoint(x:x,y:y))} else {c.addLine(to:CGPoint(x:x,y:y))}
 }
 c.setStrokeColor(color(ink));c.setLineWidth(55);c.strokePath()
}
// Composite the original captures to follow YearsCupboard's current-year grouping.
// All coordinates are in the 1272 x 2800 source screenshots.
func yearsPanel(_ header:CGImage){
 let books=load(base+"raw/4.png")
 let clock=load(raw+"6.png")
 func piece(_ source:CGImage,_ x:D,_ y:D,_ w:D,_ h:D,_ tx:D,_ ty:D,_ width:D?=nil){
  draw(source.cropping(to:CGRect(x:x,y:y,width:w,height:h))!,tx,ty,width ?? w)
 }
 // The five captured page counts total 70.
 piece(header,36,375,35,54,112,375)
 local(0,0,0){
 c.setBlendMode(.lighten)
 piece(header,520,381,30,31,112,381)
 }
 // Shorter top compartment with the current green diary and its mantel clock.
 piece(books,85,695,1127,647,85,695)
 piece(books,811,740,350,602,134,740)
 piece(books,811,740,320,602,484,740)
 piece(books,395,1621,196,576,175,766)
 local(0,0,0){
 c.translateBy(x:869,y:1097);c.scaleBy(x:0.79,y:0.79)
 c.beginPath()
 c.move(to:CGPoint(x:63,y:269));c.addLine(to:CGPoint(x:63,y:152))
 c.addArc(center:CGPoint(x:187.5,y:152),radius:124.5,startAngle: .pi,endAngle:2 * .pi,clockwise:false)
 c.addLine(to:CGPoint(x:312,y:269))
 c.addRect(CGRect(x:41,y:269,width:293,height:22))
 for x in [66,279]{c.addEllipse(in:CGRect(x:x,y:277,width:29,height:28))}
 c.clip();piece(clock,160,2200,360,316,0,0)
 }
 // Earlier volumes run left to right, with a three-point space between spines.
 piece(books,80,1420,1130,52,80,1342)
 piece(books,80,696,1130,724,80,1394)
 piece(books,171,1556,220,641,806,1477)
 piece(books,80,2197,1130,52,80,2118)
 for x in [140,1040] as [D] {
 local(x,2167,0){
 c.addPath(CGPath(roundedRect:CGRect(x:0,y:-30,width:91,height:73),cornerWidth:34,cornerHeight:34,transform:nil))
 c.clip();piece(books,x,2246,91,45,0,0)
 }
 }
}
func phone(_ i:Int,_ x:D,_ y:D,_ angle:D,_ w:D){
 let img=load(raw+String(screens[i])+".png")
 let crop=img.cropping(to:CGRect(x:0,y:155,width:1272,height:2645))!
 local(x,y,angle){
 local(0,0,0){shadow(38);rect(-w/2-27,-27,w+54,1960,101,0x161410)}
 for (j,col) in [0x998575,0xe6d6ba,0x706353,0x121110].enumerated(){
 let d=D([26,24,21,17][j]);rect(-w/2-d,-d,w+2*d,1940,74+d,col)
 }
 c.addPath(CGPath(roundedRect:CGRect(x:-w/2,y:0,width:w,height:1900),cornerWidth:74,cornerHeight:74,transform:nil));c.clip()
 draw(crop,-w/2,0,w)
 if i == 3 {
  c.translateBy(x:-w/2,y:0)
  c.scaleBy(x:w/1272,y:w/1272)
  c.translateBy(x:0,y:-155)
  yearsPanel(img)
 }
 }
}
for i in 0..<8 {
 local(D(1080*i),0,0){
 let light=i==1 || i==4
 label(titles[i].0,0,128,79,80,915,light ? navy : cream)
 label(titles[i].1,1,240,66,211,938,light ? red : (bg[i]==red ? cream : gold))
 let pos:[(D,D,D,D)]=[(470,565,-5,862),(601,549,5,810),(474,538,-5,806),(557,550,1,866),(494,542,-4,884),(597,575,5,820),(470,546,-5,822),(573,553,4,805)]
 if i == 3 { c.clip(to:CGRect(x:0,y:0,width:1080,height:1920)) }
 let p=pos[i];phone(i,p.0,p.1,p.2,p.3)
 }
}
func tape(_ name:String,_ x:D,_ y:D,_ w:D,_ angle:D){
 let img=load("assets/icons/"+name+"Default-foreground.png")
 local(x,y,angle){shadow(23);draw(img,-w*0.91,-w*0.91,w*1.82)}
}
func photo(_ x:D,_ y:D,_ angle:D,_ w:D,_ caption:String){
 local(x,y,angle){
 local(0,0,0){shadow(18);rect(0,0,w,w*1.2,4,0xfff6df)}
 let pic=load(raw+"2.png").cropping(to:CGRect(x:240,y:650,width:786,height:786))!
 draw(pic,20,20,w-40)
 label(caption,2,57,27,w+2,w-54,navy)
 rect(w*0.27,-24,w*0.46,59,1,0xf6d898,0.82)
 }
}
local(842,1515,9){shadow(20);draw(load(raw+"portrait-frame.png"),0,0,268)}
photo(1116,1440,-11,395,"Dec 6, 2025")
tape("Ivory",2300,1708,510,12)
local(4292,1490,-8){
 local(0,0,0){shadow(18);rect(0,0,484,316,3,0xfff4dc)}
 for y in stride(from:87,through:300,by:59){rect(0,D(y),484,2,0,navy,0.18)}
 rect(51,0,2,316,0,red,0.36)
 label("Moved into the",2,55,67,44,390,navy)
 label("new place. Boxes",2,55,67,103,390,navy)
 label("everywhere.",2,55,67,165,390,navy)
 label("Dec 6, 2024",2,39,270,223,188,red)
 rect(145,-28,192,59,1,0xf6d898,0.84)
}
local(5370,1560,-9){
 local(0,0,0){shadow(17);rect(0,0,385,350,23,cream)}
 rect(0,0,385,95,19,red);rect(0,62,385,36,0,red)
 label("DECEMBER",0,54,47,34,300,cream);label("6",1,260,125,136,147,navy)
 for x in [58,298]{rect(D(x),-26,25,54,12,0xc5944c)}
}
local(7280,1470,9){
 shadow(18)
 let frame=load(raw+"6.png").cropping(to:CGRect(x:396,y:838,width:470,height:608))!
 draw(frame,0,0,321)
}
tape("Blue",7827,1760,475,-13)
tape("Retro",8440,1690,464,10)
let image=c.makeImage()!
for i in 0..<8 {save(image.cropping(to:CGRect(x:i*1080,y:0,width:1080,height:1920))!,"phone/0"+String(i+1)+"-LookBack")}
let preview=canvas(2160,480);preview.scaleBy(x:1,y:-1);preview.draw(image,in:CGRect(x:0,y:-480,width:2160,height:480));save(preview.makeImage()!,"LookBack-Panorama")
