"""Static portability/editor checks; visual browser verification remains required."""
import argparse,hashlib,json,re,os
from pathlib import Path
from html.parser import HTMLParser

class Inspector(HTMLParser):
 def __init__(self):super().__init__();self.ids=[];self.slides=0;self.editable=0;self.images=0;self.external=[];self.in_deck=False;self.fields=[];self.styles=[];self.scripts={};self.current_script=None;self.current_style=False;self.slide_styles=[];self.slide_style=False;self.text_nodes=[]
 def handle_starttag(self,tag,attrs):
  a=dict(attrs)
  if 'id' in a:self.ids.append(a['id'])
  if tag=='deck-stage':self.in_deck=True
  if tag=='section' and self.in_deck and 'data-label' in a:self.slides+=1
  if self.in_deck and 'data-edit-id' in a:self.editable+=1;self.fields.append(a['data-edit-id'])
  if self.in_deck and tag=='img':
   self.images+=1
   if not a.get('src','').startswith('data:image/'):self.external.append(a.get('src','missing image src'))
  if tag in ['script','link'] and ('src' in a or 'href' in a):self.external.append(a.get('src',a.get('href')))
  if tag=='script':self.current_script=a.get('id','');self.scripts[self.current_script]=''
  if tag=='style':self.current_style=True;self.slide_style=a.get('data-bundle')=='slide'
  if self.in_deck and tag in ('h1','h2','h3','p'):self.text_nodes.append((tag,set(a.get('class','').split())))
 def handle_endtag(self,tag):
  if tag=='deck-stage':self.in_deck=False
  if tag=='script':self.current_script=None
  if tag=='style':self.current_style=False;self.slide_style=False
 def handle_data(self,data):
  if self.current_script is not None:self.scripts[self.current_script]+=data
  if self.current_style:self.styles.append(data)
  if self.slide_style:self.slide_styles.append(data)

def typography_risks(css,nodes,base):
 """Narrow static warning, NOT a CSS cascade/layout engine.
 Check actual heading/paragraph targets for bare-tag or single-class font-size
 rules after the known builder base. Complex/scoped rules require browser review.
 """
 if not base or base not in css:return None
 author=css.split(base,1)[1]
 author=re.sub(r'/\*.*?\*/','',author,flags=re.S)
 risks=[]
 for selectors,body in re.findall(r'([^{}]+)\{([^{}]*)\}',author):
  values=re.findall(r'(?:^|;)\s*font-size\s*:\s*([^;]+)',body,re.I)
  if not values or '!important' in values[-1].replace(' ','').lower():continue
  for selector in selectors.split(','):
   selector=selector.strip()
   if re.fullmatch(r'h[123]|p',selector):
    targets=sorted({tag for tag,classes in nodes if tag==selector})
   elif re.fullmatch(r'\.[A-Za-z_][\w-]*',selector):
    targets=sorted({tag for tag,classes in nodes if selector[1:] in classes})
   else:continue
   if targets:risks.append({'selector':selector,'declared_font_size':values[-1].strip(),'base_selectors':['.page '+t for t in targets],'action':'Potential base override: scope the author rule or inspect the actual computed font-size; static warning is not proof of the winning value.'})
 return risks

def long_path(path):
 # Windows refuses paths of 260+ characters unless they use the \\?\ form.
 text=str(Path(path).resolve())
 return Path('\\\\?\\'+text) if os.name=='nt' and len(text)>=240 else Path(path)

