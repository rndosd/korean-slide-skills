/** Use only inside cua_repl with an already-bound tab and observed/owned DOM.
 * Collect deterministic UI states/screens in one call. This does not inspect
 * visual quality or explanation clarity. No browser/OS process is launched.
 */
import {mkdir, writeFile} from 'node:fs/promises';
import {isAbsolute, join} from 'node:path';

export async function runReview({tab, steps, outputDir, runName, allowNativeInput=false}) {
  if (!tab || !Array.isArray(steps) || !steps.length || !steps.every(s=>Array.isArray(s.expect)&&s.expect.length&&s.expect.every(t=>typeof t==='string')) || !isAbsolute(outputDir) || !/^[a-z0-9-]+$/i.test(runName)) {
    throw new Error('Provide a bound tab, explicit steps, absolute outputDir and simple runName');
  }
  if (!allowNativeInput && steps.some(s=>s.action?.key)) {
    throw new Error('Native input requires a separately coordinated short UI turn');
  }
  await mkdir(outputDir,{recursive:true});
  // Reserve a new report so reruns cannot silently replace old evidence.
  const reportPath=join(outputDir,runName+'.json');
  const report={tabId:tab.id,started:new Date().toISOString(),steps:[],
    interactionCheck:'running',visualReview:'requires human inspection',
    explanationReview:'requires separate review'};
  await writeFile(reportPath,JSON.stringify(report,null,2),{flag:'wx'});
  let failure;
  for (let i=0;i<steps.length;i++) {
    const step=steps[i], started=Date.now();
    let state;
    try {
      const action=step.action;
      if (action?.key) await tab.pressKey(null,action.key);
      else if (action?.selector) await tab.playwright.locator(action.selector).click();
      else if (action?.role && action?.name) await tab.playwright.getByRole(action.role,{name:action.name,exact:true}).click();
      else if (action) throw new Error('Use an observed selector, accessible role/name, or coordinated key');
      state=await tab.getAXState({emit:false,disableDiffing:true});
      const missing=(step.expect??[]).filter(text=>!state.includes(text));
      const unexpected=(step.absent??[]).filter(text=>state.includes(text));
      if (missing.length || unexpected.length) throw new Error(JSON.stringify({missing,unexpected}));
      let screenshot;
      if (step.capture) {
        screenshot=`${runName}-${String(i+1).padStart(3,'0')}.png`;
        await writeFile(join(outputDir,screenshot),await tab.getScreenshot({emit:false}),{flag:'wx'});
      }
      report.steps.push({label:step.label??String(i+1),status:'pass',durationMs:Date.now()-started,
        expect:step.expect??[],absent:step.absent??[],...(screenshot?{screenshot}:{})});
    } catch(error) {
      failure=error;
      const stateFile=runName+'-failure-state.txt';
      await writeFile(join(outputDir,stateFile),state??String(error),{flag:'wx'});
      report.steps.push({label:step.label??String(i+1),status:'fail',durationMs:Date.now()-started,
        error:String(error),stateFile});
      break; // Never keep clicking an unexpected state or guess a fallback.
    }
  }
  report.finished=new Date().toISOString();
  report.interactionCheck=failure?'failed':'pass';
  await writeFile(reportPath,JSON.stringify(report,null,2));
  if (failure) throw new Error(`Review stopped; inspect ${reportPath}: ${failure}`);
  return {reportPath,steps:report.steps.length,interactionCheck:report.interactionCheck,
    visualReview:report.visualReview,explanationReview:report.explanationReview};
}
