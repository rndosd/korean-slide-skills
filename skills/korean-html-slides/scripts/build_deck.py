"""Build a Korean editable HTML deck; Python stdlib only."""
from pathlib import Path
import argparse,base64,html,json,os,re,sys,uuid,shutil,datetime
from html.parser import HTMLParser

SKILL=Path(__file__).resolve().parents[1]
ASSETS=SKILL/'assets'
# mimetypes misses .webp on some Windows Pythons, so map supported images explicitly.
IMAGE_TYPES={'.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.webp':'image/webp','.gif':'image/gif'}
TEXT_TAGS={'h1','h2','h3','h4','h5','h6','p','td','th'}
VOID_TAGS={'area','base','br','col','embed','hr','img','input','link','meta','source','track','wbr'}

def read(path):return path.read_text(encoding='utf-8-sig')
def long_path(path):
 # Windows refuses paths of 260+ characters unless they use the \\?\ form.
 text=str(path)
 if os.name=='nt' and len(text)>=240 and not text.startswith('\\\\?\\'):return Path('\\\\?\\'+text)
 return path
def backup_path(output):
 stamp=datetime.datetime.now().strftime('%y%m%d-%H%M%S');n=0
 while True:
  candidate=output.with_name(output.stem+'.bak-'+stamp+('-'+str(n) if n else '')+output.suffix)
  if not long_path(candidate).exists():return candidate
  n+=1
def attr(tag,name):
 m=re.search(r'\s'+re.escape(name)+r'\s*=\s*([\'"])(.*?)\1',tag,re.S|re.I)
 return html.unescape(m[2]) if m else None
def add_attr(tag,name,value):
 if attr(tag,name) is not None:return tag
 return re.sub(r'\s*/?>$',lambda m:' '+name+'="'+html.escape(value,quote=True)+'"'+m[0],tag)
def script(name,content):return '<script id="'+name+'">'+content.replace('</script','<\\/script')+'</script>'
def embed_image(input_path,url):
 if re.match(r'^[a-zA-Z][\w+.-]*:|^//',url):raise ValueError('Remote images are unsupported. Save an authorized local image and reference it.')
 local=(input_path.parent/html.unescape(url)).resolve()
 kind=IMAGE_TYPES.get(local.suffix.lower())
 if not kind:raise ValueError('Unsupported image: '+str(local))
 return 'data:'+kind+';base64,'+base64.b64encode(local.read_bytes()).decode()
class Unedited(HTMLParser):
 """Find text that stays uneditable because its element also holds inline tags."""
 def __init__(self):super().__init__();self.stack=[];self.found=[]
 def handle_starttag(self,tag,attrs):
  if tag not in VOID_TAGS:self.stack.append([tag,any(k=='data-edit-id' for k,v in attrs),False])
 def handle_endtag(self,tag):
  while self.stack:
   if self.stack.pop()[0]==tag:break
 def handle_data(self,data):
  top=self.stack[-1] if self.stack else None
  if top and top[0] in TEXT_TAGS and not top[1] and not top[2] and data.strip():top[2]=True;self.found.append('<'+top[0]+'> '+data.strip()[:30])

