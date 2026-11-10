"""Export a built deck to PDF (one page per slide, every build shown) with headless Edge or Chrome."""
from pathlib import Path
import argparse,os,shutil,subprocess,sys,tempfile

CANDIDATES=[r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',r'C:\Program Files\Microsoft\Edge\Application\msedge.exe',
 r'C:\Program Files\Google\Chrome\Application\chrome.exe',r'C:\Program Files (x86)\Google\Chrome\Application\chrome.exe',
 '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome','/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge']

def find_browser(explicit=None):
 for path in [explicit,os.environ.get('DECK_BROWSER')]+CANDIDATES:
  if path and Path(path).exists():return path
 for name in ['msedge','chrome','google-chrome','chromium','chromium-browser']:
  found=shutil.which(name)
  if found:return found
 raise ValueError('No Edge/Chrome found. Pass --browser <path> or set DECK_BROWSER, or print from the browser (Ctrl+P → Save as PDF).')

def export(deck,pdf,browser=None,wait_ms=10000):
 deck=deck.resolve();pdf=pdf.resolve()
 if not deck.exists():raise ValueError('Deck not found: '+str(deck))
 pdf.parent.mkdir(parents=True,exist_ok=True)
 # A throwaway profile keeps the user's browser session and drafts out of the export.
 with tempfile.TemporaryDirectory(prefix='deck-pdf-') as profile:
  cmd=[find_browser(browser),'--headless=new','--disable-gpu','--no-first-run','--no-default-browser-check','--user-data-dir='+profile,
   '--no-pdf-header-footer','--virtual-time-budget='+str(wait_ms),'--print-to-pdf='+str(pdf),deck.as_uri()]
  done=subprocess.run(cmd,capture_output=True,text=True,timeout=180)
 if not pdf.exists() or pdf.stat().st_size==0:raise ValueError('PDF was not created: '+(done.stderr or done.stdout).strip()[-400:])
 return pdf

if __name__=='__main__':
 parser=argparse.ArgumentParser(description=__doc__);parser.add_argument('deck',type=Path);parser.add_argument('--output',type=Path,help='PDF path (default: next to the deck)');parser.add_argument('--browser',help='Edge/Chrome executable');parser.add_argument('--wait-ms',type=int,default=10000,help='time for fonts and layout before printing');args=parser.parse_args()
 try:result=export(args.deck,args.output or args.deck.with_suffix('.pdf'),args.browser,args.wait_ms)
 except (ValueError,OSError,subprocess.TimeoutExpired) as error:parser.exit(1,str(error)+'\n')
 print('Created:',result)