def verify(path):
 path=long_path(path);source=path.read_text(encoding='utf-8-sig');p=Inspector();p.feed(source);errors=[]
 if not p.slides:errors.append('No labelled slides')
 if not p.editable:errors.append('No editable text fields')
 if len(set(p.ids))!=len(p.ids):errors.append('Duplicate DOM ids')
 if len(set(p.fields))!=len(p.fields):errors.append('Duplicate edit ids')
 if p.external:errors.append('External asset references: '+str(p.external))
 css=''.join(p.styles)
 embedded=set(re.findall(r"@font-face\{font-family:'([^']+)'",css))
 for url in re.findall(r'url\((.*?)\)',css,re.S):
  if not url.strip(' \"\'').startswith(('data:','#')):errors.append('Nonembedded CSS url')
 for id in ['deck-engine','editor-engine','font-licenses','third-party-licenses','skill-metadata']:
  if not p.scripts.get(id):errors.append('Missing '+id)
 # Decks embed the families they use (or all 14); each needs its licence and Pretendard is always in.
 try:
  if set(json.loads(p.scripts.get('font-licenses','{}')))!=embedded:errors.append('Font licences do not match embedded font faces')
 except ValueError:errors.append('Invalid font license JSON')
 if 'Pretendard' not in embedded:errors.append('Pretendard must be embedded')
 manifest_path=Path(__file__).resolve().parent.parent/'assets'/'fonts'/'manifest.json'
 if manifest_path.exists():
  slide_css=re.sub(r'@font-face\{[^}]*\}','',''.join(p.slide_styles))+' '.join(re.findall(r'\sstyle="([^"]*)"',source))
  missing=[f['family'] for f in json.loads(manifest_path.read_text(encoding='utf-8')) if f['family'] not in embedded and re.search(r'(?<![\w-])'+re.escape(f['family'])+r'(?![\w-])',slide_css)]
  if missing:errors.append('Named but not embedded fonts: '+', '.join(missing))
 if 'data-document-id=' not in source:errors.append('Missing document identity')
 if errors:raise ValueError('; '.join(errors))
 base_path=Path(__file__).resolve().parent.parent/'assets'/'base.css'
 risks=typography_risks(''.join(p.slide_styles),p.text_nodes,base_path.read_text(encoding='utf-8') if base_path.exists() else '')
 return {'slides':p.slides,'editable_texts':p.editable,'images':p.images,'fonts':len(embedded),'static_check':'pass','typography_check':'unknown' if risks is None else ('review required' if risks else 'no narrow static risks found'),'typography_risks':risks,'sha256':hashlib.sha256(path.read_bytes()).hexdigest(),'visual_check':'required separately; static checks do not verify layout or explanation clarity'}

def verification_inputs(path):
 path=long_path(path)
 base=Path(__file__).resolve().parent.parent/'assets'/'base.css'
 return {'html_sha256':hashlib.sha256(path.read_bytes()).hexdigest(),
         'verifier_sha256':hashlib.sha256(Path(__file__).read_bytes()).hexdigest(),
         'base_css_sha256':hashlib.sha256(base.read_bytes()).hexdigest() if base.exists() else None}

def verify_with_cache(path,cache_path):
 """Reuse static results only; no cached result proves visual/content quality."""
 if cache_path.suffix.lower()!='.json' or os.path.normcase(os.path.abspath(cache_path))==os.path.normcase(os.path.abspath(path)):
  raise ValueError('Cache must be a separate JSON file')
 inputs=verification_inputs(path)
 cached={}
 if cache_path.exists():
  try:cached=json.loads(cache_path.read_text(encoding='utf-8'))
  except (OSError,ValueError) as error:raise ValueError('Existing cache is unreadable; use a new cache path') from error
  if not isinstance(cached,dict) or cached.get('schema')!='html-static-cache-v1':
   raise ValueError('Existing JSON is not an owned verification cache; use a new cache path')
 result=cached.get('result')
 if (cached.get('schema')=='html-static-cache-v1' and cached.get('inputs')==inputs
     and isinstance(result,dict) and result.get('sha256')==inputs['html_sha256']
     and result.get('static_check')=='pass' and 'typography_risks' in result
     and (result['typography_risks'] is None or isinstance(result['typography_risks'],list))):
  if verification_inputs(path)!=inputs:raise ValueError('Verification inputs changed while reading cache')
  return dict(result,cache_status='hit')
 result=verify(path)
 if result['sha256']!=inputs['html_sha256'] or verification_inputs(path)!=inputs:
  raise ValueError('Verification inputs changed during the check; no cache saved')
 cache_path.parent.mkdir(parents=True,exist_ok=True)
 temporary=cache_path.with_name(cache_path.name+f'.{os.getpid()}.tmp')
 with temporary.open('x',encoding='utf-8') as stream:
  json.dump({'schema':'html-static-cache-v1','inputs':inputs,'result':result},stream,ensure_ascii=False,indent=2)
 os.replace(temporary,cache_path)
 return dict(result,cache_status='miss')

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('file',type=Path);parser.add_argument('--cache',type=Path,help='Static result JSON outside the source/output; keyed by HTML, verifier and base CSS');args=parser.parse_args()
 try:
  result=verify_with_cache(args.file,args.cache) if args.cache else verify(args.file);print(json.dumps(result,ensure_ascii=False,indent=2))
  if result['typography_risks']:parser.exit(2,'Typography risk requires correction or computed-style review.\n')
 except (ValueError,OSError) as error:parser.exit(1,str(error)+'\n')