def build(input_path,output,title,document_id=None,overwrite=False,fonts='used'):
 if long_path(output).exists() and not overwrite:raise ValueError('Output exists. Use a new path or --overwrite to create a backup and replace it.')
 source=read(input_path)
 found=re.search(r'<deck-stage\b([^>]*)>(.*?)</deck-stage>',source,re.S|re.I)
 if not found:raise ValueError('Input requires <deck-stage> with static <section data-label="..."> slides.')
 sections=found[2]
 # <deck-stage theme="paper"> adds the slide templates, classroom (k-*) and general (l-*), then the theme:
 # its role colours, and for design themes (daisy, poster...) shape overrides that must come after the templates.
 theme=attr('<deck-stage'+found[1]+'>','theme')
 layout_files=['classroom','general']
 themes=sorted(p.stem for p in (ASSETS/'themes').glob('*.css') if p.stem not in layout_files)
 if theme is not None and theme not in themes:raise ValueError('Unknown theme "'+theme+'". Available: '+', '.join(themes))
 theme_css=''.join(read(ASSETS/'themes'/(name+'.css')) for name in layout_files)+read(ASSETS/'themes'/(theme+'.css')) if theme else ''
 if re.search(r'<script\b|\son\w+\s*=|javascript:',sections,re.I):raise ValueError('Slide markup must be static: scripts and inline event handlers are not accepted.')
 if not re.search(r'<section\b[^>]*\bdata-label=',sections,re.I):raise ValueError('No labelled slides.')
 class Ids(HTMLParser):
  def __init__(self):super().__init__();self.ids=set()
  def handle_starttag(self,tag,attrs):
   for k,v in attrs:
    if k=='id':
     if v in self.ids:raise ValueError('Duplicate id: '+v)
     self.ids.add(v)
 ids=Ids();ids.feed(sections);used=ids.ids
 def new_id(prefix):
  n=1
  while f'{prefix}-{n}' in used:n+=1
  value=f'{prefix}-{n}';used.add(value);return value
 def text_region(m):
  tagname,attrs,content=m.groups();tag='<'+tagname+attrs+'>'
  key=attr(tag,'id') or new_id('text');tag=add_attr(tag,'id',key);tag=add_attr(tag,'data-edit-id',key)
  return tag+content+'</'+tagname+'>'
 sections=re.sub(r'<(h[1-6]|p|span|td|th)(\s[^>]*|)>((?:[^<]|<br\s*/?>)*)</\1>',text_region,sections,flags=re.S|re.I)
 def image_region(m):
  tag=m[0];url=attr(tag,'src')
  if not url:raise ValueError('Image missing src')
  if url.startswith('data:image/'):
   if not re.match(r'data:image/(png|jpeg|webp|gif);base64,',url):raise ValueError('Use PNG/JPEG/WebP/GIF raster images.')
  else:
   url=embed_image(input_path,url)
   tag=re.sub(r'(\ssrc\s*=\s*)([\'"]).*?\2',lambda m:m[1]+'"'+url+'"',tag,count=1,flags=re.S|re.I)
  key=attr(tag,'id') or new_id('photo');tag=add_attr(tag,'id',key)
  if attr(tag,'class') is None:tag=add_attr(tag,'class','photo')
  elif 'photo' not in attr(tag,'class').split():tag=re.sub(r'(\sclass\s*=\s*)([\'"])(.*?)\2',lambda m:m[1]+'"'+m[3]+' photo"',tag,count=1,flags=re.S)
  return tag
 sections=re.sub(r'<img\b[^>]*>',image_region,sections,flags=re.I)
 unedited=Unedited();unedited.feed(sections)
 warnings=['Not editable (inline tags inside text; the editor keeps plain text only): '+text for text in unedited.found]
 styles=re.findall(r'<style\b[^>]*data-bundle=[\'"]slide[\'"][^>]*>(.*?)</style>',source,re.S|re.I)
 if not styles:styles=re.findall(r'<style\b[^>]*>(.*?)</style>',source,re.S|re.I)
 css=re.sub(r'@font-face\s*\{[^}]*\}','','\n'.join(styles))
 if re.search(r'@import|url\(\s*[\'"]?(?:https?:|//)',css,re.I):raise ValueError('External styles/font/image URLs are unsupported. Use local img elements or embedded assets.')
 # Local CSS images (backgrounds etc.) are embedded like img src.
 css=re.sub(r'url\(\s*([\'"]?)(.*?)\1\s*\)',lambda m:m[0] if m[2].strip().startswith(('data:','#')) else 'url("'+embed_image(input_path,m[2].strip())+'")',css,flags=re.S|re.I)
 manifest=json.loads(read(ASSETS/'fonts/manifest.json'));font_css=[];licenses={};chrome=read(ASSETS/'editor/chrome.html')
 if fonts=='used':
  # Embed only the families the deck names (Pretendard always: editor UI and fallback).
  # Whole font files are kept, so later edits in those families still render every glyph.
  named=theme_css+css+' '.join(m[1] for m in re.findall(r'\sstyle\s*=\s*([\'"])(.*?)\1',sections,re.S))
  manifest=[f for f in manifest if f['family']=='Pretendard' or re.search(r'(?<![\w-])'+re.escape(f['family'])+r'(?![\w-])',named)]
  for family in re.findall(r'<option value="([^"]+)">[^<]*</option>',chrome):
   if family not in {f['family'] for f in manifest}:chrome=re.sub(r'<option value="'+re.escape(family)+r'">[^<]*</option>','',chrome)
  chrome=re.sub(r'<optgroup label="[^"]*"></optgroup>','',chrome)
 for font in manifest:
  data=base64.b64encode((ASSETS/'fonts'/font['webfont']).read_bytes()).decode()
  font_css.append("@font-face{font-family:'"+font['family']+"';src:url(data:font/woff2;base64,"+data+") format('woff2');font-weight:"+font['weight']+";font-style:normal;font-display:block}")
  licenses[font['family']]=read(ASSETS/'fonts'/font['license'])
 base=read(ASSETS/'base.css');editor_css=read(ASSETS/'editor/editor.css');panel=read(ASSETS/'editor/panel.html');engine=read(ASSETS/'deck-stage.js');editor=read(ASSETS/'editor/editor.js')
 chrome=chrome.replace('학교 AI 도입',html.escape(title)).replace('슬라이드 스튜디오','한글 슬라이드').replace('<p>A : 현재 장 내용 모두 보기</p>','<p>A : 현재 장 내용 모두 보기　 S : 발표자 화면(다음 장·메모·시간)</p>')
 tools=read(ASSETS/'deck-tools.js')
 # Speaker notes: <aside class="notes"> stays in the slide for the presenter window but never shows on the slide.
 sections=re.sub(r'<aside\b(?![^>]*\shidden\b)([^>]*\bclass\s*=\s*([\'"])[^\'"]*\bnotes\b[^\'"]*\2[^>]*)>',r'<aside hidden\1>',sections,flags=re.I)
 # New text goes light on a dark page: a .dark page, or one whose theme paints a dark background.
 editor=editor.replace("page.matches('.b1,.b5,.b8')","(page.matches('.dark,[data-theme=\"dark\"]')||(c=>{const m=c.match(/[\\d.]+/g);return!!m&&m[3]!=='0'&&(m[0]*299+m[1]*587+m[2]*114)/1000<128})(getComputedStyle(page).backgroundColor))").replace('baoyu-korean-edited.html',output.stem+'-edited.html')
 docid=document_id or str(uuid.uuid4())
 metadata={'skill':'korean-html-slides','schema':1,'viewer':'baoyu deck-stage / MIT','font_families':len(manifest),'fonts':fonts,'storage':'browser-local draft; HTML download for portable copy','theme':theme,'presentation':{'primary_click':'next-build-then-slide','editing':'show-all','animation_attributes':'data-anim / data-anim-trigger / data-anim-order'}}
 third_party=read(ASSETS/'licenses/baoyu-MIT.txt')
 document='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+html.escape(title)+'</title><style data-bundle="slide">'+''.join(font_css)+base+theme_css+css+'</style><style data-bundle="editor">'+editor_css+'</style></head><body data-document-id="'+html.escape(docid,quote=True)+'">'+chrome+'<deck-stage width="1920" height="1080">'+sections+'</deck-stage>'+panel+'<script type="application/json" id="font-licenses">'+json.dumps(licenses,ensure_ascii=False)+'</script><script type="application/json" id="third-party-licenses">'+json.dumps({'baoyu-MIT':third_party},ensure_ascii=False)+'</script><script type="application/json" id="skill-metadata">'+json.dumps(metadata,ensure_ascii=False)+'</script>'+script('deck-engine',engine)+script('editor-engine',editor)+script('deck-tools',tools)+'</body></html>'
 # Keep attribution metadata in subsequent HTML downloads too.
 document=document.replace("license+script('deck-engine')","license+['third-party-licenses','skill-metadata'].map(id=>{const n=$(id);return n?n.outerHTML:''}).join('')+script('deck-engine')")
 # ...and the deck tools (check, presenter) in edited downloads.
 document=document.replace("script('editor-engine')+'</body></html>'","script('editor-engine')+($('deck-tools')?script('deck-tools'):'')+'</body></html>'")
 long_path(output.parent).mkdir(parents=True,exist_ok=True)
 if long_path(output).exists():shutil.copy2(long_path(output),long_path(backup_path(output)))
 long_path(output).write_text(document,encoding='utf-8')
 return output,warnings

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('--input',type=Path,required=True);parser.add_argument('--output',type=Path,required=True);parser.add_argument('--title',required=True);parser.add_argument('--document-id');parser.add_argument('--overwrite',action='store_true');parser.add_argument('--fonts',choices=['used','all'],default='used',help='used: embed only the families the deck names (smaller file, editor lists only those); all: all 14');args=parser.parse_args()
 try:result,warnings=build(args.input.resolve(),args.output.resolve(),args.title,args.document_id,args.overwrite,args.fonts)
 except (ValueError,OSError) as error:parser.exit(1,str(error)+'\n')
 for warning in warnings:print('Warning:',warning,file=sys.stderr)
 print('Created:',result)
